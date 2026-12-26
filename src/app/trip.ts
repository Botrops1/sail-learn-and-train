import { goalAllowed } from './goal';
import type { AppState } from './store';
import { endLog, newPartLog, slippedLog, stepLog, type PartEnd, type PartLog } from './tripLog';
import { nextLocalTime, QUICK, settleFrom, tripPart, type TripDef } from '../model/trips';

/**
 * A day out (PHASE_DAYOUT_SPEC), pure: which part of the trip she is in and what comes next. The
 * sailing itself is a goal like any other (`goal.ts`), with the captain's advice.
 */
export interface TripState {
  /** The trip's parts, and the one she is in; the number of parts once it is over. */
  def: TripDef;
  part: number;
  /**
   * `plan`: the captain has told what comes next and waits; `sail`: on the way to the part's goal;
   * `wait`: the hours at anchor run by; `end`: the trip is over.
   */
  phase: 'plan' | 'sail' | 'wait' | 'end';
  /** While she waits: until then, UTC ms. */
  untilMs: number;
  /** Time runs fast while there is nothing to do; and whether it does now because of that. */
  quick: boolean;
  fast: boolean;
  /** Seconds there has been nothing to do. */
  quietS: number;
  /** What happened in this part; before the next one, in the part that is over (M150). */
  log: PartLog | null;
}

export type TripCommand = 'go' | 'stop' | { quick: boolean };

/** He asks for nothing: she sails or motors on. */
const QUIET: ReadonlySet<string> = new Set(['good', 'motorOn']);

/** The trip of a link (`day=<part>`): before the part, or on its way when the link has its goal. */
export function tripFor(s: AppState, partId: string | null): TripState | null {
  const found = tripPart(partId);
  if (!found || !goalAllowed(s)) return null;
  const goal = found.trip.parts[found.part]?.goal;
  const under = goal !== undefined && s.goal?.target.id === goal && !s.goal.done;
  return {
    def: found.trip,
    part: found.part,
    phase: under ? 'sail' : 'plan',
    untilMs: 0,
    quick: true,
    fast: false,
    quietS: 0,
    log: under ? newPartLog(partId as string, s) : null,
  };
}

const withScale = (s: AppState, timeScale: number): AppState =>
  s.settings.timeScale === timeScale ? s : { ...s, settings: { ...s.settings, timeScale } };

/** Back to the normal speed, when it was the trip that made time run fast. */
export function slowed(s: AppState): AppState {
  if (!s.trip || !(s.trip.fast || s.trip.phase === 'wait')) return s;
  return { ...withScale(s, 1), trip: { ...s.trip, fast: false, quietS: 0 } };
}

/**
 * A speed chosen by hand stays (PHASE_DAYOUT_SPEC 4.3): x1 while it runs fast switches the fast
 * time off.
 */
export function speedByHand(s: AppState): AppState {
  const { trip } = s;
  if (!trip?.fast) return s;
  const quick = s.settings.timeScale !== 1;
  return { ...s, trip: { ...trip, quick, fast: false, quietS: 0 } };
}

/** The trip of an earlier moment she goes back to: at the normal speed, before the hours at anchor. */
export function earlierTrip(past: TripState | null, now: TripState | null): TripState | null {
  if (!past) return null;
  const phase = past.phase === 'wait' ? 'plan' : past.phase;
  return { ...past, phase, quick: now?.quick ?? past.quick, fast: false, quietS: 0 };
}

/** The trip is over before its end; she stays where she is. */
export const tripOff = (s: AppState): AppState => ({ ...slowed(s), trip: null });

/** At anchor until the part's time (PHASE_DAYOUT_SPEC 4.3): the clock jumps, then runs fast. */
export function startWait(s: AppState, jump: (s: AppState, utcMs: number) => AppState): AppState {
  const { trip } = s;
  const until = trip?.def.parts[trip.part]?.until;
  if (!trip || until === undefined || s.anchor.phase !== 'set') return s;
  const untilMs = nextLocalTime(s.clock.utcMs, until);
  // It holds: an alarm that still rings is about before.
  const quiet = { ...s, anchor: { ...s.anchor, alarm: false } };
  const later = jump(quiet, settleFrom(s.clock.utcMs, untilMs));
  return {
    ...withScale(later, QUICK.waitScale),
    trip: { ...withLog(trip, later), phase: 'wait', untilMs },
  };
}

/** The trip with the notes of the part that starts now; a part that goes on keeps its own. */
export function withLog(trip: TripState, s: AppState): TripState {
  const id = trip.def.parts[trip.part]?.id ?? '';
  return trip.log?.part === id ? trip : { ...trip, log: newPartLog(id, s) };
}

/** The part is done: the plan of the next one, or the end. */
function nextPart(s: AppState, how: PartEnd): AppState {
  const slow = slowed(s);
  const trip = slow.trip as TripState;
  const part = trip.part + 1;
  const log = trip.log && endLog(trip.log, s, how);
  return {
    ...slow,
    trip: { ...trip, log, part, phase: part < trip.def.parts.length ? 'plan' : 'end' },
  };
}

/** After each step of the app (PHASE_DAYOUT_SPEC 4.2). */
export function stepTrip(prev: AppState, s: AppState): AppState {
  const { trip } = s;
  if (!trip?.log || trip.phase === 'plan' || trip.phase === 'end') return s;
  const log = stepLog(trip.log, prev, s);
  return stepPhase(prev, log === trip.log ? s : { ...s, trip: { ...trip, log } });
}

function stepPhase(prev: AppState, s: AppState): AppState {
  const { goal } = s;
  const trip = s.trip as TripState;
  if (trip.phase === 'wait') {
    // The anchor slips: time goes back to normal, and the captain speaks first.
    if (s.anchor.alarm || s.anchor.phase !== 'set') {
      const slow = slowed(s);
      const log = trip.log && slippedLog(trip.log, s);
      return { ...slow, trip: { ...(slow.trip as TripState), log, phase: 'plan' } };
    }
    return s.clock.utcMs >= trip.untilMs ? nextPart(s, 'held') : s;
  }
  if (trip.phase !== 'sail' || !goal) return s;
  if (goal.done) {
    return nextPart(s, goal.target.kind === 'berth' ? 'moored' : 'anchored');
  }
  const dt = s.rig.timeS - prev.rig.timeS;
  const { timeScale } = s.settings;
  if (!QUIET.has(goal.advice?.id ?? '') || !trip.quick) {
    if (trip.fast) return slowed(s);
    return trip.quietS === 0 ? s : { ...s, trip: { ...trip, quietS: 0 } };
  }
  // Another speed was chosen by hand: that one stays.
  if (trip.fast) {
    return timeScale === QUICK.scale ? s : { ...s, trip: { ...trip, fast: false } };
  }
  if (timeScale !== 1 || !s.settings.timeBar) return s;
  const quietS = trip.quietS + dt;
  if (quietS < QUICK.afterS) return { ...s, trip: { ...trip, quietS } };
  return { ...withScale(s, QUICK.scale), trip: { ...trip, quietS: 0, fast: true } };
}
