import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import {
  MISTAKES_KEY,
  NAMES_KEY,
  readMistakes,
  readNames,
  recordName,
  watchMistakes,
  withLog,
  worthRepeating,
} from '../src/app/practiceMemory';
import { createStore } from '../src/app/store';
import { parseUrlState } from '../src/app/urlState';
import type { ExerciseLogEntry } from '../src/model/exercises';
import { FIND_IT_COUNT, findables, isRight, roundOf, toRepeat } from '../src/model/findIt';
import { glossaryText, NOT_DRAWN, partOnBoat, PICTURE_ONLY } from '../src/model/glossary';

// M148 (PHASE_PRACTISE_SPEC section 11): the quiz's names, and what is remembered.
const YACHT = findables('hanse508');
const at = (day: number) => `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`;

describe('M148: the names of the quiz', () => {
  it('each has a dictionary entry and something on the boat to click', () => {
    expect(existsSync('content/exercises/find-it.json')).toBe(true);
    for (const boat of ['hanse508', 'dinghy']) {
      const list = findables(boat);
      expect(new Set(list.map(({ id }) => id)).size).toBe(list.length);
      expect(list.length).toBeGreaterThan(FIND_IT_COUNT);
      for (const { id, also = [], show } of list) {
        const lit = show ?? id;
        expect(NOT_DRAWN.has(lit) || PICTURE_ONLY.has(lit), lit).toBe(false);
        expect(show === undefined || also.includes(show), id).toBe(true);
        expect(partOnBoat(id, boat), id).toBe(true);
        for (const one of [id, ...also]) {
          expect(glossaryText(one, 'en'), one).toBeDefined();
        }
      }
    }
  });

  it('any winch is a winch, and the vang is not the topping lift', () => {
    const winch = YACHT.find(({ id }) => id === 'fit_winch');
    const vang = YACHT.find(({ id }) => id === 'rope_vang');
    expect(winch && isRight(winch, 'winch_primary_starboard')).toBe(true);
    expect(vang && isRight(vang, 'rope_topping_lift')).toBe(false);
    for (const boat of ['hanse508', 'dinghy']) {
      const sheet = findables(boat).find(({ id }) => id === 'rope_mainsheet');
      expect(sheet && isRight(sheet, 'fit_mainsheet_boom_blocks'), boat).toBe(true);
    }
  });

  it('asks eight, each once, and the most needed ones first', () => {
    const round = roundOf(YACHT, {}).map(({ id }) => id);
    expect(new Set(round).size).toBe(FIND_IT_COUNT);
    expect([...round].sort()).toEqual(
      YACHT.slice(0, FIND_IT_COUNT)
        .map(({ id }) => id)
        .sort(),
    );
  });

  it('what was missed comes again, then what was never asked, then what was asked longest ago', () => {
    const memory = Object.fromEntries(
      YACHT.slice(0, 14).map(({ id }, i) => [id, { found: i !== 3, at: at(i + 1) }]),
    );
    const round = roundOf(YACHT, memory).map(({ id }) => id);
    const ids = YACHT.map(({ id }) => id);
    expect(toRepeat(YACHT, memory)).toEqual([ids[3]]);
    expect(round).toContain(ids[3]);
    for (const id of ids.slice(14)) expect(round).toContain(id);
    // 1 missed and 3 new ones leave room for the four asked longest ago.
    for (const id of [ids[0], ids[1], ids[2], ids[4]]) expect(round).toContain(id);
  });

  it('mixes them', () => {
    let n = 0;
    const order = (step: number) =>
      roundOf(YACHT, {}, () => (n = (n + step) % 1)).map(({ id }) => id);
    expect(order(0.37)).not.toEqual(order(0.61));
  });
});

