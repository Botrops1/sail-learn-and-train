import { chainForces, scopeNeededM, type WindlassMotion } from '../model/anchor';
import { DEG, mpsToKn, wrap180, wrap360 } from '../model/angles';
import { boat } from '../model/boat';
import type { ControlId, Controls } from '../model/controls';
import { boatPoint } from '../model/exercises';
import {
  areaExits,
  bearing,
  clearWay,
  distance,
  goPoint,
  waterOk,
  type Point,
} from '../model/route';
import type { LineCode } from '../model/mooringLines';
import { SEABED_ENV } from '../model/harbourForces';
import { depthAt } from '../model/seabed';
import { berthDraft, laneSteer, laneThrust, turnInLane } from './berthAdvice';
import { exitOf, type GoalLeg, type GoalMemo, type GoalState } from './goal';
import type { AppState } from './store';

/**
 * What the captain says on the way to the goal (PHASE_GOAL_SPEC 7, 8.4, 9.3), pure: one instruction at a
 * time, the first rule that applies. `act` is the same instruction as data; the bubble makes the
 * words from `id` and `params`. The numbers are the boat's `captain` block, read at call time.
 */
export const ADVICE_IDS = [
  'arrived',
  'noWay',
  'castOff',
  'clearPropeller',
  'engineOn',
  'letGoLazy',
  'letGoPort',
  'letGoStarboard',
  'fendersIn',
  'turnOnSpot',
  'motorOut',
  'irons',
  'fallOff',
  'steerLand',
  'reefMain',
  'easeJibToRoll',
  'reefJib',
  'jibAway',
  'headUp',
  'mainAway',
  'motorOn',
  'toGate',
  'approach',
  'stop',
  'takeBuoy',
  'anchorDown',
  'payOut',
  'windlassOff',
  'weigh',
  'wayOn',
  'digIn',
  'neutral',
  'berthWind',
  'normalTime',
  'fendersOut',
  'motorIn',
  'turnRound',
  'toMiddle',
  'sternToBerth',
  'sideways',
  'backIn',
  'outAgain',
  'takePort',
  'takeStarboard',
  'pullIn',
  'takeLazy',
  'lazyWalk',
  'tightenLazy',
  'dragging',
  'silence',
  'parked',
  'gybePrepare',
  'gybe',
  'tack',
  'gainSpeed',
  'steer',
  'meet',
  'mainOut',
  'jibOut',
  'easeMain',
  'trimMain',
  'easeJib',
  'trimJib',
  'leverZero',
  'engineOff',
  'good',
] as const;
export type AdviceId = (typeof ADVICE_IDS)[number];

/**
 * What the instruction asks for. A field that is absent means "leave it as it is"; an absent `bow`
 * or `stern` means that thruster is let go, an absent `windlass` that its button is.
 */
export interface AdviceAct {
  /** Hold this heading, degrees. */
  steer?: number;
  /** Hold the wheel here, degrees of rudder. */
  rudder?: number;
  controls?: Partial<Record<ControlId, number>>;
  engine?: 'start' | 'stop';
  /** The engine lever, % (+ ahead). */
  lever?: number;
  /** The mooring line to let go. */
  letGo?: LineCode;
  /** The fenders out, or in. */
  fenders?: boolean;
  /** The thrusters: that end to starboard (1) or to port (-1). */
  bow?: -1 | 0 | 1;
  stern?: -1 | 0 | 1;
  /** The thrusters only this long, seconds; absent: until he says something else. */
  pushS?: number;
  /** The windlass button to hold. */
  windlass?: WindlassMotion;
  /** The mooring line to take. */
  take?: LineCode;
  /** The mooring line to tighten. */
  tighten?: LineCode;
  /** Time back to its normal speed. */
  normalTime?: true;
  /** Switch the anchor alarm off. */
  silence?: true;
}
export interface Advice {
  id: AdviceId;
  act: AdviceAct;
  params: Record<string, number | string>;
  /** Shown at once, without waiting for the last text's time to be up. */
  urgent: boolean;
}

const URGENT: ReadonlySet<AdviceId> = new Set<AdviceId>([
  'castOff',
  'dragging',
  'clearPropeller',
  'turnOnSpot',
  'irons',
  'steerLand',
  'tack',
  'gybe',
  'reefMain',
  'easeJibToRoll',
  'reefJib',
]);
const STEERING: ReadonlySet<string> = new Set<AdviceId>(['steer', 'meet', 'tack', 'gybe']);

