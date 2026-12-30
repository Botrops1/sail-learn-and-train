import { DEG, wrap180, wrap360 } from '../model/angles';
import { berthOf, berthView, nextOfWay, type Berth } from '../model/berth';
import { boat } from '../model/boat';
import {
  canTake,
  canTighten,
  mooringOf,
  type LineCode,
  type LinesInputs,
} from '../model/mooringLines';
import { area } from '../model/area';
import { areaGoals, bearing, clearWay, distance, type Point } from '../model/route';
import {
  castOff,
  CLEAR_PROPELLER,
  engineOn,
  signOf,
  turnOnSpot,
  turnParams,
  underEngine,
  type AdviceAct,
  type AdviceId,
  type Draft,
} from './captainAdvice';
import { replan, type GoalLeg, type GoalMemo, type GoalState, type GoalTarget } from './goal';
import type { AppState } from './store';

/**
 * Into our berth by the captain's advice (PHASE_GOAL_B_SPEC), pure: how far she has got
 * (`stepBerth`) and what he says now (`berthDraft`). Under engine along the way in, stop in front of
 * the berth, turn on the spot, back in, lines on. The numbers are the boat's `captain.berth` block.
 */

/** On the way in; turning in front of the berth; going back into it; out again for another try; tying up. */
export type BerthStage = 'in' | 'turn' | 'back' | 'out' | 'lines';

/** The marina a berth goal lies in. */
const placeOf = (target: Pick<GoalTarget, 'id'>): string =>
  areaGoals().find((goal) => goal.id === target.id)?.place ?? '';

/** The berth of a goal of that kind. */
export function berthOfGoal(s: Pick<AppState, 'harbour'>, target: GoalTarget): Berth | null {
  return target.kind === 'berth' ? berthOf(placeOf(target), s.harbour) : null;
}

/** The goal with its place on the map: the middle of the boat as she lies in the berth. */
export function berthTarget(s: Pick<AppState, 'harbour'>, target: GoalTarget): GoalTarget {
  const b = berthOfGoal(s, target);
  if (!b) return target;
  const m = boat.captain.berth.stopGapM - boat.hull.transomX;
  const h = (b.headingDeg * Math.PI) / 180;
  return {
    ...target,
    eastM: b.quay[0] + m * Math.sin(h),
    northM: b.quay[1] + m * Math.cos(h),
  };
}

/** The goals of the list where they lie now: a berth's place depends on the marina's layout. */
export const goalsHere = (s: Pick<AppState, 'harbour'>): GoalTarget[] =>
  areaGoals().map((goal) => berthTarget(s, goal));

const at = (s: AppState): Point => [s.boat.eastM, s.boat.northM];
const hasLine = (s: AppState, code: LineCode): boolean =>
  s.lines.lines.some((line) => line.code === code);
/** What the line commands need to know. */
const linesInputs = (s: AppState): LinesInputs => ({
  lines: s.lines,
  boat: s.boat,
  harbour: s.harbour,
  geometry: mooringOf(s.harbour),
  engine: s.engine,
  area,
});
const tied = (s: AppState): boolean => hasLine(s, 'sp') || hasLine(s, 'ss') || hasLine(s, 'll');

/** The legs still to go: the points of the way in from the next one, then the berth. */
function legsIn(s: AppState, g: GoalState, b: Berth, memo: GoalMemo): GoalLeg[] {
  const points: Point[] = [at(s)];
  if (memo.stage === 'in') points.push(...b.way.slice(memo.wayIn));
  points.push([g.target.eastM, g.target.northM]);
  return points.slice(1).map((to, i) => ({ from: points[i] as Point, to, kind: 'motor', way: -1 }));
}

const sailsOut = ({ controls: c }: AppState): boolean => c.ctl_main_furl > 5 || c.ctl_jib_furl > 5;
/** The most wind he helps in, knots: less where the fairway leaves her little room to turn. */
const maxWindKn = (b: Berth): number => {
  const C = boat.captain.berth;
  return b.fairwayM < C.tightM ? C.maxWindTightKn : C.maxWindKn;
};
/** The set wind counts at once, the goal's smoothed wind follows; a lull is no calm. */
const tooWindy = (s: AppState, g: GoalState, b: Berth): boolean =>
  Math.min(g.twsKn, s.controls.ctl_wind_speed) > maxWindKn(b);

/** The nearest goal where she can lie at anchor instead, or null. */
function nearestBay(s: AppState): string | null {
  const bays = areaGoals().filter((goal) => goal.kind === 'anchor');
  const far = (goal: GoalTarget) => distance(at(s), [goal.eastM, goal.northM]);
  return bays.sort((a, b) => far(a) - far(b))[0]?.id ?? null;
}

/** Whether she lies between the yachts of the row, crooked: no room to turn there. */
function crookedInRow(s: AppState, b: Berth): boolean {
  const C = boat.captain.berth;
  const v = berthView(b, s.boat);
  const beside = Math.abs(v.middleM) < C.rowAsideM && v.outM > 0 && v.outM < C.rowM;
  // Across the row neither ahead nor astern leads out.
  return beside && Math.abs(v.turnDeg) > C.missDeg && Math.abs(Math.cos(v.turnDeg * DEG)) > 0.5;
}

