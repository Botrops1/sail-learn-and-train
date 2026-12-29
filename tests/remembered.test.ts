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
import { createStore, type AppState } from '../src/app/store';
import { sceneSettings, shareLink } from '../src/app/urlSync';
import { parseUrlState, serializeUrlState } from '../src/app/urlState';
import { EXERCISES } from '../src/model/exercises';
import { DEFAULT_SETTINGS } from '../src/model/settings';
import { TRIPS } from '../src/model/trips';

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

  it('a setup file saved in Realistic, an exercise or a day out stores nothing the app had set', () => {
    remember({ labels: true, timeBar: false });
    for (const link of ['?mode=realistic&tb=0', '?ex=reduce-sail', '?day=out&lb=1']) {
      rememberLink(link);
      expect(remembered(), link).toMatchObject({ labels: true, timeBar: false });
    }
  });

  it('a link with a speed of its own opens at that speed', () => {
    remember({ timeBar: false });
    expect(open('?tx=4').settings).toMatchObject({ timeBar: true, timeScale: 4 });
  });

  it('a day out runs time fast, and the speeds go again after it', () => {
    remember({ timeBar: false });
    const trip = TRIPS[0];
    if (!trip) throw new Error('no day out');
    const link = `?ar=${trip.area}&day=${trip.parts[0]?.id}`;
    expect(new URLSearchParams(withRemembered(link)).has('tb')).toBe(false);
    const day = parseUrlState(withRemembered('?wd=60'), 'high');
    const store = createStore({
      ...day,
      settings: { ...day.settings, timeBar: true },
      trip: { def: trip } as AppState['trip'],
    });
    watchRemembered(store);
    store.dispatch({ type: 'load', state: { ...store.getState(), trip: null } });
    expect(store.getState().settings.timeBar).toBe(false);
  });

  it('the names are back after Realistic', () => {
    remember({ labels: true });
    const store = createStore(parseUrlState(withRemembered('?mode=realistic'), 'high'));
    watchRemembered(store);
    expect(store.getState().settings.labels).toBe(false);
    store.dispatch({ type: 'setRopesMode', mode: 'easy' });
    expect(store.getState().settings.labels).toBe(true);
  });

  it('Copy link leaves out a default, whatever the device remembers', () => {
    remember({ miniMap: false });
    vi.stubGlobal('window', { location: { origin: 'https://x', pathname: '/' } });
    const link = shareLink(parseUrlState('?mm=1', 'high'));
    expect(new URL(link).searchParams.has('mm')).toBe(false);
  });

  it('a scene, an exercise, a mode and Reset store nothing', () => {
    const store = createStore(parseUrlState('', 'high'));
    watchRemembered(store);
    store.dispatch({ type: 'load', state: parseUrlState(`?ex=${EXERCISES[0]?.id}`, 'low') });
    store.dispatch({ type: 'setAppMode', mode: 'learn' });
    store.dispatch({ type: 'setRopesMode', mode: 'realistic' });
    store.dispatch({ type: 'load', state: parseUrlState('?mm=0&lang=de', 'low') });
    store.dispatch({ type: 'reset' });
    expect(stored.size).toBe(0);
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
