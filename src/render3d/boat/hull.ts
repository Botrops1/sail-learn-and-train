import type * as THREE from 'three';
import type { Detail } from '../../model/settings';
import { boat, hasFeature } from '../../model/boat';
import {
  coachroofBaseY,
  coachroofHalfOutline,
  roofAftLip,
  DECK_EPS,
  DECK_OVERLAP,
  deckStations,
  nonSlipAftX,
  sideDeckInnerHalfWidth,
  toerailSection,
} from '../../model/deckVolumes';
import { halfBeamAt, sectionPoint, sheerAt } from '../../model/hullShape';
import { ropeBinBox } from '../../model/ropeBin';
import type { Vec3 } from '../../model/vec3';
import { spritGeometry } from './livery';
import type { BoatMaterials } from './materials';
import { boxAt, partMesh, pushQuad, roundedBoxAt, triangles } from './parts';

/** Points per half-section from the keel line to the deck edge. */
const SECTION_SAMPLES = 16;
/** Longest gap between hull stations, metres (smoothness of the loft). */
const MAX_STATION_GAP = 0.25;
const EPS = DECK_EPS;
const OVERLAP = DECK_OVERLAP;
/** Thickness of thin panels (companionway door and hatch), metres. */
const PANEL = 0.04;

/**
 * Hull, deck, coachroof, cockpit, companionway, stern platform and bow fitting
 * (PHASE1_SPEC 6.1), lofted from the plan outline, sheer and keel line in hanse508.json.
 */
export function buildHull(materials: BoatMaterials, detail: Detail = 'high'): THREE.Object3D[] {
  const stations = hullStations();
  // M113: a boat without a cabin (the dinghy) has the shell and its two end caps here; its deck and
  // open cockpit are drawn by `dinghy.ts`.
  if (!hasFeature('cabin')) {
    return [
      partMesh('part_hull', [hullShell(stations), endCap(boat.hull.stemX, +1)], materials.hull),
      partMesh('part_stern', [endCap(boat.hull.transomX, -1)], materials.hull),
    ];
  }
  const furniture = cockpitFurniture(materials, detail);
  return [
    partMesh('part_hull', [hullShell(stations), endCap(boat.hull.stemX, +1)], materials.hull),
    partMesh(
      'part_stern',
      [
        endCap(boat.hull.transomX, -1, {
          soleY: boat.deck.cockpit.soleY,
          wellHalfWidth: boat.deck.cockpit.wellHalfWidth,
        }),
      ],
      materials.hull,
    ),
    partMesh('part_deck', [deck(stations, 'foredeck')], materials.deck),
    partMesh('part_deck', [deck(stations, 'sideDecks')], materials.teak),
    partMesh('part_deck', [toerail(stations)], materials.gelcoat),
    ...coachroof(materials),
    coachroofWindows(materials),
    ...cockpit(materials, detail, furniture.moulded),
    ...furniture.meshes,
    companionway(materials),
    bowFitting(materials),
  ];
}

/** Station x positions from transom to stem: data points plus the cockpit and waterline ends. */
export function hullStations(): number[] {
  const { hull, deck } = boat;
  const keys = [
    ...hull.deckEdgeHalfBeam.points.map((point) => point[0] ?? 0),
    hull.stemX,
    hull.transomX,
    hull.waterline.fwdX,
    hull.waterline.aftX,
    hull.canoeBody.deepestX,
    deck.cockpit.frontX,
    deck.cockpit.aftX,
  ];
  const sorted = [...new Set(keys.map((x) => Math.round(x * 1000) / 1000))]
    .filter((x) => x >= hull.transomX && x <= hull.stemX)
    .sort((a, b) => a - b);
  const stations: number[] = [];
  sorted.forEach((x, i) => {
    const previous = sorted[i - 1];
    if (previous !== undefined) {
      const steps = Math.ceil((x - previous) / MAX_STATION_GAP);
      for (let k = 1; k < steps; k += 1) stations.push(previous + ((x - previous) * k) / steps);
    }
    stations.push(x);
  });
  return stations;
}

