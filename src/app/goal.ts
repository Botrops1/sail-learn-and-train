import { wrap180, wrap360 } from '../model/angles';
import { boat, isDinghy } from '../model/boat';
import {
  bearing,
  clearWay,
  distance,
  legsBetween,
  waterOk,
  type GoalKind,
  type LegKind,
  type Point,
} from '../model/route';
import { adviseCaptain, type Advice } from './captainAdvice';
import type { AppState } from './store';

export type { GoalKind } from '../model/route';

/**
 * The goal the learner sails to and the way there (PHASE_GOAL_SPEC 4, 6.3), pure: planned when it
 * is set, sailed leg by leg, planned again when the wind turns or she leaves the way. All times
 * are the rig clock's, so a time-lapse frame of many slices works like many frames.
 */

/** `id` null: tapped on the map. */
export interface GoalTarget {
  id: string | null;
  kind: GoalKind;
  eastM: number;
  northM: number;
}
/** `way`: the index in `GoalState.way` of the corner this leg leads to. */
export interface GoalLeg {
  from: Point;
  to: Point;
  kind: LegKind;
  way: number;
}
/** What the captain remembers between two steps: the last advice, and the side to turn in irons. */
export interface GoalMemo {
  last: string | null;
  side: 1 | -1;
  calm: boolean;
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

const at = (s: AppState): Point => [s.boat.eastM, s.boat.northM];
const targetPoint = (g: GoalState): Point => [g.target.eastM, g.target.northM];

/** Whether a goal may exist in this state: Sail freely, on the Hanse, with no exercise. */
export function goalAllowed(s: Pick<AppState, 'exercise' | 'appMode'>): boolean {
  return s.exercise === null && !isDinghy() && (s.appMode === 'easy' || s.appMode === 'realistic');
}

/** M130: straight there, or no way. M132 replaces the body by `around(from, to)`. */
const findWay = (from: Point, to: Point): Point[] =>
  clearWay(from, to, boat.captain.boardClearM) ? [to] : [];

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
    hug: false,
    replans: 0,
    done: distance(at(s), [target.eastM, target.northM]) < boat.captain.arriveM,
    memo: EMPTY_MEMO,
    advice: null,
  });
  return withAdvice(s, planned);
}

/** The legs from where she is now, in the goal's wind; the corners stay while the next is in reach. */
export function replan(s: AppState, g: GoalState): GoalState {
  const here = at(s);
  const next = g.way[0];
  const way =
    next && clearWay(here, next, boat.captain.boardClearM) ? g.way : findWay(here, targetPoint(g));
  const legs: GoalLeg[] = [];
  let from = here;
  way.forEach((corner, i) => {
    for (const l of legsBetween(from, corner, g.windDeg, i === 0 ? headingTack(s, g.windDeg) : 0)) {
      legs.push({ ...l, from, way: i });
      from = l.to;
    }
  });
  return { ...g, way, legs, leg: 0, planWindDeg: g.windDeg, offS: 0, checkS: 0, hug: false };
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

/** The way, `dt` seconds on (PHASE_GOAL_SPEC 6.3, steps 1 to 7). */
function stepWay(s: AppState, before: GoalState, dt: number): GoalState {
  const C = boat.captain;
  // 1. The wind, smoothed.
  const a = Math.min(1, dt / C.windLagS);
  const g: GoalState = {
    ...before,
    windDeg: wrap360(before.windDeg + a * wrap180(s.wind.dirDeg - before.windDeg)),
    twsKn: before.twsKn + a * (s.wind.twsKn - before.twsKn),
  };
  const here = at(s);
  // 2. Arrived.
  if (distance(here, targetPoint(g)) < C.arriveM) return { ...g, done: true };
  // 3. No way: try again now and then.
  const l = g.legs[g.leg];
  if (!l) {
    const checkS = g.checkS + dt;
    return checkS >= RETRY_S ? replan(s, g) : { ...g, checkS };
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
