import { wrap180, wrap360 } from '../model/angles';
import { berthOf } from '../model/berth';
import { boat, isDinghy } from '../model/boat';
import {
  areaExits,
  areaGoals,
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
import { adviseCaptain, anchorAtGoal, gateFor, parkView, type Advice } from './captainAdvice';
import { berthOfGoal, berthTarget, stepBerth, type BerthStage } from './berthAdvice';
import type { AppState } from './store';

export type { GoalKind } from '../model/route';

/**
 * The goal the learner sails to and the way there (PHASE_GOAL_SPEC 4, 6.3, 8.3, 9.2), pure: out of the
 * marina, round land, at last to the anchor's place or the buoy, planned when it is set, sailed leg by leg, planned again when the wind turns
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
/** `way`: the index in `GoalState.way` of the corner this leg leads to; -1: a leg out of the marina or of the approach when parking. */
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
  /** She still lies at anchor or on a line from before. */
  tied: boolean;
  /** Parking: near the anchor's place or the buoy; on the last run against the wind; stopping there. */
  park: boolean;
  final: boolean;
  stop: boolean;
  /** Into a berth: the next point of the way in, and how far she has got. */
  wayIn: number;
  stage: BerthStage;
  /** Seconds the thrusters have pushed as he asked, and the pause after a push. */
  pushedS: number;
  restS: number;
  /** Seconds the engine has pulled the anchor into the bottom. */
  digS: number;
  /** Parked, after the anchor slipped: seconds it has held again. */
  heldS: number;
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
  wayIn: 0,
  stage: 'in',
  pushedS: 0,
  restS: 0,
  digS: 0,
  heldS: 0,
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

/**
 * How near a point of the way out counts as passed, metres. In the made-up marina she turns on the first
 * one: it is passed only where she comes to rest near it, clear of the yachts beside the berth.
 */
function passedM(s: AppState, g: GoalState): number {
  if (g.memo.exit > 0 || areaExits()[s.harbour.place]?.length !== 0) return EXIT_PASSED_M;
  const C = boat.captain.berth;
  const v = Math.max(0, s.boat.speedMps);
  return Math.min(EXIT_PASSED_M, C.laneTurnM + v * C.stopReactS + (v * v) / (2 * C.stopMps2));
}

const at = (s: AppState): Point => [s.boat.eastM, s.boat.northM];
const targetPoint = (g: GoalState): Point => [g.target.eastM, g.target.northM];
/** Where the way over open water ends: the goal, or for a berth the way into its marina. */
const wayEnd = (s: AppState, g: GoalState): Point =>
  berthOfGoal(s, g.target)?.way[0] ?? targetPoint(g);

/** Whether a goal may exist in this state: Sail freely, on the Hanse, with no exercise. */
export function goalAllowed(s: Pick<AppState, 'exercise' | 'appMode'>): boolean {
  return s.exercise === null && !isDinghy() && (s.appMode === 'easy' || s.appMode === 'realistic');
}

const findWay = (from: Point, to: Point): Point[] => around(from, to) ?? [];

/**
 * The way out of the marina she is in, point by point; none in any other place. The made-up marina has
 * several layouts: there it is the way into our berth the other way round.
 */
export function exitOf(s: AppState): Point[] | undefined {
  const exit = areaExits()[s.harbour.place];
  if (exit?.length !== 0) return exit;
  return [...(berthOf(s.harbour.place, s.harbour)?.way ?? [])].reverse();
}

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

/** The advice for this moment; `parked` ends the goal. */
function withAdvice(s: AppState, g: GoalState): GoalState {
  const said = adviseCaptain(s, g);
  return { ...g, ...said, done: g.done || said.advice.id === 'parked' };
}

/**
 * What holds her when a goal is set or a link opens (PHASE_GOAL_SPEC 9.3): `tied` when she must
 * cast off first. Her anchor at the goal's own place, or her line on the goal's buoy, is no reason
 * to; an anchor that is dug in there need not be dug in again.
 */
function holdMemo(s: AppState, target: GoalTarget): Pick<GoalMemo, 'tied' | 'digS'> {
  const { anchor } = s;
  const held = isHeld(s);
  const here =
    held &&
    (target.kind === 'anchor'
      ? !onBayLine(s) && anchorAtGoal(s, target)
      : target.kind === 'buoy' &&
        anchor.phase === 'stowed' &&
        distance(at(s), [target.eastM, target.northM]) < boat.captain.arriveM);
  const digS = here && anchor.phase === 'set' ? boat.captain.park.digS : 0;
  return { tied: held && !here, digS };
}
const onBayLine = (s: AppState): boolean =>
  s.lines.lines.some((l) => l.code === 'bl' || l.code === 'sl');
const isHeld = (s: AppState): boolean => s.anchor.phase !== 'stowed' || onBayLine(s);

export function newGoal(s: AppState, wanted: GoalTarget): GoalState {
  const target = berthTarget(s, wanted);
  const windDeg = wrap360(s.wind.dirDeg);
  let planned = replan(s, {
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
    done:
      target.kind === 'point' &&
      distance(at(s), [target.eastM, target.northM]) < boat.captain.arriveM,
    memo: {
      ...EMPTY_MEMO,
      ...exitMemo(s),
      ...holdMemo(s, target),
      calm: nowCalm(false, s.wind.twsKn),
    },
    advice: null,
  });
  if (planned.memo.out || target.kind === 'berth') planned = stepPark(s, planned, 0) ?? planned;
  return withAdvice(s, planned);
}

/**
 * The goal of a boat whose lines or anchor have just been put on (a link, or our berth): tied up
 * in a marina from the first point of the way out, elsewhere with what holds her.
 */
export function tiedGoal(s: AppState): GoalState | null {
  const g = s.goal;
  if (g === null || g.done) return g;
  // Lying in the berth she is on her way to: there is nothing to cast off.
  if (g.target.kind === 'berth' && g.memo.park) return newGoal(s, g.target);
  if (g.memo.out) {
    if (!isHeld(s)) return g;
    return withAdvice(s, {
      ...g,
      memo: { ...g.memo, ...holdMemo(s, g.target), last: null },
    });
  }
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
      : findWay(start, wayEnd(s, g));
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
  if (before === null || !(dt > 0)) return before;
  if (before.done) {
    // Parked at anchor: only what he says can change.
    if (before.target.kind !== 'anchor') return before;
    const { memo } = before;
    const slipped = memo.last === 'dragging' || memo.last === 'silence';
    const heldS =
      slipped && !s.anchor.dragging ? Math.min(boat.captain.park.holdS, memo.heldS + dt) : 0;
    const watched = withAdvice(
      s,
      heldS === memo.heldS ? before : { ...before, memo: { ...memo, heldS } },
    );
    return watched.advice === before.advice && watched.memo === memo ? before : watched;
  }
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
  const passed = beyond || (next !== undefined && distance(here, next) < passedM(s, g));
  const index = g.memo.exit + (passed ? 1 : 0);
  const out = index >= exit.length;
  if (out) return replan(s, { ...g, memo: { ...g.memo, exit: index, out } });
  if (!passed) return g;
  return { ...g, leg: g.legs.length > 0 ? index : 0, memo: { ...g.memo, exit: index } };
}

/**
 * Parking at anchor or on a buoy (PHASE_GOAL_SPEC 9.2, 9.3), `dt` seconds on: where the approach
 * has got to, and its legs. Null while she is not parking.
 */
function stepPark(s: AppState, g: GoalState, dt: number): GoalState | null {
  const C = boat.captain;
  const P = C.park;
  const { kind } = g.target;
  if (kind === 'berth') return stepBerth(s, g, dt);
  if (kind === 'point' || g.legs.length === 0) return null;
  const here = at(s);
  const target = targetPoint(g);
  const away = distance(here, target);
  const before = g.memo;
  const fresh = { final: false, stop: false, digS: 0 };
  if (!before.park) {
    // Not across a headland: the way round it goes on until the approach lies open.
    if (away >= C.parkM || !clearWay(here, gateFor(g) ?? target, C.boardClearM)) return null;
  } else if (away > C.parkLeaveM) {
    return replan(s, { ...g, memo: { ...before, ...fresh, park: false } });
  }
  const memo = before.park ? { ...before } : { ...before, ...fresh, digS: before.digS, park: true };

  const { phase } = s.anchor;
  if (phase === 'stowed' || phase === 'hanging') memo.digS = 0;
  else if (s.engine.running && s.engine.leverPct <= P.digLeverPct + 5) memo.digS += dt;

  const { gate, bowM, coneOff, err } = parkView(s, g);
  const stopM = P.stopM[kind];
  if ((coneOff < P.coneDeg && bowM < P.coneM) || (gate && distance(here, gate) < P.gateReachedM)) {
    memo.final = true;
  }
  const missed = bowM > P.missFarM && coneOff > P.missConeDeg;
  const passed =
    bowM > stopM + 1 &&
    bowM < P.missFarM &&
    s.boat.speedMps > -0.05 &&
    Math.abs(err) > P.missBehindDeg;
  if (!memo.stop && (missed || passed)) memo.final = false;
  if (!gate) memo.final = true;
  memo.stop = memo.final && (bowM < stopM || (memo.stop && bowM < stopM + P.stopKeepM[kind]));

  const round = !memo.final && gate !== null;
  let checkS = g.checkS + dt;
  if (before.park && memo.final === before.final) {
    const next = g.legs[g.leg] as GoalLeg;
    const corner = g.leg < g.legs.length - 2;
    if (round && corner && distance(here, next.to) < C.passM) return { ...g, memo, leg: g.leg + 1 };
    // Rolling the sails away she may have drifted behind land; or the gate lies open again.
    const look = round && checkS > LOOK_AHEAD_S;
    if (look) checkS = 0;
    const same =
      !look ||
      (corner
        ? clearWay(here, next.to, C.hugClearM) && !clearWay(here, gate, C.tightClearM)
        : clearWay(here, gate, C.hugClearM));
    if (same) return { ...g, memo, checkS };
  }
  const toGate = !round
    ? []
    : clearWay(here, gate, C.hugClearM)
      ? [gate]
      : (around(here, gate) ?? [gate]);
  const points: Point[] = [here, ...toGate, target];
  const legs = points
    .slice(1)
    .map((to, i): GoalLeg => ({ from: points[i] as Point, to, kind: 'motor', way: -1 }));
  return { ...g, memo, legs, leg: 0, offS: 0, checkS: 0, hug: false };
}

/** The place whose rules apply where she parks, once she does (PHASE_GOAL_SPEC 9.2); null for no change. */
export function parkingPlace(s: AppState): string | null {
  const g = s.goal;
  if (!g || !g.memo.park || g.target.id === null) return null;
  const place = areaGoals().find((goal) => goal.id === g.target.id)?.place;
  return place === undefined || place === s.harbour.place ? null : place;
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
    if (g.memo.out && !g.memo.park) g = replan(s, g);
  }
  if (g.memo.tied && !isHeld(s)) g = { ...g, memo: { ...g.memo, tied: false } };
  if (!g.memo.out) return stepExit(s, g);
  const parking = stepPark(s, g, dt);
  if (parking) return parking;
  // 2. Arrived.
  if (g.target.kind === 'point' && distance(here, targetPoint(g)) < C.arriveM)
    return { ...g, done: true };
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

/** Why a point cannot be a goal: too close to land (or off the map), or she is there already (she can still park there). */
export function goalProblem(
  s: AppState,
  eastM: number,
  northM: number,
  kind: GoalKind = 'point',
): 'land' | 'near' | null {
  if (kind === 'berth') return null;
  if (!waterOk(eastM, northM, boat.captain.tightClearM)) return 'land';
  if (kind !== 'point') return null;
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
