import { describe, expect, it } from 'vitest';
import { needsMoreRoom } from '../src/app/exerciseBar';
import { createPhoneLimits } from '../src/app/phoneLimits';
import { needsLargerScreen, openWater, sailChoices, turnBy } from '../src/app/phoneSail';
import { createStore, reduce, type Action, type AppState } from '../src/app/store';
import { parseUrlState } from '../src/app/urlState';
import { wrap180 } from '../src/model/angles';
import { controlSpec } from '../src/model/controls';
import { beaufort, PHONE_WINDS } from '../src/model/wind';

const run = (state: AppState, actions: readonly Action[]) => actions.reduce(reduce, state);

describe('M174 Sail on the phone', () => {
  it('works the mainsheet, the jib sheet or the wind', () => {
    expect(sailChoices()).toEqual(['mainsheet', 'jib', 'wind']);
  });

  it('has four winds, one to a force from 3 to 6, in the range of the wind', () => {
    expect(PHONE_WINDS.map(({ speedKn }) => beaufort(speedKn))).toEqual([3, 4, 5, 6]);
    const { min, max } = controlSpec('ctl_wind_speed');
    for (const { speedKn } of PHONE_WINDS) {
      expect(speedKn).toBeGreaterThan(min);
      expect(speedKn).toBeLessThanOrEqual(max);
    }
  });

  it('a turn sets the autopilot 10° on, also from a boat held still or steered by hand', () => {
    const start = parseUrlState('?mode=easy&hd=90');
    const off = reduce(start, { type: 'autopilot', command: 'off' });
    const held = reduce(off, { type: 'setBoatMode', mode: 'held' });
    for (const state of [off, held]) {
      const next = run(state, turnBy(state, 1));
      expect(next.boat.mode).toBe('sailing');
      expect(next.autopilot.mode).toBe('heading');
      expect(Math.round(wrap180(next.autopilot.targetDeg - state.boat.headingDeg))).toBe(10);
    }
    const twice = [1, 2].reduce((s) => run(s, turnBy(s, -1)), off);
    expect(Math.round(wrap180(twice.autopilot.targetDeg - off.boat.headingDeg))).toBe(-20);
  });

  it('the marina, the engine and sails rolled away need a larger screen; open water does not', () => {
    const sailing = parseUrlState('?mode=easy');
    expect(needsLargerScreen(sailing)).toBe(false);
    const marina = reduce(sailing, { type: 'goToPlace', place: 'marina' });
    const motor = reduce(sailing, { type: 'engine', command: 'start' });
    const bare = reduce(sailing, {
      type: 'setControls',
      values: { ctl_main_furl: 0, ctl_jib_furl: 0 },
    });
    const gennaker = parseUrlState('?mode=easy&gn=4');
    expect(gennaker.gennaker.stage).toBe(4);
    for (const state of [marina, motor, bare, gennaker]) {
      expect(needsLargerScreen(state)).toBe(true);
      const free = run(state, openWater(state));
      expect(needsLargerScreen(free)).toBe(false);
      expect(free.boat.mode).toBe('sailing');
      expect(free.harbour.place).toBe('open');
      expect(free.gennaker.stage).toBe(0);
    }
  });
});

describe('M174 what the phone switches off', () => {
  const setup = (query: string, onPhone = true) => {
    const store = createStore(parseUrlState(query));
    let phone = onPhone;
    let changed = () => {};
    const limits = createPhoneLimits(
      store,
      () => phone,
      (listener) => {
        changed = listener;
      },
    );
    return {
      store,
      limits,
      fold: (to: boolean) => {
        phone = to;
        changed();
      },
    };
  };

  it('Realistic lines, the map and a speed of time; it says what was left out until it is read', () => {
    const { store, limits } = setup('?mode=realistic&cam=map');
    expect(store.getState().settings.ropesMode).toBe('easy');
    expect(store.getState().camera.preset).toBe('side-port');
    expect(limits.told()).toBe('realistic');
    limits.read();
    expect(limits.told()).toBeNull();
    store.dispatch({ type: 'setTimeScale', scale: 4 });
    expect(store.getState().settings.timeScale).toBe(1);
  });

  it('leaves a computer alone, and gives Realistic lines back when the phone is unfolded', () => {
    const { store, fold } = setup('?mode=realistic', false);
    expect(store.getState().settings.ropesMode).toBe('realistic');
    fold(true);
    expect(store.getState().settings.ropesMode).toBe('easy');
    fold(false);
    expect(store.getState().settings.ropesMode).toBe('realistic');
    expect(store.getState().appMode).toBe('realistic');
  });

  it('an exercise opens with simple lines; a Realistic run in the middle can only be watched', () => {
    const { store, fold } = setup('?m=exercise&ex=set-sails&mode=realistic', false);
    const ropes = () => store.getState().settings.ropesMode;
    expect(ropes()).toBe('realistic');
    fold(true);
    expect(ropes()).toBe('easy');
    fold(false);
    store.dispatch({ type: 'exercise', command: { ropes: 'realistic' } });
    store.dispatch({ type: 'exercise', command: 'start' });
    fold(true);
    expect(ropes()).toBe('realistic');
    expect(needsMoreRoom(store.getState(), true)).toBe(true);
    expect(needsMoreRoom(store.getState(), false)).toBe(false);
  });

  it('an exercise folded at ×4 goes on at ×1; the speed the app plays at stays', () => {
    const { store, fold } = setup('?m=exercise&ex=first-sail', false);
    store.dispatch({ type: 'exercise', command: 'start' });
    store.dispatch({ type: 'setTimeScale', scale: 4 });
    expect(store.getState().settings.timeScale).toBe(4);
    fold(true);
    expect(store.getState().settings.timeScale).toBe(1);
  });

  it('a step of waiting keeps the fast time the exercise gives it', () => {
    const { store } = setup('?m=exercise&ex=maestral');
    store.dispatch({ type: 'exercise', command: 'start' });
    expect(store.getState().settings.timeScale).toBe(16);
  });

  it('gives Realistic lines back after an exercise that ran while it was unfolded', () => {
    const { store, fold } = setup('?mode=realistic', false);
    const ropes = () => store.getState().settings.ropesMode;
    fold(true);
    store.dispatch({ type: 'load', state: parseUrlState('?m=exercise&ex=first-sail') });
    store.dispatch({ type: 'exercise', command: 'start' });
    fold(false);
    expect(ropes()).toBe('easy');
    store.dispatch({ type: 'exercise', command: 'stop' });
    expect(ropes()).toBe('realistic');
  });

  it('a start card gets its Realistic lines back too, and a later choice of Easy stays', () => {
    const { store, fold } = setup('?m=exercise&ex=set-sails&mode=realistic', false);
    const ropes = () => store.getState().settings.ropesMode;
    fold(true);
    fold(false);
    expect(ropes()).toBe('realistic');
    store.dispatch({ type: 'exercise', command: { ropes: 'easy' } });
    expect(ropes()).toBe('easy');
  });

  it('a goal is kept for the unfolded phone, and said once', () => {
    const { store, limits, fold } = setup('?mode=easy', false);
    store.dispatch({ type: 'setGoal', target: { eastM: 400, northM: 400 } });
    expect(store.getState().goal).not.toBeNull();
    fold(true);
    expect(limits.told()).toBe('goal');
    limits.read();
    store.dispatch({ type: 'setControls', values: { ctl_mainsheet: 40 } });
    expect(limits.told()).toBeNull();
    fold(false);
    expect(store.getState().goal).not.toBeNull();
  });
});
