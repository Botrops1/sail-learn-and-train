import { DEG } from '../model/angles';
import { boatToMap, mapToBoat } from '../model/mapFrame';

/**
 * Where things are on the bird's-eye map and the mini-map (PHASE2_SPEC 7.4): map metres to canvas
 * pixels and back, and what a zoom about a point does to the middle of the map. Pure.
 */

/** The map as drawn: which map point is in the middle, what points up, and the canvas size. */
export interface MapViewport {
  /** Map position (metres) at the centre of the canvas: the boat, or away from her once the map was slid. */
  centreEastM: number;
  centreNorthM: number;
  /** The compass bearing that points up the screen: 0 = north up, the heading = boat up. */
  upDeg: number;
  metresPerPx: number;
  widthPx: number;
  heightPx: number;
  /** Where that point is on the canvas (CSS px): a little below the middle, see MAP.centreDownPx. */
  centreXPx: number;
  centreYPx: number;
  /** Where the boat is on the canvas (CSS px): the same point unless the map was slid (M130). */
  boatXPx: number;
  boatYPx: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

/** The unit vector on screen (x right, y down) of a compass bearing. */
export function bearingToScreen(bearingDeg: number, view: MapViewport): ScreenPoint {
  const a = (bearingDeg - view.upDeg) * DEG;
  return { x: Math.sin(a), y: -Math.cos(a) };
}

/**
 * Where a map position (metres east and north of the start) is on the canvas. North up: east is
 * right, north is up. Boat up: the heading points up, so a point 100 m ahead of the boat is
 * straight above the centre.
 */
export function mapToScreen(eastM: number, northM: number, view: MapViewport): ScreenPoint {
  // Forward = towards `upDeg`, right = 90° clockwise from it (same maths as the boat frame).
  const [forward, right] = mapToBoat(
    eastM - view.centreEastM,
    northM - view.centreNorthM,
    view.upDeg,
  );
  return {
    x: view.centreXPx + right / view.metresPerPx,
    y: view.centreYPx - forward / view.metresPerPx,
  };
}

/** The map position (metres east, north) at a place on the canvas: the inverse of `mapToScreen`. */
export function screenToMap(x: number, y: number, view: MapViewport): [number, number] {
  const [east, north] = boatToMap(
    (view.centreYPx - y) * view.metresPerPx,
    (x - view.centreXPx) * view.metresPerPx,
    view.upDeg,
  );
  return [view.centreEastM + east, view.centreNorthM + north];
}

/** The closest and the widest the map goes, metres per CSS pixel. */
export const ZOOM_RANGE = { closest: 0.1, widest: 64 } as const;

/** The scale after a zoom by `factor` (above 1 = further out), kept inside the range. */
export function zoomedScale(metresPerPx: number, factor: number): number {
  return Math.max(ZOOM_RANGE.closest, Math.min(ZOOM_RANGE.widest, metresPerPx * factor));
}

/**
 * The map position that has to be in the middle so that the place under (x, y) stays there when
 * the scale becomes `metresPerPx` (the wheel, or two fingers).
 */
export function zoomAbout(
  view: MapViewport,
  x: number,
  y: number,
  metresPerPx: number,
): [number, number] {
  const [eastM, northM] = screenToMap(x, y, view);
  const k = metresPerPx / view.metresPerPx;
  return [eastM + (view.centreEastM - eastM) * k, northM + (view.centreNorthM - northM) * k];
}

/** How much one wheel event zooms: a mouse's notch, a trackpad's small steps, or its pinch (`ctrlKey`). */
export function wheelFactor(event: {
  deltaY: number;
  deltaMode: number;
  ctrlKey: boolean;
}): number {
  // A line (Firefox) is about 16 px, a page about a window; one event never zooms more than ×1.5.
  const px = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1);
  const power = px * (event.ctrlKey ? 0.01 : 0.002);
  return Math.exp(Math.max(-0.4, Math.min(0.4, power)));
}
