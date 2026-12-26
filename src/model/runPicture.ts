import { knToMps } from './angles';
import { boat, type BoatData } from './boat';
import { EXERCISE_SETTINGS, type ExerciseSettings } from './exercises';
import { pointOfSail, type PointOfSail } from './pointsOfSail';
import {
  searchBestTrim,
  searchSettled,
  searchSettledKn,
  searchZone,
  type BestTrim,
  type ZoneInput,
  type ZoneSheet,
} from './trimZone';

/**
 * A finished run as a picture (PHASE_DESKTOP2_SPEC 13): where the sails pulled well, where speed was
 * lost, and the one or two things that cost most. It compares the speed the ropes allow with the
 * best speed on that course (the green zones'), so slowing down in a turn costs nothing. Pure.
 */

/** What was wrong with a sheet: too far in, too far out, or so far out that the sail flapped. */
export type LossHow = 'tight' | 'loose' | 'flaps';
export type LossSheets = 'main' | 'jib' | 'both';
export interface LossCause {
  how: LossHow;
  sheets: LossSheets;
}

/** One course, wind and trim, judged. */
export interface Judgement {
  /** The speed the ropes allow, and the best on that course, kn. */
  kn: number;
  possibleKn: number;
  /** Null: nothing worth naming; `fixedKn`: what she makes with just these sheets put right. */
  cause: (LossCause & { fixedKn: number }) | null;
}

/** A moment of the run. */
export interface RunSample {
  atS: number;
  /** She was set here (a step with its own start, or Back): no line from the sample before. */
  setHere?: boolean;
  eastM: number;
  northM: number;
  /** The true wind. */
  windDirDeg: number;
  twsKn: number;
  twaDeg: number;
}

/** What the trim is worth at a moment; 'none': not judged (no way to sail there, a motor, a stop asked for). */
export type RunColour = 'good' | 'some' | 'much' | 'none';

export interface RunPart {
  colour: RunColour;
  /** Indices of the samples it runs through, first and last. */
  from: number;
  to: number;
}

export interface RunFinding {
  cause: LossCause;
  course: PointOfSail['id'];
  /** How long it lasted, and the speeds meanwhile, on average, kn. */
  seconds: number;
  kn: number;
  /** With just the named sheets put right. */
  fixedKn: number;
  /** What that would have won, m. */
  lostM: number;
  colour: RunColour;
  /** The sample in the middle of its longest stretch: where its number stands. */
  at: number;
}

export interface RunPicture {
  samples: readonly RunSample[];
  parts: readonly RunPart[];
  /** The costliest first. */
  findings: readonly RunFinding[];
  /** The share of its time that could be judged. */
  counted: number;
  /** The true wind of the run, on average. */
  wind: { fromDeg: number; kn: number };
}

/** Where both sheets stand when the search begins, % eased; in a fresh wind it begins again. */
const START_EASED = { ctl_mainsheet: 20, ctl_jib_sheet: 20 };
const FRESH_STARTS_EASED = [
  { ctl_mainsheet: 40, ctl_jib_sheet: 40 },
  { ctl_mainsheet: 60, ctl_jib_sheet: 90 },
];

/**
 * Both sheets at their best on this course and in this wind, wherever they stand now; null: no way
 * to sail here, or she heels too far in any case. The search moves one sheet at a time, so in a
 * fresh wind it can stay where the other one heels her too far: there it starts from three places.
 */
export function* searchBest(
  input: ZoneInput,
  data: BoatData = boat,
): Generator<undefined, BestTrim | null, undefined> {
  const from = (sheets: Record<ZoneSheet, number>): ZoneInput => ({
    ...input,
    controls: { ...input.controls, ...sheets },
  });
  const { tooFar } = yield* searchSettled(from(START_EASED), data);
  let best: BestTrim | null = null;
  for (const start of [START_EASED, ...(tooFar ? FRESH_STARTS_EASED : [])]) {
    const here = from(start);
    const main = yield* searchZone(here, 'ctl_mainsheet', data);
    const jib = yield* searchZone(here, 'ctl_jib_sheet', data);
    const found = main || jib ? yield* searchBestTrim(here, main, jib, data) : null;
    if (found && found.kn > (best?.kn ?? 0)) best = found;
  }
  return best;
}

/**
 * What the trim is worth against `best`, and which of `sheets` (those the learner has in hand) costs
 * what is missing. Null: not judged.
 */