/** Where she stands when the goal is set, or a link opens, in the marina. */
function firstStage(s: AppState, b: Berth): BerthStage {
  const C = boat.captain.berth;
  const v = berthView(b, s.boat);
  if (tied(s)) return 'lines';
  if (sailsOut(s)) return 'in';
  if (crookedInRow(s, b)) return 'out';
  const straight = Math.abs(v.turnDeg) < C.missDeg && Math.abs(v.asideM) < C.missM;
  if (straight && v.gapM < C.spotM) return v.gapM < C.stopGapM ? 'lines' : 'back';
  return 'in';
}

/** The wind across a boat that points to `headingDeg`, knots (+ = from starboard). */
const crossKnOf = (wind: AppState['wind'], headingDeg: number): number =>
  Math.sin(wrap180(wind.dirDeg - headingDeg) * DEG) * wind.twsKn;

/**
 * How far she must go sideways to lie in front of the berth, metres (+ = to starboard), a little to
 * windward of it: on the way back the wind sets her down.
 */
function besideM(s: AppState, b: Berth): number {
  const C = boat.captain.berth;
  const drift = C.driftMpsPerKn * crossKnOf(s.wind, b.headingDeg);
  return berthView(b, s.boat).middleM + drift * C.upwindS;
}

/** How far to windward of the berth's middle he brings her stern, metres (+ = to starboard). */
function leeM(crossKn: number): number {
  const C = boat.captain.berth;
  return Math.min(C.leeMaxM, C.driftMpsPerKn * Math.abs(crossKn) * C.linesS) * signOf(crossKn);
}

/** How far beside the berth she may start back: on the way she steers this much sideways, less against the wind. */
function besideOkM(s: AppState, b: Berth): number {
  const C = boat.captain.berth;
  const cross = crossKnOf(s.wind, b.headingDeg);
  const upwind = besideM(s, b) * cross > 0 ? C.driftMpsPerKn * Math.abs(cross) : 0;
  return C.besideOkM + Math.max(0, C.backAsideMps - upwind) * C.backS;
}

/**
 * Where she stops to turn: to windward of the spot in front of the berth, by what the wind sets her
 * while she turns and starts back. Across the open water there is little room for that.
 */
function stopSpot(s: AppState, b: Berth): Point {
  const C = boat.captain.berth;
  const m = C.driftMpsPerKn * crossKnOf(s.wind, b.headingDeg) * (C.turnS + C.upwindS);
  const ahead = Math.cos(wrap180(s.wind.dirDeg - b.headingDeg) * DEG) * s.wind.twsKn;
  const wanted = C.driftMpsPerKn * ahead * C.turnS;
  const out = Math.max(-C.outMaxM, Math.min(C.outMaxM, wanted));
  const h = b.headingDeg * DEG;
  return [
    b.spot[0] + m * Math.cos(h) + out * Math.sin(h),
    b.spot[1] - m * Math.sin(h) + out * Math.cos(h),
  ];
}

/**
 * How far she must go sideways while she lies across the fairway, metres (+ = to starboard), when
 * the wind has set her far off its middle; else 0.
 */
function acrossM(s: AppState, b: Berth): number {
  const C = boat.captain.berth;
  const v = berthView(b, s.boat);
  const off = v.outM - distance(b.quay, b.spot);
  if (Math.abs(v.turnDeg) < C.acrossDeg || Math.abs(off) < C.acrossOffM) return 0;
  return -Math.sin(v.turnDeg * DEG) * off;
}

/** How far her stern is off the berth's middle, or off the place to windward he aims at, metres. */
function missedM(s: AppState, b: Berth): number {
  const { asideM } = berthView(b, s.boat);
  const lee = leeM(crossKnOf(s.wind, b.headingDeg));
  return Math.min(Math.abs(asideM), Math.abs(asideM + lee));
}

/** The stage after this one, or the same. */
function nextStage(s: AppState, g: GoalState, b: Berth, stage: BerthStage): BerthStage {
  const C = boat.captain.berth;
  const v = berthView(b, s.boat);
  switch (stage) {
    case 'in': {
      if (sailsOut(s)) return 'in';
      if (crookedInRow(s, b)) return 'out';
      if (g.memo.wayIn < b.way.length - 1) return 'in';
      const stop = stopSpot(s, b);
      const leftM = distance(at(s), stop);
      const past = Math.abs(wrap180(bearing(at(s), stop) - s.boat.headingDeg)) > 90;
      // She glides on: the lever goes back this far before the spot.
      const speed = Math.max(0, s.boat.speedMps);
      const stopM = speed * C.stopReactS + (speed * speed) / (2 * C.stopMps2);
      // At rest too far beside the berth she motors on: `turn` would send her back here at once.
      const aside = Math.abs(besideM(s, b)) > C.farAsideM - 1 && speed < C.lostMps;
      return !aside && (leftM < stopM || (past && leftM < C.lostM / 2)) ? 'turn' : 'in';
    }
    case 'turn':
      // Stopped too early, or drifted away: a little further. While she moves, he only stops her.
      if ((v.spotM > C.lostM || sailsOut(s)) && Math.abs(s.boat.speedMps) < C.lostMps) return 'in';
      if (crookedInRow(s, b)) return 'out';
      // Set far past the berth: she motors back up along the row, no push brings her that far.
      if (Math.abs(besideM(s, b)) > C.farAsideM && Math.abs(s.boat.speedMps) < C.lostMps)
        return 'in';
      return Math.abs(v.turnDeg) < C.turnedDeg &&
        atRest(s) &&
        Math.abs(besideM(s, b)) < besideOkM(s, b)
        ? 'back'
        : 'turn';
    case 'back':
      if (tied(s)) return 'lines';
      // She glides on while the learner reads: he stops her a little earlier the faster she goes.
      if (sailsOut(s) && v.gapM > C.outsideM) return 'in';
      if (v.gapM < C.stopGapM + Math.max(0, -s.boat.speedMps) * C.stopReactS) return 'lines';
      if (v.spotM > C.lostM && v.gapM > C.spotM) return 'in';
      if (
        v.gapM < C.outsideM &&
        (missedM(s, b) > (v.gapM < C.nearGapM ? C.missNearM : C.missM) ||
          Math.abs(v.turnDeg) > C.missDeg)
      ) {
        return 'out';
      }
      return 'back';
    case 'out':
      return v.outM > C.outsideM - boat.hull.transomX ? 'turn' : 'out';
    case 'lines':
      // The wind has set her aside before a line was on: no pushing about there, once more.
      if (!tied(s) && Math.abs(v.asideM) > C.roundAgainM) return 'out';
      return !tied(s) && v.gapM > C.stopGapM + C.stopKeepM ? 'back' : 'lines';
  }
}

