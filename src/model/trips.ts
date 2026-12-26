import tripsFile from '../../content/areas/trips.json';
import type { AreaData } from './area';
import { area } from './area';
import { localParts } from './clock';

/** The trips (PHASE_DAYOUT_SPEC 3): parts sailed one after the other, some of them at anchor. */
export interface TripPart {
  id: string;
  /** The link that opens this part by itself. */
  start: string;
  /** She sails: the goal's id in the area's list. */
  goal?: string;
  /** She lies at anchor until this local time, "HH:MM". */
  until?: string;
}
export interface TripDef {
  id: string;
  area: string;
  /** The wind of the whole trip, as link keys. */
  wind: string;
  parts: TripPart[];
}

const file = tripsFile as Omit<typeof tripsFile, 'trips'> & { trips: TripDef[] };

export const TRIPS: readonly TripDef[] = file.trips;
/** The time scale of the quiet parts, how long it must be quiet before (seconds), and at anchor. */
export const QUICK = {
  scale: file.quickScale,
  afterS: file.quickAfterS,
  waitScale: file.waitScale,
};

/** The trip a part's link belongs to (`day=<part>`), and which part it is. */
export function tripPart(
  partId: string | null,
  areaId: string = area.id,
): { trip: TripDef; part: number } | null {
  for (const trip of TRIPS) {
    const part = trip.parts.findIndex((p) => p.id === partId);
    if (part >= 0 && trip.area === areaId) return { trip, part };
  }
  return null;
}

const MINUTE_MS = 60_000;
const DAY_MIN = 1440;

/** The next moment, from `utcMs` on, when the clock on board shows the local time `at` ("HH:MM"). */
export function nextLocalTime(utcMs: number, at: string, areaData: AreaData = area): number {
  const [h = 0, m = 0] = at.split(':').map(Number);
  const now = localParts(utcMs, areaData);
  const minutes = h * 60 + m - (now.hour * 60 + now.minute);
  const start = utcMs - now.second * 1000;
  return start + ((minutes + DAY_MIN) % DAY_MIN) * MINUTE_MS;
}

/** Where the clock starts to run again before `untilMs`: she still has this long to settle. */
export const settleFrom = (utcMs: number, untilMs: number): number =>
  Math.max(utcMs, untilMs - file.settleMin * MINUTE_MS);
