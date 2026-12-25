import { describe, expect, it } from 'vitest';
import { doneAlone, nextOwnTry, parseProgress } from '../src/app/exerciseProgress';
import { pilotFor, type Pilot } from '../src/app/exercisePilots';
import { recipeHidden } from '../src/app/exerciseRun';
import { initialState, reduce, type AppState } from '../src/app/store';
import { exerciseStartLink, parseUrlState, waypointLink } from '../src/app/urlState';
import {
  EXERCISE_TEXTS,
  EXERCISES,
  exerciseDef,
  exerciseText,
  twaSignedDeg,
  type ExerciseDef,
} from '../src/model/exercises';
import { ownTryIds } from '../src/model/ownTry';
import { goodRun } from './harbourPilot';

// M163 (PHASE_DESKTOP2_SPEC section 12): an exercise once more, by yourself.
const withOwn = EXERCISES.filter((def) => def.own);
const opened = (id: string): AppState =>
  parseUrlState(exerciseStartLink(id, initialState(), 'easy'));
const started = (id: string): AppState =>
  reduce(opened(id), { type: 'exercise', command: 'start' });

describe('M163 own tries: the same exercise in a mirror', () => {
  it('every exercise under sail has one, a harbour or dinghy exercise none', () => {
    for (const def of EXERCISES) {
      expect(ownTryIds(def).length > 0, def.id).toBe(
        ['sailing', 'wind', 'sails'].includes(def.group),
      );
    }
    expect(exerciseDef('tacking.own3')).toBeUndefined();
    expect(exerciseDef('leave-berth.own1')).toBeUndefined();
  });

  it.each(withOwn.map((def) => [def.id, def] as const))(
    '%s: the wind on the other side',
    (_id, def) => {
      const first = twaSignedDeg(opened(def.id));
      ownTryIds(def).forEach((id, i) => {
        const own = opened(id);
        expect(own.exercise?.id).toBe(id);
        expect(twaSignedDeg(own)).toBeCloseTo(first === 180 || first === 0 ? first : -first, 6);
        const factor = def.own?.wind[i] ?? NaN;
        const kn = opened(def.id).controls.ctl_wind_speed;
        expect(own.controls.ctl_wind_speed).toBe(factor === 1 ? kn : Math.round(kn * factor));
        const asked = (d: ExerciseDef | undefined) => d?.steps.map((step) => step.check.tack);
        const other = { port: 'starboard', starboard: 'port' } as const;
        expect(asked(exerciseDef(id))).toEqual(asked(def)?.map((tack) => tack && other[tack]));
      });
    },
  );

  it('First sail keeps its buoy ahead, and its wind from the other side in both halves', () => {
    const own = exerciseDef('first-sail.own1');
    expect(own?.targets?.[0]).toMatchObject({ eastM: -200, northM: 0 });
    expect(own?.steps.map((step) => step.start?.controls.ctl_wind_dir)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      -30,
    ]);
    expect(opened('first-sail.own1').controls.ctl_wind_dir).toBe(-150);
  });

  it('a link from the middle of an own try opens it there', () => {
    let s = started('tacking.own1');
    s = reduce(s, { type: 'step', dt: 0.05 });
    const wp = s.exercise?.waypoints[0];
    if (!wp) throw new Error('no waypoint');
    expect(parseUrlState(waypointLink(s, { ...wp, step: 2 })).exercise).toMatchObject({
      id: 'tacking.own1',
      step: 2,
    });
  });
});

describe('M163 every own try can be passed', () => {
  it.each(withOwn.flatMap(ownTryIds))('%s', (id) => {
    const result = goodRun(id, 'easy', pilotFor(id, 'easy', 'easy') as Pilot, 420);
    expect(result.status).toBe('done');
    expect(result.mistakes).toEqual([]);
  });

  it.each(['set-sails', 'furl-sails'].flatMap((id) => [`${id}.own1`, `${id}.own2`]))(
    '%s with real ropes',
    (id) => {
      const pilot = pilotFor(id, 'easy', 'realistic') as Pilot;
      const result = goodRun(id, 'easy', pilot, 200, 'realistic');
      expect(result.status).toBe('done');
      expect(result.mistakes).toEqual([]);
    },
  );
});

