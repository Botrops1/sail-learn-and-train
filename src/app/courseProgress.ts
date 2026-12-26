/**
 * Where the learner is in the course (PHASE_PRACTISE_SPEC 10): the exercise opened last, kept on this
 * device beside the ticks of `exerciseProgress.ts`.
 */
import { COURSE_IDS, courseNext } from '../model/course';
import { exerciseDef } from '../model/exercises';
import { baseIdOf } from '../model/ownTry';
import { doneAlone, readProgress, type ExerciseProgress } from './exerciseProgress';
import type { Store } from './store';

export const LAST_KEY = 'sail-learn.lastExercise';

/** An exercise is done with any of its tries, also one of its own (M163). */
export function courseDone(progress: ExerciseProgress, id: string): boolean {
  const def = exerciseDef(id);
  return progress.done[id] !== undefined || (def !== undefined && doneAlone(progress, def));
}

/** Pure: the exercise opened last; for ticks from before this was kept, the one done last. */
export function lastOf(progress: ExerciseProgress, kept: string | null): string | null {
  if (kept !== null && COURSE_IDS.includes(kept)) return kept;
  let last: string | null = null;
  let lastAt = '';
  for (const id of COURSE_IDS) {
    const at = progress.done[id]?.at;
    if (at === undefined || at < lastAt) continue;
    last = id;
    lastAt = at;
  }
  return last;
}

function keptLast(): string | null {
  try {
    return globalThis.localStorage?.getItem(LAST_KEY) ?? null;
  } catch {
    return null;
  }
}

export interface CourseNow {
  done: ReadonlySet<string>;
  next: string | null;
  /** The learner has done or opened an exercise before. */
  begun: boolean;
}

export function courseNow(): CourseNow {
  const progress = readProgress();
  const done = new Set(COURSE_IDS.filter((id) => courseDone(progress, id)));
  const last = lastOf(progress, keptLast());
  return { done, next: courseNext((id) => done.has(id), last), begun: last !== null };
}

/** Remembers every exercise that is opened, however the learner gets there. */
export function watchCourse(store: Store): void {
  const keep = (id: string | undefined) => {
    if (id === undefined) return;
    try {
      globalThis.localStorage?.setItem(LAST_KEY, baseIdOf(id));
    } catch {
      // Storage blocked: the course goes by the ticks of this visit.
    }
  };
  keep(store.getState().exercise?.id);
  store.subscribe((state, previous) => {
    if (state.exercise?.id !== previous.exercise?.id) keep(state.exercise?.id);
  });
}