const at = (s: AppState): Point => [s.boat.eastM, s.boat.northM];

/** A row of the `sheets` and `reef` tables: from (° or kn), main, jib (%). */
type Row = [number, number, number];
const rows = (table: number[][]) => table as Row[];

/** Column `col`, linear between the rows by column 0, clamped at both ends. */
function lerp(table: number[][], x: number, col: 1 | 2): number {
  const [first, ...rest] = rows(table) as [Row, ...Row[]];
  let before = first;
  if (x <= before[0]) return before[col];
  for (const row of rest) {
    if (x <= row[0]) {
      return before[col] + ((x - before[0]) / (row[0] - before[0])) * (row[col] - before[col]);
    }
    before = row;
  }
  return before[col];
}
const to5 = (x: number) => Math.round(x / 5) * 5;

/** The sheet settings (%) for a true wind angle and wind speed. */
export function sheetFor(
  twa: number,
  twsKn: number,
  jibFurlPct: number,
): { main: number; jib: number } {
  const C = boat.captain;
  const a = Math.abs(twa);
  const ease = twsKn >= C.strongWindKn && a < 100 ? C.strongMainEasePct : 0;
  return {
    main: to5(lerp(C.sheets, a, 1) + ease),
    jib: Math.min(jibFurlPct < 90 ? C.rolledJibMaxPct : 100, to5(lerp(C.sheets, a, 2))),
  };
}

/** How much sail to carry (% out). `mainNow`: a reef taken is kept until the wind is `reefBackKn` below its row. */
export function reefFor(twsKn: number, mainNow: number): { main: number; jib: number } {
  const C = boat.captain;
  let sail = { main: 100, jib: 100 };
  for (const [fromKn, main, jib] of rows(C.reef)) {
    if (twsKn >= fromKn - (mainNow <= main && fromKn > 0 ? C.reefBackKn : 0)) sail = { main, jib };
  }
  return sail;
}

/** The heading that follows the plan: to the leg's end, never closer to the wind than 48°, nor deeper than 160°. */
function wantHeading(s: AppState, g: GoalState, l: GoalLeg): number {
  const C = boat.captain;
  const b = bearing(at(s), l.to);
  if (l.kind === 'motor' || g.memo.calm) return b;
  const twa = wrap180(g.windDeg - b);
  const a = Math.abs(twa);
  const side =
    l.kind === 'reach'
      ? Math.sign(twa) || 1
      : Math.sign(wrap180(g.windDeg - bearing(l.from, l.to)));
  if (a < C.upwindTwaDeg - 2) return wrap360(g.windDeg - side * (C.upwindTwaDeg - 2));
  if (a > C.downwindTwaDeg + 5) return wrap360(g.windDeg - side * (C.downwindTwaDeg + 5));
  return b;
}

/** Which way to turn, by how much and to where; the shown figures stay until they are 10° out. */
export function turnParams(
  g: GoalState,
  id: AdviceId,
  err: number,
  want: number,
): Record<string, number | string> {
  const side = err >= 0 ? 'starboard' : 'port';
  const deg = Math.max(5, to5(Math.abs(err)));
  const old = g.advice?.id === id ? g.advice.params : null;
  if (old && old.side === side && Math.abs(deg - Number(old.deg)) < 10) {
    return { side, deg: old.deg as number, hdg: old.hdg as string };
  }
  return { side, deg, hdg: String(to5(want) % 360).padStart(3, '0') };
}

/** What comes at the end of this leg, and in how many minutes. */
function nextParams(s: AppState, g: GoalState, l: GoalLeg): Record<string, number | string> {
  const next = g.legs[g.leg + 1];
  const min = Math.min(99, Math.round(distance(at(s), l.to) / Math.max(0.5, s.boat.speedMps) / 60));
  if (!next) return { turn: 'goal', min };
  const a = wrap180(g.windDeg - bearing(l.from, l.to));
  const b = wrap180(g.windDeg - bearing(next.from, next.to));
  if (Math.sign(a) === Math.sign(b)) return { turn: 'turn', min };
  return { turn: Math.abs(a) + Math.abs(b) < 180 ? 'tack' : 'gybe', min };
}

export type Draft = Omit<Advice, 'urgent'> & { side?: 1 | -1 };

export const signOf = (x: number): -1 | 0 | 1 => Math.sign(x) as -1 | 0 | 1;

