import { mpsToKn, wrap180 } from './angles';
import { boat, type BoatData } from './boat';
import type { Controls } from './controls';
import type { Sit } from './dinghy';
import type { GennakerSetup } from './gennaker';
import { settling, type SteadyState } from './motion';
import { pointOfSail } from './pointsOfSail';
import { initialRig } from './sim';
import { trimState, type SailDamage, type SailName, type TrimState } from './trim';
import type { WaveTrain } from './waves';

/**
 * The green zone of a sheet (PHASE_DESKTOP_SPEC 7): how far to let it out on this course and in
 * this wind, everything else as it is, and the speed she could make with both sheets at their best.
 * It comes from the same steady speed and the same trim states as the sailing itself. Pure.
 *
 * One setting costs a few milliseconds, so the search is a generator: it stops within every setting,
 * after each round of settling, and the app spreads it over frames.
 */

/** The search first tries every so many %, then narrows down round the best and the ends. */
const COARSE_STEP_PCT = 10;
const FINE_STEP_PCT = 2;

/** Slower than this she does not sail, kn. */
const SAILS_FROM_KN = 0.5;

/** A setting belongs to the zone from this share of the best speed on. */
const NEAR_BEST = 0.98;

/** A zone is at least as wide as one press of − or +, so that no press can jump over it. */
const MIN_WIDTH_PCT = 5;

export interface ZoneInput {
  controls: Controls;
  headingDeg: number;
  /** The true wind now. */
  windDirDeg: number;
  twsKn: number;
  gennaker?: GennakerSetup;
  trains?: readonly WaveTrain[];
  dinghy?: { sit: Sit; boardPct: number; outhaulPct: number };
  /** Only when a sail is torn. */
  damage?: SailDamage;
}

export interface TrimZone {
  /** The ends of the zone, % eased. */
  from: number;
  to: number;
  best: number;
  bestKn: number;
  /**
   * 'good': the sail neither flaps nor stalls in it. 'fastest': on this course every setting that
   * does not flap stalls, so speed alone decides. 'any': the whole length of the sheet is as good.
   */
  kind: 'good' | 'fastest' | 'any';
}

export type ZoneSheet = 'ctl_mainsheet' | 'ctl_jib_sheet';
const SAIL_OF: Record<ZoneSheet, SailName> = { ctl_mainsheet: 'main', ctl_jib_sheet: 'jib' };

/** One setting tried: the settled speed and how the sail stands. */
interface Trial {
  kn: number;
  steady: SteadyState;
  /** She heels too far. */
  tooFar: boolean;
  state: TrimState;
}

/**
 * The settled boat with these controls; `near`: a settled state of nearly the same controls, to get
 * there sooner. The dinghy always starts from rest: close to a capsize it matters where she starts.
 */
function settle(
  input: ZoneInput,
  controls: Controls,
  near: SteadyState | null,
  data: BoatData,
): Generator<undefined, SteadyState, undefined> {
  return settling(controls, input.headingDeg, data, {
    heel: true,
    windDirDeg: input.windDirDeg,
    twsKn: input.twsKn,
    ...(input.trains ? { trains: input.trains } : {}),
    ...(input.gennaker ? { gennaker: input.gennaker } : {}),
    ...(input.dinghy ? { dinghy: input.dinghy } : {}),
    ...(input.damage ? { damage: input.damage } : {}),
    quick: true,
    ...(near && !input.dinghy ? { from: near } : {}),
  });
}

function* tryOut(
  input: ZoneInput,
  sheet: ZoneSheet,
  value: number,
  near: SteadyState | null,
  data: BoatData,
): Generator<undefined, Trial, undefined> {
  const controls = { ...input.controls, [sheet]: value };
  const steady = yield* settle(input, controls, near, data);
  return {
    kn: settledKnOf(steady, data),
    steady,
    tooFar: heelsTooFar(steady, data),
    state: sailStates(input, controls, steady, data)[SAIL_OF[sheet]],
  };
}

const settledKnOf = (steady: SteadyState, data: BoatData): number =>
  steady.capsize === 'none' ? mpsToKn(steady.speedMps, data) : 0;

/** How both sails stand on the settled boat. */
function sailStates(
  input: ZoneInput,
  controls: Controls,
  steady: SteadyState,
  data: BoatData,
): Record<SailName, TrimState> {
  const rig = initialRig(
    controls,
    data,
    {},
    {
      velocity: [steady.speedMps, 0, 0],
      headingDeg: input.headingDeg,
      heelDeg: steady.heelDeg,
    },
    { dirDeg: input.windDirDeg, twsKn: input.twsKn },
    input.gennaker,
  );
  return {
    main: trimState('main', rig, rig.wind.awaDeg, data),
    jib: trimState('jib', rig, rig.wind.awaDeg, data),
  };
}

