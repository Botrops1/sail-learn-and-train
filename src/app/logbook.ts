import type { TripDef } from '../model/trips';
import { trackLength, worthAgain, type Moment, type PartLog, type TrackPoint } from './tripLog';
import type { TripMemory } from './tripMemory';

/** The logbook of the day out (PHASE_DAYOUT_SPEC 6), pure: what the page shows, from the notes. */
export interface Logbook {
  /** In the order of the day; the number on the page is the place here, from 1. */
  moments: Moment[];
  /** One stretch for each part sailed. */
  tracks: (readonly TrackPoint[])[];
  allM: number;
  engineM: number;
  worth: Moment | null;
}

/** The parts of these trips that were sailed to their end; null: none was. */
export function logbookOf(trips: readonly TripDef[], memory: TripMemory): Logbook | null {
  const logs = trips
    .flatMap((trip) => trip.parts)
    .map((part) => memory[part.id])
    .filter((log): log is PartLog => log !== undefined);
  if (logs.length === 0) return null;
  const lengths = logs.map((log) => trackLength(log.track));
  const moments = logs.flatMap((log) => [...log.moments].sort((a, b) => a.utcMs - b.utcMs));
  return {
    moments,
    tracks: logs.map((log) => log.track),
    allM: lengths.reduce((sum, { allM }) => sum + allM, 0),
    engineM: lengths.reduce((sum, { engineM }) => sum + engineM, 0),
    worth: worthAgain(moments),
  };
}

export interface TrackRun {
  engine: boolean;
  points: (readonly [eastM: number, northM: number])[];
}

/** A track in runs of engine or sails, each starting where the one before ended. */
export function trackRuns(track: readonly TrackPoint[]): TrackRun[] {
  const runs: TrackRun[] = [];
  for (const [east, north, engine] of track) {
    const last = runs.at(-1);
    if (last) last.points.push([east, north]);
    if (last?.engine !== (engine === 1)) {
      runs.push({ engine: engine === 1, points: [[east, north]] });
    }
  }
  return runs.filter((run) => run.points.length > 1);
}

export interface Badge {
  x: number;
  y: number;
}

/**
 * Where the numbers stand: beside their spot when another number is there already, so that each can
 * be read. `apartPx`: the middle of one to the middle of the next.
 */
export function spreadBadges(spots: readonly Badge[], apartPx: number): Badge[] {
  const placed: Badge[] = [];
  const free = (p: Badge) => placed.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= apartPx - 0.5);
  for (const spot of spots) {
    let best = spot;
    // Rings round the spot, each a little farther out, until there is room.
    search: for (let ring = 0; ring < 6; ring += 1) {
      const steps = ring === 0 ? 1 : ring * 6;
      for (let i = 0; i < steps; i += 1) {
        const a = (i / steps) * 2 * Math.PI;
        const next = {
          x: spot.x + ring * apartPx * Math.cos(a),
          y: spot.y + ring * apartPx * Math.sin(a),
        };
        if (!free(next)) continue;
        best = next;
        break search;
      }
    }
    placed.push(best);
  }
  return placed;
}

/**
 * The map's middle and scale so that all of it fits into the picture, metres and metres per px.
 * `within`: beyond this box the map is empty, so the picture slides away from its edge by up to
 * `slidePx`, as far as the points keep some room.
 */
export function fitChart(
  points: readonly (readonly number[])[],
  size: { w: number; h: number },
  roomPx: number,
  within?: Readonly<Record<'west' | 'east' | 'south' | 'north', number>>,
  slidePx = 0,
): { eastM: number; northM: number; metresPerPx: number } {
  const range = (axis: 0 | 1) => {
    const values = points.map((p) => p[axis] ?? 0);
    return { low: Math.min(...values), high: Math.max(...values) };
  };
  const [east, north] = [range(0), range(1)];
  const metresPerPx = Math.max(
    (east.high - east.low) / Math.max(1, size.w - 2 * roomPx),
    (north.high - north.low) / Math.max(1, size.h - 2 * roomPx),
    LEAST_M_PER_PX,
  );
  const middle = ({ low, high }: { low: number; high: number }, px: number, edges: number[]) => {
    const at = (low + high) / 2;
    const [from = -Infinity, to = Infinity] = edges;
    const half = (px * metresPerPx) / 2;
    const most = slidePx * metresPerPx;
    const slide = Math.max(0, from - (at - half)) - Math.max(0, at + half - to);
    return at + Math.max(-most, Math.min(most, slide));
  };
  return {
    eastM: middle(east, size.w, within ? [within.west, within.east] : []),
    northM: middle(north, size.h, within ? [within.south, within.north] : []),
    metresPerPx,
  };
}
/** Hours at one anchor are not blown up to fill the chart. */
const LEAST_M_PER_PX = 2;
