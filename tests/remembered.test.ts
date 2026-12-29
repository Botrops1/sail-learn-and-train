import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  REMEMBERED_KEY,
  languageKey,
  ownLink,
  remember,
  rememberLink,
  remembered,
  watchRemembered,
  withRemembered,
} from '../src/app/remembered';
import { createStore } from '../src/app/store';
import { sceneSettings } from '../src/app/urlSync';
import { parseUrlState, serializeUrlState } from '../src/app/urlState';
import { EXERCISES } from '../src/model/exercises';
import { DEFAULT_SETTINGS } from '../src/model/settings';

/** PHASE_LOOK_SPEC 7: what this device remembers of the settings. */
describe('remembered settings (M168)', () => {
  let stored: Map<string, string>;
  beforeEach(() => {
    stored = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  /** The settings a page opened on `search` starts with, and its own address. */
  const open = (search: string) => {
    const state = parseUrlState(withRemembered(search), 'high');
    return {
      settings: state.settings,
      address: ownLink(serializeUrlState(state), state.settings),
    };
  };

  it('with nothing stored a link is not changed', () => {
    expect(withRemembered('')).toBe('');
    expect(withRemembered('?wd=90&ws=16')).toBe('?wd=90&ws=16');
    expect(ownLink('?v=1', DEFAULT_SETTINGS)).toBe('?v=1');
    expect(languageKey('en')).toBe('');
    expect(languageKey('ru')).toBe('&lang=ru');
  });

  it('a link that says nothing opens as the device remembers', () => {
    remember({ language: 'de', detail: 'low', step: 1 });
    remember({ labels: true, miniMap: false, clock: false, timeBar: false });
    expect(open('?wd=90').settings).toMatchObject({
      language: 'de',
      detail: 'low',
      step: 1,
      labels: true,
      miniMap: false,
      clock: false,
      timeBar: false,
    });
  });

  it('a link that says something wins, is not stored, and holds when the page loads again', () => {
    remember({ language: 'ru', miniMap: false, clock: false, step: 1 });
    const before = stored.get(REMEMBERED_KEY);
    const first = open('?lang=en&mm=1&clock=1&step=5');
    expect(first.settings).toMatchObject({ language: 'en', miniMap: true, clock: true, step: 5 });
    expect(open(first.address).settings).toEqual(first.settings);
    expect(stored.get(REMEMBERED_KEY)).toBe(before);
    expect(languageKey('en')).toBe('&lang=en');
  });

  it('the names stay away from Realistic; an exercise has its speeds', () => {
    remember({ labels: true, clock: false, timeBar: false });
    expect(open('?mode=realistic').settings.labels).toBe(false);
    const ex = `?ex=${EXERCISES[0]?.id}`;
    const exercise = open(ex);
    expect(exercise.settings).toMatchObject({ labels: false, clock: false, timeBar: true });
    expect(open(exercise.address).settings).toEqual(exercise.settings);
    // After the exercise the speeds are gone again.
    const store = createStore(parseUrlState(withRemembered(ex), 'high'));
    watchRemembered(store);
    store.dispatch({ type: 'setAppMode', mode: 'learn' });
    expect(store.getState().exercise).toBeNull();
    expect(store.getState().settings.timeBar).toBe(false);
  });

  it('a setup file puts back every one of them, also those at their default', () => {
    remember({ language: 'no', miniMap: false, step: 1, labels: true });
    rememberLink('?v=1&step=5&detail=low&clock=0');
    expect(remembered()).toEqual({
      language: 'en',
      detail: 'low',
      step: 5,
      labels: false,
      miniMap: true,
      clock: false,
      timeBar: true,
    });
  });

  it('damaged or blocked storage remembers nothing', () => {
    for (const text of ['nope', '[]', 'null', '{"step":3,"language":"xx","miniMap":"no"}']) {
      stored.set(REMEMBERED_KEY, text);
      expect(remembered()).toEqual({});
    }
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    remember({ step: 1 });
    expect(withRemembered('?wd=90')).toBe('?wd=90');
  });

  it('a Learn scene keeps the clock and the speeds switched off, unless it has a speed of its own', () => {
    const mine = { ...DEFAULT_SETTINGS, clock: false, timeBar: false };
    expect(sceneSettings(mine, DEFAULT_SETTINGS)).toMatchObject({ clock: false, timeBar: false });
    expect(sceneSettings(mine, { ...DEFAULT_SETTINGS, timeScale: 4 }).timeBar).toBe(true);
  });
});
