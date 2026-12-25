import { boat, type BoatData } from './boat';
import { pointOfSail, type PointOfSail } from './pointsOfSail';
import { searchBest } from './runPicture';
import type { ZoneInput } from './trimZone';

/**
 * The speed picture (PHASE_DESKTOP2_SPEC 14; sailors call it a polar diagram): how fast she can sail
 * on every course in one wind, and which part of that the learner has reached. Pure.
 */

/** The curve has a point every so many degrees, and what was sailed is kept in as many parts. */
export const COURSE_STEP_DEG = 10;
const LAST_COURSE = 180 / COURSE_STEP_DEG;

/** A point of the curve; `kn` null: no sailing there, or she heels too far however the sheets stand. */
export interface CurvePoint {
  twaDeg: number;
  kn: number | null;
}

/**
 * The best speed on each course from the bow to the stern, the boat otherwise as in `input`: the same
 * search as the green zones and their possible speed. She is the same on both sides.
 */
export function* searchCurve(
  input: ZoneInput,
  data: BoatData = boat,
): Generator<undefined, CurvePoint[], undefined> {
  const points: CurvePoint[] = [];
  for (let i = 0; i <= LAST_COURSE; i += 1) {
    const twaDeg = i * COURSE_STEP_DEG;
    const best = yield* searchBest({ ...input, windDirDeg: input.headingDeg + twaDeg }, data);
    points.push({ twaDeg, kn: best?.kn ?? null });
  }
  // A single course between two on which she heels too far is no place to sail either.
  return points.map((point, i) =>
    (points[i - 1]?.kn ?? null) === null && (points[i + 1]?.kn ?? null) === null
      ? { ...point, kn: null }
      : point,
  );
}

/** Closer to the wind than this nobody sails, degrees: the no-go zone of the points of sail. */
export function noGoDeg(data: BoatData = boat): number {
  return data.physics.display.pointsOfSail.find((band) => band.id === 'no_go')?.toDeg ?? 0;
}

/** The share reached on a course: between two sailed ones it runs from the one to the other. */
export function sailedShare(sailed: Sailed, side: WindSide, twaDeg: number): number {
  const at = twaDeg / COURSE_STEP_DEG;
  const [low, near, high] = [Math.floor(at), Math.round(at), Math.ceil(at)].map(
    (i) => sailed[side][i] ?? 0,
  ) as [number, number, number];
  return low > 0 && high > 0 ? low + (high - low) * (at - Math.floor(at)) : near;
}

/** The speed between two points of the curve; null beside a gap. */
export function curveKn(curve: readonly CurvePoint[], twaDeg: number): number | null {
  const at = Math.min(180, Math.abs(twaDeg)) / COURSE_STEP_DEG;
  const low = curve[Math.floor(at)]?.kn ?? null;
  const high = curve[Math.ceil(at)]?.kn ?? null;
  if (low === null || high === null) return Number.isInteger(at) ? low : null;
  return low + (high - low) * (at - Math.floor(at));
}

export interface CurveWords {
  course: PointOfSail['id'];
  kn: number;
}

/** Where she is fastest and where slowest, of the courses on which she sails at all. */
export function curveWords(
  curve: readonly CurvePoint[],
  data: BoatData = boat,
): { fastest: CurveWords; slowest: CurveWords } | null {
  const sailed = curve.flatMap(({ twaDeg, kn }) => (kn === null ? [] : [{ twaDeg, kn }]));
  const [first] = sailed;
  if (!first) return null;
  const words = ({ twaDeg, kn }: { twaDeg: number; kn: number }): CurveWords => ({
    course: pointOfSail(twaDeg, data).id,
    kn,
  });
  return {
    fastest: words(sailed.reduce((a, b) => (b.kn > a.kn ? b : a), first)),
    slowest: words(sailed.reduce((a, b) => (b.kn < a.kn ? b : a), first)),
  };
}

export type WindSide = 'port' | 'starboard';

/**
 * What the learner has sailed: for every side the wind can come from and every course, the largest
 * share of the best speed that the ropes allowed, 0 to 1. A share holds in every wind.
 */
export type Sailed = Readonly<Record<WindSide, readonly number[]>>;

const none = (): number[] => Array.from({ length: LAST_COURSE + 1 }, () => 0);
export const NOT_SAILED: Sailed = { port: none(), starboard: none() };

/** A smaller gain than this is not worth keeping. */
const GAIN = 0.01;

/** The same object when nothing got better. A positive angle: the wind from starboard. */
export function withSailed(
  sailed: Sailed,
  parts: readonly { twaDeg: number; share: number }[],
): Sailed {
  const next = { port: [...sailed.port], starboard: [...sailed.starboard] };
  let better = false;
  for (const { twaDeg, share } of parts) {
    const side = next[twaDeg >= 0 ? 'starboard' : 'port'];
    const i = Math.round(Math.abs(twaDeg) / COURSE_STEP_DEG);
    const reached = Math.min(1, share);
    if (!(reached >= (side[i] ?? 0) + GAIN)) continue;
    side[i] = reached;
    better = true;
  }
  return better ? next : sailed;
}

/** What was kept, as text; junk or null give nothing sailed. */
export function parseSailed(text: string | null): Sailed {
  try {
    const raw = JSON.parse(text ?? '') as Partial<Record<WindSide, unknown>> | null;
    const side = (value: unknown): number[] =>
      none().map((zero, i) => {
        const share: unknown = Array.isArray(value) ? value[i] : zero;
        return typeof share === 'number' && share > 0 && share <= 1 ? share : zero;
      });
    return { port: side(raw?.port), starboard: side(raw?.starboard) };
  } catch {
    return NOT_SAILED;
  }
}
