import type { AdviceAct } from '../src/app/captainAdvice';
import { reduce, type AppState } from '../src/app/store';
import { parseUrlState } from '../src/app/urlState';
import { wrap180 } from '../src/model/angles';
import type { ControlId, Controls } from '../src/model/controls';
import { distance, type Point } from '../src/model/route';
import { depthAt } from '../src/model/seabed';

/**
 * The obedient learner (PHASE_GOAL_SPEC 7.7): does what the captain says, by hand, with a pause to
 * read each new instruction. `target` null: to the goal the state has already. Test helper.
 */
export interface SailResult {
  done: boolean;
  seconds: number;
  /** Length of the first plan's legs, metres. */
  planM: number;
  replans: number;
  /** How often each id became the advice. */
  ids: Record<string, number>;
  /** The ids in the order they were given. */
  order: string[];
  /** The state when each id was first given. */
  firstAt: Record<string, AppState>;
  maxHeelDeg: number;
  /** Seconds the "too much sail" time ran over 2 s. */
  overpoweredS: number;
  minDepthM: number;
  bumps: number;
  state: AppState;
}

const DT = 0.1;
/** How fast a hand moves a control, % (or degrees of rudder) per step. */
const HAND_PER_STEP = 2.5;

/** The engine, its lever, the lines, the fenders, the windlass and the thrusters, each at once. */
function harbourActs(state: AppState, act: AdviceAct): AppState {
  let s = state;
  if (act.engine) s = reduce(s, { type: 'engine', command: act.engine });
  if (act.lever !== undefined) {
    s = reduce(s, { type: 'engine', command: { leverPct: act.lever } });
  }
  if (act.letGo) s = reduce(s, { type: 'line', code: act.letGo, command: 'letGo' });
  if (act.fenders !== undefined) s = reduce(s, { type: 'setFenders', out: act.fenders });
  if (act.take) s = reduce(s, { type: 'line', code: act.take, command: 'take' });
  if (act.tighten) s = reduce(s, { type: 'line', code: act.tighten, command: 'tighten' });
  if (act.normalTime) s = reduce(s, { type: 'setTimeScale', scale: 1 });
  if (act.silence) s = reduce(s, { type: 'silenceAnchorAlarm' });
  s = reduce(s, { type: 'windlass', motion: act.windlass ?? 'off' });
  s = reduce(s, { type: 'thruster', which: 'bow', dir: act.bow ?? 0 });
  return reduce(s, { type: 'thruster', which: 'stern', dir: act.stern ?? 0 });
}

export function sailToGoal(
  link: string | AppState,
  target: string | Point | null,
  {
    maxS,
    readS = 2,
    slow = false,
    pilot = false,
    trace,
    stop,
  }: {
    maxS: number;
    readS?: number;
    slow?: boolean;
    pilot?: boolean;
    trace?: (t: number, s: AppState) => void;
    /** Ends the run early. */
    stop?: (s: AppState) => boolean;
  },
): SailResult {
  let s = typeof link === 'string' ? parseUrlState(link) : link;
  if (target !== null) {
    s = reduce(s, {
      type: 'setGoal',
      target: typeof target === 'string' ? { id: target } : { eastM: target[0], northM: target[1] },
    });
  }
  if (!s.goal) throw new Error(`The goal ${String(target)} was refused`);
  const planM = s.goal.legs.reduce((sum, l) => sum + distance(l.from, l.to), 0);
  const result = {
    ids: {} as Record<string, number>,
    order: [] as string[],
    firstAt: {} as Record<string, AppState>,
  };
  let maxHeelDeg = 0;
  let minDepthM = Infinity;
  let overpoweredS = 0;
  let seconds = 0;
  let id = '';
  let text = '';
  let pushKey = '';
  let pushedS = 0;
  let since = 0;
  let steer: number | undefined;
  let rudder: number | undefined;
  let doing: AdviceAct = {};
  while (s.goal && !s.goal.done && seconds < maxS && !stop?.(s)) {
    const { advice } = s.goal;
    if (advice && advice.id !== id) {
      id = advice.id;
      since = seconds;
      result.ids[id] = (result.ids[id] ?? 0) + 1;
      result.order.push(id);
      result.firstAt[id] ??= s;
    }
    if (advice && slow) {
      // A figure that counts on is no new sentence.
      const words = JSON.stringify([advice.id, { ...advice.params, m: 0, deg: 0, hdg: 0 }]);
      if (words !== text) {
        text = words;
        since = seconds;
      }
    }
    if (advice && seconds - since >= readS - 1e-9) {
      const { act } = advice;
      if (act.steer !== undefined) {
        steer = act.steer;
        rudder = undefined;
      } else if (act.rudder !== undefined) {
        rudder = act.rudder;
        steer = undefined;
      }
      doing = act;
    }
    const content = pilot && advice?.id === 'good';
    if (content && s.autopilot.mode === 'off') {
      s = reduce(s, { type: 'autopilot', command: 'heading' });
    }
    const values: Partial<Controls> = {};
    let wheel = rudder;
    if (content) wheel = undefined;
    else if (steer !== undefined) {
      const raw = 1.2 * wrap180(steer - s.boat.headingDeg) - 2.5 * s.boat.yawRateDegS;
      wheel = Math.round(Math.min(30, Math.max(-30, raw)));
    }
    const wanted: Partial<Controls> = {
      ...doing.controls,
      ...(wheel === undefined ? {} : { ctl_rudder: wheel }),
    };
    for (const [key, to] of Object.entries(wanted) as [ControlId, number][]) {
      const now = s.controls[key];
      const next = now + Math.min(HAND_PER_STEP, Math.max(-HAND_PER_STEP, to - now));
      if (next !== now) values[key] = next;
    }
    if (Object.keys(values).length > 0) s = reduce(s, { type: 'setControls', values });
    // A push of so many seconds, once; again when he still asks for it a while later.
    const key =
      doing.pushS === undefined ? '' : JSON.stringify([doing.bow, doing.stern, doing.pushS]);
    if (key !== pushKey) {
      pushKey = key;
      pushedS = 0;
    }
    pushedS += DT;
    const { pushS = Infinity } = doing;
    if (pushedS > pushS + 3 && advice?.act.pushS === pushS) pushedS = 0;
    s = harbourActs(s, pushedS > pushS + 1e-9 ? { ...doing, bow: 0, stern: 0 } : doing);
    s = reduce(s, { type: 'step', dt: DT });
    seconds += DT;
    trace?.(seconds, s);
    maxHeelDeg = Math.max(maxHeelDeg, Math.abs(s.boat.heelDeg));
    if (s.boat.overpoweredS > 2) overpoweredS += DT;
    minDepthM = Math.min(minDepthM, depthAt(s.boat.eastM, s.boat.northM));
  }
  return {
    ...result,
    done: s.goal?.done ?? false,
    seconds: Math.round(seconds),
    planM,
    replans: s.goal?.replans ?? 0,
    maxHeelDeg,
    overpoweredS,
    minDepthM,
    bumps: s.contact.reports.filter((r) => r.obstacleId !== 'fender').length,
    state: s,
  };
}
