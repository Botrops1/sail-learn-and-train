import { boat as hanse508, type BoatData } from './boat';
import type { Side } from './deckVolumes';
import type { HarbourState } from './harbour';
import {
  forceAt,
  NO_FORCES,
  pointVelocity,
  vectorToBoat,
  type ContactHit,
  type ExternalForces,
  type HullPart,
} from './lowSpeed';
import { DEG } from './angles';
import { mapToBoat } from './mapFrame';
import { insidePolygon } from './marina';
import type { BoatState } from './motion';
import { ballFenderPlace, fenderPlaces } from './mooringFittings';

/**
 * Contact (M43, PHASE7_SPEC 9.3): the hull bumps off the quay, the pontoon and the moored yachts.
 * Every point of our hull that is inside an obstacle is pushed out by a stiff spring and damper,
 * softer where a fender hangs between (PT-50); a report says what was hit, where, how fast and
 * how bad. Fenders left out at speed are torn off (PT-34). Pure.
 */

/** An obstacle on the map: a convex polygon (east, north), counter-clockwise, no repeated vertex. */
export interface Obstacle {
  id: string;
  /** The registry id of what it is: 'env_quay', 'env_moored_yacht', … */
  partId: string;
  polygon: [number, number][];
}

/** The fenders now: out or in the locker, and which are lost (numbers in `fenderPlaces` order, 8 = the ball fender). */
export interface FenderSet {
  out: boolean;
  lost: readonly number[];
}

export type Severity = 'fender' | 'touch' | 'bump' | 'knock' | 'hit';

/** The deepest a point can count as inside an obstacle, metres (deeper would flip the nearest edge in a thin pontoon). */
export const MAX_DEPTH_M = 1;

/** `1` → `'starboard'`, `-1` → `'port'`. */
export function sideName(side: Side): 'starboard' | 'port' {
  return side === 1 ? 'starboard' : 'port';
}

export type HullPoint = { x: number; z: number; part: HullPart };

export interface HullCache {
  points: HullPoint[];
  polygon: [number, number][];
  /** The polygon runs counter-clockwise in the (x, z) plane. */
  ccw: boolean;
  /** The farthest any contact point (a fender's thickness out) is from the boat's origin: an obstacle farther than this cannot touch. */
  reachM: number;
  /** The polygon's bounding box (boat frame), a cheap first cut for the inside test. */
  box: { minX: number; maxX: number; maxZ: number };
}

const hullCache = new WeakMap<BoatData, HullCache>();

export function partOf(x: number, z: number, data: BoatData): HullPart {
  if (x >= 4.0) return 'bow';
  if (x <= data.hull.transomX + 1.0) return 'stern';
  return z < 0 ? 'port' : 'starboard';
}

function signedArea(polygon: readonly [number, number][]): number {
  let sum = 0;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [xi, yi] = polygon[i] as [number, number];
    const [xj, yj] = polygon[j] as [number, number];
    sum += xj * yi - xi * yj;
  }
  return sum / 2;
}

export function hullOf(data: BoatData): HullCache {
  const found = hullCache.get(data);
  if (found) return found;
  const edge = data.hull.deckEdgeHalfBeam.points as unknown as readonly [number, number][];
  const polygon: [number, number][] = [
    ...edge.map(([x, hb]): [number, number] => [x, hb]),
    ...[...edge].reverse().map(([x, hb]): [number, number] => [x, -hb]),
  ];
  const points: HullPoint[] = [
    ...edge.flatMap(([x, hb]) => [
      { x, z: -hb, part: partOf(x, -hb, data) },
      { x, z: hb, part: partOf(x, hb, data) },
    ]),
    { x: data.hull.bowFittingTipX, z: 0, part: partOf(data.hull.bowFittingTipX, 0, data) },
    { x: data.hull.transomX, z: 0, part: partOf(data.hull.transomX, 0, data) },
  ];
  const fenderT = data.deckFittings.fenders.diameter;
  const reachM = Math.max(...points.map((p) => Math.hypot(p.x, Math.abs(p.z) + fenderT)));
  const xs = polygon.map((p) => p[0]);
  const box = {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    maxZ: Math.max(...polygon.map((p) => Math.abs(p[1]))),
  };
  const built = { points, polygon, ccw: signedArea(polygon) > 0, reachM, box };
  hullCache.set(data, built);
  return built;
}

/** Our hull's contact points, boat frame, with the part each belongs to (86: both deck edges, the bow fitting's tip, the transom). */
export function hullContactPoints(data: BoatData = hanse508): HullPoint[] {
  return hullOf(data).points;
}

