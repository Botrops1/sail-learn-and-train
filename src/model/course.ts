/**
 * The way through all exercises (PHASE_PRACTISE_SPEC 10), pure: six stages in an order, and which
 * exercise comes next.
 */
import file from '../../content/exercises/course.json';

export type StageId = 'start' | 'dinghy' | 'yacht' | 'wind' | 'harbour' | 'gennaker';

export interface CourseStage {
  id: StageId;
  exercises: readonly string[];
}

export const COURSE = file.stages as readonly CourseStage[];
/** All exercises in the order of the course. */
export const COURSE_IDS: readonly string[] = COURSE.flatMap(({ exercises }) => exercises);

/**
 * What comes next: the exercise the learner was at last, while it is not done; else the first after
 * it that is not done, and at the end those left out on the way. Null: all are done.
 */
export function courseNext(isDone: (id: string) => boolean, last: string | null): string | null {
  const from = Math.max(0, last === null ? 0 : COURSE_IDS.indexOf(last));
  const inTurn = [...COURSE_IDS.slice(from), ...COURSE_IDS.slice(0, from)];
  return inTurn.find((id) => !isDone(id)) ?? null;
}