/** The lines that hold her in the berth, in the order they are let go. */
const LET_GO: readonly (readonly [LineCode, AdviceId])[] = [
  ['ll', 'letGoLazy'],
  ['sp', 'letGoPort'],
  ['ss', 'letGoStarboard'],
];
export const CLEAR_PROPELLER: Draft = { id: 'clearPropeller', act: {}, params: {} };
const FENDERS_IN: Draft = { id: 'fendersIn', act: { fenders: false }, params: {} };
export const engineOn = (why: 'marina' | 'park' | 'calm' | 'narrow' | 'anchor'): Draft => ({
  id: 'engineOn',
  act: { engine: 'start' },
  params: { why },
});

/** Round a corner of the way through the marina with both thrusters, a little ahead. */
export function turnOnSpot(s: AppState, steer: number): Draft {
  const e = wrap180(steer - s.boat.headingDeg);
  return {
    id: 'turnOnSpot',
    act: { steer, lever: s.boat.speedMps > 1.1 ? 0 : 20, bow: signOf(e), stern: signOf(-e) },
    params: { side: e >= 0 ? 'starboard' : 'port' },
  };
}

/** Out of the marina under engine, point by point (PHASE_GOAL_SPEC 8.4). */
function leaveMarina(s: AppState, g: GoalState, exit: Point[]): Draft {
  if (s.lines.fouled) return CLEAR_PROPELLER;
  if (!s.engine.running) return engineOn('marina');
  for (const [code, id] of LET_GO) {
    if (s.lines.lines.some((l) => l.code === code)) return { id, act: { letGo: code }, params: {} };
  }
  if (g.memo.exit >= 3 && s.harbour.fendersOut) return FENDERS_IN;
  const next = exit[g.memo.exit] as Point;
  const from = exit[g.memo.exit - 1];
  // Between the made-up yachts there is no room to move on while she turns, nor to be set aside.
  const lane = exit !== areaExits()[s.harbour.place] ? from : undefined;
  const steer = lane ? laneSteer(s, lane, next) : bearing(at(s), next);
  const e = wrap180(steer - s.boat.headingDeg);
  const { speedMps } = s.boat;
  const round = lane ? turnInLane(s, g, e, lane, next) : null;
  if (round) return round;
  if (g.memo.exit > 0 && Math.abs(e) > (g.memo.last === 'turnOnSpot' ? 8 : 35)) {
    return turnOnSpot(s, steer);
  }
  // Out of the berth she soon has to stop: slowly, and with the wind behind her no lever at all.
  const slowly = !lane && exit !== areaExits()[s.harbour.place];
  const coasts = g.memo.last === 'motorOut' && g.advice?.params.how === 'coast';
  const [slow, fast] = boat.captain.berth.laneOutMps as [number, number];
  const coast = slowly && speedMps > (coasts ? slow : fast);
  // Straight into a strong wind that would leave her standing between the yachts.
  const ahead = Math.cos((s.wind.dirDeg - s.boat.headingDeg) * DEG) * s.wind.twsKn;
  const gentle = slowly && ahead < boat.captain.berth.laneAgainstKn;
  let lever = Math.abs(e) > 40 ? 20 : 30;
  if (gentle) lever = boat.captain.berth.slowLeverPct;
  if (coast) lever = 0;
  const bow = Math.abs(e) > 4 && speedMps < 1 ? signOf(e) : 0;
  return {
    id: 'motorOut',
    act: { steer, lever, ...(lane ? laneThrust(s, g, e, lane, next) : { bow }) },
    params: {
      ...turnParams(g, 'motorOut', e, steer),
      pct: lever,
      how: coast ? 'coast' : 'ahead',
      // Between the yachts the thrusters hold her until she is fast enough.
      ...(lane && speedMps < boat.captain.berth.laneThrustMps ? { help: 1 } : {}),
    },
  };
}

/** Open water into the wind, to roll the mainsail in or out head to wind. */
const clearUpwind = (s: AppState, m: number): boolean =>
  clearWay(at(s), goPoint(at(s), s.wind.dirDeg, m), 20);

/** Towards the wind under engine, before the mainsail is rolled away (`furl`) or out (`set`). */
function headUp(s: AppState, g: GoalState, steer: number, why: 'furl' | 'set'): Draft {
  const params = turnParams(g, 'headUp', wrap180(steer - s.boat.headingDeg), steer);
  return { id: 'headUp', act: { steer, lever: 30 }, params: { ...params, pct: 30, why } };
}