function hullShell(stations: number[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  // Per station: one shared keel-line vertex, then SECTION_SAMPLES vertices per side.
  const perStation = 1 + 2 * SECTION_SAMPLES;
  for (const x of stations) {
    const [keelY] = sectionPoint(x, 0);
    positions.push(x, keelY, 0);
    for (const side of [1, -1]) {
      for (let j = 1; j <= SECTION_SAMPLES; j += 1) {
        const [y, z] = sectionPoint(x, j / SECTION_SAMPLES);
        positions.push(x, y, side * z);
      }
    }
  }
  const index = (station: number, side: number, j: number) =>
    station * perStation + (j === 0 ? 0 : 1 + (side > 0 ? 0 : SECTION_SAMPLES) + (j - 1));
  for (let i = 0; i < stations.length - 1; i += 1) {
    for (const side of [1, -1]) {
      for (let j = 0; j < SECTION_SAMPLES; j += 1) {
        const a = index(i, side, j);
        const b = index(i + 1, side, j);
        const c = index(i + 1, side, j + 1);
        const d = index(i, side, j + 1);
        if (side > 0) indices.push(a, b, c, a, c, d);
        else indices.push(a, c, b, a, d, c);
      }
    }
  }
  return triangles(positions, indices);
}

/**
 * Closes the hull at the stem (direction +1) or the transom (−1). `open` (M34, owner on PR
 * #81: the yacht is open from the back): above `soleY` the cap is left out between the two
 * sides of the well (`|z| < wellHalfWidth`), so the cockpit opens to the stern; the sides
 * outboard of the well (under the rope boxes and the side decks) stay closed.
 */
function endCap(
  x: number,
  direction: number,
  open?: { soleY: number; wellHalfWidth: number },
): THREE.BufferGeometry {
  const positions: number[] = [];
  const at = x - direction * EPS;
  const strip = (ya: number, za: number, yb: number, zb: number) =>
    pushQuad(positions, [at, ya, -za], [at, ya, za], [at, yb, zb], [at, yb, -zb]);
  for (let j = 0; j < SECTION_SAMPLES; j += 1) {
    const [y0, z0] = sectionPoint(x, j / SECTION_SAMPLES);
    const [y1, z1] = sectionPoint(x, (j + 1) / SECTION_SAMPLES);
    if (!open || y1 <= open.soleY) {
      strip(y0, z0, y1, z1);
      continue;
    }
    const zAt = (y: number) => z0 + ((z1 - z0) * (y - y0)) / (y1 - y0);
    if (y0 < open.soleY) strip(y0, z0, open.soleY, zAt(open.soleY));
    const yLow = Math.max(y0, open.soleY);
    const zLow = zAt(yLow);
    const inner = open.wellHalfWidth;
    if (zLow <= inner || z1 <= inner) continue;
    pushQuad(positions, [at, yLow, inner], [at, yLow, zLow], [at, y1, z1], [at, y1, inner]);
    pushQuad(positions, [at, yLow, -zLow], [at, yLow, -inner], [at, y1, -inner], [at, y1, -z1]);
  }
  return triangles(positions);
}

/** How far the side deck reaches under a rope box, metres. */
const UNDER_BOX = 0.05;

/**
 * Flat deck at sheer height, in two materials (M3b, owner request; M34: no raised aft deck behind
 * the well; M60b, owner): white non-slip only in the bow triangle from `nonSlipAftX`, teak
 * everywhere else: full width from the roof's top front edge (so the deck runs under the sloping
 * front face and no gap shows) and two side strips beside the coachroof and the cockpit. The
 * cockpit well is left open.
 */
function deck(stations: number[], part: 'foredeck' | 'sideDecks'): THREE.BufferGeometry {
  const roof = boat.deck.coachroof;
  const whiteFrom = nonSlipAftX();
  const positions: number[] = [];
  const bin = ropeBinBox(1);
  const xs = [...new Set([...deckStations(stations), bin.frontX])].sort((a, b) => a - b);
  // Beside the rope boxes the deck begins inside the box: flush with its faces, a thin line of
  // teak showed round it.
  const inner = (x: number, mid: number) =>
    mid < bin.frontX ? bin.outerZ - UNDER_BOX : sideDeckInnerHalfWidth(x);
  for (let i = 0; i < xs.length - 1; i += 1) {
    const x0 = xs[i] ?? 0;
    const x1 = xs[i + 1] ?? 0;
    const mid = (x0 + x1) / 2;
    const y0 = sheerAt(x0);
    const y1 = sheerAt(x1);
    const b0 = halfBeamAt(x0);
    const b1 = halfBeamAt(x1);
    const white = mid >= whiteFrom;
    if (white !== (part === 'foredeck')) continue;
    if (mid >= roof.topFrontX) {
      pushQuad(positions, [x0, y0, -b0], [x0, y0, b0], [x1, y1, b1], [x1, y1, -b1]);
      continue;
    }
    // Beside the coachroof (under it there is nothing to draw) or beside the cockpit well.
    const w0 = Math.min(inner(x0, mid), b0);
    const w1 = Math.min(inner(x1, mid), b1);
    for (const side of [1, -1]) {
      pushQuad(
        positions,
        [x0, y0, side * w0],
        [x0, y0, side * b0],
        [x1, y1, side * b1],
        [x1, y1, side * w1],
      );
    }
  }
  return triangles(positions);
}

/**
 * Toerail (Phase 6): the low raised rim along the deck edge, covering the joint of hull and
 * deck. `toerailSection` rings at every hull station between its two ends, four faces between
 * neighbouring rings and a flat cap at each end, on both sides.
 */
function toerail(stations: number[]): THREE.BufferGeometry {
  const { fwdX, aftX } = boat.deckFittings.toerail;
  const { taperM: runIn } = boat.modelDetail.toerailEnds;
  const xs = [
    ...new Set([
      aftX,
      aftX + runIn,
      ...stations.filter((x) => x > aftX && x < fwdX),
      fwdX - runIn,
      fwdX,
    ]),
  ].sort((a, b) => a - b);
  const positions: number[] = [];
  for (const side of [1, -1]) {
    const { taperM } = boat.modelDetail.toerailEnds;
    const ring = (x: number): Vec3[] => {
      // Both ends run down into the deck instead of stopping short.
      const rise = Math.min(1, Math.min(fwdX - x, x - aftX) / taperM);
      const deckY = sheerAt(x);
      return toerailSection(x).map(([y, z]): Vec3 => [
        x,
        y > deckY ? deckY + (y - deckY) * Math.max(0, rise) : y,
        side * z,
      ]);
    };
    // Quads wind counter-clockwise seen from outside on the starboard side; reversed for port.
    const quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3) =>
      side > 0 ? pushQuad(positions, a, b, c, d) : pushQuad(positions, d, c, b, a);
    for (let i = 0; i < xs.length - 1; i += 1) {
      const a = ring(xs[i] ?? 0);
      const b = ring(xs[i + 1] ?? 0);
      for (let k = 0; k < 4; k += 1) {
        const next = (k + 1) % 4;
        quad(a[k] as Vec3, a[next] as Vec3, b[next] as Vec3, b[k] as Vec3);
      }
    }
    const first = ring(xs[0] ?? 0);
    const last = ring(xs[xs.length - 1] ?? 0);
    quad(first[0] as Vec3, first[3] as Vec3, first[2] as Vec3, first[1] as Vec3);
    quad(last[0] as Vec3, last[1] as Vec3, last[2] as Vec3, last[3] as Vec3);
  }
  return triangles(positions);
}

