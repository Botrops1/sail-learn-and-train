/**
 * The run as it is sailed, for its picture (PHASE_DESKTOP2_SPEC 13.3): a sample every second of app
 * time, and what the trim was worth there, worked out a little in every frame. The sums are
 * `src/model/runPicture.ts`.
 */
import { wrap180 } from '../model/angles';
import { EXERCISE_SETTINGS, exerciseDef, type ExerciseDef } from '../model/exercises';
import {
  judgeTrim,
  runPicture,
  searchBest,
  type Judgement,
  type RunPicture,
  type RunSample,
} from '../model/runPicture';
import type { BestTrim, ZoneInput, ZoneSheet } from '../model/trimZone';
import type { ExerciseRun } from './exerciseRun';
import type { AppState } from './store';
import { zoneInput, zonesMoved } from './trimZones';
import { workFor } from './workSlice';

/** The part of a frame for the sums: small while she sails, more when the summary waits for them. */
const SAILING = { share: 0.1, longestMs: 1 };
const WAITING = { share: 0.5, longestMs: 40 };

/** A course, wind and trim that lasted, and its judgement once worked out. */
interface Stretch {
  input: ZoneInput;
  /** The sheets whose fault is the learner's: none in a turn, or before the learner did anything. */
  sheets: readonly ZoneSheet[];
  /** False in a step that asks to give speed away: only for the speed picture. */
  counts: boolean;
  verdict?: Judgement | null;
}

export interface RunRecorder {
  frame(state: AppState): void;
  /** The finished run's picture; 'working' while its sums are not done; null: this run has none. */
  picture(run: ExerciseRun): RunPicture | 'working' | null;
  onReady(listener: () => void): void;
  /** The courses of a finished run, each with the share of its best speed that the ropes allowed. */
  onSailed(listener: (parts: { twaDeg: number; share: number }[]) => void): void;
}

/** A run under sail that the learner sails: the yacht's exercises, and their own tries. */
export function isRecorded(run: ExerciseRun): boolean {
  const def = exerciseDef(run.id);
  return run.demo !== 'watch' && (def?.own ?? def?.ownTry) !== undefined;
}

/** A recorded run has a picture unless its exercise is not about speed. */
export function hasPicture(run: ExerciseRun): boolean {
  return isRecorded(run) && exerciseDef(run.id)?.speedCounts !== false;
}

/** The sheets that the steps up to this one hand to the learner. */
function sheetsOf(def: ExerciseDef, step: number): ZoneSheet[] {
  const rows = def.steps.slice(0, step + 1).flatMap((s) => s.bar);
  return (['ctl_mainsheet', 'ctl_jib_sheet'] as const).filter((id) =>
    rows.includes(`control:${id}`),
  );
}

/** What there is to judge now: the trim, and the sheets the learner answers for. */
function toJudge(state: AppState, run: ExerciseRun, turnedDegS: number): Stretch | null {
  const def = exerciseDef(run.id);
  const step = def?.steps[run.step];
  if (!def || !step || run.status !== 'running') return null;
  const input = zoneInput(state);
  if (!input) return null;
  const turning = turnedDegS >= EXERCISE_SETTINGS.picture.turnDegS;
  // Reading the card, a learner leaves the ropes as the step before, or the start, wanted them.
  const begun = run.log.some((entry) => entry.kind === 'action' && entry.atS >= run.stepStartS);
  const counts = step.speedCounts !== false;
  return { input, counts, sheets: begun && !turning ? sheetsOf(def, run.step) : [] };
}

/** Where the sheets stand makes no difference to the best trim. */
const bothSheets = (input: ZoneInput): ZoneInput => ({
  ...input,
  controls: { ...input.controls, ctl_mainsheet: 0, ctl_jib_sheet: 0 },
});
const sameCase = (a: Stretch, b: Stretch) =>
  a.counts === b.counts && a.sheets.length === b.sheets.length;