export function* judgeTrim(
  input: ZoneInput,
  best: BestTrim | null,
  sheets: readonly ZoneSheet[] = SHEETS,
  settings: ExerciseSettings = EXERCISE_SETTINGS,
  data: BoatData = boat,
): Generator<undefined, Judgement | null, undefined> {
  const { compareFromKn, goodFrom, sharedBlame } = settings.picture;
  if (best === null || best.kn < compareFromKn) return null;
  const now = yield* searchSettled(input, data);
  // Fast perhaps, but not right: she heels so far that the rudder loses its grip.
  if (now.tooFar) return null;
  const found = { kn: Math.min(now.kn, best.kn), possibleKn: best.kn };
  if (now.kn >= goodFrom * best.kn) return { ...found, cause: null };

  /** Her speed with just this sheet put right. */
  const alone = { ctl_mainsheet: now.kn, ctl_jib_sheet: now.kn };
  for (const sheet of sheets) {
    if (now.sails[SAIL[sheet]] === 'furled' || input.controls[sheet] === best[sheet]) continue;
    const controls = { ...input.controls, [sheet]: best[sheet] };
    alone[sheet] = yield* searchSettledKn({ ...input, controls }, data);
  }
  const how = (sheet: ZoneSheet): LossHow =>
    input.controls[sheet] < best[sheet]
      ? 'tight'
      : now.sails[SAIL[sheet]] === 'luffing'
        ? 'flaps'
        : 'loose';
  const [first, second] =
    alone.ctl_mainsheet >= alone.ctl_jib_sheet ? SHEETS : ([SHEETS[1], SHEETS[0]] as const);
  const gain = (sheet: ZoneSheet) => alone[sheet] - now.kn;
  if (gain(first) <= 0) return { ...found, cause: null };
  const both = gain(second) >= sharedBlame * gain(first) && how(second) === how(first);
  return {
    ...found,
    cause: {
      how: how(first),
      sheets: both ? 'both' : SAIL[first],
      fixedKn: both ? best.kn : alone[first],
    },
  };
}

const SHEETS = ['ctl_mainsheet', 'ctl_jib_sheet'] as const satisfies readonly ZoneSheet[];
const SAIL = { ctl_mainsheet: 'main', ctl_jib_sheet: 'jib' } as const;

/** `verdicts[i]`: what the trim was worth at `samples[i]`; null = not judged. */
export function runPicture(
  samples: readonly RunSample[],
  verdicts: readonly (Judgement | null)[],
  settings: ExerciseSettings = EXERCISE_SETTINGS,
  data: BoatData = boat,
): RunPicture {
  const { goodFrom, someFrom, findS, findLostM, findKn, findMax } = settings.picture;
  const colourOf = (kn: number, possibleKn: number): RunColour =>
    kn >= goodFrom * possibleKn ? 'good' : kn >= someFrom * possibleKn ? 'some' : 'much';

  const parts: RunPart[] = [];
  interface Tally {
    cause: LossCause;
    course: PointOfSail['id'];
    seconds: number;
    knS: number;
    fixedKnS: number;
    possibleKnS: number;
    stretch: { from: number; to: number };
    longest: { from: number; to: number };
  }
  const tallies = new Map<string, Tally>();
  samples.forEach((sample, i) => {
    const verdict = verdicts[i] ?? null;
    const colour = verdict ? colourOf(verdict.kn, verdict.possibleKn) : 'none';
    const part = parts[parts.length - 1];
    // A part reaches to the first sample of the next one, so that the line has no gaps.
    if (part && !sample.setHere) part.to = i;
    if (part?.colour !== colour || sample.setHere) parts.push({ colour, from: i, to: i });

    const next = samples[i + 1];
    if (!verdict?.cause || !next || next.setHere) return;
    const course = pointOfSail(sample.twaDeg, data).id;
    const key = `${verdict.cause.how}|${verdict.cause.sheets}|${course}`;
    const seconds = next.atS - sample.atS;
    const tally = tallies.get(key) ?? {
      cause: { how: verdict.cause.how, sheets: verdict.cause.sheets },
      course,
      seconds: 0,
      knS: 0,
      fixedKnS: 0,
      possibleKnS: 0,
      stretch: { from: i, to: i },
      longest: { from: i, to: i },
    };
    tally.seconds += seconds;
    tally.knS += verdict.kn * seconds;
    tally.fixedKnS += verdict.cause.fixedKn * seconds;
    tally.possibleKnS += verdict.possibleKn * seconds;
    tally.stretch = tally.stretch.to === i ? tally.stretch : { from: i, to: i };
    tally.stretch.to = i + 1;
    const length = (stretch: { from: number; to: number }) => stretch.to - stretch.from;
    if (length(tally.stretch) >= length(tally.longest)) tally.longest = tally.stretch;
    tallies.set(key, tally);
  });

  const findings = [...tallies.values()]
    .map(({ cause, course, seconds, knS, fixedKnS, possibleKnS, longest }): RunFinding => {
      const kn = knS / seconds;
      const fixedKn = fixedKnS / seconds;
      return {
        cause,
        course,
        seconds,
        kn,
        fixedKn,
        lostM: knToMps(fixedKn - kn, data) * seconds,
        colour: colourOf(kn, possibleKnS / seconds),
        at: Math.floor((longest.from + longest.to) / 2),
      };
    })
    .filter(
      (found) =>
        found.seconds >= findS && found.lostM >= findLostM && found.fixedKn - found.kn >= findKn,
    )
    .sort((a, b) => b.lostM - a.lostM)
    .slice(0, findMax);
  const judged = samples.filter((_, i) => verdicts[i]).length;
  return {
    samples,
    parts,
    findings,
    counted: judged / Math.max(1, samples.length),
    wind: meanWind(samples),
  };
}

/** The mean direction (as a vector, so that 350 and 10 give 0) and the mean strength. */
function meanWind(samples: readonly RunSample[]): RunPicture['wind'] {
  let [north, east, kn] = [0, 0, 0];
  for (const { windDirDeg, twsKn } of samples) {
    north += Math.cos(rad(windDirDeg));
    east += Math.sin(rad(windDirDeg));
    kn += twsKn / samples.length;
  }
  return { fromDeg: (Math.atan2(east, north) * 180) / Math.PI, kn };
}
const rad = (deg: number): number => (deg * Math.PI) / 180;