describe('M148: worth repeating', () => {
  const mistake = (mistakeId: string): ExerciseLogEntry => ({
    kind: 'mistake',
    atS: 5,
    step: 0,
    mistakeId,
    serious: true,
  });

  it('once can happen; from the second time on it is worth repeating', () => {
    const once = withLog({}, 'tacking', [mistake('in-irons')], 0, at(1));
    expect(worthRepeating(once)).toBeNull();
    const twice = withLog(once, 'tacking', [mistake('in-irons')], 0, at(2));
    expect(worthRepeating(twice)).toEqual({ id: 'tacking', mistakeId: 'in-irons', times: 2 });
  });

  it('counts only what is new in the log', () => {
    const log = [mistake('in-irons'), mistake('in-irons')];
    const first = withLog({}, 'tacking', log.slice(0, 1), 0, at(1));
    expect(withLog(first, 'tacking', log, 1, at(1)).tacking?.times).toEqual({ 'in-irons': 2 });
  });

  it('the most frequent one is named, of two the later one', () => {
    const memory = {
      tacking: { at: at(1), times: { 'in-irons': 3 } },
      gybing: { at: at(5), times: { 'accidental-gybe': 2 } },
      gusts: { at: at(7), times: { overpowered: 3 } },
    };
    expect(worthRepeating(memory)?.id).toBe('gusts');
  });

  it('a run to the end without a mistake clears its exercise, one with a mistake does not', () => {
    const memory = { tacking: { at: at(1), times: { 'in-irons': 2 } } };
    const end: ExerciseLogEntry = { kind: 'finish', atS: 90 };
    expect(withLog(memory, 'tacking', [end], 0, at(2))).toEqual({});
    const log = [mistake('in-irons'), end];
    expect(withLog(memory, 'tacking', log, 1, at(2))).toEqual(memory);
  });
});

describe('M148: what this device keeps', () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    kept.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => kept.set(key, value),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('names are kept, and junk is not read', () => {
    recordName('rope_vang', false);
    expect(readNames().rope_vang?.found).toBe(false);
    kept.set(NAMES_KEY, '{"rope_vang":5,"part_mast":{"found":true,"at":"x"}}');
    expect(Object.keys(readNames())).toEqual(['part_mast']);
    kept.set(MISTAKES_KEY, 'junk');
    expect(readMistakes()).toEqual({});
  });

  it('stopping head to wind twice in the tacking exercise is remembered', () => {
    const store = createStore(parseUrlState('?ex=tacking'));
    watchMistakes(store);
    for (let run = 1; run <= 2; run += 1) {
      store.dispatch({ type: 'load', state: parseUrlState('?ex=tacking') });
      store.dispatch({ type: 'exercise', command: 'start' });
      // Turned into the wind by hand and left there.
      store.dispatch({
        type: 'load',
        state: { ...store.getState(), ...inIrons(store.getState()) },
      });
      for (let i = 0; i < 60 * 20 && !(readMistakes().tacking?.times['in-irons'] === run); i += 1)
        store.dispatch({ type: 'step', dt: 0.05 });
    }
    expect(readMistakes().tacking?.times['in-irons']).toBe(2);
    expect(worthRepeating(readMistakes())).toMatchObject({ id: 'tacking', times: 2 });

    // Looking back over the last minutes, forth and back, counts nothing again.
    const now = { ...store.getState(), paused: true };
    const run = now.exercise;
    if (!run) throw new Error('the exercise runs');
    store.dispatch({ type: 'load', state: { ...now, exercise: { ...run, log: [] } } });
    store.dispatch({ type: 'load', state: now });
    store.dispatch({ type: 'load', state: { ...now, paused: false } });
    expect(readMistakes().tacking?.times['in-irons']).toBe(2);
  });
});

/** Head to wind without speed, nobody steering. */
function inIrons(state: ReturnType<ReturnType<typeof createStore>['getState']>) {
  return {
    boat: { ...state.boat, headingDeg: state.wind.dirDeg, speedMps: 0 },
    autopilot: { ...state.autopilot, mode: 'off' as const },
  };
}
