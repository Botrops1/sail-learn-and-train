/**
 * The run as it is sailed, for its picture (PHASE_DESKTOP2_SPEC 13.3): a sample every second of app
 * time, and what the trim was worth there, worked out a little in every frame. The sums are
 * `src/model/runPicture.ts`.
 */
import { wrap180 } from '../model/angles';
import { EXERCISE_SETTINGS, exerciseDef } from '../model/exercises';
import {
  judgeTrim,
  runPicture,
  searchBest,
  type Judgement,
  type RunPicture,
  type RunSample,
} from '../model/runPicture';
import type { BestTrim, ZoneInput } from '../model/trimZone';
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
  verdict?: Judgement | null;
}

export interface RunRecorder {
  frame(state: AppState): void;
  /** The finished run's picture; 'working' while its sums are not done; null: this run has none. */
  picture(run: ExerciseRun): RunPicture | 'working' | null;
  onReady(listener: () => void): void;
}

/** Only a run under sail that the learner sails has a picture: the yacht's exercises, and their own tries. */
export function hasPicture(run: ExerciseRun): boolean {
  const def = exerciseDef(run.id);
  return run.demo !== 'watch' && (def?.own !== undefined || def?.ownTry !== undefined);
}

const bothSheets = (input: ZoneInput): ZoneInput => ({
  ...input,
  controls: { ...input.controls, ctl_mainsheet: 0, ctl_jib_sheet: 0 },
});

/** `clock`: real milliseconds, for the share of a frame. */
export function createRunRecorder(clock: () => number = () => performance.now()): RunRecorder {
  /** The samples with the stretch each belongs to, and the step it was in. */
  let samples: (RunSample & { step: number; stretch: Stretch | null })[] = [];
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
  /** The best trims found; the sheets of the run do not matter for them. */
  let bests: { input: ZoneInput; best: BestTrim | null }[] = [];
  let ready: RunPicture | null = null;
  let lastFrameMs: number | null = null;
  const listeners = new Set<() => void>();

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
    const free = bothSheets(stretch.input);
    let known = bests.find((b) => !zonesMoved(b.input, free));
    if (!known) {
      known = { input: free, best: yield* searchBest(stretch.input) };
      bests.push(known);
    }
    stretch.verdict = yield* judgeTrim(stretch.input, known.best);
  }

  function sample(state: AppState, run: ExerciseRun): void {
    const { picture } = EXERCISE_SETTINGS;
    // Back undoes what came after the point it goes to: the picture shows the way that was sailed on.
    const wentS = run.log.reduce((at, entry) => (entry.kind === 'back' ? entry.atS : at), -1);
    if (wentS > backS) {
      samples = samples.filter((s) => s.step < run.step);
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
    const counts = steps?.[run.step]?.speedCounts !== false;
    const input = counts && run.status === 'running' ? zoneInput(state) : null;
    // The end belongs to what came before it.
    let stretch = run.status === 'done' ? (before?.stretch ?? null) : null;
    if (input) {
      const last = before?.stretch;
      stretch = last && !zonesMoved(last.input, input) ? last : { input };
      if (stretch !== last) queue.push(stretch);
    }
    samples.push({
      atS: (before?.atS ?? 0) + passedS,
      eastM: state.boat.eastM,
      northM: state.boat.northM,
      windDirDeg: state.wind.dirDeg,
      twsKn: state.wind.twsKn,
      twaDeg: wrap180(state.wind.dirDeg - state.boat.headingDeg),
      ...(setHere ? { setHere } : {}),
      step: run.step,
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
      if (run === null || run.status === 'setup' || !hasPicture(run)) {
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
        samples.map((s) => s.stretch?.verdict ?? null),
      );
      for (const listener of listeners) listener();
    },
    picture(run) {
      if (!hasPicture(run) || runId !== run.id) return null;
      if (ready === null) return 'working';
      return ready.counted >= EXERCISE_SETTINGS.picture.countedFrom ? ready : null;
    },
    onReady: (listener) => {
      listeners.add(listener);
    },
  };
}