/** The goal a step on, on the way into the berth; null while she is still out at sea. */
export function stepBerth(s: AppState, before: GoalState, dt: number): GoalState | null {
  const b = berthOfGoal(s, before.target);
  if (!b) return null;
  const C = boat.captain;
  const here = at(s);
  const g = before.memo.park
    ? { ...before, memo: { ...before.memo, ...countPush(s, before, dt) } }
    : before;
  let memo = g.memo;
  const gate = b.way[0] as Point;
  const near = nextOfWay(b, here, C.berth.beyondM);
  const inside = near.index > 0 && near.d < C.berth.besideM;
  if (memo.park && !tied(s)) {
    // Out at sea again: the way over open water, and from there in once more.
    const lost = memo.wayIn > 0 && near.d > C.berth.besideM + C.berth.passM;
    const far = memo.wayIn === 0 && !inside && distance(here, gate) > C.parkLeaveM;
    if (lost || far) {
      return replan(s, { ...g, memo: { ...memo, park: false, stage: 'in', wayIn: 0 } });
    }
  }
  if (!memo.park) {
    if (!inside && (distance(here, gate) >= C.parkM || !clearWay(here, gate, C.tightClearM))) {
      return null;
    }
    memo = {
      ...memo,
      park: true,
      out: true,
      wayIn: inside ? near.index : 0,
      stage: firstStage(s, b),
    };
  }
  const passed =
    memo.stage === 'in' &&
    memo.wayIn < b.way.length - 1 &&
    distance(here, b.way[memo.wayIn] as Point) < C.berth.passM;
  if (passed) memo = { ...memo, wayIn: memo.wayIn + 1 };
  const stage = nextStage(s, { ...g, memo }, b, memo.stage);
  if (stage !== memo.stage) {
    const wayIn = stage === 'in' ? Math.max(1, near.index) : b.way.length - 1;
    memo = { ...memo, stage, wayIn };
  }
  if (memo === g.memo) return g;
  return { ...g, memo, legs: legsIn(s, g, b, memo), leg: 0, offS: 0, checkS: 0, hug: false };
}

/**
 * The lever for the speed wanted (m/s, + ahead). Once moved it stays until she goes that fast, and in
 * the middle until she is `overMps` off it, so that he does not ask for the lever all the time.
 */
function leverFor(g: GoalState, v: number, wanted: number, pct: number, overMps: number): number {
  const before = g.advice?.params.how;
  const off = v - wanted;
  if (off < (before === 'ahead' ? 0 : -overMps)) return pct;
  return off > (before === 'astern' ? 0 : overMps) ? -pct : 0;
}
/** The thrusters of a push: which ends, and which way each goes for a push to starboard (1). */
const PUSHES = {
  /** The bow one way, the stern the other: she turns on the spot. */
  turn: { bow: 1, stern: -1 },
  stern: { bow: 0, stern: -1 },
  bow: { bow: 1, stern: 0 },
  /** Both the same way: she moves sideways. */
  sideways: { bow: 1, stern: 1 },
} as const;
type PushKind = keyof typeof PUSHES;
interface Push {
  act: AdviceAct;
  params: Record<string, number | string>;
}
const NO_PUSH: Push = { act: {}, params: { push: 0 } };

function pushOf(kind: PushKind, dir: -1 | 1, seconds: number): Push {
  const { bow, stern } = PUSHES[kind];
  const name = (way: number) => (way * dir > 0 ? 'starboard' : 'port');
  return {
    act: {
      pushS: seconds,
      ...(bow === 0 ? {} : { bow: signOf(bow * dir) }),
      ...(stern === 0 ? {} : { stern: signOf(stern * dir) }),
    },
    params: { push: seconds, kind, dir, bow: name(bow), stern: name(stern) },
  };
}

/** The push he has asked for and she has not finished, or null. */
function pushAsked(g: GoalState, kind: PushKind): { dir: -1 | 1; seconds: number } | null {
  const p = g.advice?.params;
  if (!p || p.kind !== kind || !(Number(p.push) > 0)) return null;
  return { dir: Number(p.dir) as -1 | 1, seconds: Number(p.push) };
}