describe('M163 no recipe, and Help', () => {
  it('no text of an own try names a side or says how, in any language', () => {
    const side: Record<string, RegExp> = {
      en: /\b(port|starboard|left|right)\b(?! (out|away|in|flapping))/i,
      de: /backbord|steuerbord|\blinks|\brechts/i,
      no: /babord|styrbord|venstre|høyre/i,
      ru: /влево|вправо|слева|справа|левы|правы[йм]/i,
    };
    for (const language of Object.keys(EXERCISE_TEXTS)) {
      for (const id of withOwn.flatMap(ownTryIds)) {
        const text = exerciseText(id, language);
        for (const step of Object.values(text.steps)) {
          expect(step.goal, `${language} ${id}`).not.toMatch(side[language] as RegExp);
          expect(step.how).toBe('');
        }
        for (const m of Object.values(text.mistakes)) {
          expect(`${m.what} ${m.why}`, `${language} ${id}`).not.toMatch(side[language] as RegExp);
          expect(m.fix).toBe('');
        }
      }
    }
    expect(exerciseText('tacking', 'en').steps['tack-by-hand']?.how).not.toBe('');
  });

  it('Help counts a step once, shows the recipe there only, and lets the app show the step', () => {
    const help = (s: AppState) => reduce(s, { type: 'exercise', command: 'help' });
    const own = started('points-of-sail.own1');
    expect(recipeHidden(own)).toBe(true);
    const showMe = { type: 'exercise', command: { demo: 'showMe' } } as const;
    expect(reduce(own, showMe).exercise?.demo).toBeNull();
    const helped = help(help(own));
    expect(helped.exercise?.helped).toEqual([0]);
    expect(recipeHidden(helped)).toBe(false);
    expect(reduce(helped, showMe).exercise?.demo).toBe('showMe');
    // Going back does not take the help away again.
    expect(reduce(helped, { type: 'exercise', command: { back: 0 } }).exercise?.helped).toEqual([
      0,
    ]);
    const run = helped.exercise;
    expect(recipeHidden({ ...helped, exercise: run && { ...run, step: 1 } })).toBe(true);
    const base = started('points-of-sail');
    expect(recipeHidden(base)).toBe(false);
    expect(help(base)).toBe(base);
  });

  it('the star comes with one own try done; the next one offered is the one not yet done', () => {
    const def = exerciseDef('tacking') as ExerciseDef;
    const after = (...ids: string[]) =>
      parseProgress(
        JSON.stringify({ done: Object.fromEntries(ids.map((id) => [id, { bestS: 60, at: '' }])) }),
      );
    expect(doneAlone(after('tacking'), def)).toBe(false);
    expect(doneAlone(after('tacking.own1'), def)).toBe(true);
    const next = (done: string[], open: string) => nextOwnTry(after(...done), def, open);
    expect(next(['tacking'], 'tacking')).toBe('tacking.own1');
    expect(next(['tacking.own1'], 'tacking')).toBe('tacking.own2');
    expect(next(['tacking.own1', 'tacking.own2'], 'tacking')).toBe('tacking.own1');
    // Never the one that is open: Try again is there for that.
    expect(next(['tacking.own1', 'tacking.own2'], 'tacking.own1')).toBe('tacking.own2');
    const only = exerciseDef('maestral') as ExerciseDef;
    expect(nextOwnTry(after('maestral.own1'), only, 'maestral.own1')).toBeNull();
    expect(nextOwnTry(after(), exerciseDef('leave-berth') as ExerciseDef, '')).toBeNull();
  });
});
