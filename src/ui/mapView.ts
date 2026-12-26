import { shownTarget } from '../app/exerciseRun';
import { goalsHere } from '../app/berthAdvice';
import { goalAllowed, goalProblem, wayAhead, wayShown, type GoalTarget } from '../app/goal';
import type { AppState, Store } from '../app/store';
import { DEG, compassDeg, wrap180 } from '../model/angles';
import { rollerPoint } from '../model/anchor';
import { boat, hasFeature } from '../model/boat';
import { area, marinaOf } from '../model/area';
import { jibClew } from '../model/jib';
import { pointToMap } from '../model/lowSpeed';
import {
  distanceToRect,
  insidePolygon,
  marinaBounds,
  marinaGeometry,
  type Rect,
} from '../model/marina';
import { depthAt } from '../model/seabed';
import { buoyOffsets, gustAt, gustProfile } from '../model/windOnWater';
import { pointOfSail, pointOfSailArcs } from '../model/pointsOfSail';
import { realHarbour } from '../model/realHarbour';
import { requirePartId } from '../model/registry';
import type { SeamarkKind } from '../model/realArea';
import { markPartId } from '../model/seamarks';
import type { CameraPreset } from '../model/settings';
import { bearing } from '../model/route';
import type { TrackPoint } from '../model/track';
import { el } from './dom';
import {
  bearingToScreen,
  mapToScreen,
  screenToMap,
  wheelFactor,
  zoomAbout,
  zoomedScale,
  type MapViewport,
  type ScreenPoint,
} from './mapGeometry';
import { createCalmLayer, type CalmLayer } from './calmWater';
import { createPlanner, goalDistance, goalName } from './goalPanel';
import { t, type StringKey } from './i18n';
import type { LayoutShell } from './layout';
import { depthNumbers, depthText, drawChart } from './mapChart';
import { drawNames, type NameBox } from './mapNames';
import { setText } from './stepper';

/**
 * The bird's-eye map (PHASE2_SPEC 7.4): `cam=map` shows it instead of the 3D scene. Flat open
 * water, the boat in the middle, her track, the no-go zone, the points of sail round her, the
 * true wind and the apparent wind. A canvas drawn from the store at most 30 times a second.
 * The maths (`mapToScreen`, `screenToMap`, `scaleBar`, `mapLayout`, `pickMap`) is pure and exported for tests.
 */

/**
 * The + and − buttons' zoom levels, metres per CSS pixel (the wheel and two fingers stop anywhere
 * in between). In the practice waters the map opens on the closest one (0.1 m/px: the boat is
 * about 155 px long; decided in the M7 PR); on the real map it opens on `REAL_START_ZOOM_INDEX`,
 * where the coast round the boat is in the picture.
 */
export const ZOOM_LEVELS = [0.1, 0.2, 0.5, 1, 2, 4, 8, 16, 32, 64] as const;
export const DEFAULT_ZOOM_INDEX = 0;
export const REAL_START_ZOOM_INDEX = 4;

export { bearingToScreen, mapToScreen, screenToMap, type MapViewport, type ScreenPoint };

/** Presentation sizes (CSS px unless noted): they belong to this UI, not to the boat file. */
const MAP = {
  maxFps: 30,
  maxDpr: 2,
  minBoatPx: 24,
  /** The boat sits this far below the middle: the strip and the wind box cover the top. */
  centreDownPx: 24,
  noGoRadiusPx: 90,
  noGoLabelRadiusPx: 64,
  noGoLabelInnerRadiusPx: 40,
  /** The wedge's label sits this far off its middle line, on the side away from the arrow. */
  noGoLabelOffsetDeg: 24,
  labelRadiusPx: 120,
  /** The wedge reaches at least this far beyond the hull, and the labels this far beyond it. */
  wedgeBeyondHullPx: 45,
  labelsBeyondWedgePx: 30,
  /** Labels stay this far from the sides, and between these distances from the top and bottom. */
  labelEdgePx: 4,
  labelTopPx: 120,
  /** The ring stays this far from the sides of the canvas (room for the words). */
  labelSidePx: 40,
  /** The apparent wind arrow's head stops this far off the hull. */
  apparentHullGapPx: 4,
  /** Labels that would overlap are pushed outwards in steps of this size, up to this often. */
  labelPushPx: 16,
  labelPushMax: 4,
  labelFontPx: 12,
  labelHeightPx: 14,
  /** A tap counts as hitting a label or the arrow within this distance. */
  hitPx: 22,
  apparentBasePx: 20,
  apparentPerKnPx: 3,
  apparentHeadGapPx: 10,
  headingLineM: 200,
  /** The heading line is at least this long, so that it still points somewhere on a wide map. */
  headingLinePx: 70,
  /**
   * Up to this many metres per pixel the map is a sailing diagram (the points of sail in words,
   * the big no-go wedge); further out it is a chart, with a small wedge and no words on it.
   */
  diagramToMetresPerPx: 1,
  noGoChartRadiusPx: 48,
  gridFineM: 10,
  gridMinorM: 50,
  gridMajorM: 250,
  /** The real area has the grid only up to this scale. */
  realGridToMetresPerPx: 0.2,
  /** Grid lines closer together than this are left out. */
  gridMinPx: 16,
  scaleBarTargetPx: 80,
  scaleBarMetres: [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000],
  /** The real area's charted rocks are drawn up to this scale; further out they would be blots. */
  rocksToMetresPerPx: 8,
  /** Further out than that, the sea marks are drawn this much smaller. */
  wideSeamarks: 0.7,
  /** The spot a tap on the water marks: its ring, and how far above it the bubble stands. */
  spotRadiusPx: 7,
  pinRadiusPx: 10,
  spotGapPx: 14,
  /** One finger or the mouse has to move this far before it slides the map (M130). */
  slideFromPx: 8,
  /** The goal (M130): its circle, a tap's reach, the name's distance below it, and a hint's time. */
  goalRadiusPx: 6,
  goalHitPx: 14,
  goalNameBelowPx: 16,
  goalProblemMs: 4000,
  windFieldColumns: 3,
  windFieldRows: 3,
  windFieldDriftPxPerKnS: 2,
  windFieldTravelPx: 80,
  windFieldArrowPx: 22,
  trackWidthPx: 2.5,
  trackChunks: 6,
} as const;

/**
 * Where the labels of the points of sail sit: the angle between the bow and the true wind that
 * a boat on that point of sail has. On both sides of the wind, except the run.
 */
export const LABEL_ANGLES_DEG: Readonly<Record<string, number>> = {
  close_hauled: 45,
  close_reach: 67,
  beam_reach: 90,
  broad_reach: 125,
  run: 180,
};

const COLOURS = {
  // M73 (PHASE10_SPEC 15.5): the hex values of SCENE.harbour (this file does not import SCENE).
  breakwater: '#8f887b',
  harbourLand: '#cfc8b8',
  roof: '#b5523b',
  lightRed: '#d62828',
  lightGreen: '#1f9d55',
  gridFine: 'rgb(255 255 255 / 0.16)',
  gridMinor: 'rgb(255 255 255 / 0.26)',
  gridMajor: 'rgb(255 255 255 / 0.42)',
  track: [36, 52, 70],
  hullFill: '#ffffff',
  hullLine: '#1d2a36',
  sail: '#ffffff',
  sailLine: '#1d2a36',
  heading: 'rgb(29 42 54 / 0.7)',
  noGoFill: 'rgb(232 62 54 / 0.38)',
  noGoLine: 'rgb(178 28 28 / 0.85)',
  noGoText: '#8c1c1c',
  apparent: '#1565c0',
  windField: [40, 90, 130],
  /** The gust bands (owner, PR 151): a dark blue patch for a gust, a pale one for a lull. */
  gust: [8, 38, 96],
  lull: [255, 255, 255],
  text: '#1d2a36',
  halo: 'rgb(255 255 255 / 0.9)',
  select: '#ff9f1c',
  buoy: '#f5c400',
  buoyOutline: '#3a3000',
  quay: '#b9b4a8',
  /** M129: the edge of the real map (the sail box), dashed. */
  mapEdge: '#8a2b2b',
  quayEdge: '#7b776d',
  // The symbols for rocks, rings and buoys (M45), and the chart's depth numbers.
  depthNumber: 'rgb(28 78 116 / 0.85)',
  chartSymbol: '#000000',
  mooringBuoy: '#f28c28',
  anchor: '#1d2a36',
  anchorCircle: 'rgb(29 42 54 / 0.55)',
  berthLine: '#d0d4d8',
  yacht: '#ffffff',
  yachtEdge: '#8a8f94',
  ourBerth: '#f2c94c',
  /** The goal and the dotted way to it (M130; SCENE.goal's colour). */
  goal: '#ffd400',
  goalDone: '#2e9e5b',
  goalEdge: 'rgb(23 34 43 / 0.6)',
  /** A place one can sail to that is not the goal: a white disc with a dark ring and sign. */
  pin: '#ffffff',
  pinEdge: '#17324a',
} as const;

/** True while the boat is on the canvas: only then her labels are kept inside its sides. */
function boatOnCanvas(view: MapViewport): boolean {
  return (
    view.boatXPx >= 0 &&
    view.boatXPx <= view.widthPx &&
    view.boatYPx >= 0 &&
    view.boatYPx <= view.heightPx
  );
}

/** The scale bar: the length in metres (of `MAP.scaleBarMetres`) nearest to 80 px, and its px. */
export function scaleBar(metresPerPx: number): { metres: number; px: number } {
  let best: number = MAP.scaleBarMetres[0];
  for (const metres of MAP.scaleBarMetres) {
    if (
      Math.abs(metres / metresPerPx - MAP.scaleBarTargetPx) <
      Math.abs(best / metresPerPx - MAP.scaleBarTargetPx)
    ) {
      best = metres;
    }
  }
  return { metres: best, px: best / metresPerPx };
}

/** Pixels per metre of the boat drawing, and whether it had to be enlarged to stay visible. */
export function boatScale(metresPerPx: number): { pxPerM: number; enlarged: boolean } {
  const natural = 1 / metresPerPx;
  const minimum = MAP.minBoatPx / boat.dimensions.loa;
  return natural >= minimum
    ? { pxPerM: natural, enlarged: false }
    : { pxPerM: minimum, enlarged: true };
}

/**
 * The radius of the no-go wedge and of the ring of point-of-sail labels, in px: 90 and 120, but
 * further out when the boat is drawn so large that they would sit on her hull. `room` is how
 * far the ring may reach on this canvas (see `ringRoom`); the wedge keeps 28 px inside it.
 */
export function ringRadii(
  pxPerM: number,
  room: number = Infinity,
): { wedge: number; labels: number } {
  const halfLength = (boat.dimensions.loa * pxPerM) / 2;
  const wanted = Math.max(MAP.noGoRadiusPx, halfLength + MAP.wedgeBeyondHullPx);
  const labels = Math.max(MAP.labelRadiusPx, Math.min(wanted + MAP.labelsBeyondWedgePx, room));
  const wedge = Math.min(wanted, labels - MAP.labelsBeyondWedgePx + 2);
  return { wedge, labels };
}

/**
 * How far the label ring may reach: up to the strip and the wind box at the top (the boat's
 * bow points up) and to the sides of the canvas.
 */
export function ringRoom(view: MapViewport): number {
  return Math.min(view.boatYPx - MAP.labelTopPx, view.boatXPx - MAP.labelSidePx);
}

/** How far the hull's outline is from the boat's middle along a screen direction, in px. */
function hullRadiusPx(
  direction: ScreenPoint,
  forward: ScreenPoint,
  starboard: ScreenPoint,
  pxPerM: number,
): number {
  const a = (boat.dimensions.loa * pxPerM) / 2;
  const b = (boat.dimensions.beam * pxPerM) / 2;
  const along = direction.x * forward.x + direction.y * forward.y;
  const across = direction.x * starboard.x + direction.y * starboard.y;
  return (a * b) / Math.sqrt((b * along) ** 2 + (a * across) ** 2);
}

/** A label placed on the map. */
export interface MapLabel {
  id: string;
  termId: string;
  text: string;
  x: number;
  y: number;
  bold: boolean;
}

/** Text widths in px, by label text and bold; the canvas measures them, tests give a stand-in. */
export type TextWidth = (text: string, bold: boolean) => number;

function overlaps(a: MapLabel, aw: number, b: MapLabel, bw: number): boolean {
  return Math.abs(a.x - b.x) < (aw + bw) / 2 + 4 && Math.abs(a.y - b.y) < MAP.labelHeightPx + 2;
}

/**
 * Labels of the points of sail round the boat (PHASE2_SPEC 7.4): at radius 120 px, in the
 * direction a boat on that point of sail would head, on both sides of the true wind. The
 * current one is bold and placed first; a label that would cover one already placed moves
 * outwards a step at a time.
 */
