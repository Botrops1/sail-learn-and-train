import { describe, expect, it } from 'vitest';
import { initialState, type AppState } from '../src/app/store';
import { watchedParts, watchingNow, watchText } from '../src/app/watching';
import { EXERCISES, exerciseText } from '../src/model/exercises';

const LANGUAGES = ['en', 'de', 'no', 'ru'];

describe('M173 watching on the phone', () => {
  it('every step says in every language what happens, with a heading and at most 190 letters', () => {
    for (const language of LANGUAGES) {
      for (const def of EXERCISES) {
        const texts = exerciseText(def.id, language);
        for (const step of def.steps) {
          const watch = texts.steps[step.id]?.watch ?? '';
          const { title, more } = watchText(watch);
          expect(watch.length, `${language} ${def.id} ${step.id}`).toBeLessThanOrEqual(190);
          expect(title.length, `${language} ${def.id} ${step.id}: ${title}`).toBeLessThanOrEqual(
            75,
          );
          expect(title.length, `${language} ${def.id} ${step.id}`).toBeGreaterThan(8);
          expect(more, `${language} ${def.id} ${step.id}`).not.toBe('');
          // Told, not ordered: no control of a larger screen is named.
          expect(watch).not.toMatch(/[{}]|\btap\b|\btippen\b/i);
        }
      }
    }
  });

  it('splits the heading from the rest, not at a decimal point', () => {
    expect(watchText('She stops 0.5 m off. Then she waits.')).toEqual({
      title: 'She stops 0.5 m off.',
      more: 'Then she waits.',
    });
    expect(watchText('No end')).toEqual({ title: 'No end', more: '' });
  });

  const step = (exercise: string, id: string) => {
    const found = EXERCISES.find((def) => def.id === exercise)?.steps.find((one) => one.id === id);
    if (!found) throw new Error(`${exercise} ${id}`);
    return watchedParts(found);
  };

  it('a sheet lights its sail from where the view is, a mooring line brings the view to it', () => {
    expect(step('gybing', 'haul-main')).toMatchObject({ close: false });
    expect(step('gybing', 'haul-main').ids).toEqual(
      expect.arrayContaining(['rope_mainsheet', 'sail_main']),
    );
    expect(step('leave-berth', 'lazy-off')).toEqual({ ids: ['rope_lazy_line'], close: true });
    expect(step('stern-to-anchor', 'let-go-anchor').ids).toContain('fit_anchor_chain');
  });

  it('steering and the engine leave the whole picture bright', () => {
    for (const [exercise, id] of [
      ['tacking', 'tack-autopilot'],
      ['leave-berth', 'motor-out'],
      ['anchor-shore', 'dig-in'],
    ] as const)
      expect(step(exercise, id)).toEqual({ ids: [], close: false });
  });

  it('speaks of the step that plays, and of the one that has just ended', () => {
    const run = {
      ...initialState(),
      exercise: { status: 'running', demo: 'watch', step: 2, demoStep: -1, stepPause: false },
    } as unknown as AppState;
    expect(watchingNow(run)).toEqual({ step: 2, ended: false });
    const with_ = (changes: object) =>
      watchingNow({ ...run, exercise: { ...run.exercise, ...changes } } as AppState);
    expect(with_({ stepPause: true })).toEqual({ step: 1, ended: true });
    expect(with_({ demo: null })).toBeNull();
    expect(with_({ status: 'mistake' })).toBeNull();
    expect(with_({ demo: 'showMe', demoStep: 2 })).toEqual({ step: 2, ended: false });
    expect(with_({ demo: 'showMe', demoStep: 1 })).toBeNull();
  });
});