/**
 * Coachroof (M60b): flares from the coaming's outer edge at the aft end to maxHalfWidth at the
 * mast (photo: the self-tacking track ends at its edges), rounded front corners, front face
 * sloping back to topFrontX. Non-slip top, smooth gelcoat sides. Its base sits a little below the
 * deck so no gap shows.
 */
function coachroof(materials: BoatMaterials): THREE.Object3D[] {
  const r = boat.deck.coachroof;
  const baseY = coachroofBaseY();
  // Port side from aft to front, then starboard from front to aft.
  const outline = (frontX: number): [number, number][] => [
    ...coachroofHalfOutline(frontX).map(([x, z]): [number, number] => [x, -z]),
    ...coachroofHalfOutline(frontX)
      .reverse()
      .map(([x, z]): [number, number] => [x, z]),
  ];
  const bottom = outline(r.frontX);
  const top = outline(r.topFrontX);
  // The sides run up to a rounded edge that turns into the roof.
  const edge = boat.modelDetail.roofEdgeRadiusM;
  const wide = [...top];
  const shoulder = (inset: number): [number, number][] =>
    wide.map(([x, z], i) => {
      const [ax, az] = wide[Math.max(0, i - 1)] ?? [x, z];
      const [bx, bz] = wide[Math.min(wide.length - 1, i + 1)] ?? [x, z];
      const length = Math.hypot(bx - ax, bz - az) || 1;
      // Into the roof, at right angles to the outline; the aft end keeps its x.
      const inX = -(bz - az) / length;
      const inZ = (bx - ax) / length;
      const atEnd = i === 0 || i === wide.length - 1;
      return [atEnd ? x : x + inX * inset, z + inZ * inset];
    });
  const sides: number[] = [];
  const share = (r.topY - edge - baseY) / (r.topY - baseY);
  const low = bottom.map(([x, z], i): [number, number] => {
    const [tx, tz] = wide[i] ?? [x, z];
    return [x + (tx - x) * share, z + (tz - z) * share];
  });
  for (let i = 0; i < bottom.length; i += 1) {
    const next = (i + 1) % bottom.length;
    const [bx0, bz0] = bottom[i] ?? [0, 0];
    const [bx1, bz1] = bottom[next] ?? [0, 0];
    const [tx0, tz0] = low[i] ?? [0, 0];
    const [tx1, tz1] = low[next] ?? [0, 0];
    const y = r.topY - edge;
    pushQuad(sides, [bx0, baseY, bz0], [bx1, baseY, bz1], [tx1, y, tz1], [tx0, y, tz0]);
  }
  const ROUND = 4;
  const rounded: number[] = [];
  const roundedIndex: number[] = [];
  for (let k = 0; k <= ROUND; k += 1) {
    const a = ((k / ROUND) * Math.PI) / 2;
    const ring = shoulder(edge * (1 - Math.cos(a)));
    ring.forEach(([x, z], i) => {
      const [lx, lz] = low[i] ?? [x, z];
      const [wx, wz] = wide[i] ?? [x, z];
      // The first ring is the top of the sides; the others lean in from the full outline.
      const lean = 1 - k / ROUND;
      rounded.push(x + (lx - wx) * lean, r.topY - edge * (1 - Math.sin(a)), z + (lz - wz) * lean);
      if (k === ROUND || i === ring.length - 1) return;
      const p = k * ring.length + i;
      const q = p + ring.length;
      roundedIndex.push(p, p + 1, q + 1, p, q + 1, q);
    });
  }
  const inner = shoulder(edge);
  top.splice(0, top.length, ...inner);
  // Roof top: the outline is no longer convex, so a strip of quads between each mirrored pair of
  // points (port at i, starboard at the mirror index), aft to front.
  const roof: number[] = [];
  const half = top.length / 2;
  for (let i = 0; i < half - 1; i += 1) {
    const [px0, pz0] = top[i] ?? [0, 0];
    const [px1, pz1] = top[i + 1] ?? [0, 0];
    const [sx0, sz0] = top[top.length - 1 - i] ?? [0, 0];
    const [sx1, sz1] = top[top.length - 2 - i] ?? [0, 0];
    pushQuad(roof, [px0, r.topY, pz0], [sx0, r.topY, sz0], [sx1, r.topY, sz1], [px1, r.topY, pz1]);
  }
  // The aft lip (M60c): the roof top on over the cockpit's front wall to the sprayhood's front.
  const lip = roofAftLip();
  const lipTop: number[] = [];
  pushQuad(
    lipTop,
    [lip.frontX, lip.topY, -lip.halfWidth],
    [lip.frontX, lip.topY, lip.halfWidth],
    [lip.aftX, lip.topY, lip.halfWidth],
    [lip.aftX, lip.topY, -lip.halfWidth],
  );
  const lipBody = boxAt(
    [(lip.frontX + lip.aftX) / 2, (lip.topY + lip.bottomY) / 2 - EPS, 0],
    [lip.frontX - lip.aftX, lip.topY - lip.bottomY - 2 * EPS, 2 * lip.halfWidth],
  );
  return [
    partMesh('part_coachroof', [triangles(roof), triangles(lipTop)], materials.deck),
    partMesh(
      'part_coachroof',
      [triangles(sides), triangles(rounded, roundedIndex), lipBody],
      materials.gelcoat,
    ),
  ];
}