export function pointLabels(
  trueWindFromDeg: number,
  twaDeg: number,
  view: MapViewport,
  width: TextWidth,
): MapLabel[] {
  const current = pointOfSail(twaDeg).id;
  const wanted: { id: string; termId: string; bearing: number }[] = [];
  for (const band of boat.physics.display.pointsOfSail) {
    const angle = LABEL_ANGLES_DEG[band.id];
    if (angle === undefined) continue;
    wanted.push({ id: band.id, termId: band.termId, bearing: trueWindFromDeg + angle });
    if (angle !== 180) {
      wanted.push({ id: band.id, termId: band.termId, bearing: trueWindFromDeg - angle });
    }
  }
  // The current point of sail first, so it keeps its place; the rest in the data's order.
  wanted.sort((a, b) => Number(b.id === current) - Number(a.id === current));
  const placed: { label: MapLabel; w: number }[] = [];
  const labelRadius = ringRadii(boatScale(view.metresPerPx).pxPerM, ringRoom(view)).labels;
  for (const item of wanted) {
    const text = t(`pos.${item.id}` as StringKey);
    const bold = item.id === current;
    const w = width(text, bold);
    const direction = bearingToScreen(item.bearing, view);
    const cx = view.boatXPx;
    const cy = view.boatYPx;
    let label: MapLabel | undefined;
    for (let push = 0; push <= MAP.labelPushMax; push += 1) {
      const radius = labelRadius + push * MAP.labelPushPx;
      const margin = w / 2 + MAP.labelEdgePx;
      const candidate: MapLabel = {
        id: item.id,
        termId: item.termId,
        text,
        // Kept inside the canvas sides while the boat is.
        x: boatOnCanvas(view)
          ? Math.max(margin, Math.min(view.widthPx - margin, cx + direction.x * radius))
          : cx + direction.x * radius,
        y: cy + direction.y * radius,
        bold,
      };
      label = candidate;
      if (!placed.some((other) => overlaps(candidate, w, other.label, other.w))) break;
    }
    if (label) placed.push({ label, w });
  }
  return placed.map((entry) => entry.label);
}

/** Everything the map draws that is tapped, in pixels: for drawing and for `pickMap`. */
export interface MapLayout {
  centre: ScreenPoint;
  /** Boat drawing scale and the direction (screen unit vectors) of her bow and starboard. */
  pxPerM: number;
  enlarged: boolean;
  forward: ScreenPoint;
  starboard: ScreenPoint;
  /** Screen bearing (clockwise from up, degrees) the true wind comes from. */
  windFromScreenDeg: number;
  /** Radius of the no-go wedge, px (see ringRadii). */
  wedgeRadiusPx: number;
  /** The head of the apparent wind arrow (at the boat) and its tail (towards the wind). */
  apparentHead: ScreenPoint;
  apparentTail: ScreenPoint;
  /** The words "Apparent 17 kn" and "No-go zone": placed so that they do not cover each other. */
  apparentLabel: PlacedText;
  noGoLabel: PlacedText;
  labels: MapLabel[];
  /** Close enough for the words of the sailing diagram (see `MAP.diagramToMetresPerPx`). */
  diagram: boolean;
}

/** Text centred at a point (the words are measured by `TextWidth`). */
export interface PlacedText {
  text: string;
  x: number;
  y: number;
  bold: boolean;
}

/** Places the boat, the apparent wind arrow and the point-of-sail labels for a state. */
export function mapLayout(state: AppState, view: MapViewport, width: TextWidth): MapLayout {
  const centre = { x: view.boatXPx, y: view.boatYPx };
  const { pxPerM, enlarged } = boatScale(view.metresPerPx);
  const heading = state.boat.headingDeg;
  const forward = bearingToScreen(heading, view);
  const starboard = bearingToScreen(heading + 90, view);
  const wind = state.rig.wind;
  const trueFrom = compassDeg(state.wind.dirDeg);
  const towards = bearingToScreen(heading + wind.awaDeg, view);
  const tailLength = MAP.apparentBasePx + MAP.apparentPerKnPx * wind.awsKn;
  // The arrow's head stops at the hull (or 10 px from the middle for a small boat).
  const gap = Math.max(
    MAP.apparentHeadGapPx,
    hullRadiusPx(towards, forward, starboard, pxPerM) + MAP.apparentHullGapPx,
  );
  const apparentHead = {
    x: centre.x + towards.x * gap,
    y: centre.y + towards.y * gap,
  };
  const apparentTail = {
    x: centre.x + towards.x * (gap + tailLength),
    y: centre.y + towards.y * (gap + tailLength),
  };
  const diagram = view.metresPerPx <= MAP.diagramToMetresPerPx;
  const wedgeRadiusPx = diagram ? ringRadii(pxPerM, ringRoom(view)).wedge : MAP.noGoChartRadiusPx;

  // "Apparent 17 kn" just beyond the tail of the blue arrow, along the arrow.
  const apparentText = t('map.apparent', { speed: Math.round(wind.awsKn) });
  const apparentWidth = width(apparentText, true);
  const reach = Math.abs(towards.x) * (apparentWidth / 2) + Math.abs(towards.y) * MAP.labelHeightPx;
  const apparentMargin = apparentWidth / 2 + MAP.labelEdgePx;
  const apparentLabel: PlacedText = {
    text: apparentText,
    // Kept inside the canvas sides, like the point-of-sail labels.
    x: boatOnCanvas(view)
      ? Math.max(
          apparentMargin,
          Math.min(view.widthPx - apparentMargin, apparentTail.x + towards.x * (reach + 4)),
        )
      : apparentTail.x + towards.x * (reach + 4),
    y: apparentTail.y + towards.y * (reach + 4),
    bold: true,
  };

  // "No-go zone" inside the wedge, off the middle line on the side away from the arrow; if that
  // spot is taken (a run: the arrow lies along the middle line), try the other places.
  const inside = pointOfSail(wind.twaDeg).id === 'no_go';
  const noGoText = t(inside ? 'pos.no_go' : 'map.noGo');
  const noGoWidth = width(noGoText, inside);
  const side = wrap180(trueFrom - (heading + wind.awaDeg)) >= 0 ? 1 : -1;
  const scale = wedgeRadiusPx / MAP.noGoRadiusPx;
  const near = MAP.noGoLabelRadiusPx * scale;
  const far = wedgeRadiusPx - 12;
  const inner = MAP.noGoLabelInnerRadiusPx * scale;
  const spots: [number, number][] = [
    [side * MAP.noGoLabelOffsetDeg, near],
    [side * MAP.noGoLabelOffsetDeg, far],
    [-side * MAP.noGoLabelOffsetDeg, near],
    [-side * MAP.noGoLabelOffsetDeg, far],
    [side * MAP.noGoLabelOffsetDeg, inner],
    [-side * MAP.noGoLabelOffsetDeg, inner],
    [0, inner],
  ];
  let noGoLabel: PlacedText | undefined;
  for (const [offsetDeg, radius] of spots) {
    const direction = bearingToScreen(trueFrom + offsetDeg, view);
    const candidate: PlacedText = {
      text: noGoText,
      x: centre.x + direction.x * radius,
      y: centre.y + direction.y * radius,
      bold: inside,
    };
    noGoLabel = candidate;
    const clash =
      Math.abs(candidate.x - apparentLabel.x) < (noGoWidth + apparentWidth) / 2 + 4 &&
      Math.abs(candidate.y - apparentLabel.y) < MAP.labelHeightPx + 2;
    if (!clash) break;
  }
  return {
    centre,
    pxPerM,
    enlarged,
    forward,
    starboard,
    windFromScreenDeg: trueFrom - view.upDeg,
    wedgeRadiusPx,
    apparentHead,
    apparentTail,
    apparentLabel,
    noGoLabel: noGoLabel ?? { text: noGoText, x: centre.x, y: centre.y, bold: inside },
    labels: diagram ? pointLabels(trueFrom, wind.twaDeg, view, width) : [],
    diagram,
  };
}

function distanceToSegment(p: ScreenPoint, a: ScreenPoint, b: ScreenPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const k =
    lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq));
  return Math.hypot(p.x - (a.x + k * dx), p.y - (a.y + k * dy));
}

/**
 * What a tap at a canvas position hits (PHASE2_SPEC 7.4, M16, M42): the boat, a practice buoy, a
 * moored yacht or the quay, the apparent wind arrow, a point-of-sail label or the no-go wedge, in that order; null for open water. Returns the
 * registry id the info card shows. The boat comes first because the arrow starts at her side
 * and a fingertip on the boat must not land on the arrow's root.
 */
export function pickMap(
  state: AppState,
  view: MapViewport,
  width: TextWidth,
  x: number,
  y: number,
): string | null {
  const layout = mapLayout(state, view, width);
  const p = { x, y };
  // The boat: an ellipse as long as she is drawn and as wide as her beam (at least a fingertip
  // each way), so the root of the blue arrow, which starts at her hull, stays tappable.
  const halfLength = Math.max((boat.dimensions.loa * layout.pxPerM) / 2, MAP.hitPx);
  const halfBeam = Math.max((boat.dimensions.beam * layout.pxPerM) / 2, MAP.hitPx);
  const dx = x - layout.centre.x;
  const dy = y - layout.centre.y;
  const along = dx * layout.forward.x + dy * layout.forward.y;
  const across = dx * layout.starboard.x + dy * layout.starboard.y;
  if ((along / halfLength) ** 2 + (across / halfBeam) ** 2 <= 1) {
    return requirePartId('part_hull');
  }
  // The goal (M130).
  if (state.goal !== null) {
    const goal = mapToScreen(state.goal.target.eastM, state.goal.target.northM, view);
    if (Math.hypot(x - goal.x, y - goal.y) <= MAP.goalHitPx) return requirePartId('env_goal');
  }
  // A practice buoy (M16): a tap within a fingertip of its centre.
  for (const buoy of buoyPoints(state, view)) {
    if (Math.hypot(x - buoy.x, y - buoy.y) <= MAP.hitPx) return requirePartId('env_buoy');
  }
  // A real sea mark (M128): its chart symbol opens its Learn entry.
  for (const mark of seamarkPoints(view)) {
    if (Math.hypot(x - mark.x, y - mark.y) <= MAP.hitPx) {
      return requirePartId(markPartId(mark.kind));
    }
  }
  // The anchor (M46): its sign on the chart.
  const anchored = anchorPoint(state, view);
  if (anchored && Math.hypot(x - anchored.x, y - anchored.y) <= MAP.hitPx) {
    return requirePartId('fit_anchor');
  }
  // The bay (M45): a rock's chart symbol, a ring on the shore, a mooring buoy.
  for (const { x: px, y: py, id } of bayPoints(view)) {
    if (Math.hypot(x - px, y - py) <= MAP.hitPx) return requirePartId(id);
  }
  // The marina (M42): a light, a building, the breakwater (M73), a moored yacht, then the quay,
  // the wall and the pontoon, and last the land behind the quay.
  const real = realHarbourScreen(state, view);
  if (real) {
    const on = (outlines: ScreenPoint[][]) => outlines.some((o) => containsPoint(o, x, y));
    if (on(real.yachts)) return requirePartId('env_moored_yacht');
    if (on(real.piers)) return requirePartId('env_quay');
    if (on(real.breakwater)) return requirePartId('env_breakwater');
  }
  const marina = marinaScreen(state, view);
  if (marina) {
    if (marina.lights.some((light) => Math.hypot(x - light.x, y - light.y) <= 6)) {
      return requirePartId('env_harbour_light');
    }
    if (marina.buildings.some((outline) => containsPoint(outline, x, y))) {
      return requirePartId('env_harbour_building');
    }
    if (marina.breakwater.some((outline) => containsPoint(outline, x, y))) {
      return requirePartId('env_breakwater');
    }
    if (marina.yachts.some((outline) => containsPoint(outline, x, y))) {
      return requirePartId('env_moored_yacht');
    }
    if (marina.quays.some((outline) => containsPoint(outline, x, y))) {
      return requirePartId('env_quay');
    }
    if (containsPoint(marina.land, x, y)) return requirePartId('env_quay');
  }
  if (distanceToSegment(p, layout.apparentHead, layout.apparentTail) <= MAP.hitPx / 2) {
    return requirePartId('term_apparent_wind');
  }
  for (const label of layout.labels) {
    const w = width(label.text, label.bold);
    if (Math.abs(x - label.x) <= Math.max(w / 2, MAP.hitPx) && Math.abs(y - label.y) <= MAP.hitPx) {
      return requirePartId(label.termId);
    }
  }
  const distance = Math.hypot(dx, dy);
  if (distance <= layout.wedgeRadiusPx) {
    const direction = (((Math.atan2(dx, -dy) / DEG - layout.windFromScreenDeg) % 360) + 360) % 360;
    if (Math.abs(wrap180(direction)) <= boat.physics.display.noGoHalfAngleDeg) {
      return requirePartId('term_no_go_zone');
    }
  }
  return null;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  return node;
}

/** "045": a compass bearing with three digits. */
function bearing3(deg: number): string {
  return String(Math.round(compassDeg(deg)) % 360).padStart(3, '0');
}

export interface MapView {
  /** Redraws when the map shows and the last draw is old enough (call every frame). */
  update(nowMs: number): void;
  /** True while the map is what the view shows (`cam=map`). */
  shown(): boolean;
  /**
   * The camera view the map was opened from (M28), for the Close chip; undefined when the map
   * was the first view (a link with `cam=map`).
   */
  before(): CameraPreset | undefined;
  /** Starts picking a goal: the next tap on open water sets it (M130). */
  pickGoal(): void;
}

