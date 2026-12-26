import { goalAllowed } from './goal';
import type { AppState } from './store';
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
  };
}

const withScale = (s: AppState, timeScale: number): AppState =>
  s.settings.timeScale === timeScale ? s : { ...s, settings: { ...s.settings, timeScale } };

/** Back to the normal speed, when it was the trip that made time run fast. */
export function slowed(s: AppState): AppState {
  if (!s.trip || !(s.trip.fast || s.trip.phase === 'wait')) return s;
  return { ...withScale(s, 1), trip: { ...s.trip, fast: false, quietS: 0 } };
}

/** The trip is over before its end; she stays where she is. */
export const tripOff = (s: AppState): AppState => ({ ...slowed(s), trip: null });

/** At anchor until the part's time (PHASE_DAYOUT_SPEC 4.3): the clock jumps, then runs fast. */
export function startWait(s: AppState, jump: (s: AppState, utcMs: number) => AppState): AppState {
  const { trip } = s;
  const until = trip?.def.parts[trip.part]?.until;
  if (!trip || until === undefined || s.anchor.phase !== 'set') return s;
  const untilMs = nextLocalTime(s.clock.utcMs, until);
  const later = jump(s, settleFrom(s.clock.utcMs, untilMs));
  return { ...withScale(later, QUICK.waitScale), trip: { ...trip, phase: 'wait', untilMs } };
}

/** The part is done: the plan of the next one, or the end. */
function nextPart(s: AppState): AppState {
  const slow = slowed(s);
  const trip = slow.trip as TripState;
  const part = trip.part + 1;
  return { ...slow, trip: { ...trip, part, phase: part < trip.def.parts.length ? 'plan' : 'end' } };
}

/** After each step of the app (PHASE_DAYOUT_SPEC 4.2). */
export function stepTrip(prev: AppState, s: AppState): AppState {
  const { trip, goal } = s;
  if (!trip) return s;
  if (trip.phase === 'wait') {
    // The anchor slips: time goes back to normal, and the captain speaks first.
    if (s.anchor.alarm || s.anchor.phase !== 'set') {
      const slow = slowed(s);
      return { ...slow, trip: { ...(slow.trip as TripState), phase: 'plan' } };
    }
    return s.clock.utcMs >= trip.untilMs ? nextPart(s) : s;
  }
  if (trip.phase !== 'sail' || !goal) return s;
  if (goal.done) return nextPart(s);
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