/**
 * Long dark windows in the cabin's sides: a strip that follows the coachroof's outline, a little
 * proud of it, with rounded ends.
 */
function coachroofWindows(materials: BoatMaterials): THREE.Object3D {
  const r = boat.deck.coachroof;
  const w = boat.modelDetail.coachroofWindows;
  const bottom = coachroofHalfOutline(r.frontX);
  const top = coachroofHalfOutline(r.topFrontX);
  /** Half-width of an outline at x. */
  const at = (outline: readonly (readonly [number, number])[], x: number): number => {
    for (let i = 0; i + 1 < outline.length; i += 1) {
      const [x0, z0] = outline[i] as readonly [number, number];
      const [x1, z1] = outline[i + 1] as readonly [number, number];
      if (x >= x0 && x <= x1 && x1 > x0) return z0 + ((z1 - z0) * (x - x0)) / (x1 - x0);
    }
    return outline[0]?.[1] ?? 0;
  };
  const positions: number[] = [];
  for (const { aftX, fwdX } of w.list) {
    for (const side of [1, -1]) {
      const column = (k: number): [Vec3, Vec3] => {
        const t = k / w.count;
        const x = aftX + (fwdX - aftX) * t;
        const deckY = sheerAt(x);
        const middle = (w.fromShare + w.toShare) / 2;
        // Rounded ends: the height follows a flat oval.
        const half =
          ((w.toShare - w.fromShare) / 2) * Math.pow(1 - Math.pow(Math.abs(2 * t - 1), 8), 0.5);
        const point = (share: number): Vec3 => [
          x,
          deckY + (r.topY - deckY) * share,
          side * (at(bottom, x) * (1 - share) + at(top, x) * share + w.proudM),
        ];
        return [point(middle - half), point(middle + half)];
      };
      for (let k = 0; k < w.count; k += 1) {
        const [a0, a1] = column(k);
        const [b0, b1] = column(k + 1);
        if (side > 0) pushQuad(positions, a0, b0, b1, a1);
        else pushQuad(positions, a0, a1, b1, b0);
      }
    }
  }
  return partMesh('part_coachroof', [triangles(positions)], materials.window);
}

