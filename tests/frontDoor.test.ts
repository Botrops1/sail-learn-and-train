import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  keptState,
  rememberReturn,
  returnArea,
  returnLink,
  returnState,
  storedReturn,
  watchForExercises,
} from '../src/app/exerciseReturn';
import { exerciseStartLink, parseUrlState, serializeUrlState } from '../src/app/urlState';
import { createStore, initialState } from '../src/app/store';
import { scalePx } from '../scripts/scale-px.mjs';
import { barFraction, barValue, fingerDoes } from '../src/ui/barDrag';
import { leavingNeedsAsking } from '../src/ui/exerciseBack';
import { keyAction } from '../src/ui/keyboard';
import { bandScaleFor, viewScaleFor } from '../src/ui/layoutMode';
import { sectionAvailable } from '../src/ui/modes';
import { DEFAULT_SETTINGS } from '../src/model/settings';

/** M137 (PHASE_DESKTOP_SPEC section 6): what the browser is not needed for. */

function fakeStorage(): Storage {
  const kept = new Map<string, string>();
  return {
    get length() {
      return kept.size;
    },
    clear: () => kept.clear(),
    getItem: (key) => kept.get(key) ?? null,
    key: (index) => [...kept.keys()][index] ?? null,
    removeItem: (key) => void kept.delete(key),
    setItem: (key, value) => void kept.set(key, value),
  };
}
afterEach(() => vi.unstubAllGlobals());

describe('M137: exercises from anywhere', () => {
  it('the list is on the console in every mode, on a phone in Exercise mode only', () => {
    for (const mode of ['easy', 'realistic', 'learn', 'exercise'] as const) {
      const state = { ...initialState(), appMode: mode };
      expect(sectionAvailable('exercises', state, 'console')).toBe(true);
      expect(sectionAvailable('exercises', state, 'stacked')).toBe(mode === 'exercise');
    }
  });

  it('keeps the link of the state before the exercises, and not of one between two exercises', () => {
    vi.stubGlobal('sessionStorage', fakeStorage());
    const store = createStore(parseUrlState('?ms=42&wd=70&ap=off&hdg=33&lb=0'));
    store.dispatch({ type: 'step', dt: 0.05 });
    watchForExercises(store);
    const start = store.getState();
    const before = serializeUrlState(start);
    const load = (id: string) =>
      store.dispatch({
        type: 'load',
        state: parseUrlState(exerciseStartLink(id, store.getState(), 'easy')),
      });
    load('points-of-sail');
    expect(storedReturn()).toBe(before);
    load('tacking');
    expect(storedReturn()).toBe(before);
    const kept = keptState(before);
    if (!kept) throw new Error('no state kept');
    store.dispatch({ type: 'setLabels', labels: true });
    const back = returnState(kept, store.getState());
    expect(back.appMode).toBe('easy');
    expect(back.controls).toBe(start.controls);
    expect(back.boat).toBe(start.boat);
    expect(back.settings.labels).toBe(true);
    expect(keptState('?v=1')).toBeNull();
  });

  it('comes back in the language of now, to the waters of then', () => {
    const now = { ...DEFAULT_SETTINGS, language: 'no', step: 1 as const, miniMap: false };
    const link = returnLink('?v=1&ar=trogir&lang=de&step=5&clock=0&tb=0&lb=1', now);
    const params = Object.fromEntries(new URLSearchParams(link));
    expect(params).toEqual({
      v: '1',
      ar: 'trogir',
      lang: 'no',
      step: '1',
      detail: now.detail,
      mm: '0',
      clock: '1',
      lb: '1',
    });
    expect(returnArea('?v=1&ar=trogir')).toBe('trogir');
    expect(returnArea('?v=1&ms=30')).toBe('adriatic');
  });

  it('without storage nothing is kept and nothing breaks', () => {
    vi.stubGlobal('sessionStorage', undefined);
    rememberReturn('?v=1');
    expect(storedReturn()).toBeNull();
  });

  it('asks before leaving a run, not before leaving the list or a card', () => {
    const run = parseUrlState('?m=exercise&ex=points-of-sail').exercise;
    if (!run) throw new Error('no exercise');
    expect(leavingNeedsAsking({ exercise: null })).toBe(false);
    for (const status of ['setup', 'running', 'mistake', 'done', 'failed'] as const) {
      const asks = status === 'running' || status === 'mistake';
      expect(leavingNeedsAsking({ exercise: { ...run, status } }), status).toBe(asks);
    }
  });
});

