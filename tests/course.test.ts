import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { courseNow, LAST_KEY, lastOf, watchCourse } from '../src/app/courseProgress';
import { parseProgress, PROGRESS_KEY } from '../src/app/exerciseProgress';
import { createStore } from '../src/app/store';
import { parseUrlState } from '../src/app/urlState';
import { COURSE, COURSE_IDS, courseNext } from '../src/model/course';
import { EXERCISES } from '../src/model/exercises';

// M147 (PHASE_PRACTISE_SPEC section 10): the order of the course and what comes next.
const nextOf = (done: readonly string[], last: string | null) =>
  courseNext((id) => done.includes(id), last);

describe('M147: the course', () => {
  it('has every exercise of the app exactly once, in six stages', () => {
    expect(COURSE).toHaveLength(6);
    expect([...COURSE_IDS].sort()).toEqual(EXERCISES.map(({ id }) => id).sort());
  });

  it('begins with the first sail and goes on in order', () => {
    expect(nextOf([], null)).toBe('first-sail');
    expect(nextOf(['first-sail'], 'first-sail')).toBe('points-of-sail');
    expect(nextOf(['first-sail', 'points-of-sail'], 'points-of-sail')).toBe('dinghy-go-stop');
  });

  it('goes on where the learner was: an exercise not finished, or the one after the last', () => {
    expect(nextOf(['first-sail'], 'gybing')).toBe('gybing');
    // The dinghy was left out: it is not offered again and again.
    expect(nextOf(['first-sail', 'tacking'], 'tacking')).toBe('irons');
  });

  it('at the end it comes back to what was left out; with everything done there is no next', () => {
    const all = COURSE_IDS.filter((id) => id !== 'irons');
    expect(nextOf(all, 'gennaker-douse')).toBe('irons');
    expect(nextOf(COURSE_IDS, 'irons')).toBeNull();
  });
});

describe('M147: what this device remembers', () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    kept.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => kept.set(key, value),
    });
  });
  afterEach(() => vi.unstubAllGlobals());
  const done = (entries: Record<string, string>) =>
    JSON.stringify({
      v: 1,
      done: Object.fromEntries(Object.entries(entries).map(([id, at]) => [id, { bestS: 60, at }])),
    });

  it('nothing sailed yet: not begun, the first sail is next', () => {
    const now = courseNow();
    expect([...now.done]).toEqual([]);
    expect(now).toMatchObject({ next: 'first-sail', begun: false });
  });

  it('ticks from before: goes on after the one done last', () => {
    const progress = parseProgress(done({ 'first-sail': '2026-12-01', gybing: '2026-12-03' }));
    expect(lastOf(progress, null)).toBe('gybing');
    expect(lastOf(progress, 'tacking')).toBe('tacking');
    expect(lastOf(progress, 'no-such-exercise')).toBe('gybing');
  });

  it('an own try (M163) counts as done, and every opened exercise is remembered', () => {
    kept.set(PROGRESS_KEY, done({ 'tacking.own1': '2026-12-03' }));
    expect(courseNow().done.has('tacking')).toBe(true);
    const store = createStore(parseUrlState('?ex=tacking.own1'));
    watchCourse(store);
    expect(kept.get(LAST_KEY)).toBe('tacking');
    store.dispatch({ type: 'load', state: parseUrlState('?ex=gybing') });
    expect(kept.get(LAST_KEY)).toBe('gybing');
    store.dispatch({ type: 'exercise', command: 'stop' });
    expect(courseNow()).toMatchObject({ next: 'gybing', begun: true });
  });
});