/** The engine on and the sails away, on the way to `want`; null once that is done (PHASE_GOAL_SPEC 8.4). */
export function underEngine(
  s: AppState,
  g: GoalState,
  want: number,
  why: 'park' | 'calm' | 'narrow',
): Draft | null {
  const c = s.controls;
  const wind = wrap360(s.wind.dirDeg);
  if (s.lines.fouled) return CLEAR_PROPELLER;
  if (!s.engine.running) return engineOn(why);
  if (c.ctl_jib_furl > 5) {
    return c.ctl_jib_sheet < 95
      ? { id: 'easeJibToRoll', act: { controls: { ctl_jib_sheet: 100 } }, params: { pct: 100 } }
      : { id: 'jibAway', act: { controls: { ctl_jib_furl: 0 } }, params: {} };
  }
  if (c.ctl_main_furl > 5) {
    // Parking she turns back from the wind afterwards: that takes a wide circle.
    const [e, n] = at(s);
    const wide = why !== 'park' || waterOk(e, n, boat.captain.park.turnRoomM);
    const room = wide && clearUpwind(s, 120);
    const abs = Math.abs(wrap180(wind - s.boat.headingDeg));
    if (room && abs > 30 && g.memo.last !== 'mainAway') return headUp(s, g, wind, 'furl');
    // Land close to windward: the sail is rolled away on the way she goes.
    return {
      id: 'mainAway',
      act: { controls: { ctl_main_furl: 0 }, steer: room ? wind : want, lever: 25 },
      params: { pct: 25 },
    };
  }
  return null;
}

/** Along the way under engine: the sails away, then ahead (PHASE_GOAL_SPEC 8.4). */
function motorAlong(s: AppState, g: GoalState, want: number): Draft {
  const first = underEngine(s, g, want, g.memo.calm ? 'calm' : 'narrow');
  if (first) return first;
  const lever = boat.captain.cruiseLeverPct;
  return {
    id: 'motorOn',
    act: { steer: want, lever },
    params: { ...turnParams(g, 'motorOn', wrap180(want - s.boat.headingDeg), want), pct: lever },
  };
}

/**
 * Where she comes round to before the last run: the first of `gates` with open water on the
 * straight line from the target, to the side the wind blows to; null when none has it.
 */
export function gateFor(g: GoalState): Point | null {
  const C = boat.captain;
  const target: Point = [g.target.eastM, g.target.northM];
  for (const [m, aside] of C.gates as [number, number][]) {
    const gate = goPoint(target, wrap360(g.windDeg + 180 + aside), m);
    if (clearWay(target, gate, C.gateClearM)) return gate;
  }
  return null;
}

/** The boat and the place she parks at, for the rules of PHASE_GOAL_SPEC 9.3. */
export function parkView(s: AppState, g: GoalState) {
  const target: Point = [g.target.eastM, g.target.northM];
  const here = at(s);
  const toTarget = bearing(here, target);
  return {
    target,
    gate: gateFor(g),
    toTarget,
    /** Metres from the bow to the target. */
    bowM: distance(boatPoint(s.boat, 'bow'), target),
    /** How far she is, seen from the target, from the side the wind blows to, degrees. */
    coneOff: Math.abs(wrap180(bearing(target, here) - g.windDeg - 180)),
    /** How far the bow points away from the target, degrees (+ = it lies to starboard). */
    err: wrap180(toTarget - s.boat.headingDeg),
  };
}

/** The chain she needs where she parks, whole metres (PT-31), never more than she can let out. */
function chainNeededM(s: AppState, g: GoalState): number {
  const { anchor } = s;
  const lies = anchor.phase === 'bottom' || anchor.phase === 'set';
  const depthM = lies
    ? depthAt(anchor.eastM, anchor.northM)
    : depthAt(g.target.eastM, g.target.northM);
  return Math.min(boat.captain.maxChainM, Math.ceil(scopeNeededM(depthM, g.twsKn)));
}

/** Whether her anchor lies (or hangs) at the goal's own place, and not somewhere on the way there. */
export function anchorAtGoal(s: AppState, target: { eastM: number; northM: number }): boolean {
  const { anchor } = s;
  const lies: Point =
    anchor.phase === 'hanging' ? boatPoint(s.boat, 'bow') : [anchor.eastM, anchor.northM];
  return distance(lies, [target.eastM, target.northM]) < boat.captain.arriveM;
}