/**
 * A short push that turns her by `turnDeg` (+ = bow to starboard). She turns on for long after a
 * push, so he asks for a short one, lets her turn, and for one the other way to stop her. Once asked
 * for, a push stays asked for until it is done, however long the learner takes to read.
 */
function turnPush(
  s: AppState,
  g: GoalState,
  kind: PushKind,
  turnDeg: number,
  maxRate: number,
): Push {
  const C = boat.captain.berth;
  if (g.memo.restS > 0) return NO_PUSH;
  const yaw = s.boat.yawRateDegS;
  const left = turnDeg - yaw * C.leadS;
  const more = Math.max(-maxRate, Math.min(maxRate, left / C.settleS)) - yaw;
  const asked = pushAsked(g, kind);
  if (asked && more * asked.dir > -C.rateOff) return pushOf(kind, asked.dir, asked.seconds);
  if (Math.abs(more) < C.rateOff) return NO_PUSH;
  const perS = C.ratePerS[kind === 'sideways' ? 'turn' : kind];
  const seconds = Math.max(1, Math.min(C.maxPushS, Math.round(Math.abs(more) / perS)));
  return pushOf(kind, more > 0 ? 1 : -1, seconds);
}

/** A push that moves her sideways by `offM` (+ = to starboard): only from rest. */
function sidewaysPush(
  s: AppState,
  g: GoalState,
  offM: number,
  fromM = boat.captain.berth.besideOkM,
): Push {
  const C = boat.captain.berth;
  if (g.memo.restS > 0) return NO_PUSH;
  const asked = pushAsked(g, 'sideways');
  if (asked && offM * asked.dir > 0) return pushOf('sideways', asked.dir, asked.seconds);
  if (Math.abs(offM) < fromM || !atRest(s)) return NO_PUSH;
  // Against the wind a push first has to stop her drift.
  const against = Math.max(
    0,
    C.driftMpsPerKn * crossKnOf(s.wind, s.boat.headingDeg) * signOf(offM),
  );
  const metres = Math.abs(offM) / (C.sidewaysMPerS - against);
  const seconds = Math.max(2, Math.min(C.maxSidewaysS, Math.round(metres)));
  return pushOf('sideways', offM > 0 ? 1 : -1, seconds);
}
/** She moves no more than the wind sets her: in a side wind she never lies quite still. */
const atRest = ({ boat: b, wind }: AppState): boolean => {
  const C = boat.captain.berth;
  const drift = -C.driftMpsPerKn * crossKnOf(wind, b.headingDeg);
  return Math.abs(b.swayMps - drift) < C.swayOkMps && Math.abs(b.yawRateDegS) < C.turnedDegS;
};

/** Counts the seconds of the push asked for, and the pause after it (`dt` seconds on). */
function countPush(s: AppState, g: GoalState, dt: number): Pick<GoalMemo, 'pushedS' | 'restS'> {
  const { pushedS, restS } = g.memo;
  const act = g.advice?.act;
  const { bow, stern } = s.thrusters;
  if (act?.pushS === undefined) {
    const still = bow === 0 && stern === 0;
    return { pushedS: 0, restS: still ? Math.max(0, restS - dt) : restS };
  }
  const pushing = (act.bow ?? 0) * bow + (act.stern ?? 0) * stern > 0;
  const next = pushedS + (pushing ? dt : 0);
  return next >= act.pushS - 0.05
    ? { pushedS: 0, restS: boat.captain.berth.restS }
    : { pushedS: next, restS: 0 };
}

/** From `p` to the nearest point of the line from `a` to `b`, metres east and north. */
function toMiddle(p: Point, a: Point, b: Point): Point {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
  return [a[0] + t * dx - p[0], a[1] + t * dy - p[1]];
}

const howOf = (lever: number): string => (lever > 0 ? 'ahead' : lever < 0 ? 'astern' : 'coast');

/** The speed wanted this far from the end of a run, from a table of [from metres, m/s]. */
const speedAt = (table: number[][], m: number): number =>
  (table.find(([from]) => m > (from as number)) ?? [0, 0])[1] as number;

/** The lever against her way until she stands still, before the turn (`turn`, `berth`) or at the quay. */
function stopHere(v: number, why: 'turn' | 'berth' | 'quay'): Draft {
  const C = boat.captain.berth;
  const gently = why === 'quay' && Math.abs(v) < C.gentleMps;
  const pct = gently || (why !== 'quay' && v <= 0) ? C.slowLeverPct : C.stopLeverPct;
  const lever = v > 0 ? -pct : pct;
  return {
    id: 'stop',
    act: { lever, rudder: 0 },
    params: { how: lever > 0 ? 'ahead' : 'astern', bow: 0, why },
  };
}

/** Pointing more than `fromDeg` off in the narrow water: she stops, and turns without moving on. */
export function turnRound(s: AppState, g: GoalState, e: number, fromDeg: number): Draft | null {
  const { last } = g.memo;
  const v = s.boat.speedMps;
  const begun = last === 'stop' && Math.abs(e) > fromDeg / 2;
  if (Math.abs(e) <= (last === 'turnRound' ? 10 : begun ? 0 : fromDeg)) return null;
  if (Math.abs(v) > (last === 'stop' ? 0.12 : 0.3)) return stopHere(v, 'turn');
  if (s.engine.leverPct !== 0) return LEVER_MIDDLE;
  return {
    id: 'turnRound',
    act: { lever: 0, rudder: 0, bow: signOf(e), stern: signOf(-e) },
    params: { side: e >= 0 ? 'starboard' : 'port', how: 'both' },
  };
}

