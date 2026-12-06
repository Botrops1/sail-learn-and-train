import { describe, expect, it } from 'vitest';
import { activitiesForBoat, activityOf, modeFor, sailingInPlace } from '../src/app/activity';
import { APP_MODES } from '../src/app/appMode';
import { initialState, reduce } from '../src/app/store';
import { parseUrlState, serializeUrlState } from '../src/app/urlState';
import { DINGHY, HANSE_508 } from '../src/model/boat';

/** M124 (PHASE_CONSOLE_SPEC 12.2, 12.4, 12.8): what you are doing, and controls. */
describe('M124: activity', () => {
  it('12.8 test 1: activityOf and modeFor', () => {
    expect(activityOf('learn')).toBe('learn');
    expect(activityOf('exercise')).toBe('exercise');
    expect(activityOf('easy')).toBe('sail');
    expect(activityOf('realistic')).toBe('sail');
    expect(modeFor('sail', 'realistic')).toBe('realistic');
    expect(modeFor('sail', 'easy')).toBe('easy');
    expect(modeFor('learn', 'realistic')).toBe('learn');
    expect(modeFor('exercise', 'easy')).toBe('exercise');
  });

  it('12.8 test 2: old m=harbour links open Sail freely and write no m', () => {
    const plain = parseUrlState('?m=harbour');
    expect(plain.appMode).toBe('easy');
    expect(plain.harbour.place).toBe('open');
    expect(sailingInPlace(plain)).toBe(false);
    const marina = parseUrlState('?m=harbour&pl=marina');
    expect(marina.appMode).toBe('easy');
    expect(marina.harbour.place).toBe('marina');
    expect(sailingInPlace(marina)).toBe(true);
    const realistic = parseUrlState('?m=harbour&mode=realistic');
    expect(realistic.appMode).toBe('realistic');
    expect(realistic.settings.ropesMode).toBe('realistic');
    for (const state of [plain, marina, realistic]) {
      expect(serializeUrlState(state)).not.toMatch(/[?&]m=/);
    }
    // 12.10a item 5: `learn=` is still dropped after m=harbour.
    expect(parseUrlState('?m=harbour&learn=rope_main_sheet').appMode).toBe('easy');
  });

  it('12.8 test 3: every mode round-trips through the link', () => {
    for (const mode of APP_MODES) {
      const state = reduce(initialState(), { type: 'setAppMode', mode });
      const back = parseUrlState(serializeUrlState(state));
      expect(back.appMode, mode).toBe(mode);
    }
  });

  it('12.8 test 5: sailingInPlace only for Sail freely in a place', () => {
    const easy = initialState();
    const marina = reduce(easy, { type: 'goToPlace', place: 'marina' });
    expect(sailingInPlace(easy)).toBe(false);
    expect(sailingInPlace(marina)).toBe(true);
    expect(sailingInPlace(reduce(marina, { type: 'setAppMode', mode: 'learn' }))).toBe(false);
  });

  it('12.8 test 6: activitiesForBoat', () => {
    expect(activitiesForBoat(HANSE_508, 'hanse508')).toEqual(['learn', 'sail', 'exercise']);
    expect(activitiesForBoat(DINGHY.data, 'dinghy')).toEqual(['learn', 'sail', 'exercise']);
    expect(activitiesForBoat(HANSE_508, 'no-such-boat')).toEqual(['learn', 'sail']);
    expect(activitiesForBoat()).toEqual(['learn', 'sail', 'exercise']);
  });
});