/** The anchor is out: the chain, the engine astern to dig it in, then rest (PHASE_GOAL_SPEC 9.3). */
function anchored(s: AppState, g: GoalState): Draft {
  const P = boat.captain.park;
  const { anchor, engine } = s;
  // Dropped on the way, perhaps where it is too deep for her chain: not here.
  if (!anchorAtGoal(s, g.target)) return castOff(s);
  const need = chainNeededM(s, g);
  // A little more than needed: digging in, the anchor slides, often into deeper water.
  const enough = Math.min(boat.captain.maxChainM, need + P.chainSpareM);
  if (anchor.chainOutM < (g.memo.last === 'payOut' ? enough : need)) {
    if (anchor.phase === 'hanging') {
      return { id: 'anchorDown', act: { lever: 0, rudder: 0, windlass: 'down' }, params: {} };
    }
    const lever = s.boat.speedMps > -0.3 ? -P.slowLeverPct : 0;
    return { id: 'payOut', act: { windlass: 'down', rudder: 0, lever }, params: { m: enough } };
  }
  if (anchor.windlass !== 'off') {
    const m = Math.round(anchor.chainOutM);
    return { id: 'windlassOff', act: { windlass: 'off', lever: 0 }, params: { m } };
  }
  if (anchor.phase !== 'set' || g.memo.digS < P.digS) {
    if (!engine.running) return engineOn('park');
    return { id: 'digIn', act: { lever: P.digLeverPct, rudder: 0 }, params: {} };
  }
  if (engine.leverPct !== 0) return { id: 'neutral', act: { lever: 0 }, params: {} };
  if (anchor.dragging) return { id: 'dragging', act: { lever: 0 }, params: {} };
  if (anchor.alarm) return { id: 'silence', act: { silence: true }, params: { why: 'digging' } };
  return { id: 'parked', act: {}, params: { how: 'anchor' } };
}

/** Parking at anchor or on a buoy, from `parkM` on (PHASE_GOAL_SPEC 9.3). */
function park(s: AppState, g: GoalState, kind: 'anchor' | 'buoy'): Draft {
  const C = boat.captain;
  const P = C.park;
  const { engine } = s;
  const { speedMps: v, swayMps } = s.boat;
  if (s.anchor.phase !== 'stowed') return kind === 'anchor' ? anchored(s, g) : castOff(s);
  if (kind === 'buoy' && s.lines.lines.some((l) => l.code === 'bl')) {
    if (engine.leverPct !== 0) return { id: 'neutral', act: { lever: 0 }, params: {} };
    if (engine.running) return { id: 'engineOff', act: { engine: 'stop' }, params: {} };
    return { id: 'parked', act: {}, params: { how: 'buoy' } };
  }

  const { gate, toTarget, bowM, err } = parkView(s, g);
  const toGate = gate !== null && !g.memo.final;
  // With land in between, the corners of the way round it come first.
  const corner = g.leg < g.legs.length - 2 ? g.legs[g.leg]?.to : undefined;
  const steer = toGate ? bearing(at(s), corner ?? gate) : toTarget;
  const first = underEngine(s, g, steer, 'park');
  if (first) return first;
  if (toGate) {
    const lever = corner || distance(at(s), gate) > P.gateFarM ? 35 : v > 1.2 ? 0 : 20;
    const params = turnParams(g, 'toGate', wrap180(steer - s.boat.headingDeg), steer);
    return {
      id: 'toGate',
      act: { steer, lever },
      params: { ...params, pct: lever, ...(lever === 0 ? { how: 'coast' } : {}) },
    };
  }
  if (g.memo.stop) {
    const twa = wrap180(s.wind.dirDeg - s.boat.headingDeg);
    const moving = kind === 'buoy' ? Math.hypot(v, swayMps) : Math.abs(v);
    const limit = g.memo.last === 'anchorDown' ? P.anchorKeepMps : P.stopSpeedMps[kind];
    if (moving > limit) {
      const lever = v > 0.12 ? P.stopLeverPct : v < -0.12 ? P.slowLeverPct : 0;
      const how = lever > 0 ? 'ahead' : lever < 0 ? 'astern' : 'wait';
      const bow = Math.abs(twa) > 4 ? signOf(twa) : 0;
      return { id: 'stop', act: { lever, rudder: 0, bow }, params: { how, bow, why: kind } };
    }
    return kind === 'buoy'
      ? { id: 'takeBuoy', act: { lever: 0, take: 'bl' }, params: {} }
      : { id: 'anchorDown', act: { lever: 0, rudder: 0, windlass: 'down' }, params: {} };
  }
  // The speed wanted this far off, and how much above it she may run before the engine goes astern.
  const [, wanted, over] = (P.approach as Row[]).find(([fromM]) => bowM > fromM) ?? [0, 0, 0];
  const ahead = g.twsKn >= C.strongWindKn ? P.slowLeverWindyPct : P.slowLeverPct;
  const lever = v < wanted - 0.1 ? ahead : v > wanted + over ? -P.slowLeverPct : 0;
  const how = lever > 0 ? 'ahead' : lever < 0 ? 'astern' : 'coast';
  return {
    id: 'approach',
    act: { steer, lever, bow: Math.abs(err) > 6 && v < 0.8 ? signOf(err) : 0 },
    params: { ...turnParams(g, 'approach', err, steer), pct: Math.abs(lever), how },
  };
}