/**
 * Builds the map over the 3D view: a canvas and its buttons (zoom, scale bar, north up / boat
 * up, the true-wind box). It sets `data-map` on the host while the map shows; the stylesheet
 * hides the 3D canvas and the labels then, and the app stops drawing the 3D scene.
 */
export function createMapView(host: HTMLElement, store: Store, layout: LayoutShell): MapView {
  // A large monitor (M137): the chart is drawn larger as a whole. All its sizes and points are in
  // drawn px; `zoom` screen px make one.
  let zoom = layout.viewport().scale;
  const canvas = el('canvas', {
    class: 'map-canvas',
    'data-testid': 'map-canvas',
    role: 'img',
    'aria-label': t('map.label'),
  });
  const context = canvas.getContext('2d');

  // Buttons and boxes over the map (hidden with it by the stylesheet).
  let metresPerPx: number =
    ZOOM_LEVELS[area.real ? REAL_START_ZOOM_INDEX : DEFAULT_ZOOM_INDEX] ?? 1;
  let boatUp = false;
  /** How far the map was slid from the boat, metres (M130): zero again each time it opens. */
  let offset: [number, number] = [0, 0];
  let picking = false;
  const zoomIn = el(
    'button',
    {
      type: 'button',
      class: 'map-zoom',
      'aria-label': t('map.zoomIn'),
      'data-testid': 'map-zoom-in',
    },
    ['+'],
  );
  const zoomOut = el(
    'button',
    {
      type: 'button',
      class: 'map-zoom',
      'aria-label': t('map.zoomOut'),
      'data-testid': 'map-zoom-out',
    },
    ['−'],
  );
  const scaleText = el('span', { class: 'map-scale-text', 'data-testid': 'map-scale' });
  const scaleLine = el('span', { class: 'map-scale-line' });
  const enlargedNote = el('span', { class: 'map-enlarged', 'data-testid': 'map-enlarged' }, [
    t('map.enlarged'),
  ]);
  const scale = el('div', { class: 'map-scale' }, [scaleText, scaleLine, enlargedNote]);
  const hint = el('p', { class: 'map-hint', 'data-testid': 'map-hint' }, []);
  const northUp = el(
    'button',
    { type: 'button', class: 'map-orient', 'data-testid': 'map-north-up' },
    [t('map.northUp')],
  );
  const boatUpButton = el(
    'button',
    { type: 'button', class: 'map-orient', 'data-testid': 'map-boat-up' },
    [t('map.boatUp')],
  );
  const orient = el(
    'div',
    { class: 'map-orient-group', role: 'group', 'aria-label': t('map.orient') },
    [northUp, boatUpButton],
  );

  // The true-wind box: a ring with north, and a big arrow to where the wind blows.
  const northMark = svg('g', { class: 'map-north' });
  northMark.append(
    svg('path', { d: 'M0,-23 L-4,-15 L4,-15 Z', class: 'map-north-head' }),
    (() => {
      const label = svg('text', { x: 0, y: -26, class: 'map-north-label' });
      label.textContent = t('wind.dial.north');
      return label;
    })(),
  );
  const windArrow = svg('g', { class: 'map-wind-arrow' });
  windArrow.append(
    svg('line', { x1: 0, y1: 14, x2: 0, y2: -8 }),
    svg('path', { d: 'M0,-18 L-7,-6 L7,-6 Z' }),
  );
  const windIcon = svg('svg', {
    viewBox: '-30 -32 60 62',
    class: 'map-wind-icon',
    'aria-hidden': 'true',
  });
  windIcon.append(svg('circle', { r: 22, class: 'map-wind-ring' }), northMark, windArrow);
  const windText = el('span', { class: 'map-wind-text', 'data-testid': 'map-wind-text' });
  const windBox = el(
    'button',
    {
      type: 'button',
      class: 'map-wind-box',
      'data-testid': 'map-wind-box',
      'data-part-id': requirePartId('env_wind'),
    },
    [windIcon, windText],
  );
  const pick = el(
    'button',
    {
      type: 'button',
      class: 'map-pick',
      'data-testid': 'map-goal-pick',
      'aria-pressed': 'false',
    },
    [t('map.goal.pick')],
  );
  const recentre = el(
    'button',
    { type: 'button', class: 'map-recentre', 'data-testid': 'map-recentre' },
    [t('map.recentre')],
  );
  recentre.hidden = true;
  hint.setAttribute('aria-live', 'polite');
  const tools = el('div', { class: 'map-tools' }, [pick]);
  host.append(canvas, windBox, orient, scale, hint, zoomIn, zoomOut, tools, recentre);

  const viewport = (state: AppState): MapViewport => {
    const widthPx = canvas.clientWidth / zoom;
    const heightPx = canvas.clientHeight / zoom;
    const centreXPx = widthPx / 2;
    const centreYPx = heightPx / 2 + MAP.centreDownPx;
    const view: MapViewport = {
      centreEastM: state.boat.eastM + offset[0],
      centreNorthM: state.boat.northM + offset[1],
      upDeg: boatUp ? state.boat.headingDeg : 0,
      metresPerPx,
      widthPx,
      heightPx,
      centreXPx,
      centreYPx,
      boatXPx: centreXPx,
      boatYPx: centreYPx,
    };
    if (offset[0] === 0 && offset[1] === 0) return view;
    const boatAt = mapToScreen(state.boat.eastM, state.boat.northM, view);
    return { ...view, boatXPx: boatAt.x, boatYPx: boatAt.y };
  };

  // Text widths for label placement and tapping, measured once per text.
  const widths = new Map<string, number>();
  const textWidth: TextWidth = (text, bold) => {
    const key = `${bold ? 'b' : 'n'}${text}`;
    let width = widths.get(key);
    if (width === undefined) {
      if (context) {
        context.font = `${bold ? 700 : 500} ${MAP.labelFontPx}px system-ui, sans-serif`;
        width = context.measureText(text).width;
      } else width = text.length * MAP.labelFontPx * 0.55;
      widths.set(key, width);
    }
    return width;
  };

  const syncButtons = () => {
    zoomIn.disabled = metresPerPx <= ZOOM_LEVELS[0];
    zoomOut.disabled = metresPerPx >= (ZOOM_LEVELS.at(-1) ?? 1);
    northUp.setAttribute('aria-pressed', String(!boatUp));
    boatUpButton.setAttribute('aria-pressed', String(boatUp));
    const bar = scaleBar(metresPerPx);
    scaleLine.style.width = `${Math.round(bar.px * zoom)}px`;
    setText(
      scaleText,
      bar.metres < 1000
        ? t('map.scale', { metres: bar.metres })
        : t('map.scaleKm', { km: bar.metres / 1000 }),
    );
  };
  // The buttons go to the next level, about the middle of the map, also from a scale in between.
  const zoomTo = (next: number | undefined) => {
    if (next === undefined) return;
    metresPerPx = next;
    syncButtons();
    drawNow();
  };
  zoomIn.addEventListener('click', () =>
    zoomTo(ZOOM_LEVELS.filter((level) => level < metresPerPx * 0.99).at(-1)),
  );
  zoomOut.addEventListener('click', () =>
    zoomTo(ZOOM_LEVELS.find((level) => level > metresPerPx * 1.01)),
  );
  northUp.addEventListener('click', () => {
    boatUp = false;
    syncButtons();
    drawNow();
  });
  boatUpButton.addEventListener('click', () => {
    boatUp = true;
    syncButtons();
    drawNow();
  });
  windBox.addEventListener('click', () =>
    store.dispatch({ type: 'select', partId: requirePartId('env_wind') }),
  );

  // Picking a goal (M130, PHASE_GOAL_SPEC 6.5): the hint says what to tap, or why a tap did not do.
  let hintTimer: number | undefined;
  /** `hold`: the text stays while picking; `fade`: the map's own hint; `off`: gone until it opens again. */
  const setHint = (key: StringKey, mode: 'hold' | 'fade' | 'off') => {
    window.clearTimeout(hintTimer);
    hintTimer = undefined;
    setText(hint, t(key));
    hint.dataset.hint = mode;
  };
  /** Close to the boat: what can be tapped in the diagram; on the chart: how to look round. */
  const openingHint = (): StringKey =>
    metresPerPx <= MAP.diagramToMetresPerPx ? 'map.hint' : 'map.hintChart';
  const planner = createPlanner();
  const setPicking = (on: boolean) => {
    if (on === picking) return;
    if (!on) planner.cancel();
    picking = on;
    pick.setAttribute('aria-pressed', String(on));
    canvas.toggleAttribute('data-picking', on);
    if (on) {
      calm.close();
      setHint('map.goal.hint', 'hold');
    } else setHint('map.hint', 'off');
  };
  pick.addEventListener('click', () => setPicking(!picking));
  const syncPick = (state: AppState) => {
    pick.hidden = !goalAllowed(state);
    if (pick.hidden) setPicking(false);
  };
  /** Looks for the way there, with the text that says so, then makes it the goal. */
  const sailTo = (target: { id: string } | { eastM: number; northM: number }) => {
    setHint('goal.status.planning', 'hold');
    planner.plan(() => {
      store.dispatch({ type: 'setGoal', target });
      setPicking(false);
      setHint('map.hint', 'off');
      drawNow();
    });
  };
  /** Where the map looked before `calm.look`: the calm water card gives it back when it closes. */
  let lookedAt: { offset: [number, number]; metresPerPx: number; boatUp: boolean } | null = null;
  const calm = createCalmLayer(host, store, {
    viewport: () => viewport(store.getState()),
    onCanvas: (point) => onCanvas(point),
    look: (eastM, northM, scaleM) => {
      const { boat: at } = store.getState();
      lookedAt ??= { offset, metresPerPx, boatUp };
      boatUp = false;
      metresPerPx = zoomedScale(scaleM, 1);
      setOffset([eastM - at.eastM, northM - at.northM]);
      syncButtons();
    },
    lookBack: () => {
      if (!lookedAt) return;
      ({ metresPerPx, boatUp } = lookedAt);
      setOffset(lookedAt.offset);
      lookedAt = null;
      syncButtons();
    },
    sailTo: (target) => sailTo(target),
    redraw: () => drawNow(),
  });
  tools.prepend(calm.button);
  calm.button.addEventListener('click', () => {
    setPicking(false);
    setSpot(null);
    setHint('map.hint', 'off');
  });
  const pickAt = (state: AppState, x: number, y: number) => {
    const point = screenToMap(x, y, viewport(state));
    const [eastM, northM] = point.map((metres) => Math.round(metres * 10) / 10) as [number, number];
    const problem = goalProblem(state, eastM, northM);
    if (problem === null) {
      sailTo({ eastM, northM });
      return;
    }
    planner.cancel();
    setHint(problem === 'land' ? 'map.goal.land' : 'map.goal.near', 'hold');
    hintTimer = window.setTimeout(() => {
      if (picking) setHint('map.goal.hint', 'hold');
    }, MAP.goalProblemMs);
  };

  // Sliding the map with one finger or the mouse (M130). A slide is not a tap.
  const setOffset = (next: [number, number]) => {
    offset = next;
    recentre.hidden = next[0] === 0 && next[1] === 0;
  };
  recentre.addEventListener('click', () => {
    setOffset([0, 0]);
    drawNow();
  });
  let slide: { id: number; x: number; y: number; moving: boolean } | null = null;
  let slid = false;
  /** The fingers (or the mouse) on the map, drawn px. */
  const pointers = new Map<number, ScreenPoint>();
  const onCanvas = (event: { clientX: number; clientY: number }): ScreenPoint => {
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / zoom, y: (event.clientY - rect.top) / zoom };
  };
  /** Zooms by `factor` and keeps the place under (x, y) where it is. */
  const zoomAt = (factor: number, x: number, y: number) => {
    const { boat: at } = store.getState();
    const view = viewport(store.getState());
    const next = zoomedScale(metresPerPx, factor);
    // On the boat herself, or as good as: she stays in the middle and the map goes on following her.
    const onBoat =
      offset[0] === 0 &&
      offset[1] === 0 &&
      Math.hypot(x - view.boatXPx, y - view.boatYPx) < MAP.hitPx;
    if (!onBoat) {
      const [eastM, northM] = zoomAbout(view, x, y, next);
      setOffset([eastM - at.eastM, northM - at.northM]);
    }
    metresPerPx = next;
  };
  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    const { x, y } = onCanvas(event);
    zoomAt(wheelFactor(event), x, y);
    syncButtons();
    drawNow();
  };
  // Also over the map's own buttons: *Back to the boat* can appear right under the pointer.
  const underWheel: HTMLElement[] = [canvas, recentre, tools, windBox, orient, zoomIn, zoomOut];
  for (const node of underWheel) {
    node.addEventListener('wheel', onWheel, { passive: false });
  }
  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.isPrimary) pointers.clear();
    pointers.set(event.pointerId, onCanvas(event));
    canvas.setPointerCapture(event.pointerId);
    if (pointers.size > 1) {
      // Two fingers zoom and slide at once; they are not a tap.
      slide = null;
      slid = true;
      return;
    }
    slid = false;
    slide = { id: event.pointerId, ...onCanvas(event), moving: false };
  });
  canvas.addEventListener('pointermove', (event) => {
    if (pointers.size === 2 && pointers.has(event.pointerId)) {
      const pair = () => {
        const [a, b] = [...pointers.values()] as [ScreenPoint, ScreenPoint];
        return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.hypot(a.x - b.x, a.y - b.y) };
      };
      const before = pair();
      pointers.set(event.pointerId, onCanvas(event));
      const now = pair();
      slideBy(before, now);
      zoomAt(Math.max(1, before.apart) / Math.max(1, now.apart), now.x, now.y);
      syncButtons();
      drawNow();
      return;
    }
    if (slide === null || event.pointerId !== slide.id) return;
    const { x, y } = slide;
    const now = onCanvas(event);
    if (!slide.moving && Math.hypot(now.x - x, now.y - y) < MAP.slideFromPx) return;
    slid = true;
    slide = { id: slide.id, ...now, moving: true };
    slideBy({ x, y }, now);
  });
  const slideBy = (from: ScreenPoint, to: ScreenPoint) => {
    const view = viewport(store.getState());
    const a = screenToMap(from.x, from.y, view);
    const b = screenToMap(to.x, to.y, view);
    setOffset([offset[0] + a[0] - b[0], offset[1] + a[1] - b[1]]);
  };
  const endSlide = (event: PointerEvent) => {
    pointers.delete(event.pointerId);
    if (slide?.id === event.pointerId) slide = null;
  };
  canvas.addEventListener('pointerup', endSlide);
  canvas.addEventListener('pointercancel', endSlide);

  // The spot (tap on the water): how deep it is there, how far, and a button to sail there.
  const spotTitle = el('strong', { class: 'map-spot-title', 'data-testid': 'map-spot-title' });
  const spotWhere = el('span', { class: 'map-spot-where', 'data-testid': 'map-spot-where' });
  const spotGo = el(
    'button',
    { type: 'button', class: 'map-spot-go', 'data-testid': 'map-spot-go' },
    [t('map.spot.go')],
  );
  const spotClose = el(
    'button',
    {
      type: 'button',
      class: 'map-spot-close',
      'aria-label': t('map.closeShort'),
      'data-testid': 'map-spot-close',
    },
    ['×'],
  );
  const spotBox = el('div', { class: 'map-spot', 'data-testid': 'map-spot' }, [
    spotTitle,
    spotWhere,
    spotGo,
    spotClose,
  ]);
  spotBox.hidden = true;
  host.append(spotBox);
  let spot: MapSpot | null = null;
  /** The bubble's size, measured again only when what it says changes. */
  let spotSize = { key: '', w: 0, h: 0 };
  const setSpot = (next: MapSpot | null) => {
    spot = next;
    spotBox.hidden = next === null;
    if (next) refreshSpot(store.getState());
  };
  spotClose.addEventListener('click', () => {
    setSpot(null);
    drawNow();
  });
  spotGo.addEventListener('click', () => {
    if (!spot) return;
    const { goalId, eastM, northM } = spot;
    setSpot(null);
    sailTo(goalId === null ? { eastM, northM } : { id: goalId });
  });
  /** The bubble's words and place; it goes with the map, and is away while its spot is off the canvas. */
  const refreshSpot = (state: AppState) => {
    if (!spot) return;
    const { eastM, northM, goalId } = spot;
    const words = spotWords(state, spot);
    setText(spotTitle, words.title);
    setText(spotWhere, words.where);
    spotGo.hidden =
      !goalAllowed(state) || (goalId === null && goalProblem(state, eastM, northM) !== null);
    const view = viewport(state);
    const at = mapToScreen(eastM, northM, view);
    const off = at.x < 0 || at.y < 0 || at.x > view.widthPx || at.y > view.heightPx;
    spotBox.toggleAttribute('data-off', off);
    if (off) return;
    const key = `${words.title}|${words.where}|${spotGo.hidden}|${view.widthPx}`;
    if (key !== spotSize.key) {
      spotSize = { key, w: spotBox.offsetWidth / zoom, h: spotBox.offsetHeight / zoom };
    }
    const half = spotSize.w / 2 + 8;
    const above = at.y - MAP.spotGapPx - spotSize.h;
    // Above the spot, or below it where the cards at the top would cover the bubble.
    const top = above > MAP.labelTopPx / 2 ? above : at.y + MAP.spotGapPx;
    const left = Math.max(half, Math.min(view.widthPx - half, at.x));
    spotBox.style.transform = `translate(${Math.round(left * zoom)}px, ${Math.round(top * zoom)}px) translateX(-50%)`;
  };

  canvas.addEventListener('click', (event) => {
    if (slid) return;
    const { x, y } = onCanvas(event);
    const state = store.getState();
    if (picking) {
      pickAt(state, x, y);
      return;
    }
    if (calm.tap(x, y)) return;
    const partId = pickMap(state, viewport(state), textWidth, x, y);
    // Nothing to learn about there: say what the place is. A second tap elsewhere moves the spot.
    setSpot(partId === null ? spotAt(state, viewport(state), x, y) : null);
    store.dispatch({ type: 'select', partId });
    drawNow();
  });

  // Canvas size follows the view (device pixel ratio capped at 2).
  let dpr = 1;
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, MAP.maxDpr);
    const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    zoom = layout.viewport().scale;
    syncButtons();
    drawNow();
  };
  new ResizeObserver(resize).observe(canvas);

  const shown = () => store.getState().camera.preset === 'map';
  const sync = () => {
    host.toggleAttribute('data-map', shown());
    if (shown()) drawNow();
    else {
      setPicking(false);
      setSpot(null);
      calm.close();
    }
  };
  // The view the map was opened from (any path: mini-map, camera chip, a link loaded by `load`).
  let before: CameraPreset | undefined;
  store.subscribe((state, previous) => {
    if (state.appMode !== previous.appMode || state.exercise !== previous.exercise) syncPick(state);
    if (state.camera.preset === previous.camera.preset) return;
    if (state.camera.preset === 'map') {
      before = previous.camera.preset;
      setOffset([0, 0]);
      setHint(openingHint(), 'fade');
    }
    sync();
  });
  syncButtons();
  setHint(openingHint(), 'fade');

  let lastDrawMs = -Infinity;
  const drawNow = () => {
    if (!shown() || !context || canvas.clientWidth === 0) return;
    const state = store.getState();
    context.setTransform(dpr * zoom, 0, 0, dpr * zoom, 0, 0);
    drawMap(context, state, viewport(state), textWidth, state.rig.timeS, calm);
    if (spot) {
      const at = mapToScreen(spot.eastM, spot.northM, viewport(state));
      drawSpot(context, at, spot.goalId === null ? MAP.spotRadiusPx : MAP.pinRadiusPx + 3);
      refreshSpot(state);
    }
    refreshWindBox(state, viewport(state));
  };

  let shownWind = '';
  let shownRotation = '';
  const refreshWindBox = (state: AppState, view: MapViewport) => {
    const kn = Math.round(state.rig.wind.twsKn);
    const from = bearing3(state.wind.dirDeg);
    const text = t('map.trueWind', { speed: kn, compass: from });
    if (text !== shownWind) {
      shownWind = text;
      setText(windText, text);
    }
    const rotation = `${Math.round(-view.upDeg)}|${Math.round(compassDeg(state.wind.dirDeg) + 180 - view.upDeg)}`;
    if (rotation !== shownRotation) {
      shownRotation = rotation;
      northMark.setAttribute('transform', `rotate(${Math.round(-view.upDeg)})`);
      windArrow.setAttribute(
        'transform',
        `rotate(${Math.round(compassDeg(state.wind.dirDeg) + 180 - view.upDeg)})`,
      );
    }
    enlargedNote.hidden = !boatScale(view.metresPerPx).enlarged;
  };

  // Debug only (`?debug=1`): lets the screenshot script read what the canvas shows.
  if (store.getState().settings.debug) {
    Object.assign(window, {
      __sailMap: {
        trackPoints: () => store.getState().track.length,
        /** The names of the steps of the last map frame, in order (M59). */
        drawOrder: () => [...lastDrawOrder],
        /** How many of the chart's tiles the last map frame still had to paint. */
        tilesMissing: () => lastTilesMissing,
        /** The map's scale, metres per CSS px. */
        metresPerPx: () => metresPerPx,
        /** The middle of the blue arrow on the canvas, CSS px. */
        apparentMid: () => {
          const state = store.getState();
          const layout = mapLayout(state, viewport(state), textWidth);
          return {
            x: (layout.apparentHead.x + layout.apparentTail.x) / 2,
            y: (layout.apparentHead.y + layout.apparentTail.y) / 2,
          };
        },
        /** Where the boat is on the canvas, CSS px. */
        centre: () => {
          const state = store.getState();
          const view = viewport(state);
          return { x: view.boatXPx, y: view.boatYPx };
        },
        currentPointOfSail: () => pointOfSail(store.getState().rig.wind.twaDeg).id,
        /** Where a map point (metres east, north of the start) is on the canvas, CSS px (M42). */
        toScreen: (eastM: number, northM: number) => {
          const state = store.getState();
          return mapToScreen(eastM, northM, viewport(state));
        },
        /** How long one redraw takes now, ms (M130). */
        drawMs: () => {
          const start = performance.now();
          drawNow();
          return performance.now() - start;
        },
      },
    });
  }
  syncPick(store.getState());
  sync();
  return {
    shown,
    pickGoal: () => {
      if (shown() && !pick.hidden) setPicking(true);
    },
    before: () => before,
    update(nowMs) {
      if (shown()) calm.work();
      if (!shown() || nowMs - lastDrawMs < 1000 / MAP.maxFps) return;
      lastDrawMs = nowMs;
      drawNow();
    },
  };
}

