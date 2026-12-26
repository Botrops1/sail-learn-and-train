/**
 * The last day out, kept on this device only (PHASE_DAYOUT_SPEC 5.3): for each part sailed to its
 * end what happened in it, for the ticks in Sail to and for the logbook.
 */
import type { Store } from './store';
import type { PartLog } from './tripLog';

export const TRIPS_KEY = 'sail-learn.trips';

/** By the part's id. */
export type TripMemory = Readonly<Record<string, PartLog>>;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const isNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value);

const isMoment = (value: unknown) =>
  isObject(value) &&
  typeof value.kind === 'string' &&
  typeof value.ok === 'boolean' &&
  ['utcMs', 'eastM', 'northM', 'kn', 'n', 'bad'].every((key) => isNumber(value[key]));
const isLog = (value: unknown): value is PartLog =>
  isObject(value) &&
  typeof value.part === 'string' &&
  Array.isArray(value.moments) &&
  value.moments.every(isMoment) &&
  Array.isArray(value.track) &&
  value.track.every((p) => Array.isArray(p) && p.length === 3 && p.every(isNumber));

export function readTrips(): TripMemory {
  try {
    const parsed: unknown = JSON.parse(globalThis.localStorage?.getItem(TRIPS_KEY) ?? '{}');
    if (!isObject(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter((entry): entry is [string, PartLog] => isLog(entry[1])),
    );
  } catch {
    return {};
  }
}

export function recordPart(log: PartLog): void {
  try {
    globalThis.localStorage?.setItem(
      TRIPS_KEY,
      JSON.stringify({ ...readTrips(), [log.part]: log }),
    );
  } catch {
    // Storage blocked: nothing is remembered.
  }
}

/** Remembers each part as she finishes it. */
export function watchTrips(store: Store): void {
  store.subscribe(({ trip }, previous) => {
    const before = previous.trip;
    if (!trip?.log || !before || trip.def !== before.def || trip.part !== before.part + 1) return;
    recordPart(trip.log);
  });
}