/** What holds her off the way goes first: the line ashore or on the buoy, then the anchor. */
export function castOff(s: AppState): Draft {
  const line = (['sl', 'bl'] as const).find((code) => s.lines.lines.some((l) => l.code === code));
  if (line) {
    return {
      id: 'castOff',
      act: { letGo: line },
      params: { how: line === 'sl' ? 'shore' : 'buoy' },
    };
  }
  return s.anchor.phase === 'stowed' ? { id: 'noWay', act: {}, params: {} } : weigh(s);
}

/** How hard the chain pulls, as a share of what the windlass can. */
function chainPullShare(s: AppState): number {
  const { surgeN, sideN } = chainForces(s.anchor, s.boat, SEABED_ENV);
  return Math.hypot(surgeN, sideN) / boat.physics.anchor.windlassMaxPullN;
}

/**
 * The anchor up (PT-92): the engine brings her to it, slowly, and the windlass only takes in the
 * chain that hangs loose. Off the bottom it comes up by itself, with the engine in neutral.
 */
function weigh(s: AppState): Draft {
  const { anchor, engine } = s;
  if (s.lines.fouled) return CLEAR_PROPELLER;
  if (!engine.running) return engineOn('anchor');
  if (anchor.phase === 'hanging') {
    return { id: 'weigh', act: { windlass: 'up', lever: 0 }, params: { how: 'up' } };
  }
  const W = boat.captain.weigh;
  const there: Point = [anchor.eastM, anchor.northM];
  const steer = bearing(at(s), there);
  const v = s.boat.speedMps;
  const over = distance(at(s), there) < W.overM;
  const lever = over || v > W.maxMps ? 0 : engine.leverPct > 0 || v < W.minMps ? W.leverPct : 0;
  const params = { hdg: String(to5(steer) % 360).padStart(3, '0'), pct: lever };
  // Pulled too hard it switched itself off: the chain has to hang loose before he asks for it again.
  if (anchor.cutOut && chainPullShare(s) > W.looseShare) {
    return {
      id: 'weigh',
      act: { steer, lever, windlass: 'off' },
      params: { ...params, how: 'tight' },
    };
  }
  const how = lever > 0 ? 'ahead' : 'coast';
  return { id: 'weigh', act: { steer, lever, windlass: 'up' }, params: { ...params, how } };
}

/**
 * Parked at anchor, he goes on watching it: the anchor may slip later. He speaks when the alarm
 * rings, not when it slides a little as she swings, and then until it has held for `holdS`, also
 * with the alarm switched off.
 */
function anchorWatch({ anchor }: AppState, { last, heldS }: GoalMemo): Draft {
  if ((anchor.alarm || last === 'dragging') && heldS < boat.captain.park.holdS) {
    return { id: 'dragging', act: {}, params: {} };
  }
  if (anchor.alarm) return { id: 'silence', act: { silence: true }, params: { why: 'slipped' } };
  return { id: 'parked', act: {}, params: { how: 'anchor' } };
}