/** Small furniture has one bevel step: enough to catch the light, few triangles. */
const SOFT_EDGE = 1;

/**
 * Benches with cushions along both sides of the cockpit, the table between them and the step under
 * the companionway. `moulded` (the white parts) joins the cockpit's own white mesh: one draw less.
 */
function cockpitFurniture(
  materials: BoatMaterials,
  detail: Detail,
): { moulded: THREE.BufferGeometry[]; meshes: THREE.Object3D[] } {
  const c = boat.deck.cockpit;
  const f = boat.modelDetail.cockpitFurniture;
  const { bench, cushion, backrest, table, step } = f;
  const moulded: THREE.BufferGeometry[] = [];
  const seats: THREE.BufferGeometry[] = [];
  const backs: THREE.BufferGeometry[] = [];
  const wood: THREE.BufferGeometry[] = [];
  const length = bench.fwdX - bench.aftX;
  const width = c.wellHalfWidth - bench.innerZ;
  /** A box standing on the cockpit floor (its foot a little below it). */
  const standing = (
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    topY: number,
    edgeM: number,
  ): THREE.BufferGeometry => {
    const footY = c.soleY - 2 * edgeM;
    return roundedBoxAt(
      [(x0 + x1) / 2, (topY + footY) / 2, (z0 + z1) / 2],
      [Math.abs(x1 - x0), topY - footY, Math.abs(z1 - z0)],
      edgeM,
      detail,
      SOFT_EDGE,
    );
  };
  for (const side of [1, -1]) {
    moulded.push(
      standing(
        bench.aftX,
        bench.fwdX,
        side * bench.innerZ,
        side * (c.wellHalfWidth + bench.edgeM),
        bench.seatY,
        bench.edgeM,
      ),
    );
    const each = (length - 2 * cushion.insetM - (cushion.count - 1) * cushion.gapM) / cushion.count;
    for (let k = 0; k < cushion.count; k += 1) {
      const x = bench.aftX + cushion.insetM + each / 2 + k * (each + cushion.gapM);
      const seatWidth = width - cushion.insetM - backrest.thicknessM;
      seats.push(
        roundedBoxAt(
          [
            x,
            bench.seatY + cushion.thicknessM / 2,
            side * (bench.innerZ + cushion.insetM + seatWidth / 2),
          ],
          [each, cushion.thicknessM, seatWidth],
          cushion.edgeM,
          detail,
          SOFT_EDGE,
        ),
      );
      backs.push(
        roundedBoxAt(
          [
            x,
            bench.seatY + cushion.thicknessM / 2 + backrest.heightM / 2,
            side * (c.wellHalfWidth - backrest.thicknessM / 2),
          ],
          [each, cushion.thicknessM + backrest.heightM, backrest.thicknessM],
          backrest.edgeM,
          detail,
          SOFT_EDGE,
        ),
      );
    }
  }
  moulded.push(
    standing(
      table.aftX + table.baseInsetM,
      table.fwdX - table.baseInsetM,
      -table.baseWidthM / 2,
      table.baseWidthM / 2,
      table.topY - table.topThicknessM / 2,
      table.edgeM,
    ),
    standing(
      c.frontX - step.depthM,
      c.frontX + EPS,
      -step.halfWidthM,
      step.halfWidthM,
      step.topY,
      table.edgeM,
    ),
  );
  wood.push(
    roundedBoxAt(
      [(table.aftX + table.fwdX) / 2, table.topY, 0],
      [table.fwdX - table.aftX, table.topThicknessM, table.topWidthM],
      table.edgeM,
      detail,
      SOFT_EDGE,
    ),
    boxAt(
      [c.frontX - step.depthM / 2, step.topY + 0.006, 0],
      [step.depthM - 0.04, 0.012, 2 * step.halfWidthM - 0.06],
    ),
  );
  return {
    moulded,
    meshes: [
      partMesh('part_cockpit', seats, materials.cushion),
      partMesh('part_cockpit', backs, materials.fabric),
      partMesh('part_cockpit', wood, materials.teak),
    ],
  };
}