const FENDERS_OUT: Draft = { id: 'fendersOut', act: { fenders: true }, params: {} };

/** The next short push that turns her stern to the berth, or the wait after one. */
function turnToBerth(s: AppState, g: GoalState, turnDeg: number): Draft {
  const turn = turnPush(s, g, 'turn', turnDeg, boat.captain.berth.turnRate);
  const how = turn === NO_PUSH ? 'wait' : 'push';
  return {
    id: 'sternToBerth',
    act: { lever: 0, rudder: 0, ...turn.act },
    params: { ...turn.params, how },
  };
}

/** She stands still: the lever back to the middle before anything else. */
const LEVER_MIDDLE: Draft = { id: 'neutral', act: { lever: 0 }, params: { why: 'still' } };

/**
 * How she should move to come to the middle of the lane `a`-`b`, or `upM` to windward of it, less how
 * she moves now, m/s: `ahead`, and `aside` (+ = to starboard); `asideM`: how far she has to go aside.
 */
function laneDrift(
  s: AppState,
  a: Point,
  b: Point,
  upM: number,
): { ahead: number; aside: number; asideM: number } {
  const C = boat.captain.berth;
  const { boat: her, wind } = s;
  const [e, n] = toMiddle(at(s), a, b);
  const across = (bearing(a, b) + 90) * DEG;
  const up = signOf(crossKnOf(wind, bearing(a, b))) * upM;
  const [toE, toN] = [e + up * Math.sin(across), n + up * Math.cos(across)];
  const h = her.headingDeg * DEG;
  const wanted = (m: number) => Math.max(-C.holdMaxMps, Math.min(C.holdMaxMps, m * C.holdMps));
  const asideM = toE * Math.cos(h) - toN * Math.sin(h);
  return {
    ahead: wanted(toE * Math.sin(h) + toN * Math.cos(h)) - her.speedMps,
    aside: wanted(asideM) - her.swayMps,
    asideM,
  };
}

/**
 * Too much wind for the berth while she lies in the narrow water: how she is held until the learner
 * has chosen. Across the wind both thrusters, each end by its own drift; along it the lever.
 */
function holdHere(s: AppState, g: GoalState, b: Berth): Push {
  const C = boat.captain.berth;
  const { boat: her, wind } = s;
  const { ahead, aside } = laneDrift(s, b.way[b.way.length - 2] as Point, b.spot, 0);
  const before = g.advice?.id === 'berthWind' ? g.advice : null;
  const from = (on: boolean) => (on ? C.holdOnMps : C.holdOffMps);
  const lever = Math.abs(ahead) > from(Boolean(before?.act.lever)) ? signOf(ahead) : 0;
  const act: AdviceAct = { lever: lever * C.holdLeverPct, rudder: 0 };
  const turn = her.yawRateDegS * DEG * C.holdArmM;
  const ends = { bow: aside - turn, stern: aside + turn };
  for (const end of ['bow', 'stern'] as const) {
    if (Math.abs(ends[end]) > from(Boolean(before?.act[end]))) act[end] = signOf(ends[end]);
  }
  const cross = crossKnOf(wind, her.headingDeg);
  const along = Math.cos(wrap180(wind.dirDeg - her.headingDeg) * DEG) * wind.twsKn;
  // The words name the greater part, and change only when it is clearly the other one.
  const keep = before === null || before.params.hold === 'side' ? 1.25 : 0.8;
  const bySide: boolean = Math.abs(cross) * keep > Math.abs(along);
  // In a slanting wind they name the lesser part as well.
  const share =
    Math.min(Math.abs(cross), Math.abs(along)) / Math.max(Math.abs(cross), Math.abs(along));
  const both: boolean = share > (before?.params.also ? 0.8 : 1) * C.holdBothShare;
  const side = cross > 0 ? 'starboard' : 'port';
  const way = along > 0 ? 'ahead' : 'astern';
  const [hold, other] = bySide ? ['side', way] : [way, 'side'];
  return {
    act,
    params: { hold, ...(bySide || both ? { side } : {}), ...(both ? { also: other } : {}) },
  };
}

/**
 * Round on the spot in the lane `a`-`b` between the yachts, the wind blowing her off its middle: first
 * to its windward side, then the turn, with one thruster alone while the other would push her to
 * leeward, and the lever while she drifts along her own length.
 */