describe('M137: the bars', () => {
  it('drags with a finger only once it goes sideways: a tap or a scroll moves nothing', () => {
    expect(fingerDoes(0, 0)).toBe('nothingYet');
    expect(fingerDoes(3, 1)).toBe('nothingYet');
    expect(fingerDoes(8, 70)).toBe('nothingYet');
    expect(fingerDoes(-9, 2)).toBe('drag');
  });

  it('a drag sets whole percent and stops at the ends', () => {
    expect(barValue('ctl_mainsheet', 0.224)).toBe(22);
    expect(barValue('ctl_mainsheet', -0.3)).toBe(0);
    expect(barValue('ctl_mainsheet', 1.7)).toBe(100);
    expect(barFraction('ctl_mainsheet', 22)).toBeCloseTo(0.22);
  });
});

describe('M137: the keys', () => {
  const s0 = parseUrlState('?ms=30&ap=off&sea=flat&cam=top');
  const sailing = parseUrlState('?ms=30&wd=60&ap=wind');
  const press = (code: string, state = s0, onConsole = true) =>
    keyAction(code, '', false, state, onConsole);

  it('Space, M and the numbers are for the console; a phone has them in its bar', () => {
    expect(press('Space')).toBe('pause');
    expect(press('KeyM')).toBe('map');
    expect(press('Digit1')).toEqual({ type: 'setCameraPreset', preset: 'side-port' });
    expect(press('Numpad5')).toEqual({ type: 'setCameraPreset', preset: 'helm' });
    // The view that shows too: the pictures of the close-up window change back (M143).
    expect(press('Digit3')).toEqual({ type: 'setCameraPreset', preset: 'top' });
    expect(press('Digit8')).toBeNull();
    for (const code of ['Space', 'KeyM', 'Digit1', 'KeyT'])
      expect(press(code, sailing, false), code).toBeNull();
  });

  it('T tacks only while the autopilot steers', () => {
    expect(press('KeyT')).toBeNull();
    expect(press('KeyT', sailing)).toEqual({ type: 'autopilot', command: 'tack' });
  });

  it('time and the views work while the app plays an exercise, the lines do not', () => {
    const run = parseUrlState('?m=exercise&ex=points-of-sail');
    if (!run.exercise) throw new Error('no exercise');
    const played = { ...run, exercise: { ...run.exercise, demo: 'watch' as const } };
    expect(press('Space', played)).toBe('pause');
    expect(press('Digit3', played)).toEqual({ type: 'setCameraPreset', preset: 'top' });
    for (const code of ['KeyW', 'KeyT', 'KeyP', 'ArrowLeft'])
      expect(press(code, played), code).toBeNull();
  });
});

describe('M137: sizes on a large monitor', () => {
  it('stay as written up to 1,664 px and on the phone layout', () => {
    for (const [w, h] of [
      [390, 844],
      [844, 390],
      [820, 1000],
      [1366, 768],
      [1440, 900],
      [1600, 1000],
      [2560, 700],
    ] as const) {
      expect(viewScaleFor(w, h), `${w}x${h}`).toBe(1);
      expect(bandScaleFor(w, h), `${w}x${h}`).toBe(1);
    }
  });

  it('are about 15 % larger at 1920 × 1080 and 30 % at 2560 × 1440; the band waits longer', () => {
    expect(viewScaleFor(1920, 1080)).toBeCloseTo(1.154, 2);
    expect(bandScaleFor(1920, 1080)).toBe(1);
    expect(viewScaleFor(2560, 1440)).toBe(1.3);
    expect(bandScaleFor(2560, 1440)).toBe(1.3);
    expect(viewScaleFor(3840, 2160)).toBe(1.3);
  });

  it('every size of a declaration follows, words and links do not', () => {
    expect(scalePx('4px -16.5px')).toBe('calc(4 * var(--px)) calc(-16.5 * var(--px))');
    expect(scalePx('minmax(200px, 1fr)')).toBe('minmax(calc(200 * var(--px)), 1fr)');
    expect(scalePx('calc(100% - 8px)')).toBe('calc(100% - calc(8 * var(--px)))');
    for (const same of ['0px', '100%', "'12px'", 'url(a-12px.png)', 'var(--px)', '1.2em'])
      expect(scalePx(same)).toBe(same);
  });
});
