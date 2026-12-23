import { wrap180, wrap360 } from '../model/angles';
import { boat, isDinghy } from '../model/boat';
import {
  areaExits,
  around,
  bearing,
  clearWay,
  distance,
  legsBetween,
  waterOk,
  type GoalKind,
  type Leg,
  type LegKind,
  type Point,
} from '../model/route';
import { adviseCaptain, type Advice } from './captainAdvice';
import type { AppState } from './store';

export type { GoalKind } from '../model/route';

/**
 * The goal the learner sails to and the way there (PHASE_GOAL_SPEC 4, 6.3, 8.3), pure: out of the
 * marina, round land, planned when it is set, sailed leg by leg, planned again when the wind turns
 * or she leaves the way. All times are the rig clock's, so a time-lapse frame of many slices works
 * like many frames.
 */

/** `id` null: tapped on the map. */
export interface GoalTarget {
  id: string | null;
  kind: GoalKind;
  eastM: number;
  northM: number;
}
/** `way`: the index in `GoalState.way` of the corner this leg leads to; -1: a leg out of the marina. */
export interface GoalLeg {
  from: Point;
  to: Point;
  kind: LegKind;
  way: number;
}
/** What is remembered between two steps. */
export interface GoalMemo {
  /** The last advice, and the side to turn in irons. */
  last: string | null;
  side: 1 | -1;
  /** Too little wind to sail. */
  calm: boolean;
  /** The point of the marina's way out she goes to, and whether she is out (or was never in). */
  exit: number;
  out: boolean;
  tied: boolean;
  park: boolean;
  final: boolean;
  stop: boolean;
  digS: number;
}
export interface GoalState {
  target: GoalTarget;
  /** The corners round land, the target last; [] = no way. */
  way: Point[];
  /** What is drawn and sailed; [] = no way. */
  legs: GoalLeg[];
  /** Index of the leg being sailed. */
  leg: number;
  /** The goal's own smoothed wind, so that a gust does not redraw the line. */
  windDeg: number;
  twsKn: number;
  /** The wind the legs were planned for. */
  planWindDeg: number;
  /** Seconds off the plan. */
  offS: number;
  checkS: number;
  /** Where she was when the way was last looked for. */
  triedAt: Point;
  /** Land or a rock lies on the straight line to the leg's end. */
  hug: boolean;
  replans: number;
  done: boolean;
  memo: GoalMemo;
  /** What the captain says now (`captainAdvice.ts`); null only while the goal is being made. */
  advice: Advice | null;
}

const EMPTY_MEMO: GoalMemo = {
  last: null,
  side: 1,
  calm: false,
  exit: 0,
  out: true,
  tied: false,
  park: false,
  final: false,
  stop: false,
  digS: 0,
};

/** Seconds between two looks at the line ahead, and between two tries while there is no way. */
const LOOK_AHEAD_S = 2;
const RETRY_S = 5;
/** A search that finds no way takes long, so the next one waits until she is this far on, metres. */
const RETRY_M = 200;
/** She has passed a point of the marina's way out from this near, metres. */
const EXIT_PASSED_M = 14;
/** Further than this from the way out she is no longer in the marina, metres. */
const EXIT_LEFT_M = 60;

const at = (s: AppState): Point => [s.boat.eastM, s.boat.northM];
const targetPoint = (g: GoalState): Point => [g.target.eastM, g.target.northM];

/** Whether a goal may exist in this state: Sail freely, on the Hanse, with no exercise. */
export function goalAllowed(s: Pick<AppState, 'exercise' | 'appMode'>): boolean {
  return s.exercise === null && !isDinghy() && (s.appMode === 'easy' || s.appMode === 'realistic');
}

const findWay = (from: Point, to: Point): Point[] => around(from, to) ?? [];

/** The way out of the marina she is in, point by point; none in any other place. */
export const exitOf = (s: AppState): Point[] | undefined => areaExits()[s.harbour.place];

const nowCalm = (before: boolean, twsKn: number): boolean => {
  const { belowKn, aboveKn } = boat.captain.calm;
  return before ? twsKn <= aboveKn : twsKn < belowKn;
};