/** Our hull's outline for inside tests, boat frame (x, z): the deck edge, starboard bow to stern then port stern to bow. */
export function hullPolygon(data: BoatData = hanse508): [number, number][] {
  return hullOf(data).polygon;
}

/** The nearest edge of a polygon to a point: distance and its outward unit normal. */
export interface EdgeHit {
  d: number;
  nx: number;
  ny: number;
}

/**
 * The smallest distance from (px, py) to the polygon's edges and the outward unit normal of that
 * edge (`ccw`: the polygon runs counter-clockwise).
 */
export function nearestEdge(
  polygon: readonly [number, number][],
  px: number,
  py: number,
  ccw: boolean,
): EdgeHit {
  let best: EdgeHit = { d: Infinity, nx: 0, ny: 0 };
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [ax, ay] = polygon[j] as [number, number];
    const [bx, by] = polygon[i] as [number, number];
    const ex = bx - ax;
    const ey = by - ay;
    const len2 = ex * ex + ey * ey;
    if (len2 === 0) continue;
    const u = Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / len2));
    const d = Math.hypot(px - (ax + u * ex), py - (ay + u * ey));
    if (d < best.d) {
      const len = Math.sqrt(len2);
      const s = ccw ? 1 : -1;
      best = { d, nx: (s * ey) / len, ny: (-s * ex) / len };
    }
  }
  return best;
}

interface Box {
  west: number;
  east: number;
  south: number;
  north: number;
}

const boxes = new WeakMap<Obstacle, Box>();

function boxOf(o: Obstacle): Box {
  let box = boxes.get(o);
  if (!box) {
    const xs = o.polygon.map((p) => p[0]);
    const ys = o.polygon.map((p) => p[1]);
    box = {
      west: Math.min(...xs),
      east: Math.max(...xs),
      south: Math.min(...ys),
      north: Math.max(...ys),
    };
    boxes.set(o, box);
  }
  return box;
}

function nearBox(box: Box, east: number, north: number, nearM: number): boolean {
  const dx = Math.max(box.west - east, 0, east - box.east);
  const dy = Math.max(box.south - north, 0, north - box.north);
  return dx <= nearM && dy <= nearM;
}

/** True if the vertex lies inside or on the edge of the polygon (1 mm). */
function insideOrOn(polygon: readonly [number, number][], x: number, y: number): boolean {
  return insidePolygon(polygon, x, y) || nearestEdge(polygon, x, y, true).d < 1e-3;
}

const fenderCache = new WeakMap<BoatData, ReturnType<typeof fenderPlaces>>();

/** The eight fender places, worked out once per boat file (contact asks for them every substep). */
function fendersOf(data: BoatData): ReturnType<typeof fenderPlaces> {
  let places = fenderCache.get(data);
  if (!places) fenderCache.set(data, (places = fenderPlaces(data)));
  return places;
}

/** The fender that covers the hull point (x, side), if any: its number. */
export function coveringFender(
  x: number,
  side: Side,
  fenders: FenderSet,
  data: BoatData,
): number | undefined {
  const reach = data.physics.contact.fenderReachM;
  const places = fendersOf(data);
  for (let i = 0; i < places.length; i += 1) {
    const place = places[i];
    if (!place || place.side !== side || fenders.lost.includes(i)) continue;
    if (Math.abs(place.top[0] - x) <= reach) return i;
  }
  return undefined;
}

/** The forces and hits of one contact frame, summed in place by `pushOut` and `pushIn`. */
export interface ContactAcc {
  surgeN: number;
  sideN: number;
  momentNm: number;
  contacts: ContactHit[];
}

/**
 * The push of an obstacle on one hull point inside it (boat frame `point`, map position
 * east/north): a spring along the edge's normal (softer through a fender), damping against the
 * approach, and friction along the edge. `edge.d` is already capped at `MAX_DEPTH_M`.
 */