/** `clock`: real milliseconds, for the share of a frame. */
export function createRunRecorder(clock: () => number = () => performance.now()): RunRecorder {
  /** The samples with the stretch each belongs to, and the step it was in. */
  let samples: (RunSample & { step: number; runS: number; stretch: Stretch | null })[] = [];
  let runId = '';
  /** The run's clock at the last sample, and the app time sampled so far (without what Back undid). */
  let lastS = -Infinity;
  let setHere = false;
  let lastStep = 0;
  /** The run's clock at the last Back, and the end was sampled. */
  let backS = -1;
  let ended = false;
  let queue: Stretch[] = [];
  let work: Generator<undefined, void, undefined> | null = null;
  /** The best trims found. */
  let bests: { input: ZoneInput; best: BestTrim | null }[] = [];
  let ready: RunPicture | null = null;
  let lastFrameMs: number | null = null;
  const listeners = new Set<() => void>();
  const sailed = new Set<(parts: { twaDeg: number; share: number }[]) => void>();

  function reset(id: string): void {
    samples = [];
    runId = id;
    lastS = -Infinity;
    setHere = false;
    lastStep = 0;
    backS = -1;
    ended = false;
    queue = [];
    work = null;
    bests = [];
    ready = null;
  }

  function* judge(stretch: Stretch): Generator<undefined, void, undefined> {
    const input = bothSheets(stretch.input);
    let known = bests.find((b) => !zonesMoved(b.input, input));
    if (!known) {
      known = { input, best: yield* searchBest(stretch.input) };
      bests.push(known);
    }
    stretch.verdict = yield* judgeTrim(stretch.input, known.best, stretch.sheets);
  }

  function sample(state: AppState, run: ExerciseRun): void {
    const { picture } = EXERCISE_SETTINGS;
    // Back undoes what came after the point it goes to: the picture shows the way that was sailed on.
    const went = run.log.filter(({ kind }) => kind === 'back' || kind === 'rewind').pop();
    const wentS = went?.atS ?? -1;
    if (went !== undefined && wentS > backS) {
      samples = samples.filter((s) =>
        went.kind === 'rewind' ? s.runS <= went.toS : s.step < run.step,
      );
      setHere = true;
      lastS = run.elapsedS;
      backS = wentS;
    }
    const steps = exerciseDef(run.id)?.steps;
    if (run.step > lastStep && steps?.[run.step]?.start) setHere = true;
    lastStep = run.step;
    // Shown by the app: that is not the learner's sailing.
    if (run.demo !== null) {
      setHere = true;
      lastS = run.elapsedS;
      return;
    }
    if (run.status !== 'done' && run.elapsedS - lastS < picture.sampleS && !setHere) return;
    const before = samples[samples.length - 1];
    const passedS = lastS === -Infinity ? 0 : run.elapsedS - lastS;
    const twaDeg = wrap180(state.wind.dirDeg - state.boat.headingDeg);
    const turnedDegS =
      before && passedS > 0 && !setHere ? Math.abs(wrap180(twaDeg - before.twaDeg)) / passedS : 0;
    let stretch = toJudge(state, run, turnedDegS);
    const last = before?.stretch;
    // The end belongs to what came before it.
    if (run.status === 'done') stretch = last ?? null;
    else if (stretch) {
      if (last && sameCase(last, stretch) && !zonesMoved(last.input, stretch.input)) stretch = last;
      else queue.push(stretch);
    }
    samples.push({
      atS: (before?.atS ?? 0) + passedS,
      eastM: state.boat.eastM,
      northM: state.boat.northM,
      windDirDeg: state.wind.dirDeg,
      twsKn: state.wind.twsKn,
      twaDeg,
      ...(setHere ? { setHere } : {}),
      step: run.step,
      runS: run.elapsedS,
      stretch,
    });
    lastS = run.elapsedS;
    setHere = false;
  }

  return {
    frame(state) {
      const nowMs = clock();
      const frameMs = lastFrameMs === null ? 0 : nowMs - lastFrameMs;
      lastFrameMs = nowMs;
      const run = state.exercise;
      if (run === null || run.status === 'setup' || !isRecorded(run)) {
        if (runId !== '') reset('');
        return;
      }
      if (runId !== run.id || run.elapsedS < lastS) reset(run.id);
      const waiting = run.status === 'done';
      if (!waiting) {
        ended = false;
        ready = null;
      }
      if (ready) return;
      if (waiting ? !ended : run.status === 'running') sample(state, run);
      ended = waiting;
      const { share, longestMs } = waiting ? WAITING : SAILING;
      const idle = workFor(clock, Math.min(longestMs, frameMs * share), () => {
        if (work === null) {
          const next = queue.shift();
          if (!next) return true;
          work = judge(next);
        }
        if (work.next().done) work = null;
        return false;
      });
      if (!waiting || !idle) return;
      ready = runPicture(
        samples,
        samples.map((s) => (s.stretch?.counts ? (s.stretch.verdict ?? null) : null)),
      );
      const parts = samples.flatMap(({ twaDeg, stretch }) =>
        stretch?.verdict
          ? [{ twaDeg, share: stretch.verdict.kn / stretch.verdict.possibleKn }]
          : [],
      );
      for (const listener of sailed) listener(parts);
      for (const listener of listeners) listener();
    },
    picture(run) {
      if (!hasPicture(run) || runId !== run.id) return null;
      // Too little to judge: known before the sums are done, so nothing comes and goes.
      const judged = samples.filter((s) => s.stretch?.counts && s.stretch.verdict !== null).length;
      if (judged < EXERCISE_SETTINGS.picture.countedFrom * samples.length) return null;
      if (ready === null) return 'working';
      return ready.counted >= EXERCISE_SETTINGS.picture.countedFrom ? ready : null;
    },
    onReady: (listener) => {
      listeners.add(listener);
    },
    onSailed: (listener) => {
      sailed.add(listener);
    },
  };
}