/** Metres from `p` to the line from `a` to `b`. */
function fromLine(p: Point, a: Point, b: Point): number {
  const length = distance(a, b);
  const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (length * length);
  const k = Math.max(0, Math.min(1, t));
  return distance(p, [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
}

/** Whether a new goal finds her still in the marina, and which point of the way out comes next. */
function exitMemo(s: AppState): Pick<GoalMemo, 'out' | 'exit'> {
  const exit = exitOf(s);
  const here = at(s);
  if (
    !exit ||
    (waterOk(here[0], here[1], boat.captain.tightClearM) &&
      exit.slice(0, -1).every((p) => distance(here, p) > EXIT_LEFT_M))
  ) {
    return { out: true, exit: 0 };
  }
  if (s.lines.lines.length > 0) return { out: false, exit: 0 };
  let nearest = { index: 0, d: distance(here, exit[0] as Point) };
  for (let i = 1; i < exit.length; i += 1) {
    const d = fromLine(here, exit[i - 1] as Point, exit[i] as Point);
    if (d < nearest.d) nearest = { index: i, d };
  }
  return { out: false, exit: nearest.index };
}

const headingTack = (s: AppState, windDeg: number): -1 | 0 | 1 =>
  s.boat.speedMps > 1 ? (Math.sign(wrap180(windDeg - s.boat.headingDeg)) as -1 | 0 | 1) : 0;

const withAdvice = (s: AppState, g: GoalState): GoalState => ({ ...g, ...adviseCaptain(s, g) });

export function newGoal(s: AppState, target: GoalTarget): GoalState {
  const windDeg = wrap360(s.wind.dirDeg);
  const planned = replan(s, {
    target,
    way: [],
    legs: [],
    leg: 0,
    windDeg,
    twsKn: s.wind.twsKn,
    planWindDeg: windDeg,
    offS: 0,
    checkS: 0,
    triedAt: at(s),
    hug: false,
    replans: 0,
    done: distance(at(s), [target.eastM, target.northM]) < boat.captain.arriveM,
    memo: { ...EMPTY_MEMO, ...exitMemo(s), calm: nowCalm(false, s.wind.twsKn) },
    advice: null,
  });
  return withAdvice(s, planned);
}

/** The goal of a boat that has just been tied up: from the first point of the way out. */
export function tiedGoal(s: AppState): GoalState | null {
  const g = s.goal;
  if (g === null || g.done || g.memo.out) return g;
  return withAdvice(s, { ...g, leg: 0, memo: { ...g.memo, exit: 0, last: null } });
}

/**
 * The legs from where she is now, in the goal's wind; the corners stay while the next is in reach.
 * In a marina the way out comes first, under engine; in a calm all of it is under engine.
 */
export function replan(s: AppState, g: GoalState): GoalState {
  const here = at(s);
  const { calm, out } = g.memo;
  const exit = out ? [] : (exitOf(s) ?? []);
  const start = exit[exit.length - 1] ?? here;
  const next = g.way[0];
  const way =
    out && next && clearWay(here, next, boat.captain.tightClearM)
      ? g.way
      : findWay(start, targetPoint(g));
  const legs: GoalLeg[] = [];
  let from = here;
  if (way.length > 0) {
    for (const to of exit) {
      legs.push({ from, to, kind: 'motor', way: -1 });
      from = to;
    }
  }
  way.forEach((corner, i) => {
    const tack = i === 0 && out ? headingTack(s, g.windDeg) : 0;
    const pieces: Leg[] = calm
      ? [{ to: corner, kind: 'motor' }]
      : legsBetween(from, corner, g.windDeg, tack);
    for (const l of pieces) {
      legs.push({ ...l, from, way: i });
      from = l.to;
    }
  });
  const leg = out ? 0 : g.memo.exit;
  return {
    ...g,
    way,
    legs,
    leg,
    planWindDeg: g.windDeg,
    offS: 0,
    checkS: 0,
    triedAt: here,
    hug: false,
  };
}

/** The boat's place on a leg: metres along it and to the right of it. */
function onLeg(here: Point, l: GoalLeg): { along: number; cross: number; length: number } {
  const b = (bearing(l.from, l.to) * Math.PI) / 180;
  const x = here[0] - l.from[0];
  const y = here[1] - l.from[1];
  return {
    along: x * Math.sin(b) + y * Math.cos(b),
    cross: x * Math.cos(b) - y * Math.sin(b),
    length: distance(l.from, l.to),
  };
}

/** `s.goal` advanced by the time between the two states, with the captain's advice (PHASE_GOAL_SPEC 4.4). */
export function stepGoal(prev: AppState, s: AppState): GoalState | null {
  const before = s.goal;
  const dt = s.rig.timeS - prev.rig.timeS;
  if (before === null || before.done || !(dt > 0)) return before;
  return withAdvice(s, stepWay(s, before, dt));
}

/** On the way out of the marina: the next point, and out of it a new plan from where she is. */
function stepExit(s: AppState, g: GoalState): GoalState {
  const exit = exitOf(s) ?? [];
  const here = at(s);
  const next = exit[g.memo.exit];
  const before = exit[g.memo.exit - 1];
  // The last point lies in open water: beyond it she is out, however far to the side she passed.
  const beyond =
    before !== undefined &&
    next !== undefined &&
    g.memo.exit === exit.length - 1 &&
    waterOk(here[0], here[1], boat.captain.tightClearM) &&
    Math.abs(wrap180(bearing(next, here) - bearing(before, next))) < 90;
  const passed = beyond || (next !== undefined && distance(here, next) < EXIT_PASSED_M);
  const index = g.memo.exit + (passed ? 1 : 0);
  const out =
    index >= exit.length ||
    (exit.length === 1 && waterOk(here[0], here[1], boat.captain.tightClearM));
  if (out) return replan(s, { ...g, memo: { ...g.memo, exit: index, out } });
  if (!passed) return g;
  return { ...g, leg: g.legs.length > 0 ? index : 0, memo: { ...g.memo, exit: index } };
}

/** The way, `dt` seconds on (PHASE_GOAL_SPEC 6.3, steps 1 to 7). */
function stepWay(s: AppState, before: GoalState, dt: number): GoalState {
  const C = boat.captain;
  // 1. The wind, smoothed.
  const a = Math.min(1, dt / C.windLagS);
  let g: GoalState = {
    ...before,
    windDeg: wrap360(before.windDeg + a * wrap180(s.wind.dirDeg - before.windDeg)),
    twsKn: before.twsKn + a * (s.wind.twsKn - before.twsKn),
  };
  const here = at(s);
  // Too little wind to sail, or enough again: another plan, but not on the way out of a marina.
  const calm = nowCalm(g.memo.calm, g.twsKn);
  if (calm !== g.memo.calm) {
    g = { ...g, memo: { ...g.memo, calm } };
    if (g.memo.out) g = replan(s, g);
  }
  if (!g.memo.out) return stepExit(s, g);
  // 2. Arrived.
  if (distance(here, targetPoint(g)) < C.arriveM) return { ...g, done: true };
  // 3. No way: try again now and then.
  const l = g.legs[g.leg];
  if (!l) {
    const checkS = g.checkS + dt;
    return checkS >= RETRY_S && distance(here, g.triedAt) >= RETRY_M
      ? replan(s, g)
      : { ...g, checkS };
  }
  // 4. The next leg.
  const { along, cross, length } = onLeg(here, l);
  const toEnd = distance(here, l.to);
  const next = g.legs[g.leg + 1];
  if (next && (along >= length - Math.max(0, s.boat.speedMps * C.passLeadS) || toEnd < C.passM)) {
    const passed = { ...g, leg: g.leg + 1, offS: 0 };
    if (next.way === l.way) return passed;
    return {
      ...passed,
      way: g.way.slice(1),
      legs: g.legs.map((other) => ({ ...other, way: other.way - 1 })),
    };
  }
  // 5. Is the line ahead still clear?
  g.checkS += dt;
  if (g.checkS > LOOK_AHEAD_S) {
    g.checkS = 0;
    g.hug = l.kind !== 'motor' && toEnd > 40 && !clearWay(here, l.to, C.hugClearM);
  }
  // 6. Off the plan?
  const twaTo = Math.abs(wrap180(g.windDeg - bearing(here, l.to)));
  const off =
    g.hug ||
    Math.abs(cross) > C.replanCrossM ||
    Math.abs(wrap180(g.windDeg - g.planWindDeg)) > C.replanWindDeg ||
    (l.kind !== 'motor' &&
      toEnd > 60 &&
      (twaTo < C.upwindTwaDeg - C.replanAngleDeg ||
        twaTo > C.downwindTwaDeg + C.replanAngleDeg + 4));
  // 7. Off it for a while: plan again from here.
  g.offS = off ? g.offS + dt : 0;
  return g.offS > C.replanAfterS ? { ...replan(s, g), replans: g.replans + 1 } : g;
}

/** Why a point cannot be a goal: too close to land (or off the map), or she is there already. */
export function goalProblem(s: AppState, eastM: number, northM: number): 'land' | 'near' | null {
  if (!waterOk(eastM, northM, boat.captain.tightClearM)) return 'land';
  return distance(at(s), [eastM, northM]) < boat.captain.arriveM ? 'near' : null;
}

/** How often she still turns through the wind (tacks or gybes) on the legs from here on. */
export function turnsLeft(g: GoalState): number {
  let turns = 0;
  let tack = 0;
  for (const l of g.legs.slice(g.leg)) {
    const side = Math.sign(wrap180(g.windDeg - bearing(l.from, l.to)));
    if (tack !== 0 && side !== 0 && side !== tack) turns += 1;
    if (side !== 0) tack = side;
  }
  return turns;
}

/** The way still to sail: the boat's foot on the current leg, then the end of each leg. */
export function wayAhead(s: AppState): Point[] {
  const g = s.goal;
  const l = g?.legs[g.leg];
  if (!g || !l) return [];
  const { along, length } = onLeg(at(s), l);
  const k = length === 0 ? 0 : Math.max(0, Math.min(length, along)) / length;
  const foot: Point = [
    l.from[0] + (l.to[0] - l.from[0]) * k,
    l.from[1] + (l.to[1] - l.from[1]) * k,
  ];
  return [foot, ...g.legs.slice(g.leg).map((leg) => leg.to)];
}

/** Whether the dotted way is drawn: switched on for this ropes mode, and not there yet. */
export function wayShown(s: AppState): boolean {
  return s.goal !== null && !s.goal.done && s.settings.showWay[s.settings.ropesMode];
}