export function pushOut(
  boat: BoatState,
  point: HullPoint,
  east: number,
  north: number,
  edge: EdgeHit,
  fendered: boolean,
  obstacleId: string,
  partId: string,
  acc: ContactAcc,
  data: BoatData,
): void {
  void east;
  void north;
  const c = data.physics.contact;
  const fenderT = data.deckFittings.fenders.diameter;
  const d = edge.d;
  const [ve, vn] = pointVelocity(boat, point.x, point.z, data);
  const vDotN = ve * edge.nx + vn * edge.ny;
  const approach = Math.max(0, -vDotN);
  const force = fendered
    ? c.fenderStiffnessNPerM * Math.min(d, fenderT) +
      c.hullStiffnessNPerM * Math.max(0, d - fenderT) +
      c.fenderDampingNsPerM * approach
    : c.hullStiffnessNPerM * d + c.hullDampingNsPerM * approach;
  const te = ve - vDotN * edge.nx;
  const tn = vn - vDotN * edge.ny;
  const slide = Math.max(Math.hypot(te, tn), 0.05);
  const fe = force * edge.nx - (c.friction * force * te) / slide;
  const fn = force * edge.ny - (c.friction * force * tn) / slide;
  const [fx, fz] = vectorToBoat(fe, fn, boat.headingDeg);
  addAt(acc, point.x, point.z, fx, fz, data);
  acc.contacts.push({
    key: `${obstacleId}:${point.part}`,
    obstacleId,
    partId,
    part: point.part,
    approachMps: approach,
    fender: fendered,
  });
}

/**
 * The push of an obstacle's corner inside our hull (boat frame xv, zv; `edge` the hull edge it is
 * nearest to, its depth not yet capped): it pushes the hull away along that edge's normal.
 */
export function pushIn(
  boat: BoatState,
  xv: number,
  zv: number,
  edge: EdgeHit,
  obstacleId: string,
  partId: string,
  acc: ContactAcc,
  data: BoatData,
): void {
  const c = data.physics.contact;
  const d = Math.min(edge.d, MAX_DEPTH_M);
  const [ve, vn] = pointVelocity(boat, xv, zv, data);
  const [vx, vz] = vectorToBoat(ve, vn, boat.headingDeg);
  const approach = Math.max(0, vx * edge.nx + vz * edge.ny);
  const force = c.hullStiffnessNPerM * d + c.hullDampingNsPerM * approach;
  addAt(acc, xv, zv, -force * edge.nx, -force * edge.ny, data);
  const part = partOf(xv, zv, data);
  acc.contacts.push({
    key: `${obstacleId}:${part}`,
    obstacleId,
    partId,
    part,
    approachMps: approach,
    fender: false,
  });
}

function addAt(
  acc: ContactAcc,
  x: number,
  z: number,
  fx: number,
  fz: number,
  data: BoatData,
): void {
  const f = forceAt(x, z, fx, fz, data);
  acc.surgeN += f.surgeN;
  acc.sideN += f.sideN;
  acc.momentNm += f.momentNm;
}

/**
 * The forces of every contact now, and the hits (one per hull point in contact, or per obstacle
 * corner inside our hull). Called every substep.
 */
export function contactForces(
  boat: BoatState,
  obstacles: readonly Obstacle[],
  fenders: FenderSet,
  data: BoatData = hanse508,
): ExternalForces {
  const c = data.physics.contact;
  const hull = hullOf(data);
  // `nearM` is the coarse cut; then only what is within the hull's own reach is worth testing.
  const near = obstacles.filter((o) => {
    const box = boxOf(o);
    return (
      nearBox(box, boat.eastM, boat.northM, c.nearM) &&
      nearBox(box, boat.eastM, boat.northM, hull.reachM)
    );
  });
  if (near.length === 0) return NO_FORCES;
  const fenderT = data.deckFittings.fenders.diameter;
  const h = boat.headingDeg * DEG;
  const sinH = Math.sin(h);
  const cosH = Math.cos(h);
  const acc: ContactAcc = { surgeN: 0, sideN: 0, momentNm: 0, contacts: [] };

  for (const o of near) {
    for (const p of hull.points) {
      const side: Side = p.z < 0 ? -1 : 1;
      const sideways = p.part === 'port' || p.part === 'starboard';
      const fendered =
        fenders.out && sideways && coveringFender(p.x, side, fenders, data) !== undefined;
      const z = fendered ? p.z + side * fenderT : p.z;
      const east = boat.eastM + p.x * sinH + z * cosH;
      const north = boat.northM + p.x * cosH - z * sinH;
      if (!insidePolygon(o.polygon, east, north)) continue;
      const edge = nearestEdge(o.polygon, east, north, true);
      const capped = { d: Math.min(edge.d, MAX_DEPTH_M), nx: edge.nx, ny: edge.ny };
      pushOut(boat, p, east, north, capped, fendered, o.id, o.partId, acc, data);
    }
    // A corner of the obstacle inside our hull (a neighbour's pointed bow between two of our points).
    for (const [vertexEast, vertexNorth] of o.polygon) {
      const [xv, zv] = mapToBoat(
        vertexEast - boat.eastM,
        vertexNorth - boat.northM,
        boat.headingDeg,
      );
      if (xv < hull.box.minX || xv > hull.box.maxX || Math.abs(zv) > hull.box.maxZ) continue;
      if (!insidePolygon(hull.polygon, xv, zv)) continue;
      if (near.some((other) => other !== o && insideOrOn(other.polygon, vertexEast, vertexNorth))) {
        continue;
      }
      pushIn(boat, xv, zv, nearestEdge(hull.polygon, xv, zv, hull.ccw), o.id, o.partId, acc, data);
    }
  }
  return acc.contacts.length === 0 ? NO_FORCES : acc;
}