/**
 * Cockpit well (sole and walls) and the side coamings that carry winches and clutches. The sole
 * is flat back to the transom (M34, owner on PR #81); the coamings end behind the winches, and
 * the rope tail boxes (`cockpitHardware.ts`) stand behind them.
 */
function cockpit(
  materials: BoatMaterials,
  detail: Detail,
  moulded: THREE.BufferGeometry[],
): THREE.Object3D[] {
  const c = boat.deck.cockpit;
  const w = c.wellHalfWidth;
  const positions: number[] = [];
  // Sole.
  pushQuad(
    positions,
    [c.aftX, c.soleY, -w],
    [c.aftX, c.soleY, w],
    [c.frontX, c.soleY, w],
    [c.frontX, c.soleY, -w],
  );
  // Side walls up to the coaming top. M61: aft of the rope box's front face the box itself is
  // the wall (it stands on the sole), so the wall stops there and the box's rounded edges show.
  for (const side of [1, -1] as const) {
    const bin = ropeBinBox(side);
    // In the gap between the box and the coaming's end the wall only reaches the deck: a wall up
    // to the coaming top there would stand as a flat plate with nothing on either side of it.
    const gapTop = (x: number) => sheerAt(x) + EPS;
    pushQuad(
      positions,
      [bin.frontX, c.soleY, side * w],
      [bin.bodyEndX, c.soleY, side * w],
      [bin.bodyEndX, gapTop(bin.bodyEndX), side * w],
      [bin.frontX, gapTop(bin.frontX), side * w],
    );
    pushQuad(
      positions,
      [bin.bodyEndX, c.soleY, side * w],
      [c.frontX, c.soleY, side * w],
      [c.frontX, c.coamingTopY, side * w],
      [bin.bodyEndX, c.coamingTopY, side * w],
    );
  }
  // Front wall up to the deck (the transom closes the well at the back).
  const front = sheerAt(c.frontX) + EPS;
  pushQuad(
    positions,
    [c.frontX, c.soleY, -w],
    [c.frontX, c.soleY, w],
    [c.frontX, front, w],
    [c.frontX, front, -w],
  );
  const sole = triangles(positions.splice(0, 18));
  const well = triangles(positions);

  const coamingWidth = boat.modelDetail.coamingWidth;
  const coamings = ([1, -1] as const).map((side) => {
    const endX = ropeBinBox(side).bodyEndX;
    const height = c.coamingTopY - (Math.min(sheerAt(c.frontX), sheerAt(endX)) - OVERLAP);
    // M61: at High the forward end is 2 radii longer, so its rounded end hides inside the
    // coachroof; the aft end stays at `endX` (the ropes drop down it into the gap, so nothing may
    // stick out there); the rounded bottom edges are below the deck.
    const radius = boat.modelDetail.edgeRadius.coamingM;
    const extra = detail === 'high' ? 2 * radius : 0;
    const centre: Vec3 = [
      (c.frontX + endX) / 2 + extra / 2,
      c.coamingTopY - height / 2,
      side * (w + coamingWidth / 2),
    ];
    return roundedBoxAt(centre, [c.frontX - endX + extra, height, coamingWidth], radius, detail);
  });
  return [
    partMesh('part_cockpit', [sole], materials.teak),
    partMesh('part_cockpit', [well, ...coamings, ...moulded], materials.gelcoat),
  ];
}