/** The rules of PHASE_GOAL_SPEC 7.3, 8.4 and 9.3, in their order. */
function choose(s: AppState, g: GoalState): Draft {
  if (g.done) {
    return g.target.kind === 'anchor'
      ? anchorWatch(s, g.memo)
      : { id: 'arrived', act: {}, params: {} };
  }
  const leg = g.legs[g.leg];
  if (!leg) return { id: 'noWay', act: {}, params: {} };
  if (g.memo.tied) return castOff(s);
  if (g.memo.park && g.target.kind === 'berth') return berthDraft(s, g);
  const exit = exitOf(s);
  if (exit && !g.memo.out) return leaveMarina(s, g, exit);
  if (exit && s.harbour.fendersOut) return FENDERS_IN;
  if (g.memo.park && g.target.kind !== 'point' && g.target.kind !== 'berth')
    return park(s, g, g.target.kind);
  const C = boat.captain;
  const c = s.controls;
  const { last } = g.memo;
  const motor = leg.kind === 'motor' || g.memo.calm;
  const engine = s.engine;
  const pushing = engine.running && engine.leverPct > 10;
  const heading = s.boat.headingDeg;
  const wind = s.wind.dirDeg;
  const v = mpsToKn(s.boat.speedMps);
  const twa = wrap180(wind - heading);
  const abs = Math.abs(twa);
  const want = wantHeading(s, g, leg);
  const err = wrap180(want - heading);
  const wantTwa = wrap180(wind - want);
  const reef = reefFor(g.twsKn, c.ctl_main_furl);
  const tackMin = g.twsKn < C.tackMinKn.lightBelowKn ? C.tackMinKn.light : C.tackMinKn.normal;
  const sail = (id: AdviceId, controls: Partial<Controls>, pct: number): Draft => ({
    id,
    act: { controls },
    params: { pct },
  });
  const turn = (id: AdviceId): Draft => ({
    id,
    act: { steer: want },
    params: turnParams(g, id, err, want),
  });
  const awayFromWind = wrap360(wind - Math.sign(twa) * 65);

  // Stopped with the bow in the wind, then out of it and gaining speed; not under engine.
  // With no sail up the wind cannot help her: the sails, or the engine, come first.
  const bare = c.ctl_main_furl < 20 && c.ctl_jib_furl < 20;
  const bySail = !pushing && !motor && !bare;
  const yaw = s.boat.yawRateDegS;
  // Slow after a tack, but still going ahead and turning out of the wind: she gets through by herself.
  const turningOut = v > 0 && -Math.sign(twa) * yaw > C.turningOutDegS;
  if (bySail && ((v < 1 && abs < 35 && !turningOut) || (last === 'irons' && abs < 45 && v < 2))) {
    const side = last === 'irons' ? g.memo.side : twa >= 0 ? 1 : -1;
    return {
      id: 'irons',
      act: { rudder: side * 30, controls: { ctl_mainsheet: 60, ctl_jib_sheet: 60 } },
      params: { side: side > 0 ? 'starboard' : 'port' },
      side,
    };
  }
  if (bySail && (last === 'irons' || last === 'fallOff') && v < tackMin) {
    const sheets = sheetFor(65, g.twsKn, c.ctl_jib_furl);
    const controls = { ctl_mainsheet: sheets.main, ctl_jib_sheet: sheets.jib };
    return {
      id: 'fallOff',
      act: v < 0.2 ? { rudder: 0, controls } : { steer: awayFromWind, controls },
      params: {},
    };
  }

  // Land or a rock ahead.
  if (
    s.boat.speedMps > 0.5 &&
    Math.abs(err) > C.steerOnDeg &&
    Math.sign(wantTwa) === Math.sign(twa)
  ) {
    const ahead = Math.max(C.landAheadMinM, s.boat.speedMps * C.landAheadS);
    if (!clearWay(at(s), goPoint(at(s), heading, ahead), C.landAheadClearM)) {
      return turn('steerLand');
    }
  }

  // Under engine; then the mainsail out again, before the engine stops.
  if (motor) return motorAlong(s, g, want);
  // Lying still she does not answer the wheel: a little speed before the mainsail comes out.
  if (engine.running && bare && v < (last === 'wayOn' ? 2 : 1) && !(pushing && last !== 'wayOn')) {
    const steer = wrap360(wind - Math.sign(twa) * 25);
    const W = boat.captain.weigh;
    const lever = g.twsKn >= C.strongWindKn ? W.wayOnWindyPct : W.wayOnPct;
    return {
      id: 'wayOn',
      act: { steer, lever },
      params: { ...turnParams(g, 'wayOn', wrap180(steer - heading), steer), pct: lever },
    };
  }
  const { main } = reefFor(g.twsKn, 100);
  // Once he has asked for it, he waits until nearly all of it is out before she turns away.
  if (engine.running && c.ctl_main_furl < (last === 'mainOut' ? main - 8 : 20)) {
    if (abs > 35 && last !== 'mainOut' && clearUpwind(s, 150)) {
      return headUp(s, g, wrap360(wind - Math.sign(twa) * 25), 'set');
    }
    return sail('mainOut', { ctl_main_furl: main, ctl_mainsheet: 30 }, main);
  }

  // Less sail.
  if (c.ctl_main_furl > reef.main + 8) {
    return sail('reefMain', { ctl_main_furl: reef.main }, reef.main);
  }
  if (c.ctl_jib_furl > reef.jib + 8) {
    return c.ctl_jib_sheet < 95
      ? sail('easeJibToRoll', { ctl_jib_sheet: 100 }, 100)
      : sail('reefJib', { ctl_jib_furl: reef.jib }, reef.jib);
  }

  // Steering.
  const steering = last !== null && STEERING.has(last);
  if (Math.abs(err) > (steering ? C.steerOffDeg : C.steerOnDeg)) {
    const cross = Math.sign(wantTwa) !== Math.sign(twa) && Math.abs(err) > C.steerOnDeg;
    const via = cross ? (abs + Math.abs(wantTwa) < 180 ? 'tack' : 'gybe') : null;
    if (via === 'gybe' && c.ctl_mainsheet > 15) return sail('gybePrepare', { ctl_mainsheet: 5 }, 5);
    if (via === 'tack' && !pushing && v < tackMin && abs > 38 && !steering) {
      return { id: 'gainSpeed', act: { steer: awayFromWind }, params: {} };
    }
    if (
      s.autopilot.mode === 'off' &&
      steering &&
      Math.abs(c.ctl_rudder) > 3 &&
      Math.sign(yaw) === Math.sign(err) &&
      Math.abs(err) < 3 * Math.abs(yaw)
    ) {
      return turn('meet');
    }
    return turn(via ?? 'steer');
  }

  // Sails out, then their sheets.
  if (c.ctl_main_furl < reef.main - 20) {
    return sail('mainOut', { ctl_main_furl: reef.main }, reef.main);
  }
  if (c.ctl_jib_furl < reef.jib - 20) {
    return sail('jibOut', { ctl_jib_furl: reef.jib, ctl_jib_sheet: 30 }, reef.jib);
  }
  const sheets = sheetFor(wantTwa, g.twsKn, c.ctl_jib_furl);
  const mainOff = sheets.main - c.ctl_mainsheet;
  if (Math.abs(mainOff) > (last === 'easeMain' || last === 'trimMain' ? 3 : 12)) {
    const id = mainOff > 0 ? 'easeMain' : 'trimMain';
    return sail(id, { ctl_mainsheet: sheets.main }, sheets.main);
  }
  const jibOff = sheets.jib - c.ctl_jib_sheet;
  if (Math.abs(jibOff) > (last === 'easeJib' || last === 'trimJib' ? 3 : 20)) {
    const id = jibOff > 0 ? 'easeJib' : 'trimJib';
    return sail(id, { ctl_jib_sheet: sheets.jib }, sheets.jib);
  }
  if (engine.running) {
    return engine.leverPct !== 0
      ? { id: 'leverZero', act: { lever: 0 }, params: {} }
      : { id: 'engineOff', act: { engine: 'stop' }, params: {} };
  }
  return { id: 'good', act: { steer: want }, params: nextParams(s, g, leg) };
}

const same = (a: Advice, b: Advice): boolean =>
  a.id === b.id &&
  JSON.stringify(a.params) === JSON.stringify(b.params) &&
  JSON.stringify(a.act) === JSON.stringify(b.act);

/** The push he asked for is done: he says so at once, or she turns too far. */
const pushDone = (now: Draft, before: Advice | null): boolean =>
  now.act.pushS === undefined && before?.act.pushS !== undefined;

/** The instruction for this moment, and what the captain remembers of it. */
export function adviseCaptain(s: AppState, g: GoalState): { advice: Advice; memo: GoalMemo } {
  const { side = g.memo.side, ...draft } = choose(s, g);
  const advice: Advice = { ...draft, urgent: URGENT.has(draft.id) || pushDone(draft, g.advice) };
  return {
    advice: g.advice && same(g.advice, advice) ? g.advice : advice,
    memo:
      g.memo.last === advice.id && g.memo.side === side
        ? g.memo
        : { ...g.memo, last: advice.id, side },
  };
}