/** How bad a contact is, from how fast we moved into it (9.2: `severityMps`, `fenderMaxMps`). */
export function contactSeverity(
  approachMps: number,
  fender: boolean,
  data: BoatData = hanse508,
): Severity {
  const c = data.physics.contact;
  if (fender && approachMps <= c.fenderMaxMps) return 'fender';
  if (approachMps < c.severityMps.touch) return 'touch';
  if (approachMps < c.severityMps.bump) return 'bump';
  if (approachMps < c.severityMps.knock) return 'knock';
  return 'hit';
}

export interface ContactReport {
  /** Simulated time (rig.timeS) of the contact. */
  atS: number;
  obstacleId: string;
  partId: string;
  part: HullPart;
  impactMps: number;
  fender: boolean;
  severity: Severity;
}

export interface ContactState {
  /** Contacts going on now, by key, with the seconds since last seen. */
  touching: Readonly<Record<string, number>>;
  /** Newest first, at most `MAX_REPORTS`. */
  reports: readonly ContactReport[];
  /** The report the alert shows (null: none yet). A weaker new report does not replace it while it shows (PR #104 review). */
  notice: ContactReport | null;
  /** Simulated time (rig.timeS) until which the alert shows `notice`. */
  noticeUntilS: number;
  /** PHASE10_SPEC 15.3: key `obstacleId:part` → the simulated time of its latest touching frame, for merging a bounce into one report. */
  lastTouchS: Readonly<Record<string, number>>;
}

export const NO_CONTACT: Readonly<ContactState> = {
  touching: {},
  reports: [],
  notice: null,
  noticeUntilS: 0,
  lastTouchS: {},
};

/** How bad a report is, for deciding which one the alert shows. */
const SEVERITY_RANK: Record<Severity, number> = { fender: 0, touch: 1, bump: 2, knock: 3, hit: 4 };

/**
 * The alert's report after a new one: the new report replaces the showing one only when nothing
 * is showing or it is at least as bad, so a hard hit's red message is not wiped out by the
 * touches that follow it as she bounces. The list keeps every report either way.
 */
function withNotice(
  notice: ContactReport | null,
  noticeUntilS: number,
  report: ContactReport,
  timeS: number,
): { notice: ContactReport; noticeUntilS: number } {
  const showing = notice !== null && timeS < noticeUntilS;
  if (showing && SEVERITY_RANK[report.severity] < SEVERITY_RANK[notice.severity]) {
    return { notice, noticeUntilS };
  }
  return { notice: report, noticeUntilS: timeS + NOTICE_S };
}

const MAX_REPORTS = 20;
/** The alert shows the newest report this long, simulated seconds. */
const NOTICE_S = 8;

/**
 * After the boat moved: every hit whose key was not touching makes a report, unless the same
 * obstacle and part were touched within `mergeS` (a bounce): then the worst of them is the one
 * report (PHASE10_SPEC 15.3). Keys not hit this step age by `dt` and are dropped after `separateS`.
 */