/** Companionway: the opening in the coachroof's aft face, with a sliding hatch on the roof. */
function companionway(materials: BoatMaterials): THREE.Object3D {
  const { companionway: cw, cockpit, coachroof } = boat.deck;
  const hatchLength = boat.modelDetail.companionwayHatchLength;
  const doorX = Math.min(cw.x, cockpit.frontX) - PANEL;
  const door = boxAt(
    [doorX, (cockpit.soleY + coachroof.topY) / 2, 0],
    [PANEL, coachroof.topY - cockpit.soleY, 2 * cw.halfWidth],
  );
  const hatch = boxAt(
    [cw.x + hatchLength / 2, coachroof.topY + PANEL / 2, 0],
    [hatchLength, PANEL, 2 * cw.halfWidth],
  );
  return partMesh('part_companionway', [door, hatch], materials.window, [
    [
      [doorX, cockpit.soleY, 0],
      [doorX, coachroof.topY, 0],
    ],
  ]);
}

/** Bow fitting (anchor roller) from the stem to its tip, on deck. */
function bowFitting(materials: BoatMaterials): THREE.Object3D {
  const { stemX, bowFittingTipX, bowFittingHalfWidth } = boat.hull;
  const height = boat.modelDetail.bowFittingHeight;
  const top = sheerAt(stemX) + height / 2;
  return partMesh(
    'part_bow',
    [spritGeometry(stemX - 2 * OVERLAP, bowFittingTipX, bowFittingHalfWidth, top, height)],
    materials.gelcoat,
    [
      [
        [stemX, top, 0],
        [bowFittingTipX, top, 0],
      ],
    ],
  );
}