export function turnInLane(s: AppState, g: GoalState, e: number, a: Point, b: Point): Draft | null {
  const C = boat.captain.berth;
  const { last } = g.memo;
  const turning = last === 'turnRound';
  const before = turning || last === 'toMiddle' ? g.advice : null;
  if (Math.abs(e) <= (turning ? 10 : last === 'toMiddle' || last === 'stop' ? 17 : 35)) return null;
  const v = s.boat.speedMps;
  if (!turning && Math.abs(v) > (last === 'stop' ? 0.12 : 0.3)) return stopHere(v, 'turn');
  if (!turning && s.engine.leverPct !== 0) return LEVER_MIDDLE;
  const cross = Math.abs(crossKnOf(s.wind, bearing(a, b)));
  const upM = Math.min(C.laneUpMaxM, cross * C.laneUpMPerKn);
  const { ahead, aside, asideM } = laneDrift(s, a, b, upM);
  // Along the lane the thrusters bring her to its windward side.
  if (!turning && Math.abs(Math.sin((s.boat.headingDeg - bearing(a, b)) * DEG)) < C.laneAlongSin) {
    if (Math.abs(asideM) > (last === 'toMiddle' ? C.laneThereM : C.laneMoveM)) {
      const way = signOf(asideM);
      const params = { bow: way > 0 ? 'starboard' : 'port' };
      return { id: 'toMiddle', act: { lever: 0, rudder: 0, bow: way, stern: way }, params };
    }
  }
  const way = signOf(e);
  const onLever = before?.params.lever !== undefined && before.params.lever !== 0;
  const lever = Math.abs(ahead) > (onLever ? C.holdOnMps : C.laneLeverMps) ? signOf(ahead) : 0;
  const alone =
    Math.abs(aside) > (before?.params.how !== 'both' && turning ? C.holdOnMps : C.laneAloneMps);
  const bow = !alone || way === signOf(aside);
  const stern = !alone || !bow;
  return {
    id: 'turnRound',
    act: {
      lever: lever * C.slowLeverPct,
      rudder: 0,
      ...(bow ? { bow: way } : {}),
      ...(stern ? { stern: signOf(-way) } : {}),
    },
    params: {
      side: way > 0 ? 'starboard' : 'port',
      other: way > 0 ? 'port' : 'starboard',
      how: alone ? (bow ? 'bow' : 'stern') : 'both',
      lever: lever > 0 ? 'ahead' : lever < 0 ? 'astern' : 0,
    },
  };
}

/** The thrusters on the way out along the lane, until the rudder and her speed hold her against the wind. */
export function laneThrust(s: AppState, g: GoalState, e: number, a: Point, b: Point): AdviceAct {
  const C = boat.captain.berth;
  if (s.boat.speedMps >= C.laneThrustMps) return {};
  const cross = Math.abs(crossKnOf(s.wind, bearing(a, b)));
  const { aside } = laneDrift(s, a, b, Math.min(C.laneUpMaxM, cross * C.laneUpMPerKn));
  const wanted = e * C.laneTurnGain - s.boat.yawRateDegS * DEG * C.holdArmM;
  const turn = Math.max(-C.laneTurnMaxMps, Math.min(C.laneTurnMaxMps, wanted));
  const act: AdviceAct = {};
  const ends = { bow: aside + turn, stern: aside - turn };
  for (const end of ['bow', 'stern'] as const) {
    const on = g.advice?.id === 'motorOut' && Boolean(g.advice.act[end]);
    if (Math.abs(ends[end]) > (on ? C.holdOnMps : C.laneAloneMps)) act[end] = signOf(ends[end]);
  }
  return act;
}

/** The course along the lane `a`-`b`: back to its windward side, and turned to the wind by as much as it sets her. */
export function laneSteer(s: AppState, a: Point, b: Point): number {
  const C = boat.captain.berth;
  const lane = bearing(a, b);
  const cross = crossKnOf(s.wind, lane);
  const up = signOf(cross) * Math.min(C.laneUpMaxM, Math.abs(cross) * C.laneUpMPerKn);
  const [e, n] = toMiddle(at(s), a, b);
  const off = e * Math.cos(lane * DEG) - n * Math.sin(lane * DEG) + up;
  const v = Math.max(C.laneSteerMps, s.boat.speedMps);
  const crab = Math.asin(Math.max(-0.9, Math.min(0.9, (C.driftMpsPerKn * cross) / v))) / DEG;
  const turn = Math.atan2(off, C.laneAheadM) / DEG + crab;
  return wrap360(lane + Math.max(-C.laneCrabMaxDeg, Math.min(C.laneCrabMaxDeg, turn)));
}