export function stepContact(
  contact: ContactState,
  hits: readonly ContactHit[],
  timeS: number,
  dt: number,
  data: BoatData = hanse508,
): ContactState {
  const touchingNow = Object.keys(contact.touching);
  const lastBefore = contact.lastTouchS;
  if (hits.length === 0 && touchingNow.length === 0 && Object.keys(lastBefore).length === 0) {
    return contact;
  }
  const mergeS = data.physics.contact.mergeS;
  const touching: Record<string, number> = {};
  const lastTouchS: Record<string, number> = {};
  for (const [key, at] of Object.entries(lastBefore)) {
    if (timeS - at <= mergeS) lastTouchS[key] = at;
  }
  let reports = contact.reports;
  let { notice, noticeUntilS } = contact;
  const seen = new Set<string>();
  for (const hit of hits) {
    seen.add(hit.key);
    touching[hit.key] = 0;
    if (!(hit.key in contact.touching)) {
      const severity = contactSeverity(hit.approachMps, hit.fender, data);
      const before = lastBefore[hit.key];
      const mergeAt =
        before !== undefined && timeS - before <= mergeS
          ? reports.findIndex((r) => r.obstacleId === hit.obstacleId && r.part === hit.part)
          : -1;
      if (mergeAt >= 0) {
        const old = reports[mergeAt] as ContactReport;
        if (SEVERITY_RANK[severity] > SEVERITY_RANK[old.severity]) {
          const worse: ContactReport = {
            ...old,
            severity,
            impactMps: Math.max(old.impactMps, hit.approachMps),
            fender: hit.fender,
          };
          reports = reports.map((r, i) => (i === mergeAt ? worse : r));
          ({ notice, noticeUntilS } = withNotice(notice, noticeUntilS, worse, timeS));
        }
      } else {
        const report: ContactReport = {
          atS: timeS,
          obstacleId: hit.obstacleId,
          partId: hit.partId,
          part: hit.part,
          impactMps: hit.approachMps,
          fender: hit.fender,
          severity,
        };
        reports = [report, ...reports].slice(0, MAX_REPORTS);
        ({ notice, noticeUntilS } = withNotice(notice, noticeUntilS, report, timeS));
      }
    }
    lastTouchS[hit.key] = timeS;
  }
  for (const key of touchingNow) {
    if (seen.has(key)) continue;
    const age = (contact.touching[key] ?? 0) + dt;
    if (age <= data.physics.contact.separateS) touching[key] = age;
  }
  return { touching, reports, notice, noticeUntilS, lastTouchS };
}

/** The ball fender's number: after the eight at the stations (4.1). */
export const BALL_FENDER = 8;

/**
 * Fenders left out at speed are torn off (PT-34): after `fenderLossAfterS` over
 * `fenderLossSpeedMps`, then one every `fenderLossEveryS`, the bow-most pair first and the ball
 * fender last. Slowing down restarts the count. Called after `stepContact`.
 */
export function stepFenders(
  harbour: HarbourState,
  contact: ContactState,
  speedMps: number,
  timeS: number,
  dt: number,
  data: BoatData = hanse508,
): { harbour: HarbourState; contact: ContactState } {
  const c = data.physics.contact;
  if (!harbour.fendersOut || Math.abs(speedMps) <= c.fenderLossSpeedMps) {
    if (harbour.fenderOverSpeedS === 0 && harbour.fendersLostSinceSlow === 0) {
      return { harbour, contact };
    }
    return { harbour: { ...harbour, fenderOverSpeedS: 0, fendersLostSinceSlow: 0 }, contact };
  }
  let over = harbour.fenderOverSpeedS + dt;
  let sinceSlow = harbour.fendersLostSinceSlow;
  let lost = harbour.fendersLost;
  let reports = contact.reports;
  let { notice, noticeUntilS } = contact;
  const total = BALL_FENDER + 1;
  for (;;) {
    const threshold = sinceSlow === 0 ? c.fenderLossAfterS : c.fenderLossEveryS;
    if (over < threshold || lost.length >= total) break;
    let number = 0;
    while (lost.includes(number)) number += 1;
    const ball = number === BALL_FENDER ? ballFenderPlace(data) : null;
    const side: Side = ball ? ball.side : (fenderPlaces(data)[number]?.side ?? 1);
    lost = [...lost, number];
    over -= threshold;
    sinceSlow += 1;
    const report: ContactReport = {
      atS: timeS,
      obstacleId: 'fender',
      partId: number === BALL_FENDER ? 'fit_fender_ball' : 'fit_fender',
      part: ball?.atStern ? 'stern' : sideName(side),
      impactMps: 0,
      fender: false,
      severity: 'hit',
    };
    reports = [report, ...reports].slice(0, MAX_REPORTS);
    ({ notice, noticeUntilS } = withNotice(notice, noticeUntilS, report, timeS));
  }
  return {
    harbour: {
      ...harbour,
      fendersLost: lost,
      fenderOverSpeedS: over,
      fendersLostSinceSlow: sinceSlow,
    },
    contact: reports === contact.reports ? contact : { ...contact, reports, notice, noticeUntilS },
  };
}

/**
 * A line wound round the propeller (M44, PHASE7_SPEC 10.4): a report in the damage list and the
 * alert. Severity `hit` shows it in red; the report names the saildrive, at the stern.
 */
export function withPropellerReport(contact: ContactState, timeS: number): ContactState {
  const report: ContactReport = {
    atS: timeS,
    obstacleId: 'propeller',
    partId: 'part_saildrive',
    part: 'stern',
    impactMps: 0,
    fender: false,
    severity: 'hit',
  };
  const reports = [report, ...contact.reports].slice(0, MAX_REPORTS);
  return { ...contact, reports, notice: report, noticeUntilS: timeS + NOTICE_S };
}