function rgba(colour: readonly number[], alpha: number): string {
  return `rgb(${colour[0]} ${colour[1]} ${colour[2]} / ${alpha})`;
}

/** The most a gust band darkens the map, and a lull band lightens it (0 … 1). */
const GUST_BAND = { gustAlpha: 0.6, lullAlpha: 0.45, edgeAlpha: 0.9, edgeWidthPx: 1.5 } as const;

/**
 * Gusty wind only (owner, PR 151): the patches of stronger and weaker wind on the water, upwind of
 * the boat, as bands across the wind that move towards her. The same profile as the dark patches
 * on the 3D water, so a gust is seen coming on the map too.
 */
function drawGustBands(ctx: CanvasRenderingContext2D, state: AppState, view: MapViewport): void {
  const profile = gustProfile(state.controls, state.windMode, state.rig.timeS);
  if (!profile) return;
  const wd = state.controls.ctl_wind_dir;
  const along = { east: Math.sin(wd * DEG), north: Math.cos(wd * DEG) };
  const across = { east: along.north, north: -along.east };
  const reach = Math.hypot(view.widthPx, view.heightPx) * view.metresPerPx;
  const point = (u: number, v: number): ScreenPoint =>
    mapToScreen(
      state.boat.eastM + along.east * u + across.east * v,
      state.boat.northM + along.north * u + across.north * v,
      view,
    );
  const steps = profile.values.length - 1;
  ctx.save();
  for (let i = 0; i < steps; i += 1) {
    const from = profile.fromM + i * profile.stepM;
    const to = from + profile.stepM;
    const g = gustAt(profile, (from + to) / 2);
    if (Math.abs(g) < 0.05) continue;
    const corners = [point(from, -reach), point(to, -reach), point(to, reach), point(from, reach)];
    ctx.fillStyle =
      g > 0
        ? rgba(COLOURS.gust, GUST_BAND.gustAlpha * g)
        : rgba(COLOURS.lull, GUST_BAND.lullAlpha * -g);
    ctx.beginPath();
    corners.forEach((c, k) => (k === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y)));
    ctx.closePath();
    ctx.fill();
  }
  // The front edge of each gust, the side that reaches the boat first (the smaller upwind
  // distance): where the profile rises through 0.5 as the upwind distance grows.
  ctx.lineWidth = GUST_BAND.edgeWidthPx;
  ctx.strokeStyle = rgba(COLOURS.gust, GUST_BAND.edgeAlpha);
  for (let i = 0; i < steps; i += 1) {
    const a = profile.values[i] ?? 0;
    const b = profile.values[i + 1] ?? 0;
    if (a <= 0.5 && b > 0.5) {
      const u = profile.fromM + (i + (0.5 - a) / Math.max(1e-6, b - a)) * profile.stepM;
      const p = point(u, -reach);
      const q = point(u, reach);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Draws the whole map for a state. */
function drawMap(
  ctx: CanvasRenderingContext2D,
  state: AppState,
  view: MapViewport,
  width: TextWidth,
  timeS: number,
  calm: CalmLayer,
): void {
  const { widthPx: w, heightPx: h } = view;
  ctx.clearRect(0, 0, w, h);
  // Debug only: the names of the steps in order, for the last frame (M59).
  const steps: string[] | null = state.settings.debug ? [] : null;
  const step = (name: string, draw: () => void): void => {
    steps?.push(name);
    draw();
  };
  step('chart', () => {
    lastTilesMissing = drawChart(ctx, view);
  });
  if (calm.open()) step('calmWater', () => calm.drawWater(ctx, view));
  // In the real area the coast shows the way she makes, except very close.
  if (!area.real || view.metresPerPx <= MAP.realGridToMetresPerPx) {
    step('grid', () => drawGrid(ctx, view));
  }
  step('gusts', () => drawGustBands(ctx, state, view));
  step('windField', () => drawWindField(ctx, state, view, timeS));
  step('baySymbols', () => drawBaySymbols(ctx, view, false));
  if (area.real) step('mapEdge', () => drawMapEdge(ctx, view, false));
  if (area.real) step('rocks', () => drawRocks(ctx, view));
  if (area.real) step('seamarks', () => drawSeamarks(ctx, view, false));
  step('harbour', () => drawHarbour(ctx, state, view));
  const layout = mapLayout(state, view, width);
  step('names', () => drawWords(ctx, state, view, layout, width, calm.boxes(view)));
  step('exerciseTarget', () => drawExerciseTarget(ctx, state, view));
  step('goal', () => drawGoal(ctx, state, view, false));
  step('track', () => drawTrack(ctx, state.track, state, view));
  step('anchor', () => drawAnchor(ctx, state, view));
  step('noGo', () => drawNoGo(ctx, state, layout));
  step('labels', () => drawLabels(ctx, layout, state.selection));
  step('buoys', () => drawBuoys(ctx, state, view));
  step('boat', () => drawBoat(ctx, state, view, layout));
  step('apparent', () => drawApparent(ctx, state, layout));
  // The anchor sign goes last so no label or arrow hides it (M59).
  step('anchorMark', () => drawAnchorMark(ctx, state, view, false));
  if (calm.open()) step('calmLabels', () => calm.drawLabels(ctx, view));
  if (steps !== null) lastDrawOrder = steps;
}

/** A place on the map the learner tapped: open water or land, or one of the area's goals. */
interface MapSpot {
  goalId: string | null;
  eastM: number;
  northM: number;
}

/** The area's goals that are drawn as pins: not the one she sails to, and none where goals are off. */
function goalPins(state: AppState): GoalTarget[] {
  if (!goalAllowed(state)) return [];
  return goalsHere(state).filter((goal) => goal.id !== state.goal?.target.id);
}

/** The spot at a canvas position: a goal's pin within a fingertip, else the map point; null outside the real map. */
export function spotAt(state: AppState, view: MapViewport, x: number, y: number): MapSpot | null {
  for (const goal of goalPins(state)) {
    const at = mapToScreen(goal.eastM, goal.northM, view);
    if (Math.hypot(x - at.x, y - at.y) <= MAP.hitPx) {
      return { goalId: goal.id, eastM: goal.eastM, northM: goal.northM };
    }
  }
  const [eastM, northM] = screenToMap(x, y, view).map((m) => Math.round(m * 10) / 10) as [
    number,
    number,
  ];
  const box = area.real?.sailBox;
  if (box && (eastM < box.west || eastM > box.east || northM < box.south || northM > box.north)) {
    return null;
  }
  return { goalId: null, eastM, northM };
}

/** What the bubble at a spot says: the goal's name or the depth, then how far and which way. */
export function spotWords(state: AppState, spot: MapSpot): { title: string; where: string } {
  const { boat: here } = state;
  const depth = depthAt(spot.eastM, spot.northM);
  const metres = depthText(depth);
  const water =
    depth <= 0
      ? t('map.spot.land')
      : depth < boat.dimensions.draft
        ? t('map.spot.shallow', { metres })
        : t('map.spot.depth', { metres });
  const where = t('map.spot.where', {
    distance: goalDistance(Math.hypot(spot.eastM - here.eastM, spot.northM - here.northM)),
    compass: bearing3(bearing([here.eastM, here.northM], [spot.eastM, spot.northM])),
  });
  if (spot.goalId === null) return { title: water, where };
  return { title: goalName({ id: spot.goalId }), where: `${water} · ${where}` };
}

/** The ring that marks the tapped spot, or goes round the tapped pin. */
function drawSpot(ctx: CanvasRenderingContext2D, at: ScreenPoint, radiusPx: number): void {
  ctx.setLineDash([]);
  for (const [width, colour] of [
    [5, COLOURS.halo],
    [2.5, COLOURS.select],
  ] as const) {
    ctx.beginPath();
    ctx.arc(at.x, at.y, radiusPx, 0, Math.PI * 2);
    ctx.lineWidth = width;
    ctx.strokeStyle = colour;
    ctx.stroke();
  }
}

/** A place one can sail to: a white disc with an anchor, a mooring buoy or a flag in it. */
function drawPin(ctx: CanvasRenderingContext2D, at: ScreenPoint, kind: GoalTarget['kind']): void {
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(at.x, at.y, MAP.pinRadiusPx, 0, Math.PI * 2);
  ctx.fillStyle = COLOURS.pin;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = COLOURS.pinEdge;
  ctx.stroke();
  if (kind === 'anchor') {
    drawAnchorSign(ctx, at.x, at.y, 6);
  } else if (kind === 'buoy') {
    ctx.beginPath();
    ctx.arc(at.x, at.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = COLOURS.mooringBuoy;
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(at.x - 3, at.y + 6);
    ctx.lineTo(at.x - 3, at.y - 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(at.x - 3, at.y - 6);
    ctx.lineTo(at.x + 5, at.y - 3);
    ctx.lineTo(at.x - 3, at.y);
    ctx.closePath();
    ctx.fillStyle = COLOURS.pinEdge;
    ctx.fill();
  }
}

/**
 * Everything written on the chart, the more important first; a word that would lie on another is
 * left out: the points of sail keep their room, then the goals, the places, the depths.
 */
function drawWords(
  ctx: CanvasRenderingContext2D,
  state: AppState,
  view: MapViewport,
  layout: MapLayout,
  width: TextWidth,
  reserved: readonly NameBox[],
): void {
  const taken: NameBox[] = layout.labels.map((label) => ({
    x: label.x,
    y: label.y,
    w: width(label.text, label.bold),
    h: MAP.labelHeightPx,
  }));
  taken.push(...reserved);
  const boatPx = Math.max(MAP.minBoatPx, boat.dimensions.loa * layout.pxPerM);
  taken.push({ ...layout.centre, w: boatPx, h: boatPx });
  const free = (box: NameBox): boolean =>
    !taken.some(
      (o) =>
        Math.abs(o.x - box.x) < (o.w + box.w) / 2 + 4 && Math.abs(o.y - box.y) < (o.h + box.h) / 2,
    );
  const onCanvas = (p: ScreenPoint) =>
    p.x > -60 && p.y > -20 && p.x < view.widthPx + 60 && p.y < view.heightPx + 20;
  // With the calm water card open its bays take the pins' place.
  for (const goal of reserved.length > 0 ? [] : goalPins(state)) {
    const at = mapToScreen(goal.eastM, goal.northM, view);
    if (!onCanvas(at)) continue;
    drawPin(ctx, at, goal.kind);
    taken.push({ ...at, w: 2 * MAP.pinRadiusPx, h: 2 * MAP.pinRadiusPx });
    const text = goalName(goal);
    const box = { x: at.x, y: at.y + 19, w: width(text, true), h: MAP.labelHeightPx };
    if (!free(box)) continue;
    taken.push(box);
    haloText(ctx, text, box.x, box.y, { bold: true });
  }
  drawNames(ctx, view, (box) => {
    if (!free(box)) return false;
    taken.push(box);
    return true;
  });
  ctx.font = '500 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLOURS.depthNumber;
  for (const number of depthNumbers(view)) {
    const at = mapToScreen(number.eastM, number.northM, view);
    if (!onCanvas(at) || !free({ ...at, w: 18, h: 12 })) continue;
    ctx.fillText(number.text, at.x, at.y);
  }
}

/** The chart tiles the last map frame had no time to paint (debug probe). */
let lastTilesMissing = 0;

/** The step names of the last `drawMap` call, filled only with `?debug=1` (M59). */
let lastDrawOrder: readonly string[] = [];

/** The marina's shapes on the canvas (CSS px), or null when it is further away than the canvas is wide. */
function marinaScreen(
  state: AppState,
  view: MapViewport,
): {
  quays: ScreenPoint[][];
  yachts: ScreenPoint[][];
  breakwater: ScreenPoint[][];
  land: ScreenPoint[];
  buildings: ScreenPoint[][];
  lights: { x: number; y: number; colour: string }[];
  geometry: ReturnType<typeof marinaGeometry>;
} | null {
  if (!area.marina) return null;
  const { layout, traffic } = state.harbour;
  const geometry = marinaGeometry(layout, traffic);
  const reachM = Math.hypot(view.widthPx, view.heightPx) * view.metresPerPx;
  if (distanceToRect(marinaBounds(geometry), view.centreEastM, view.centreNorthM) > reachM) {
    return null;
  }
  const rect = (r: Rect): ScreenPoint[] =>
    (
      [
        [r.west, r.south],
        [r.east, r.south],
        [r.east, r.north],
        [r.west, r.north],
      ] as const
    ).map(([east, north]) => mapToScreen(east, north, view));
  return {
    geometry,
    quays: [geometry.quay, geometry.wall, geometry.pontoon].map(rect),
    breakwater: [
      geometry.breakwater.south,
      geometry.breakwater.west,
      geometry.breakwater.north,
    ].map(rect),
    land: rect(geometry.land),
    buildings: geometry.buildings.map((b) =>
      rect({
        west: b.eastM - b.widthM / 2,
        east: b.eastM + b.widthM / 2,
        south: b.northM - b.depthM / 2,
        north: b.northM + b.depthM / 2,
      }),
    ),
    lights: [
      { at: geometry.lights.red, colour: COLOURS.lightRed },
      { at: geometry.lights.green, colour: COLOURS.lightGreen },
    ].map(({ at, colour }) => ({ ...mapToScreen(at[0], at[1], view), colour })),
    yachts: geometry.yachts.map((yacht) =>
      yacht.outline.map(([east, north]) => mapToScreen(east, north, view)),
    ),
  };
}

function containsPoint(outline: readonly ScreenPoint[], x: number, y: number): boolean {
  return insidePolygon(
    outline.map((point): [number, number] => [point.x, point.y]),
    x,
    y,
  );
}

function tracePath(ctx: CanvasRenderingContext2D, points: readonly ScreenPoint[]): void {
  ctx.beginPath();
  points.forEach((point, i) =>
    i === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y),
  );
  ctx.closePath();
}

/** The real area's piers and moored yachts on the screen, or null where there are none near. */
function realHarbourScreen(state: AppState, view: MapViewport) {
  const harbour = realHarbour(state.harbour.traffic);
  if (!harbour) return null;
  const reachM = (Math.hypot(view.widthPx, view.heightPx) / 2) * view.metresPerPx;
  const near = (outline: readonly [number, number][]) => {
    const [east, north] = outline[0] as [number, number];
    return (
      Math.hypot(east - view.centreEastM, north - view.centreNorthM) <= reachM + REAL_PIER_REACH_M
    );
  };
  const screen = (outline: readonly [number, number][]) =>
    outline.map(([east, north]) => mapToScreen(east, north, view));
  const parts = harbour.parts.filter((p) => near(p.polygon));
  return {
    harbour,
    piers: parts.filter((p) => p.kind !== 'breakwater').map((p) => screen(p.polygon)),
    breakwater: parts.filter((p) => p.kind === 'breakwater').map((p) => screen(p.polygon)),
    yachts: harbour.yachts.filter((y) => near(y.outline)).map((y) => screen(y.outline)),
  };
}

/** The longest pier piece: a piece whose first corner is further off the screen than this is not on it. */
const REAL_PIER_REACH_M = 480;

/** The real marina: the piers, the moored yachts and our berth outlined in yellow. */
function drawRealHarbour(
  ctx: CanvasRenderingContext2D,
  state: AppState,
  view: MapViewport,
  mini: boolean,
): void {
  const screen = realHarbourScreen(state, view);
  if (!screen) return;
  ctx.lineJoin = 'round';
  ctx.setLineDash([]);
  ctx.lineWidth = mini ? 0.5 : 1;
  const fill = (outlines: ScreenPoint[][], colour: string, edge: string) => {
    ctx.fillStyle = colour;
    ctx.strokeStyle = edge;
    for (const outline of outlines) {
      tracePath(ctx, outline);
      ctx.fill();
      ctx.stroke();
    }
  };
  fill(screen.breakwater, COLOURS.breakwater, COLOURS.breakwater);
  fill(screen.piers, COLOURS.quay, COLOURS.quayEdge);
  fill(screen.yachts, COLOURS.yacht, COLOURS.yachtEdge);
  if (state.harbour.place !== 'aci') return;
  const { west, east } = screen.harbour.ourRings;
  const h = (screen.harbour.ourBerth.headingDeg * Math.PI) / 180;
  const [oe, on] = [Math.sin(h) * OUR_BERTH_LENGTH_M, Math.cos(h) * OUR_BERTH_LENGTH_M];
  tracePath(
    ctx,
    (
      [west, east, [east[0] + oe, east[1] + on], [west[0] + oe, west[1] + on]] as [number, number][]
    ).map(([e, n]) => mapToScreen(e, n, view)),
  );
  ctx.strokeStyle = COLOURS.ourBerth;
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** How far the yellow outline of our berth reaches out from the pier. */
const OUR_BERTH_LENGTH_M = 17;

/** The dashed magenta outline of the exercise step's target (PHASE10_SPEC 16.5). */
export function drawExerciseTarget(
  ctx: CanvasRenderingContext2D,
  state: AppState,
  view: MapViewport,
): void {
  const target = shownTarget(state);
  if (target === null) return;
  ctx.save();
  ctx.strokeStyle = '#d63cff';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  if (target.shape === 'circle') {
    const c = mapToScreen(target.eastM, target.northM, view);
    ctx.arc(c.x, c.y, target.radiusM / view.metresPerPx, 0, Math.PI * 2);
  } else {
    const { west, east, south, north } = target.rect;
    const corners = [
      mapToScreen(west, south, view),
      mapToScreen(east, south, view),
      mapToScreen(east, north, view),
      mapToScreen(west, north, view),
    ];
    corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
  }
  ctx.stroke();
  ctx.restore();
}

/** The part of a → b inside a box `margin` wider than the canvas, as shares of it; null when none is. */
function insideCanvas(
  a: ScreenPoint,
  b: ScreenPoint,
  view: MapViewport,
  margin: number,
): [number, number] | null {
  let from = 0;
  let to = 1;
  for (const [start, delta, size] of [
    [a.x, b.x - a.x, view.widthPx],
    [a.y, b.y - a.y, view.heightPx],
  ] as const) {
    if (delta === 0) {
      if (start < -margin || start > size + margin) return null;
      continue;
    }
    const p = (-margin - start) / delta;
    const q = (size + margin - start) / delta;
    from = Math.max(from, Math.min(p, q));
    to = Math.min(to, Math.max(p, q));
  }
  return from < to ? [from, to] : null;
}

/**
 * The goal (M130, PHASE_GOAL_SPEC 6.5): the way still to sail as round dots that stand still on
 * the map (only the part on the canvas is drawn), and the goal as a filled circle with its name.
 * On the mini-map a goal outside it is a triangle on the rim, in its direction.
 */
function drawGoal(
  ctx: CanvasRenderingContext2D,
  state: AppState,
  view: MapViewport,
  mini: boolean,
): void {
  const { goal } = state;
  if (goal === null) return;
  ctx.save();
  if (wayShown(state)) {
    const [width, gap] = mini ? [3, 5] : [4, 7];
    ctx.lineCap = 'round';
    ctx.setLineDash([0, gap]);
    const points = wayAhead(state);
    const legs = goal.legs.slice(goal.leg);
    for (const [lineWidth, colour] of [
      [width + 2, COLOURS.goalEdge],
      [width, COLOURS.goal],
    ] as const) {
      ctx.lineWidth = lineWidth;
      ctx.strokeStyle = colour;
      legs.forEach((leg, i) => {
        const [fromE, fromN] = points[i] ?? leg.from;
        const start = mapToScreen(leg.from[0], leg.from[1], view);
        const a = mapToScreen(fromE, fromN, view);
        const b = mapToScreen(leg.to[0], leg.to[1], view);
        const part = insideCanvas(a, b, view, 10);
        if (part === null) return;
        const at = (k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
        const p = at(part[0]);
        const q = at(part[1]);
        ctx.lineDashOffset = Math.hypot(p.x - start.x, p.y - start.y) % gap;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      });
    }
    ctx.setLineDash([]);
  }
  const g = mapToScreen(goal.target.eastM, goal.target.northM, view);
  ctx.fillStyle = goal.done ? COLOURS.goalDone : COLOURS.goal;
  ctx.strokeStyle = COLOURS.goalEdge;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const half = view.widthPx / 2;
  const reach = Math.max(Math.abs(g.x - half), Math.abs(g.y - half));
  if (mini && reach > half) {
    const { lengthPx, insidePx } = MINI_MAP.goalRim;
    const k = (half - insidePx) / reach;
    const tip = { x: half + (g.x - half) * k, y: half + (g.y - half) * k };
    const long = Math.hypot(g.x - half, g.y - half);
    const dir = { x: (g.x - half) / long, y: (g.y - half) / long };
    const base = { x: tip.x - dir.x * lengthPx, y: tip.y - dir.y * lengthPx };
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(base.x - dir.y * lengthPx * 0.5, base.y + dir.x * lengthPx * 0.5);
    ctx.lineTo(base.x + dir.y * lengthPx * 0.5, base.y - dir.x * lengthPx * 0.5);
    ctx.closePath();
  } else {
    ctx.arc(g.x, g.y, mini ? MINI_MAP.goalRadiusPx : MAP.goalRadiusPx, 0, Math.PI * 2);
  }
  ctx.stroke();
  ctx.fill();
  if (!mini) haloText(ctx, goalName(goal.target), g.x, g.y + MAP.goalNameBelowPx, { bold: true });
  ctx.restore();
}

/**
 * The marina (M42, PHASE7_SPEC 8.6): quay, wall and pontoon, the lines between the berths (not on
 * the mini-map), the moored yachts and our berth outlined in yellow. Drawn only when it is near.
 */
export function drawHarbour(
  ctx: CanvasRenderingContext2D,
  state: AppState,
  view: MapViewport,
  mini = false,
): void {
  drawRealHarbour(ctx, state, view, mini);
  const marina = marinaScreen(state, view);
  if (!marina) return;
  const { geometry } = marina;
  ctx.lineJoin = 'round';
  ctx.setLineDash([]);
  // M73: the land and the buildings' roofs, then the breakwater, under the quay.
  ctx.fillStyle = COLOURS.harbourLand;
  tracePath(ctx, marina.land);
  ctx.fill();
  ctx.fillStyle = COLOURS.roof;
  for (const outline of marina.buildings) {
    tracePath(ctx, outline);
    ctx.fill();
  }
  ctx.fillStyle = COLOURS.breakwater;
  for (const outline of marina.breakwater) {
    tracePath(ctx, outline);
    ctx.fill();
  }
  ctx.fillStyle = COLOURS.quay;
  ctx.strokeStyle = COLOURS.quayEdge;
  ctx.lineWidth = 1;
  for (const outline of marina.quays) {
    tracePath(ctx, outline);
    ctx.fill();
    ctx.stroke();
  }
  if (!mini) {
    // The lines between the berths, from the stern end out to the berth zone.
    const zone = marinaOf(area).berthZoneM;
    ctx.strokeStyle = COLOURS.berthLine;
    ctx.beginPath();
    for (const berth of geometry.berths) {
      const outward = berth.row === 'north' ? -zone : zone;
      for (const edge of [
        berth.centreEastM - berth.widthM / 2,
        berth.centreEastM + berth.widthM / 2,
      ]) {
        const a = mapToScreen(edge, berth.sternNorthM, view);
        const b = mapToScreen(edge, berth.sternNorthM + outward, view);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
    }
    ctx.stroke();
  }
  ctx.fillStyle = COLOURS.yacht;
  ctx.strokeStyle = COLOURS.yachtEdge;
  for (const outline of marina.yachts) {
    tracePath(ctx, outline);
    ctx.fill();
    ctx.stroke();
  }
  // Our berth, outlined in yellow.
  const ours = geometry.ourBerth;
  const north = marinaOf(area).quayFaceNorthM;
  const corners = [
    [ours.centreEastM - ours.widthM / 2, north],
    [ours.centreEastM + ours.widthM / 2, north],
    [ours.centreEastM + ours.widthM / 2, ours.sternNorthM - marinaOf(area).berthZoneM],
    [ours.centreEastM - ours.widthM / 2, ours.sternNorthM - marinaOf(area).berthZoneM],
  ].map(([east, northM]) => mapToScreen(east as number, northM as number, view));
  tracePath(ctx, corners);
  ctx.strokeStyle = COLOURS.ourBerth;
  ctx.lineWidth = 2;
  ctx.stroke();
  // The two entrance lights, last.
  for (const light of marina.lights) {
    ctx.fillStyle = light.colour;
    ctx.beginPath();
    ctx.arc(light.x, light.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The rocks, shore rings and mooring buoys of the bay on the canvas (CSS px), with the registry id each stands for. */
function bayPoints(
  view: MapViewport,
): { x: number; y: number; id: string; kind: 'rock' | 'ring' | 'buoy' }[] {
  const bay = area.bay;
  if (!bay) return [];
  return [
    ...bay.rocks.map((rock) => ({
      ...mapToScreen(rock.eastM, rock.northM, view),
      id: 'env_rock',
      kind: 'rock' as const,
    })),
    ...bay.rings.map(([east, north]) => ({
      ...mapToScreen(east, north, view),
      id: 'env_shore_ring',
      kind: 'ring' as const,
    })),
    ...bay.buoys.map(([east, north]) => ({
      ...mapToScreen(east, north, view),
      id: 'env_mooring_buoy',
      kind: 'buoy' as const,
    })),
  ];
}

/** M129: the real map's edge (the sail box) as a dashed line; thinner and finer on the mini-map. */
function drawMapEdge(ctx: CanvasRenderingContext2D, view: MapViewport, mini: boolean): void {
  const box = area.real?.sailBox;
  if (!box) return;
  // All four corners: the full map can be turned (Boat up), so the box is not always upright.
  const corners = [
    mapToScreen(box.west, box.north, view),
    mapToScreen(box.east, box.north, view),
    mapToScreen(box.east, box.south, view),
    mapToScreen(box.west, box.south, view),
  ];
  ctx.save();
  ctx.strokeStyle = COLOURS.mapEdge;
  ctx.lineWidth = mini ? 1 : 2;
  ctx.setLineDash(mini ? [4, 3] : [8, 6]);
  ctx.beginPath();
  corners.forEach((p, n) => (n === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

/** The rocks (a black cross with four dots), shore rings (black dots) and mooring buoys (orange dots). */
function drawBaySymbols(ctx: CanvasRenderingContext2D, view: MapViewport, mini: boolean): void {
  const margin = 12;
  ctx.setLineDash([]);
  for (const p of bayPoints(view)) {
    if (
      p.x < -margin ||
      p.y < -margin ||
      p.x > view.widthPx + margin ||
      p.y > view.heightPx + margin
    ) {
      continue;
    }
    if (p.kind === 'ring') {
      if (mini) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = COLOURS.chartSymbol;
      ctx.fill();
    } else if (p.kind === 'buoy') {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = COLOURS.mooringBuoy;
      ctx.fill();
    } else {
      drawRockSymbol(ctx, p.x, p.y);
    }
  }
}

/** The chart symbol for a dangerous underwater rock: a cross with four dots. */
function drawRockSymbol(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.strokeStyle = COLOURS.chartSymbol;
  ctx.fillStyle = COLOURS.chartSymbol;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - 4, y);
  ctx.lineTo(x + 4, y);
  ctx.moveTo(x, y - 4);
  ctx.lineTo(x, y + 4);
  ctx.stroke();
  for (const [dx, dy] of [
    [-4, -4],
    [4, -4],
    [-4, 4],
    [4, 4],
  ] as const) {
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, 1, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The real area's charted rocks inside the view (M127; not on the mini-map, not on a wide map). */
function drawRocks(ctx: CanvasRenderingContext2D, view: MapViewport): void {
  const real = area.real;
  if (!real || view.metresPerPx > MAP.rocksToMetresPerPx) return;
  const margin = 12;
  ctx.setLineDash([]);
  for (const [e, n] of real.rocks) {
    const p = mapToScreen(e, n, view);
    if (
      p.x < -margin ||
      p.y < -margin ||
      p.x > view.widthPx + margin ||
      p.y > view.heightPx + margin
    ) {
      continue;
    }
    drawRockSymbol(ctx, p.x, p.y);
  }
}

/** The real area's sea marks on the canvas (CSS px), nearest the canvas only (M128). */
function seamarkPoints(view: MapViewport): (ScreenPoint & { kind: SeamarkKind; lit: boolean })[] {
  const real = area.real;
  if (!real) return [];
  const margin = 12;
  const out: (ScreenPoint & { kind: SeamarkKind; lit: boolean })[] = [];
  for (const mark of real.seamarks) {
    const p = mapToScreen(mark.eastM, mark.northM, view);
    if (
      p.x < -margin ||
      p.y < -margin ||
      p.x > view.widthPx + margin ||
      p.y > view.heightPx + margin
    ) {
      continue;
    }
    out.push({ x: p.x, y: p.y, kind: mark.kind, lit: mark.light !== undefined });
  }
  return out;
}

/**
 * The sea marks' chart symbols (PHASE_REAL_AREA_SPEC 9.4), halved on the mini-map: port a red
 * square, starboard a green triangle, a cardinal a yellow diamond black on the mark's side, danger
 * a black circle with a red ring, special a yellow X, safe water a red and white circle, a light
 * a magenta star; a buoy or beacon with a light gets a magenta dot on its upper right.
 */
function drawSeamarks(ctx: CanvasRenderingContext2D, view: MapViewport, mini: boolean): void {
  const k = mini ? 0.5 : view.metresPerPx > MAP.rocksToMetresPerPx ? MAP.wideSeamarks : 1;
  const outline = '#1b1b1b';
  const magenta = '#d0209a';
  ctx.setLineDash([]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = outline;
  for (const { x, y, kind, lit } of seamarkPoints(view)) {
    ctx.beginPath();
    switch (kind) {
      case 'port': {
        const s = 6 * k;
        ctx.rect(x - s / 2, y - s / 2, s, s);
        ctx.fillStyle = '#d0202a';
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'starboard': {
        const s = 7 * k;
        ctx.moveTo(x, y - s / 2);
        ctx.lineTo(x + s / 2, y + s / 2);
        ctx.lineTo(x - s / 2, y + s / 2);
        ctx.closePath();
        ctx.fillStyle = '#1f9a3a';
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'north':
      case 'south':
      case 'east':
      case 'west': {
        const r = 4 * k;
        const diamond = () => {
          ctx.beginPath();
          ctx.moveTo(x, y - r);
          ctx.lineTo(x + r, y);
          ctx.lineTo(x, y + r);
          ctx.lineTo(x - r, y);
          ctx.closePath();
        };
        diamond();
        ctx.fillStyle = '#f2c400';
        ctx.fill();
        // The half on the mark's side is black.
        ctx.save();
        ctx.beginPath();
        if (kind === 'north') ctx.rect(x - r, y - r, 2 * r, r);
        else if (kind === 'south') ctx.rect(x - r, y, 2 * r, r);
        else if (kind === 'east') ctx.rect(x, y - r, r, 2 * r);
        else ctx.rect(x - r, y - r, r, 2 * r);
        ctx.clip();
        diamond();
        ctx.fillStyle = '#1b1b1b';
        ctx.fill();
        ctx.restore();
        diamond();
        ctx.stroke();
        break;
      }
      case 'danger': {
        const r = 3 * k;
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = '#1b1b1b';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, r + 1.5 * k, 0, Math.PI * 2);
        ctx.strokeStyle = '#d0202a';
        ctx.lineWidth = 1.5 * k;
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.strokeStyle = outline;
        break;
      }
      case 'special': {
        const s = 3.5 * k;
        ctx.moveTo(x - s, y - s);
        ctx.lineTo(x + s, y + s);
        ctx.moveTo(x + s, y - s);
        ctx.lineTo(x - s, y + s);
        ctx.lineWidth = 4 * k;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - s, y - s);
        ctx.lineTo(x + s, y + s);
        ctx.moveTo(x + s, y - s);
        ctx.lineTo(x - s, y + s);
        ctx.strokeStyle = '#f2c400';
        ctx.lineWidth = 2 * k;
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.strokeStyle = outline;
        break;
      }
      case 'safe': {
        const r = 3 * k;
        ctx.arc(x, y, r, Math.PI / 2, (Math.PI * 3) / 2);
        ctx.fillStyle = '#d0202a';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, r, -Math.PI / 2, Math.PI / 2);
        ctx.fillStyle = '#f2f2f2';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'light': {
        const outer = 4 * k;
        const inner = outer * 0.45;
        for (let i = 0; i < 10; i += 1) {
          const a = (i * Math.PI) / 5 - Math.PI / 2;
          const r = i % 2 === 0 ? outer : inner;
          if (i === 0) ctx.moveTo(x + r * Math.cos(a), y + r * Math.sin(a));
          else ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
        }
        ctx.closePath();
        ctx.fillStyle = magenta;
        ctx.fill();
        ctx.stroke();
        break;
      }
    }
    if (lit && kind !== 'light') {
      ctx.beginPath();
      ctx.arc(x + 4.5 * k, y - 4.5 * k, k, 0, Math.PI * 2);
      ctx.fillStyle = magenta;
      ctx.fill();
    }
  }
}

/** Where each practice buoy is on the canvas (CSS px), with its letter. */
/** Where the anchor lies on the canvas while it is on the bottom (M46), else null. */
function anchorPoint(state: AppState, view: MapViewport): ScreenPoint | null {
  const { anchor } = state;
  if (anchor.phase !== 'bottom' && anchor.phase !== 'set') return null;
  return mapToScreen(anchor.eastM, anchor.northM, view);
}

/**
 * The anchor on the chart (M46, PHASE7_SPEC 12.6): a line from the bow to the anchor, a dashed
 * circle round it where the boat can swing (the chain's reach along the bottom plus a boat
 * length). The anchor sign on top is `drawAnchorMark`, drawn last.
 */
function drawAnchor(
  ctx: CanvasRenderingContext2D,
  state: AppState,
  view: MapViewport,
  mini = false,
): void {
  const point = anchorPoint(state, view);
  if (point === null) return;
  const { anchor } = state;
  const roller = rollerPoint();
  const [rollerEast, rollerNorth] = pointToMap(state.boat, roller.x, roller.z);
  const bow = mapToScreen(rollerEast, rollerNorth, view);
  const effective = depthAt(anchor.eastM, anchor.northM) + roller.y;
  const swingM =
    Math.sqrt(Math.max(0, anchor.chainOutM ** 2 - effective ** 2)) + boat.dimensions.loa;
  ctx.save();
  ctx.strokeStyle = COLOURS.anchorCircle;
  ctx.lineWidth = mini ? 1 : 1.5;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(bow.x, bow.y);
  ctx.lineTo(point.x, point.y);
  ctx.stroke();
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.arc(point.x, point.y, swingM / view.metresPerPx, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** The anchor sign, drawn after everything else so nothing covers it (M59). */
function drawAnchorMark(
  ctx: CanvasRenderingContext2D,
  state: AppState,
  view: MapViewport,
  mini: boolean,
): void {
  const point = anchorPoint(state, view);
  if (point === null) return;
  drawAnchorSign(ctx, point.x, point.y, mini ? 6 : 10);
}

/**
 * An anchor sign drawn as lines (a font may not have the anchor character): a ring on top, the
 * shank, the stock across it and the two arms curving up at the bottom. `r` is half its height.
 */
function drawAnchorSign(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([]);
  const draw = (width: number, colour: string) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(x, y - r * 0.8, r * 0.22, 0, Math.PI * 2);
    ctx.moveTo(x, y - r * 0.58);
    ctx.lineTo(x, y + r * 0.9);
    ctx.moveTo(x - r * 0.45, y - r * 0.3);
    ctx.lineTo(x + r * 0.45, y - r * 0.3);
    ctx.moveTo(x - r * 0.85, y + r * 0.2);
    ctx.quadraticCurveTo(x - r * 0.7, y + r * 0.95, x, y + r * 0.9);
    ctx.quadraticCurveTo(x + r * 0.7, y + r * 0.95, x + r * 0.85, y + r * 0.2);
    ctx.stroke();
  };
  draw(4.5, COLOURS.halo);
  draw(2, COLOURS.anchor);
  ctx.restore();
}

function buoyPoints(state: AppState, view: MapViewport): { id: string; x: number; y: number }[] {
  return buoyOffsets(state.boat).map((offset) => ({
    id: offset.id,
    ...mapToScreen(state.boat.eastM + offset.dEastM, state.boat.northM + offset.dNorthM, view),
  }));
}

/** The four practice buoys (M16): a yellow dot with its letter, on top of the labels. */
function drawBuoys(
  ctx: CanvasRenderingContext2D,
  state: AppState,
  view: MapViewport,
  options: { letters?: boolean } = {},
): void {
  const letters = options.letters ?? true;
  const radius = Math.max(5, 0.6 / view.metresPerPx);
  const margin = radius + 2;
  for (const buoy of buoyPoints(state, view)) {
    if (
      buoy.x < -margin ||
      buoy.y < -margin ||
      buoy.x > view.widthPx + margin ||
      buoy.y > view.heightPx + margin
    ) {
      continue;
    }
    ctx.beginPath();
    ctx.arc(buoy.x, buoy.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = COLOURS.buoy;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = COLOURS.buoyOutline;
    ctx.stroke();
    if (letters) {
      haloText(ctx, buoyLetter(buoy.id), buoy.x + radius + 8, buoy.y, { bold: true, size: 12 });
    }
  }
}

/** The buoy's letter in the current language: the area file keeps N/E/S/W as ids (PHASE4_SPEC 9.3). */
function buoyLetter(id: string): string {
  const key = { N: 'north', E: 'east', S: 'south', W: 'west' }[id];
  return key ? t(`wind.dial.${key}` as StringKey) : id;
}

function drawGrid(ctx: CanvasRenderingContext2D, view: MapViewport): void {
  // Lines of the grid in map space, long enough to cover the canvas in any orientation.
  const reach = (Math.hypot(view.widthPx, view.heightPx) / 2) * view.metresPerPx;
  // Each level skips the lines of the next coarser one, which draws them stronger.
  const line = (spacingM: number, coarserM: number | null, colour: string) => {
    if (spacingM / view.metresPerPx < MAP.gridMinPx) return;
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const first = (centre: number) => Math.floor((centre - reach) / spacingM) * spacingM;
    const skip = (value: number) => coarserM !== null && value % coarserM === 0;
    for (let e = first(view.centreEastM); e <= view.centreEastM + reach; e += spacingM) {
      if (skip(e)) continue;
      const a = mapToScreen(e, view.centreNorthM - reach, view);
      const b = mapToScreen(e, view.centreNorthM + reach, view);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    for (let n = first(view.centreNorthM); n <= view.centreNorthM + reach; n += spacingM) {
      if (skip(n)) continue;
      const a = mapToScreen(view.centreEastM - reach, n, view);
      const b = mapToScreen(view.centreEastM + reach, n, view);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
  };
  line(MAP.gridFineM, MAP.gridMinorM, COLOURS.gridFine);
  line(MAP.gridMinorM, MAP.gridMajorM, COLOURS.gridMinor);
  line(MAP.gridMajorM, null, COLOURS.gridMajor);
}

/** A small arrow on screen at (x, y) pointing along `dir`. */
function arrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: ScreenPoint,
  length: number,
  head: number,
): void {
  const tipX = x + dir.x * length;
  const tipY = y + dir.y * length;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX - dir.x * head - dir.y * head * 0.5, tipY - dir.y * head + dir.x * head * 0.5);
  ctx.lineTo(tipX - dir.x * head + dir.y * head * 0.5, tipY - dir.y * head - dir.x * head * 0.5);
  ctx.closePath();
  ctx.fill();
}

/** A 3 × 3 field of faint arrows that drift downwind, faster in stronger wind. */
function drawWindField(
  ctx: CanvasRenderingContext2D,
  state: AppState,
  view: MapViewport,
  timeS: number,
): void {
  const towards = bearingToScreen(compassDeg(state.wind.dirDeg) + 180, view);
  const travel = MAP.windFieldTravelPx;
  const speed = MAP.windFieldDriftPxPerKnS * state.rig.wind.twsKn;
  ctx.lineWidth = 1.5;
  for (let column = 0; column < MAP.windFieldColumns; column += 1) {
    for (let row = 0; row < MAP.windFieldRows; row += 1) {
      const baseX = (view.widthPx * (column + 0.5)) / MAP.windFieldColumns;
      const baseY = (view.heightPx * (row + 0.5)) / MAP.windFieldRows;
      // Each arrow starts at its own phase so the field does not pulse together.
      const phase = ((((timeS * speed) / travel + (column * 3 + row) / 9) % 1) + 1) % 1;
      const alpha = Math.sin(phase * Math.PI) * 0.35;
      ctx.strokeStyle = rgba(COLOURS.windField, alpha);
      ctx.fillStyle = rgba(COLOURS.windField, alpha);
      const shift = (phase - 0.5) * travel;
      arrow(
        ctx,
        baseX + towards.x * (shift - MAP.windFieldArrowPx / 2),
        baseY + towards.y * (shift - MAP.windFieldArrowPx / 2),
        towards,
        MAP.windFieldArrowPx,
        6,
      );
    }
  }
}

/** The track as a grey polyline that fades with age; the newest piece joins the boat. */
function drawTrack(
  ctx: CanvasRenderingContext2D,
  track: readonly TrackPoint[],
  state: AppState,
  view: MapViewport,
): void {
  const points = [...track.map((p) => ({ eastM: p.eastM, northM: p.northM })), state.boat];
  if (points.length < 2) return;
  const chunks = Math.min(MAP.trackChunks, points.length - 1);
  const perChunk = Math.ceil((points.length - 1) / chunks);
  ctx.lineWidth = MAP.trackWidthPx;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let chunk = 0; chunk < chunks; chunk += 1) {
    const from = chunk * perChunk;
    const to = Math.min(points.length - 1, from + perChunk);
    ctx.strokeStyle = rgba(COLOURS.track, 0.25 + (0.65 * (chunk + 1)) / chunks);
    ctx.beginPath();
    for (let i = from; i <= to; i += 1) {
      const p = points[i];
      if (!p) continue;
      const s = mapToScreen(p.eastM, p.northM, view);
      if (i === from) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    }
    ctx.stroke();
  }
}

function haloText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  options: { bold?: boolean; colour?: string; size?: number } = {},
): void {
  ctx.font = `${options.bold ? 700 : 500} ${options.size ?? MAP.labelFontPx}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = COLOURS.halo;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = options.colour ?? COLOURS.text;
  ctx.fillText(text, x, y);
}

function drawNoGo(ctx: CanvasRenderingContext2D, state: AppState, layout: MapLayout): void {
  const half = boat.physics.display.noGoHalfAngleDeg;
  // Screen bearing θ (clockwise from up) is canvas angle θ − 90°.
  const from = (layout.windFromScreenDeg - half - 90) * DEG;
  const to = (layout.windFromScreenDeg + half - 90) * DEG;
  const selected = state.selection === 'term_no_go_zone';
  ctx.beginPath();
  ctx.moveTo(layout.centre.x, layout.centre.y);
  ctx.arc(layout.centre.x, layout.centre.y, layout.wedgeRadiusPx, from, to);
  ctx.closePath();
  ctx.fillStyle = COLOURS.noGoFill;
  ctx.fill();
  ctx.lineWidth = selected ? 3 : 1.5;
  ctx.strokeStyle = selected ? COLOURS.select : COLOURS.noGoLine;
  ctx.stroke();
  if (!layout.diagram) return;
  const label = layout.noGoLabel;
  haloText(ctx, label.text, label.x, label.y, { bold: label.bold, colour: COLOURS.noGoText });
}

function drawLabels(
  ctx: CanvasRenderingContext2D,
  layout: MapLayout,
  selection: string | null,
): void {
  for (const label of layout.labels) {
    haloText(ctx, label.text, label.x, label.y, {
      bold: label.bold,
      colour: label.termId === selection ? '#b85c00' : COLOURS.text,
    });
  }
}

function drawBoat(
  ctx: CanvasRenderingContext2D,
  state: AppState,
  view: MapViewport,
  layout: MapLayout,
  options: { headingLine?: boolean; selection?: boolean } = {},
): void {
  const headingLine = options.headingLine ?? true;
  const useSelection = options.selection ?? true;
  const { centre, forward, starboard, pxPerM } = layout;
  // Boat frame (x forward, z starboard, metres) to the canvas.
  const at = (x: number, z: number): ScreenPoint => ({
    x: centre.x + (forward.x * x + starboard.x * z) * pxPerM,
    y: centre.y + (forward.y * x + starboard.y * z) * pxPerM,
  });
  // Dashed heading line, 200 m ahead of the bow.
  if (headingLine) {
    const bow = at(boat.hull.stemX, 0);
    const length = Math.max(MAP.headingLinePx, MAP.headingLineM / view.metresPerPx);
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = COLOURS.heading;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(bow.x, bow.y);
    ctx.lineTo(bow.x + forward.x * length, bow.y + forward.y * length);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Hull outline from the deck plan, both sides.
  const edge = boat.hull.deckEdgeHalfBeam.points;
  ctx.beginPath();
  edge.forEach(([x = 0, half = 0], i) => {
    const p = at(x, half);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  for (let i = edge.length - 1; i >= 0; i -= 1) {
    const [x = 0, half = 0] = edge[i] ?? [];
    const p = at(x, -half);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  if (layout.enlarged) {
    // On a wide map she is a small sign among others: a white rim sets her off.
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = COLOURS.halo;
    ctx.stroke();
  }
  ctx.fillStyle = COLOURS.hullFill;
  ctx.fill();
  const selected = useSelection && state.selection === 'part_hull';
  ctx.lineWidth = selected ? 3 : 1.5;
  ctx.strokeStyle = selected ? COLOURS.select : COLOURS.hullLine;
  ctx.stroke();

  // The boom from the gooseneck at the drawn swing, and (with a jib) the jib's chord from the tack.
  const [gx = 0] = boat.rig.boom.gooseneck;
  const theta = state.rig.theta.value * DEG;
  const psi = state.rig.psi.value * DEG;
  const reach = boat.rig.boom.length * Math.cos(psi);
  const boomEnd = at(gx - reach * Math.cos(theta), reach * Math.sin(theta));
  const boomStart = at(gx, 0);
  const sails: (readonly [ScreenPoint, ScreenPoint])[] = [[boomStart, boomEnd]];
  // A boat with no jib (the dinghy) draws only the boom.
  if (hasFeature('jib')) {
    const [tackX = 0, , tackZ = 0] = boat.sails.jib.tack;
    const [clewX = 0, , clewZ = 0] = jibClew(
      state.rig.jibPhi.value,
      state.rig.jibSolution.unfurled,
    );
    sails.push([at(tackX, tackZ), at(clewX, clewZ)]);
  }
  for (const [a, b] of sails) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = COLOURS.sailLine;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = COLOURS.sail;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

function drawApparent(ctx: CanvasRenderingContext2D, state: AppState, layout: MapLayout): void {
  const { apparentHead: head, apparentTail: tail } = layout;
  const length = Math.hypot(head.x - tail.x, head.y - tail.y);
  // From the tail (where the wind comes from) to the head, at the boat.
  const dir =
    length === 0
      ? { x: 0, y: 1 }
      : { x: (head.x - tail.x) / length, y: (head.y - tail.y) / length };
  const selected = state.selection === 'term_apparent_wind';
  ctx.strokeStyle = selected ? COLOURS.select : COLOURS.apparent;
  ctx.fillStyle = selected ? COLOURS.select : COLOURS.apparent;
  ctx.lineWidth = 3;
  ctx.lineCap = 'butt';
  arrow(ctx, tail.x, tail.y, dir, Math.max(0, length - 8), 10);
  if (!layout.diagram) return;
  const label = layout.apparentLabel;
  haloText(ctx, label.text, label.x, label.y, { bold: true, colour: COLOURS.apparent });
}

/** Mini-map sizes and drawing (PHASE5_SPEC 9.3). */
export const MINI_MAP = {
  metresPerPx: 5,
  /** The wheel zooms it between these scales. */
  zoom: { closest: 1, widest: 40 },
  /** The button's outer size, border included (CSS px). */
  sizePx: { stacked: 96, side: 160 },
  borderPx: 2,
  maxFps: 10,
  maxDpr: 2,
  /** The true-wind arrow: centre, length and head size (CSS px). */
  windArrow: { x: 14, y: 14, lengthPx: 18, headPx: 6, lineWidth: 2 },
  /** The "N" at the top right: centre offset from the top-right corner, font size. */
  north: { fromRightPx: 10, fromTopPx: 10, fontPx: 11 },
  /** The goal (M130): its circle, and the triangle on the rim when it lies outside. */
  goalRadiusPx: 4,
  goalRim: { lengthPx: 10, insidePx: 4 },
  /** The points of sail as a ring round the boat (PHASE_FEEDBACK_SPEC 9.3); all tunable, CSS px. */
  pointRose: {
    /** Ring radius as a share of the canvas size. */
    radiusShare: 0.34,
    /** Degrees left out at each end of an arc, so the bands read as separate pieces. */
    gapDeg: 2,
    lineWidth: 2,
    currentLineWidth: 4,
    band: 'rgba(20, 50, 90, 0.35)',
    bandCurrent: '#14325a',
    noGo: 'rgba(214, 40, 40, 0.45)',
    noGoCurrent: '#d62828',
    /** The heading arrow: a filled triangle on the ring, pointing outwards. */
    arrowLengthPx: 8,
    arrowBasePx: 7,
    /** The name at the bottom centre: font size, distance of its middle from the bottom edge. */
    nameFontPx: { stacked: 10, side: 12 },
    nameFromBottomPx: 7,
  },
} as const;

/** The mini-map's viewport: north up, the boat in the middle of a square canvas `sizePx` wide. */
export function miniMapViewport(
  state: AppState,
  sizePx: number,
  metresPerPx: number = MINI_MAP.metresPerPx,
): MapViewport {
  return {
    centreEastM: state.boat.eastM,
    centreNorthM: state.boat.northM,
    upDeg: 0,
    metresPerPx,
    widthPx: sizePx,
    heightPx: sizePx,
    centreXPx: sizePx / 2,
    centreYPx: sizePx / 2,
    boatXPx: sizePx / 2,
    boatYPx: sizePx / 2,
  };
}

/**
 * The points of sail as a ring of arcs round the boat, an arrow on the ring along the heading
 * and the current point's name at the bottom.
 */
function drawPointRose(ctx: CanvasRenderingContext2D, state: AppState, sizePx: number): void {
  const rose = MINI_MAP.pointRose;
  const view = miniMapViewport(state, sizePx);
  const twa = state.rig.wind.twaDeg;
  const arcs = pointOfSailArcs(compassDeg(state.wind.dirDeg), twa);
  const radius = rose.radiusShare * sizePx;
  const cx = sizePx / 2;
  const cy = sizePx / 2;
  ctx.save();
  ctx.setLineDash([]);
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  let currentColour: string = rose.bandCurrent;
  let currentId = pointOfSail(twa).id;
  for (const arc of arcs) {
    const noGo = arc.id === 'no_go';
    const colour = arc.current
      ? noGo
        ? rose.noGoCurrent
        : rose.bandCurrent
      : noGo
        ? rose.noGo
        : rose.band;
    if (arc.current) {
      currentColour = colour;
      currentId = arc.id;
    }
    const length =
      ((((arc.toBearingDeg - arc.fromBearingDeg) % 360) + 360) % 360) - 2 * rose.gapDeg;
    if (length <= 0) continue;
    // Bearing b is canvas angle b − 90 (canvas y points down, so clockwise is positive).
    const start = (arc.fromBearingDeg + rose.gapDeg - 90) * DEG;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, start, start + length * DEG);
    ctx.lineWidth = arc.current ? rose.currentLineWidth : rose.lineWidth;
    ctx.strokeStyle = colour;
    ctx.stroke();
  }
  // The arrow: its base centred on the ring at the heading, its tip further out.
  const dir = bearingToScreen(state.boat.headingDeg, view);
  const baseX = cx + dir.x * radius;
  const baseY = cy + dir.y * radius;
  const tipX = baseX + dir.x * rose.arrowLengthPx;
  const tipY = baseY + dir.y * rose.arrowLengthPx;
  const half = rose.arrowBasePx / 2;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(baseX - dir.y * half, baseY + dir.x * half);
  ctx.lineTo(baseX + dir.y * half, baseY - dir.x * half);
  ctx.closePath();
  ctx.lineWidth = 2;
  ctx.strokeStyle = COLOURS.halo;
  ctx.stroke();
  ctx.fillStyle = currentColour;
  ctx.fill();
  // The name, shrunk to fit when a translation is long.
  const name = t(`pos.short.${currentId}` as StringKey);
  let size: number = sizePx < 120 ? rose.nameFontPx.stacked : rose.nameFontPx.side;
  ctx.font = `700 ${size}px system-ui, sans-serif`;
  const wide = ctx.measureText(name).width;
  if (wide > sizePx - 8) size = Math.max(8, (size * (sizePx - 8)) / wide);
  haloText(ctx, name, sizePx / 2, sizePx - rose.nameFromBottomPx, { bold: true, size });
  ctx.restore();
}

/**
 * Draws the mini-map: the chart, grid, track, buoys (no letters), the points-of-sail ring, the boat
 * (no heading line, no selection colour), the true-wind arrow and an "N". No labels, no no-go
 * zone, no apparent wind.
 */
export function drawMiniMap(
  ctx: CanvasRenderingContext2D,
  state: AppState,
  sizePx: number,
  width: TextWidth,
  metresPerPx: number = MINI_MAP.metresPerPx,
): void {
  const view = miniMapViewport(state, sizePx, metresPerPx);
  ctx.clearRect(0, 0, sizePx, sizePx);
  drawChart(ctx, view);
  if (!area.real) drawGrid(ctx, view);
  drawGustBands(ctx, state, view);
  drawBaySymbols(ctx, view, true);
  drawMapEdge(ctx, view, true);
  drawSeamarks(ctx, view, true);
  drawHarbour(ctx, state, view, true);
  drawExerciseTarget(ctx, state, view);
  drawGoal(ctx, state, view, true);
  drawTrack(ctx, state.track, state, view);
  drawAnchor(ctx, state, view, true);
  drawBuoys(ctx, state, view, { letters: false });
  drawPointRose(ctx, state, sizePx);
  drawBoat(ctx, state, view, mapLayout(state, view, width), {
    headingLine: false,
    selection: false,
  });
  // The true wind, as an arrow towards where it blows (north up, so no rotation of the map).
  const { windArrow, north } = MINI_MAP;
  const dir = bearingToScreen(compassDeg(state.wind.dirDeg) + 180, view);
  const half = windArrow.lengthPx / 2;
  ctx.strokeStyle = COLOURS.text;
  ctx.fillStyle = COLOURS.text;
  ctx.lineWidth = windArrow.lineWidth;
  ctx.lineCap = 'butt';
  ctx.setLineDash([]);
  arrow(
    ctx,
    windArrow.x - dir.x * half,
    windArrow.y - dir.y * half,
    dir,
    windArrow.lengthPx,
    windArrow.headPx,
  );
  haloText(ctx, t('wind.dial.north'), sizePx - north.fromRightPx, north.fromTopPx, {
    bold: true,
    size: north.fontPx,
  });
  drawAnchorMark(ctx, state, view, true);
}