/** Heeled so far that the rudder begins to lose its grip (PT-29, PT-32): fast perhaps, but not right. */
const heelsTooFar = (steady: SteadyState, data: BoatData): boolean =>
  Math.abs(steady.heelDeg) > data.physics.heel.overpoweredHeelDeg;

const flaps = (t: Trial): boolean => t.state === 'luffing';
const draws = (t: Trial): boolean => !flaps(t) && t.state !== 'stalled' && t.kn >= SAILS_FROM_KN;
/** Neither flapping nor stalled, she sails, and stays upright enough. */
const clean = (t: Trial): boolean => draws(t) && !t.tooFar;

/**
 * The search for one sheet, a setting at a time. Null: no zone (sail furled, no way to sail here, or
 * so much wind that she heels too far however the sheet stands).
 */
export function* searchZone(
  input: ZoneInput,
  sheet: ZoneSheet,
  data: BoatData = boat,
): Generator<undefined, TrimZone | null, undefined> {
  const twaDeg = wrap180(input.windDirDeg - input.headingDeg);
  if (input.twsKn <= 0 || pointOfSail(twaDeg, data).id === 'no_go') return null;

  const tried = new Map<number, Trial>();
  const values = () => [...tried.keys()].sort((a, b) => a - b);
  function* at(value: number): Generator<undefined, Trial, undefined> {
    const known = tried.get(value);
    if (known) return known;
    const next = values().reduce<number | null>(
      (found, v) => (found === null || Math.abs(v - value) < Math.abs(found - value) ? v : found),
      null,
    );
    const near = next === null ? null : (tried.get(next)?.steady ?? null);
    const trial = yield* tryOut(input, sheet, value, near, data);
    tried.set(value, trial);
    yield;
    return trial;
  }

  for (let v = 0; v <= 100; v += COARSE_STEP_PCT) {
    if ((yield* at(v)).state === 'furled') return null;
  }
  // Where the dinghy goes over at some settings, the good ones beside them may be few.
  if ([...tried.values()].some((t) => t.steady.capsize !== 'none')) {
    for (let v = COARSE_STEP_PCT / 2; v < 100; v += COARSE_STEP_PCT) yield* at(v);
  }
  // The good settings may all lie between two coarse ones: one stalled or heeled too far, the next
  // one flapping. In a fresh wind they may be few, so this goes down to single percents.
  if (![...tried.values()].some(clean)) {
    const all = values();
    const i = all.findIndex((v, k) => {
      const here = tried.get(v);
      const next = tried.get(all[k + 1] ?? -1);
      return here !== undefined && next !== undefined && !flaps(here) && flaps(next);
    });
    let low = all[i] ?? 0;
    let high = all[i + 1] ?? 0;
    while (high - low > 1) {
      const mid = Math.round((low + high) / 2);
      const t = yield* at(mid);
      if (clean(t)) break;
      if (flaps(t)) high = mid;
      else low = mid;
    }
  }

  const kind = [...tried.values()].some(clean) ? 'good' : 'fastest';
  // Every setting at which the sail works heels her too far: no sheet helps, she needs less sail.
  if (kind === 'fastest' && [...tried.values()].some(draws)) return null;
  const allowed = (t: Trial): boolean =>
    kind === 'good' ? clean(t) : !flaps(t) && !t.tooFar && t.kn >= SAILS_FROM_KN;
  const bestOf = (): number | null => {
    let found: number | null = null;
    for (const v of values()) {
      const t = tried.get(v) as Trial;
      if (allowed(t) && (found === null || t.kn > (tried.get(found) as Trial).kn)) found = v;
    }
    return found;
  };
  let best = bestOf();
  if (best === null) return null;
  for (const step of [COARSE_STEP_PCT / 2, FINE_STEP_PCT]) {
    for (;;) {
      const before: number = best;
      if (before - step >= 0) yield* at(before - step);
      if (before + step <= 100) yield* at(before + step);
      best = bestOf() as number;
      if (best === before) break;
    }
  }
  const bestKn = (tried.get(best) as Trial).kn;
  const inZone = (t: Trial): boolean => allowed(t) && t.kn >= NEAR_BEST * bestKn;

  /** The last setting of the zone on one side of the best. */
  function* end(direction: 1 | -1, middle: number): Generator<undefined, number, undefined> {
    let inside = middle;
    let outside: number | null = null;
    const side = values().filter((v) => (v - middle) * direction > 0);
    if (direction < 0) side.reverse();
    for (const v of side) {
      if (!inZone(tried.get(v) as Trial)) {
        outside = v;
        break;
      }
      inside = v;
    }
    while (outside !== null && Math.abs(outside - inside) > FINE_STEP_PCT) {
      const mid = Math.round((inside + outside) / 2);
      if (inZone(yield* at(mid))) inside = mid;
      else outside = mid;
    }
    return inside;
  }
  let from = yield* end(-1, best);
  let to = yield* end(1, best);
  // Very narrow: wider by the next settings that are still allowed, the faster side first.
  while (to - from < MIN_WIDTH_PCT) {
    const down = from > 0 ? yield* at(from - 1) : null;
    const up = to < 100 ? yield* at(to + 1) : null;
    const downKn = down && allowed(down) ? down.kn : -1;
    const upKn = up && allowed(up) ? up.kn : -1;
    if (downKn < 0 && upKn < 0) break;
    if (downKn > upKn) from -= 1;
    else to += 1;
  }
  return { from, to, best, bestKn, kind: from === 0 && to === 100 ? 'any' : kind };
}