/** What the captain says on the way into the berth. */
export function berthDraft(s: AppState, g: GoalState): Draft {
  const b = berthOfGoal(s, g.target);
  if (!b || s.anchor.phase !== 'stowed') return castOff(s);
  const C = boat.captain.berth;
  const { last, stage, wayIn } = g.memo;
  const { speedMps: v } = s.boat;
  const view = berthView(b, s.boat);
  if (s.lines.fouled) return CLEAR_PROPELLER;
  const narrow = stage !== 'in' || wayIn > 0;
  // A push of two seconds is over in half a second when time runs at x4.
  const near = stage !== 'in' || (wayIn === b.way.length - 1 && view.spotM < C.normalTimeM);
  if (near && !s.goal?.done && s.settings.timeScale > 1) {
    return { id: 'normalTime', act: { normalTime: true }, params: {} };
  }
  // Once she is between the yachts he brings her in all the same.
  const outside =
    stage === 'in' || stage === 'turn' || (stage === 'back' && view.gapM > C.outsideM);
  if (outside && tooWindy(s, g, b)) {
    const bay = nearestBay(s);
    const hold = narrow && s.engine.running ? holdHere(s, g, b) : { act: { lever: 0 }, params: {} };
    return {
      id: 'berthWind',
      act: hold.act,
      params: { kn: maxWindKn(b), ...hold.params, ...(bay ? { goal: bay } : {}) },
    };
  }
  if (stage !== 'in' && narrow && !tied(s) && !s.harbour.fendersOut) return FENDERS_OUT;

  if (stage === 'in') {
    const lastLeg = wayIn === b.way.length - 1;
    const next = lastLeg ? stopSpot(s, b) : (b.way[wayIn] as Point);
    const steer = bearing(at(s), next);
    const e = wrap180(steer - s.boat.headingDeg);
    const first = underEngine(s, g, steer, 'park');
    if (first) return first;
    if (narrow && !s.harbour.fendersOut) return FENDERS_OUT;
    const round = wayIn > 0 ? turnRound(s, g, e, C.roundDeg) : null;
    if (round) return round;
    if (wayIn > 0 && Math.abs(e) > (last === 'turnOnSpot' ? 8 : 35)) return turnOnSpot(s, steer);
    // Far off she motors; from `glideM` before the spot she glides, and he only keeps her moving.
    const glide = lastLeg && distance(at(s), next) < C.glideM;
    const slow = v < ((g.advice?.params.how === 'ahead' ? C.glideMps[1] : C.glideMps[0]) as number);
    // With the wind behind her she runs faster than that lever drives her: then it goes to the middle.
    const fast = narrow && v > (g.advice?.params.how === 'coast' ? C.inOnMps : C.inOffMps);
    const lever = !glide ? (fast ? 0 : C.leverInPct) : slow ? C.slowLeverPct : 0;
    return {
      id: 'motorIn',
      act: { steer, lever },
      params: { ...turnParams(g, 'motorIn', e, steer), pct: Math.abs(lever), how: howOf(lever) },
    };
  }
  const held = hasLine(s, 'll') || (hasLine(s, 'sp') && hasLine(s, 'ss'));
  if (!s.engine.running && !(stage === 'lines' && held)) return engineOn('park');

  if (stage === 'turn') {
    const beside = Math.abs(view.turnDeg) < C.sidewaysDeg + (pushAsked(g, 'sideways') ? 15 : 0);
    // Straight already, she must not glide on across the open water.
    const glides = beside ? C.straightMps : C.turnMps;
    if (Math.abs(v) > (last === 'stop' || last === null ? 0.12 : glides))
      return stopHere(v, 'berth');
    if (s.engine.leverPct !== 0) return LEVER_MIDDLE;
    const push = beside
      ? sidewaysPush(s, g, besideM(s, b), besideOkM(s, b))
      : sidewaysPush(s, g, acrossM(s, b));
    if (push !== NO_PUSH) {
      const params = { ...push.params, why: 'berth' };
      return { id: 'sideways', act: { lever: 0, rudder: 0, ...push.act }, params };
    }
    return turnToBerth(s, g, view.turnDeg);
  }

  if (stage === 'out') {
    // Bow in she goes out astern.
    const way = Math.cos(view.turnDeg * DEG) > 0 ? 1 : -1;
    const lever = leverFor(g, v, way * C.outMps, C.slowLeverPct, 0.1);
    const how = way > 0 ? 'ahead' : 'astern';
    return { id: 'outAgain', act: { lever, rudder: 0 }, params: { how } };
  }
  if (stage === 'back') {
    // She goes where her stern points: it points at the berth, and straight once she is in it.
    // A little to windward of the middle: until the lines hold her she drifts back.
    const cross = crossKnOf(s.wind, b.headingDeg);
    const aim = Math.atan2(view.asideM + leeM(cross), Math.max(C.aimM, view.gapM)) / DEG;
    const off = view.turnDeg - Math.max(-C.aimDeg, Math.min(C.aimDeg, aim * C.aimGain));
    const wanted = -speedAt(C.speedBack, view.gapM);
    const next = leverFor(g, v, wanted, C.backLeverPct, 0.1);
    // One thing at a time: a push only once the lever is where he asked, and then the lever stays.
    const set = Math.abs(s.engine.leverPct - next) < C.leverOkPct;
    // Between the yachts the wind blows the bow aside: the bow thruster holds it.
    const holdBow = view.gapM < C.holdBowM && Math.abs(cross) > C.holdBowKn;
    const kind = holdBow ? 'bow' : 'stern';
    const turn = holdBow ? view.turnDeg : off;
    const asked = g.advice?.id === 'backIn' && pushAsked(g, kind) !== null;
    const push = next > 0 || !(set || asked) ? NO_PUSH : turnPush(s, g, kind, turn, C.backRate);
    const lever = push !== NO_PUSH && asked ? (g.advice?.act.lever ?? next) : next;
    return {
      id: 'backIn',
      act: { lever, rudder: 0, ...push.act },
      params: {
        ...push.params,
        how: howOf(lever),
        pct: Math.abs(lever),
        m: Math.max(1, Math.round(view.gapM)),
      },
    };
  }

  // Tying up: she stands still, the stern lines first, then the lazy line to the bow.
  const { engine, lines } = s;
  const cross = crossKnOf(s.wind, b.headingDeg);
  const hard = Math.abs(cross) > C.holdBowKn;
  const inputs = linesInputs(s);
  // In a hard side wind the first line goes over while the engine still brakes her.
  const first = cross > 0 ? 'ss' : 'sp';
  const braking = v > -C.takeMps && v < 0.05 && engine.leverPct > 0;
  const atOnce = hard && !tied(s) && braking && canTake(first, inputs).ok;
  const slowEnough = last === 'stop' ? 0.05 : last === 'takePort' ? 0.3 : 0.12;
  if (!tied(s) && !atOnce && Math.abs(v) > slowEnough) return stopHere(v, 'quay');
  // Too far out for the next stern line, and nothing to pull on: a little astern.
  const on = hasLine(s, 'sp') ? 'sp' : hasLine(s, 'ss') ? 'ss' : null;
  const want = on === null ? first : on === 'sp' ? 'ss' : 'sp';
  const farOut = view.gapM > C.stopKeepM + 1 && Math.abs(view.asideM) < C.missM;
  const stuck = farOut && !hasLine(s, want) && !(on && canTighten(on, inputs));
  const still = v > -C.takeMps && Math.abs(view.turnDeg) < C.missDeg;
  if (stuck && still && !canTake(want, inputs).ok && lines.crew === null) {
    const params = { push: 0, how: 'astern', pct: C.slowLeverPct, m: Math.round(view.gapM) };
    return { id: 'backIn', act: { lever: -C.slowLeverPct, rudder: 0 }, params };
  }
  if (engine.leverPct !== 0 && !atOnce) return LEVER_MIDDLE;
  const stern: [LineCode, AdviceId][] = [
    ['sp', 'takePort'],
    ['ss', 'takeStarboard'],
  ];
  // The side the wind comes from first: that line keeps her off the yacht to leeward.
  const windy = Math.abs(cross) > C.crossKn;
  if (last === 'takeStarboard' || (last !== 'takePort' && windy && cross > 0)) stern.reverse();
  const free = stern.filter(([code]) => !hasLine(s, code));
  const reached = free.find(([code]) => canTake(code, inputs).ok) ?? free[0];
  if (reached) {
    const [code, id] = reached;
    const held = code === 'sp' ? 'ss' : 'sp';
    const out = !canTake(code, inputs).ok;
    // The bow has swung away: straight again first, or the pushes sideways lead nowhere.
    const crooked = last === 'sternToBerth' ? C.turnedDeg : C.missDeg;
    if (out && Math.abs(view.turnDeg) > crooked) {
      return turnToBerth(s, g, view.turnDeg);
    }
    const push = out ? sidewaysPush(s, g, view.asideM, C.asideM[0]) : NO_PUSH;
    if (push !== NO_PUSH) {
      const params = { ...push.params, why: 'lines' };
      return { id: 'sideways', act: { lever: 0, rudder: 0, ...push.act }, params };
    }
    // The one line that is on brings the stern to the quay, so that the other one can be reached.
    if (out && canTighten(held, inputs)) {
      const side = held === 'sp' ? 'port' : 'starboard';
      return {
        id: 'pullIn',
        act: { lever: 0, tighten: held },
        params: { side, how: side, why: 'reach' },
      };
    }
    // Out of reach, and nothing to pull on: she comes to rest, then the next push.
    if (out && Math.abs(view.asideM) > C.besideOkM) {
      return { id: 'sternToBerth', act: { lever: 0 }, params: { how: 'wait' } };
    }
    const windward = windy && cross > 0 === (code === 'ss');
    const why = free.length === 1 ? 'second' : windward ? 'wind' : 'first';
    return { id, act: { ...(atOnce ? {} : { lever: 0 }), take: code }, params: { why } };
  }
  if (lines.crew?.code === 'll') {
    // Nothing holds the bow yet: the bow thruster does.
    const off = Math.abs(view.turnDeg) > C.bowOffDeg ? view.turnDeg : 0;
    // A hard side wind sets the whole boat aside: both thrusters hold her against it.
    const side = hard && off === 0 ? sidewaysPush(s, g, view.asideM, C.walkAsideM) : NO_PUSH;
    if (side !== NO_PUSH) {
      const params = { ...side.params, why: 'lines' };
      return { id: 'sideways', act: { lever: 0, rudder: 0, ...side.act }, params };
    }
    const push = turnPush(s, g, 'bow', off, C.backRate);
    return { id: 'lazyWalk', act: { lever: 0, ...push.act }, params: push.params };
  }
  if (!hasLine(s, 'll')) return { id: 'takeLazy', act: { lever: 0, take: 'll' }, params: {} };
  // Hand tight once is enough: she still moves a little, and the lines give.
  if (last !== 'engineOff' && last !== 'pullIn' && canTighten('ll', inputs)) {
    return { id: 'tightenLazy', act: { lever: 0, tighten: 'll' }, params: {} };
  }
  // The wind has set her to one side: the stern line on the other side brings the stern back.
  const slack = view.asideM < 0 ? 'sp' : 'ss';
  const aside = Math.abs(view.asideM) > ((last === 'pullIn' ? C.asideM[1] : C.asideM[0]) as number);
  if (last !== 'engineOff' && aside && canTighten(slack, inputs)) {
    const side = slack === 'sp' ? 'port' : 'starboard';
    return {
      id: 'pullIn',
      act: { lever: 0, tighten: slack },
      params: { side, how: side, why: 'aside' },
    };
  }
  if (engine.running) return { id: 'engineOff', act: { engine: 'stop' }, params: {} };
  return { id: 'parked', act: {}, params: { how: 'berth' } };
}