/** Both sheets at their best together, % eased, and the speed she then makes. */
export interface BestTrim extends Record<ZoneSheet, number> {
  kn: number;
}

/**
 * Both sheets at their best on this course without heeling too far; null where she heels too far in
 * any case. From the best of each sheet alone it climbs, one sheet at a time, until neither helps
 * any more.
 */
export function* searchBestTrim(
  input: ZoneInput,
  main: TrimZone | null,
  jib: TrimZone | null,
  data: BoatData = boat,
): Generator<undefined, BestTrim | null, undefined> {
  const setting = {
    ctl_mainsheet: main?.best ?? input.controls.ctl_mainsheet,
    ctl_jib_sheet: jib?.best ?? input.controls.ctl_jib_sheet,
  };
  const sheets = (['ctl_mainsheet', 'ctl_jib_sheet'] as const).filter((sheet) =>
    sheet === 'ctl_mainsheet' ? main : jib,
  );
  let steady: SteadyState | null = null;
  function* speed(at: typeof setting): Generator<undefined, number, undefined> {
    steady = yield* settle(input, { ...input.controls, ...at }, steady, data);
    if (steady.capsize !== 'none') return -Infinity;
    // Below zero while she heels too far, and higher the less she does: the climb leads out of it.
    return heelsTooFar(steady, data) ? -Math.abs(steady.heelDeg) : mpsToKn(steady.speedMps, data);
  }
  let kn = yield* speed(setting);
  yield;
  for (const step of [COARSE_STEP_PCT, COARSE_STEP_PCT / 2, FINE_STEP_PCT]) {
    for (const sheet of sheets) {
      for (const direction of [1, -1]) {
        for (;;) {
          const value = setting[sheet] + direction * step;
          if (value < 0 || value > 100) break;
          const next: number = yield* speed({ ...setting, [sheet]: value });
          yield;
          if (next <= kn) break;
          kn = next;
          setting[sheet] = value;
        }
      }
    }
  }
  return kn >= 0 ? { ...setting, kn } : null;
}

/** The speed she could make on this course with both sheets at their best, kn (see `searchBestTrim`). */
export function* searchPossibleKn(
  input: ZoneInput,
  main: TrimZone | null,
  jib: TrimZone | null,
  data: BoatData = boat,
): Generator<undefined, number | null, undefined> {
  return (yield* searchBestTrim(input, main, jib, data))?.kn ?? null;
}

/** The boat as she settles with the ropes as they are now. */
export interface SettledTrim {
  kn: number;
  /** She heels too far. */
  tooFar: boolean;
  sails: Record<SailName, TrimState>;
}

/** The boat as she is trimmed now, settled; a round at a time, like the searches. */
export function* searchSettled(
  input: ZoneInput,
  data: BoatData = boat,
): Generator<undefined, SettledTrim, undefined> {
  const steady = yield* settle(input, input.controls, null, data);
  return {
    kn: settledKnOf(steady, data),
    tooFar: heelsTooFar(steady, data),
    sails: sailStates(input, input.controls, steady, data),
  };
}

/** The speed she settles at as she is trimmed now, kn; a round at a time, like the searches. */
export function* searchSettledKn(
  input: ZoneInput,
  data: BoatData = boat,
): Generator<undefined, number, undefined> {
  return settledKnOf(yield* settle(input, input.controls, null, data), data);
}

/** The speed she settles at with one sheet at another setting, kn; 0 where she would go over. */
export function speedWith(
  input: ZoneInput,
  sheet: ZoneSheet,
  value: number,
  data: BoatData = boat,
): number {
  return finish(
    searchSettledKn({ ...input, controls: { ...input.controls, [sheet]: value } }, data),
  );
}

/** Runs a search to its end at once (tests, and wherever a few hundred milliseconds do not matter). */
export function finish<T>(search: Generator<undefined, T, undefined>): T {
  for (;;) {
    const step = search.next();
    if (step.done) return step.value;
  }
}
