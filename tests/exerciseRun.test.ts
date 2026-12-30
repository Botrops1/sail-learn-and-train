import { describe, expect, it } from 'vitest';
import {
  applyStepSpeed,
  restoreWaypoint,
  countGusts,
  exercisePauseBlocked,
  stepExercise,
  stepSpeedUp,
  type ExerciseOptions,
} from '../src/app/exerciseRun';
import { tailSpec, type RealisticAction } from '../src/model/realistic';
import { debriefRows } from '../src/model/debrief';
import { exerciseDef, twaSignedDeg, type ExerciseDef } from '../src/model/exercises';
import { exerciseStartLink, parseUrlState } from '../src/app/urlState';
import { initialState, reduce, type Action, type AppState } from '../src/app/store';
import { ALERT_INFO } from '../src/model/alerts';
import { nightPilot } from '../src/app/exercisePilots';
import { walkThere } from './motionHelpers';

function opened(ropes: 'easy' | 'realistic' = 'easy'): AppState {
  return parseUrlState(exerciseStartLink('points-of-sail', initialState(), ropes));
}

function run(state: AppState, seconds: number): AppState {
  let next = state;
  for (let i = 0; i < Math.round(seconds / 0.05); i += 1)
    next = reduce(next, { type: 'step', dt: 0.05 });
  return next;
}

const turn = (state: AppState, times: number): AppState => {
  let next = state;
  for (let i = 0; i < times; i += 1) {
    next = reduce(next, { type: 'autopilot', command: { turnDeg: -10 } });
  }
  return next;
};

const controls = (state: AppState, values: Record<string, number>): AppState =>
  reduce(state, { type: 'setControls', values } as Action);

/** Steps until the run is on `step` (or done); returns the state and the app seconds it took. */
function until(state: AppState, step: number, limitS: number) {
  const from = state.exercise?.elapsedS ?? 0;
  let next = state;
  while ((next.exercise?.elapsedS ?? 0) - from < limitS) {
    if ((next.exercise?.step ?? 0) >= step) break;
    next = reduce(next, { type: 'step', dt: 0.05 });
  }
  return { state: next, took: (next.exercise?.elapsedS ?? 0) - from };
}

describe('the coach (PHASE10_SPEC 6.7)', () => {
  it('PT-22 bearing away eases the sails: the points-of-sail exercise passes when the sheets are eased step by step', () => {
    let state = reduce(opened(), { type: 'exercise', command: 'start' });
    const plan: [() => AppState, number][] = [
      [() => controls(state, { ctl_mainsheet: 12 }), 15],
      [() => controls(turn(state, 2), { ctl_mainsheet: 25 }), 30],
      [() => controls(turn(state, 3), { ctl_mainsheet: 50, ctl_jib_sheet: 100 }), 30],
      [() => controls(turn(state, 4), { ctl_mainsheet: 100 }), 30],
      [() => turn(state, 3), 35],
    ];
    plan.forEach(([act, limit], index) => {
      state = act();
      const result = until(state, index + 1, limit);
      expect(result.state.exercise?.step, `step ${index + 1} within ${limit} s`).toBe(index + 1);
      state = result.state;
    });
    const done = state.exercise;
    if (!done) throw new Error('no run');
    expect(done.status).toBe('done');
    expect(state.paused).toBe(true);
    expect(done.elapsedS).toBeGreaterThan(60);
    expect(done.elapsedS).toBeLessThan(100);
    // M68 adds `action` entries between these; this test is about the steps.
    expect(done.log.map((e) => e.kind).filter((kind) => kind !== 'action')).toEqual([
      'start',
      'step',
      'step',
      'step',
      'step',
      'step',
      'finish',
    ]);
  });

  it('does not pass without trim', () => {
    const state = run(reduce(opened(), { type: 'exercise', command: 'start' }), 60);
    expect(state.exercise?.step).toBe(0);
  });

  it('stands still while paused', () => {
    const started = reduce(opened(), { type: 'exercise', command: 'start' });
    const paused = run(reduce(started, { type: 'setPaused', paused: true }), 10);
    expect(paused.exercise?.elapsedS).toBe(0);
    expect(paused.exercise?.holdS).toBe(0);
    expect(paused.exercise?.step).toBe(0);
  });

  it('locks the conditions', () => {
    const state = reduce(opened(), { type: 'exercise', command: 'start' });
    const set = controls(state, { ctl_wind_speed: 20, ctl_mainsheet: 50 });
    expect(set.controls.ctl_wind_speed).toBe(12);
    expect(set.controls.ctl_mainsheet).toBe(50);
    const locked: Action[] = [
      { type: 'setWindMode', mode: 'gusty' },
      { type: 'goToPlace', place: 'marina' },
      { type: 'setSeaSetting', setting: 'open' },
      { type: 'setClock', utcMs: 0 },
      { type: 'setBoatMode', mode: 'held' },
      { type: 'setRopesMode', mode: 'realistic' },
    ];
    for (const action of locked) expect(reduce(state, action)).toBe(state);
  });

  it('ends on a mode change, a reset or stop', () => {
    const state = reduce(opened(), { type: 'exercise', command: 'start' });
    const easy = reduce(state, { type: 'setAppMode', mode: 'easy' });
    expect(easy.exercise).toBeNull();
    expect(easy.appMode).toBe('easy');
    expect(reduce(state, { type: 'reset' }).exercise).toBeNull();
    const stopped = reduce(state, { type: 'exercise', command: 'stop' });
    expect(stopped.exercise).toBeNull();
    expect(stopped.appMode).toBe('exercise');
    expect(stopped.paused).toBe(false);
  });

  it('opens in setup, paused; ropes only in setup; start once', () => {
    const state = opened();
    expect(state.exercise?.status).toBe('setup');
    expect(state.paused).toBe(true);
    const real = reduce(state, { type: 'exercise', command: { ropes: 'realistic' } });
    expect(real.settings.ropesMode).toBe('realistic');
    expect(real.appMode).toBe('exercise');
    const started = reduce(state, { type: 'exercise', command: 'start' });
    expect(started.exercise?.status).toBe('running');
    expect(started.paused).toBe(false);
    expect(reduce(started, { type: 'exercise', command: 'start' })).toBe(started);
    expect(reduce(started, { type: 'exercise', command: { ropes: 'realistic' } })).toBe(started);
  });
});

/** The good run of the first four steps (6.7 test 1), leaving the run at step 5 (index 4). */
function goodRunToStep5(): AppState {
  let state = reduce(opened(), { type: 'exercise', command: 'start' });
  const acts: (() => AppState)[] = [
    () => controls(state, { ctl_mainsheet: 12 }),
    () => controls(turn(state, 2), { ctl_mainsheet: 25 }),
    () => controls(turn(state, 3), { ctl_mainsheet: 50, ctl_jib_sheet: 100 }),
    () => controls(turn(state, 4), { ctl_mainsheet: 100 }),
  ];
  acts.forEach((act, index) => {
    state = until(act(), index + 1, 40).state;
  });
  return state;
}

describe('mistakes and waypoints (PHASE10_SPEC 7.7)', () => {
  it('PT-26 running past dead downwind gybes the boom: the exercise reports by the lee, then the gybe', () => {
    let state = turn(goodRunToStep5(), 6);
    expect(state.exercise?.step).toBe(4);
    const from = state.exercise?.elapsedS ?? 0;
    for (let i = 0; i < 25 / 0.05 && state.exercise?.status === 'running'; i += 1) {
      state = reduce(state, { type: 'step', dt: 0.05 });
    }
    expect(state.exercise?.status).toBe('mistake');
    expect(state.paused).toBe(true);
    expect(state.exercise?.mistake?.mistakeId).toBe('by-the-lee');
    const lee = (state.exercise?.elapsedS ?? 0) - from;
    expect(lee).toBeLessThan(25);
    // Paused: time stands still.
    const still = run(state, 3);
    expect(still.exercise?.elapsedS).toBe(state.exercise?.elapsedS);
    state = reduce(state, { type: 'exercise', command: 'continue' });
    expect(state.exercise?.status).toBe('running');
    expect(state.paused).toBe(false);
    for (let i = 0; i < 35 / 0.05 && state.exercise?.status === 'running'; i += 1) {
      state = reduce(state, { type: 'step', dt: 0.05 });
    }
    expect(state.exercise?.mistake?.mistakeId).toBe('accidental-gybe');
    expect((state.exercise?.elapsedS ?? 0) - from).toBeLessThan(35);
  });

  it('does not pause when the box is unticked', () => {
    let state = reduce(
      reduce(opened(), { type: 'exercise', command: { options: { pauseOnMistake: false } } }),
      { type: 'exercise', command: 'start' },
    );
    const acts: (() => AppState)[] = [
      () => controls(state, { ctl_mainsheet: 12 }),
      () => controls(turn(state, 2), { ctl_mainsheet: 25 }),
      () => controls(turn(state, 3), { ctl_mainsheet: 50, ctl_jib_sheet: 100 }),
      () => controls(turn(state, 4), { ctl_mainsheet: 100 }),
    ];
    acts.forEach((act, index) => {
      state = until(act(), index + 1, 40).state;
    });
    state = turn(state, 6);
    for (let i = 0; i < 45 / 0.05; i += 1) {
      state = reduce(state, { type: 'step', dt: 0.05 });
      expect(state.exercise?.status).not.toBe('mistake');
      expect(state.paused).toBe(false);
    }
    const ids = (state.exercise?.log ?? [])
      .filter((e) => e.kind === 'mistake')
      .map((e) => (e.kind === 'mistake' ? e.mistakeId : ''));
    expect(ids).toContain('by-the-lee');
    expect(ids).toContain('accidental-gybe');
    expect(state.exercise?.mistake?.mistakeId).toBe('accidental-gybe');
  });

  it('keeps a repeat gap between the same mistake', () => {
    const base = reduce(goodRunToStep5(), { type: 'step', dt: 0.05 });
    const feed = (gapS: number) => {
      let state: AppState = { ...base, paused: false };
      const lee = (n: number, atS: number) => ({
        n,
        kind: 'byTheLee' as const,
        atS,
        severity: 'warning' as const,
      });
      let written = state.alerts.written;
      const step = (entries: ReturnType<typeof lee>[]) => {
        const previous = state;
        written += entries.length;
        state = {
          ...previous,
          rig: { ...previous.rig, timeS: previous.rig.timeS + gapS / 2 },
          alerts: { entries: [...previous.alerts.entries, ...entries], written },
        };
        state = stepExerciseOnce(previous, state);
        if (state.exercise?.status === 'mistake') {
          state = reduce(state, { type: 'exercise', command: 'continue' });
        }
      };
      step([lee(written + 1, previousT(state))]);
      step([]);
      step([lee(written + 1, previousT(state))]);
      return (state.exercise?.log ?? []).filter((e) => e.kind === 'mistake').length;
    };
    expect(feed(5)).toBe(1);
    expect(feed(11)).toBe(2);
  });

  it('in irons: turning towards the wind stops her and the condition fires', () => {
    let state = reduce(opened(), { type: 'exercise', command: 'start' });
    state = until(controls(state, { ctl_mainsheet: 12 }), 1, 40).state;
    const from = state.exercise?.elapsedS ?? 0;
    state = reduce(state, { type: 'autopilot', command: { turnDeg: 10 } });
    for (let i = 0; i < 3; i += 1)
      state = reduce(state, { type: 'autopilot', command: { turnDeg: 10 } });
    for (let i = 0; i < 70 / 0.05 && state.exercise?.status === 'running'; i += 1) {
      state = reduce(state, { type: 'step', dt: 0.05 });
    }
    expect(state.exercise?.mistake?.mistakeId).toBe('in-irons');
    const took = (state.exercise?.elapsedS ?? 0) - from;
    expect(took).toBeGreaterThanOrEqual(30);
    expect(took).toBeLessThanOrEqual(60);
  });

  it('applies only to the steps a mistake names, and a serious one fails the run', () => {
    const def: ExerciseDef = {
      ...(exerciseDef('points-of-sail') as ExerciseDef),
      steps: [
        { id: 'a', opens: 'ropes', holdS: 0, check: { twaDeg: [300, 301] }, bar: [] },
        { id: 'b', opens: 'ropes', holdS: 0, check: { twaDeg: [300, 301] }, bar: [] },
      ],
      mistakes: [{ id: 'x', serious: true, steps: ['b'], on: { alert: 'tack' } }],
    };
    const started = reduce(opened(), { type: 'exercise', command: 'start' });
    const withTack = (state: AppState): [AppState, AppState] => {
      const written = state.alerts.written + 1;
      const next: AppState = {
        ...state,
        rig: { ...state.rig, timeS: state.rig.timeS + 5 },
        alerts: {
          entries: [
            ...state.alerts.entries,
            { n: written, kind: 'tack', atS: state.rig.timeS, severity: 'info' },
          ],
          written,
        },
      };
      return [state, next];
    };
    const [p1, n1] = withTack(started);
    expect(stepExercise(p1, n1, def).exercise?.status).toBe('running');
    const atB: AppState = {
      ...started,
      exercise: started.exercise ? { ...started.exercise, step: 1 } : null,
    };
    const [p2, n2] = withTack(atB);
    const failed = stepExercise(p2, n2, def);
    expect(failed.exercise?.status).toBe('failed');
    expect(failed.paused).toBe(true);
    expect(reduce(failed, { type: 'exercise', command: 'continue' })).toBe(failed);
  });

  it('skips alerts in the first second after Start', () => {
    const def = exerciseDef('points-of-sail') as ExerciseDef;
    const started = reduce(opened(), { type: 'exercise', command: 'start' });
    const lee = (state: AppState, dt: number): [AppState, AppState] => {
      const written = state.alerts.written + 1;
      return [
        state,
        {
          ...state,
          rig: { ...state.rig, timeS: state.rig.timeS + dt },
          alerts: {
            entries: [{ n: written, kind: 'byTheLee', atS: 0, severity: 'warning' }],
            written,
          },
        },
      ];
    };
    const [p1, n1] = lee(started, 0.5);
    expect(stepExercise(p1, n1, def).exercise?.mistake).toBeNull();
    const [p2, n2] = lee(started, 1.5);
    expect(stepExercise(p2, n2, def).exercise?.mistake?.mistakeId).toBe('by-the-lee');
  });

  it('makes a waypoint at Start and at every step passed, and goes back to one', () => {
    let state = reduce(opened(), { type: 'exercise', command: 'start' });
    expect(state.exercise?.waypoints.map((w) => w.step)).toEqual([0]);
    state = until(controls(state, { ctl_mainsheet: 12 }), 1, 40).state;
    expect(state.exercise?.waypoints.map((w) => w.step)).toEqual([0, 1]);
    const wp1 = state.exercise?.waypoints[1]?.state;
    expect(wp1?.controls.ctl_mainsheet).toBe(12);
    state = until(controls(turn(state, 2), { ctl_mainsheet: 25 }), 2, 40).state;
    state = until(controls(turn(state, 3), { ctl_mainsheet: 50, ctl_jib_sheet: 100 }), 3, 40).state;
    expect(state.exercise?.step).toBe(3);
    const alerts = state.alerts;
    const camera = { ...state.camera, preset: 'map' as const };
    state = { ...state, camera };
    const timeBefore = state.rig.timeS;
    const back = reduce(state, { type: 'exercise', command: { back: 1 } });
    expect(back.exercise?.step).toBe(1);
    expect(back.controls.ctl_mainsheet).toBe(12);
    const twa = (s: AppState) => Math.abs(twaSignedDeg(s));
    expect(Math.abs(twa(back) - twa(wp1 as AppState))).toBeLessThan(1);
    expect(back.exercise?.waypoints.length).toBe(2);
    expect(back.exercise?.log.at(-1)?.kind).toBe('back');
    expect(back.alerts).toBe(alerts);
    expect(back.camera).toBe(camera);
    expect(back.exercise?.status).toBe('running');
    expect(back.paused).toBe(false);
    expect(back.exercise?.mistake).toBeNull();
    expect(back.rig.timeS).toBeGreaterThanOrEqual(timeBefore);
    expect(back.alerts.written).toBe(alerts.written);
  });

  it('has no waypoint to go back to: same state; Back works from done and failed', () => {
    const state = reduce(opened(), { type: 'exercise', command: 'start' });
    expect(reduce(state, { type: 'exercise', command: { back: 4 } })).toBe(state);
    const done: AppState = {
      ...state,
      paused: true,
      exercise: state.exercise ? { ...state.exercise, status: 'done', step: 5 } : null,
    };
    const failed: AppState = {
      ...done,
      exercise: done.exercise ? { ...done.exercise, status: 'failed', step: 2 } : null,
    };
    for (const from of [done, failed]) {
      const back = reduce(from, { type: 'exercise', command: { back: 0 } });
      expect(back.exercise?.status).toBe('running');
      expect(back.exercise?.step).toBe(0);
    }
  });

  it('writes a new by-the-lee alert after a Back (app time never runs backwards)', () => {
    let state = turn(goodRunToStep5(), 6);
    for (let i = 0; i < 25 / 0.05 && state.exercise?.status === 'running'; i += 1) {
      state = reduce(state, { type: 'step', dt: 0.05 });
    }
    const lastLee = state.alerts.entries.filter((e) => e.kind === 'byTheLee').at(-1);
    expect(lastLee).toBeDefined();
    const timeBefore = state.rig.timeS;
    state = reduce(state, { type: 'exercise', command: { back: 4 } });
    expect(state.rig.timeS).toBeGreaterThanOrEqual(timeBefore);
    state = turn(state, 6);
    let found = false;
    for (let i = 0; i < 40 / 0.05; i += 1) {
      state = reduce(state, { type: 'step', dt: 0.05 });
      if (state.exercise?.mistake?.mistakeId === 'by-the-lee') {
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
    const lees = state.alerts.entries.filter((e) => e.kind === 'byTheLee');
    const newest = lees.at(-1);
    expect(newest && lastLee ? newest.atS - lastLee.atS : 0).toBeGreaterThanOrEqual(6);
  });

  it('does not let Pause override a mistake card', () => {
    let state = turn(goodRunToStep5(), 6);
    for (let i = 0; i < 25 / 0.05 && state.exercise?.status === 'running'; i += 1) {
      state = reduce(state, { type: 'step', dt: 0.05 });
    }
    expect(state.exercise?.status).toBe('mistake');
    expect(reduce(state, { type: 'setPaused', paused: false })).toBe(state);
  });
});

function previousT(state: AppState): number {
  return state.rig.timeS;
}
function stepExerciseOnce(previous: AppState, next: AppState): AppState {
  return stepExercise(previous, next);
}

describe('the debrief log (PHASE10_SPEC 8.6)', () => {
  const started = (): AppState => reduce(opened(), { type: 'exercise', command: 'start' });
  const actions = (state: AppState) =>
    (state.exercise?.log ?? []).flatMap((e) => (e.kind === 'action' ? [e.action] : []));

  it('merges quick changes of the same control, and never logs the wind', () => {
    let state = controls(started(), { ctl_mainsheet: 30 });
    state = run(state, 5);
    state = controls(state, { ctl_mainsheet: 25 });
    state = run(state, 1);
    state = controls(state, { ctl_mainsheet: 20 });
    expect(actions(state).at(-1)).toMatchObject({
      type: 'control',
      id: 'ctl_mainsheet',
      from: 30,
      to: 20,
    });
    const count = actions(state).length;
    state = run(state, 4);
    state = controls(state, { ctl_mainsheet: 15 });
    expect(actions(state)).toHaveLength(count + 1);
    expect(actions(state).at(-1)).toMatchObject({ from: 20, to: 15 });
    state = controls(state, { ctl_wind_dir: 123 });
    expect(actions(state)).toHaveLength(count + 1);
    const before = actions(state).length;
    state = turn(state, 6);
    expect(actions(state)).toHaveLength(before + 1);
    expect(actions(state).at(-1)).toMatchObject({ command: 'turn', turnDeg: -60 });
  });

  it('merges the same gennaker command repeated quickly into one row with a count (M108 review)', () => {
    let state = started();
    for (let i = 0; i < 3; i += 1) state = reduce(state, { type: 'gennaker', command: 'next' });
    const rows = actions(state).filter((a) => a.type === 'gennaker');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ type: 'gennaker', command: 'next', times: 3 });
    // A different command is a new row.
    state = reduce(state, { type: 'gennaker', command: 'back' });
    expect(actions(state).filter((a) => a.type === 'gennaker')).toHaveLength(2);
  });

  it('logs a Realistic clutch with its key and state', () => {
    const real = reduce(opened('realistic'), { type: 'exercise', command: 'start' });
    const station = tailSpec('a2')?.station ?? 'port';
    const there = walkThere(
      reduce(real, { type: 'realistic', action: { type: 'station', station } }),
    );
    expect(actions(there).at(-1)).toMatchObject({ gesture: 'station', target: station });
    const state = reduce(there, {
      type: 'realistic',
      action: { type: 'clutch', key: 'a2', open: true },
    });
    const logged = actions(state);
    expect(logged.length).toBeGreaterThan(0);
    expect(logged.at(-1)).toMatchObject({
      type: 'realistic',
      gesture: 'clutch',
      target: 'a2',
      on: true,
    });
  });

  it('does not log in setup, done or failed, nor camera or a change of nothing', () => {
    const setup = controls(opened(), { ctl_mainsheet: 20 });
    expect(setup.exercise?.log).toEqual([]);
    const state = started();
    const length = state.exercise?.log.length ?? 0;
    const same = controls(state, { ctl_mainsheet: state.controls.ctl_mainsheet });
    expect(same.exercise?.log).toHaveLength(length);
    const camera = reduce(state, { type: 'setCameraPreset', preset: 'top' } as Action);
    expect(camera.exercise?.log).toHaveLength(length);
    const paused = reduce(state, { type: 'setPaused', paused: true });
    expect(paused.exercise?.log).toHaveLength(length);
    const failed: AppState = {
      ...state,
      exercise: state.exercise ? { ...state.exercise, status: 'failed' } : null,
    };
    expect(controls(failed, { ctl_mainsheet: 11 }).exercise?.log).toHaveLength(length);
    const done: AppState = {
      ...state,
      exercise: state.exercise ? { ...state.exercise, status: 'done' } : null,
    };
    expect(controls(done, { ctl_mainsheet: 11 }).exercise?.log).toHaveLength(length);
  });

  it('PT-26 puts the events before their mistakes, and the turn among both causes', () => {
    let state = reduce(
      reduce(opened(), { type: 'exercise', command: { options: { pauseOnMistake: false } } }),
      { type: 'exercise', command: 'start' },
    );
    const acts: (() => AppState)[] = [
      () => controls(state, { ctl_mainsheet: 12 }),
      () => controls(turn(state, 2), { ctl_mainsheet: 25 }),
      () => controls(turn(state, 3), { ctl_mainsheet: 50, ctl_jib_sheet: 100 }),
      () => controls(turn(state, 4), { ctl_mainsheet: 100 }),
    ];
    acts.forEach((act, index) => {
      state = until(act(), index + 1, 40).state;
    });
    state = turn(state, 6);
    for (let i = 0; i < 45 / 0.05; i += 1) state = reduce(state, { type: 'step', dt: 0.05 });
    const log = state.exercise?.log ?? [];
    const lee = log.findIndex((e) => e.kind === 'mistake' && e.mistakeId === 'by-the-lee');
    const gybe = log.findIndex((e) => e.kind === 'mistake' && e.mistakeId === 'accidental-gybe');
    expect(lee).toBeGreaterThan(0);
    expect(gybe).toBeGreaterThan(lee);
    expect(log[lee - 1]).toMatchObject({ kind: 'event', entry: { kind: 'byTheLee' } });
    const before = log[gybe - 1];
    expect(before?.kind).toBe('event');
    expect(before?.kind === 'event' && before.entry.kind).toBe('gybe');
    const rows = debriefRows(log);
    for (const index of [lee, gybe]) {
      const last = rows[index]?.causes.at(-1)?.action;
      expect(last).toMatchObject({ type: 'autopilot', command: 'turn', turnDeg: -60 });
    }
  });

  it('keeps at most logMax entries and the start', () => {
    let state = started();
    for (let i = 0; i < 450; i += 1) {
      state = run(state, 4);
      state = controls(state, { ctl_vang: i % 2 === 0 ? 10 : 60 });
    }
    const log = state.exercise?.log ?? [];
    expect(log).toHaveLength(400);
    expect(log[0]?.kind).toBe('start');
  });
});

describe('tacking, irons and gybing (PHASE10_SPEC 9.6)', () => {
  const open = (id: string): AppState =>
    reduce(parseUrlState(exerciseStartLink(id, initialState(), 'easy')), {
      type: 'exercise',
      command: 'start',
    });
  const pilot = (state: AppState, command: 'off' | 'heading' | 'wind' | 'tack'): AppState =>
    reduce(state, { type: 'autopilot', command });
  const rudder = (state: AppState, value: number): AppState =>
    controls(state, { ctl_rudder: value });

  /** Like `until`, with an action on every frame. */
  function drive(
    state: AppState,
    step: number,
    limitS: number,
    each?: (state: AppState) => AppState,
  ) {
    const from = state.exercise?.elapsedS ?? 0;
    let next = state;
    while ((next.exercise?.elapsedS ?? 0) - from < limitS) {
      if ((next.exercise?.step ?? 0) >= step || next.exercise?.status === 'mistake') break;
      next = reduce(each ? each(next) : next, { type: 'step', dt: 0.05 });
    }
    return { state: next, took: (next.exercise?.elapsedS ?? 0) - from };
  }

  const centreWhenOver = (state: AppState): AppState =>
    twaSignedDeg(state) > 35 && state.controls.ctl_rudder !== 0 ? rudder(state, 0) : state;

  function tackingGoodRun() {
    const times: number[] = [];
    let state = open('tacking');
    const steps: [() => AppState, number, ((s: AppState) => AppState)?][] = [
      [() => pilot(state, 'tack'), 90],
      [() => rudder(pilot(state, 'off'), -25), 30, centreWhenOver],
      [() => state, 75, centreWhenOver],
      [() => reduce(pilot(state, 'wind'), { type: 'autopilot', command: { turnDeg: -10 } }), 45],
    ];
    steps.forEach(([act, limit, each], index) => {
      state = act();
      const result = drive(state, index + 1, limit, each);
      times.push(result.took);
      state = result.state;
    });
    return { state, times };
  }

  it('PT-28 tacking: the self-tacking jib changes sides by itself, so a tack with the autopilot and then by hand passes all four steps', () => {
    const { state, times } = tackingGoodRun();
    expect(state.exercise?.status, `times ${times.join(', ')}`).toBe('done');
    times.forEach((took, index) => expect(took).toBeLessThan([90, 30, 75, 45][index] ?? 0));
    expect(state.exercise?.log.some((e) => e.kind === 'mistake')).toBe(false);
  });

  it('tacking, centred too early: the wheel centred at head to wind leaves her in irons within 60 s', () => {
    let state = open('tacking');
    state = drive(pilot(state, 'tack'), 1, 90).state;
    state = rudder(pilot(state, 'off'), -25);
    let guard = 0;
    while (Math.abs(twaSignedDeg(state)) >= 5 && guard++ < 30 / 0.05) {
      state = reduce(state, { type: 'step', dt: 0.05 });
    }
    expect(Math.abs(twaSignedDeg(state))).toBeLessThan(5);
    const centredAtS = state.exercise?.elapsedS ?? 0;
    state = drive(rudder(state, 0), 4, 60).state;
    expect(state.exercise?.status).toBe('mistake');
    expect(state.exercise?.mistake?.mistakeId).toBe('in-irons');
    expect((state.exercise?.elapsedS ?? 0) - centredAtS).toBeLessThan(60);
  });

  it('PT-35 no speed, no steering: going backwards with the wheel over, the bow falls off, and she sails away', () => {
    const times: number[] = [];
    let state = open('irons');
    const plan: [() => AppState, number][] = [
      [() => controls(state, { ctl_mainsheet: 60, ctl_jib_sheet: 60 }), 5],
      [() => rudder(state, 30), 80],
      [() => controls(state, { ctl_rudder: 0, ctl_mainsheet: 12, ctl_jib_sheet: 30 }), 50],
    ];
    plan.forEach(([act, limit], index) => {
      state = act();
      const result = drive(state, index + 1, limit);
      times.push(result.took);
      expect(result.state.exercise?.step, `step ${index + 1} within ${limit} s: ${times}`).toBe(
        index + 1,
      );
      state = result.state;
      if (index === 1) expect(Math.abs(twaSignedDeg(state))).toBeGreaterThanOrEqual(35);
    });
    expect(state.exercise?.status).toBe('done');
  });

  it('irons without the wheel: with the wheel centred she drifts straight back and never falls off', () => {
    let state = open('irons');
    state = drive(controls(state, { ctl_mainsheet: 60, ctl_jib_sheet: 60 }), 1, 5).state;
    state = run(state, 90);
    expect(state.exercise?.step).toBe(1);
  });

  it('gybing good run: haul in, gybe, ease out, then an accidental gybe on purpose', () => {
    const times: number[] = [];
    let state = open('gybing');
    const plan: [() => AppState, number][] = [
      [() => controls(state, { ctl_mainsheet: 5 }), 10],
      [() => pilot(state, 'tack'), 30],
      [() => controls(state, { ctl_mainsheet: 100 }), 15],
      [
        () => {
          let s = pilot(state, 'heading');
          for (let i = 0; i < 3; i += 1)
            s = reduce(s, { type: 'autopilot', command: { turnDeg: 10 } });
          return s;
        },
        35,
      ],
    ];
    plan.forEach(([act, limit], index) => {
      state = act();
      const result = drive(state, index + 1, limit);
      times.push(result.took);
      expect(result.state.exercise?.step, `step ${index + 1} within ${limit} s: ${times}`).toBe(
        index + 1,
      );
      state = result.state;
    });
    expect(state.exercise?.status).toBe('done');
    expect(state.exercise?.log.some((e) => e.kind === 'mistake')).toBe(false);
  });

  it('gybing with the main out: the gybe is accidental and the card names it', () => {
    const state = drive(pilot(open('gybing'), 'tack'), 1, 30).state;
    expect(state.exercise?.status).toBe('mistake');
    expect(state.exercise?.mistake?.mistakeId).toBe('accidental-gybe');
  });
});

describe('pause after each step (owner, PR 148)', () => {
  it('stops time when a step is done, and Resume carries on', () => {
    let state = reduce(
      reduce(opened(), { type: 'exercise', command: { options: { pauseOnStep: true } } }),
      { type: 'exercise', command: 'start' },
    );
    state = until(controls(state, { ctl_mainsheet: 12 }), 1, 40).state;
    expect(state.exercise?.step).toBe(1);
    expect(state.exercise?.status).toBe('running');
    expect(state.exercise?.stepPause).toBe(true);
    expect(state.paused).toBe(true);
    const held = state.exercise?.elapsedS;
    state = run(state, 2);
    expect(state.exercise?.elapsedS).toBe(held);
    state = reduce(state, { type: 'setPaused', paused: false });
    state = run(state, 0.5);
    expect(state.paused).toBe(false);
    expect(state.exercise?.stepPause).toBe(false);
  });

  it('does not stop time without the option', () => {
    let state = reduce(opened(), { type: 'exercise', command: 'start' });
    state = until(controls(state, { ctl_mainsheet: 12 }), 1, 40).state;
    expect(state.exercise?.step).toBe(1);
    expect(state.exercise?.stepPause).toBe(false);
    expect(state.paused).toBe(false);
  });
});

describe('gusts and too much wind (PHASE10_SPEC 10.6)', () => {
  const open = (id: string, options?: { pauseOnMistake: boolean }): AppState => {
    const opened = parseUrlState(exerciseStartLink(id, initialState(), 'easy'));
    const set = options ? reduce(opened, { type: 'exercise', command: { options } }) : opened;
    return reduce(set, { type: 'exercise', command: 'start' });
  };

  /** Steps with an action chosen every frame; stops when `stop` says so. */
  function drive(
    state: AppState,
    limitS: number,
    each: (state: AppState) => AppState,
    stop: (state: AppState) => boolean,
  ) {
    const from = state.exercise?.elapsedS ?? 0;
    let next = state;
    let maxHeel = 0;
    // A mistake, a failure or the end pauses the run (app time stands still): stop there.
    while (
      (next.exercise?.elapsedS ?? 0) - from < limitS &&
      next.exercise?.status === 'running' &&
      !stop(next)
    ) {
      next = reduce(each(next), { type: 'step', dt: 0.05 });
      maxHeel = Math.max(maxHeel, Math.abs(next.boat.heelDeg));
    }
    return { state: next, took: (next.exercise?.elapsedS ?? 0) - from, maxHeel };
  }

  // The GUST badge shows above 1.1 x the mean wind (windModes.gustBadgeFraction): 16.5 kn here.
  const easeInGusts = (state: AppState): AppState => {
    const want = state.wind.twsKn > 16.5 ? 45 : 25;
    return Math.round(state.controls.ctl_mainsheet) === want
      ? state
      : controls(state, { ctl_mainsheet: want });
  };

  it('PT-25 heel grows with wind force: easing the main in the gusts keeps her under 25°', () => {
    const first = drive(
      open('gusts'),
      200,
      easeInGusts,
      (s) => (s.exercise?.step ?? 0) >= 1 || s.exercise?.status === 'mistake',
    );
    expect(first.state.exercise?.step, `step 1 after ${first.took} s`).toBe(1);
    expect(first.took).toBeGreaterThan(130);
    expect(first.took).toBeLessThan(160);
    // Step 2: the spec's policy (ease while it gusts) takes 33 s here, because the fourth gust (158 s)
    // breaks the 5 s hold; the main already reads Good at 35 %, and heel stays under 25° (PR note).
    const second = drive(
      first.state,
      40,
      (state) =>
        Math.round(state.controls.ctl_mainsheet) === 35
          ? state
          : controls(state, { ctl_mainsheet: 35 }),
      (s) => s.exercise?.status === 'done' || s.exercise?.status === 'mistake',
    );
    expect(second.state.exercise?.status).toBe('done');
    expect(second.took).toBeLessThan(20);
    expect(first.state.exercise?.log.some((e) => e.kind === 'mistake')).toBe(false);
    expect(second.state.exercise?.log.some((e) => e.kind === 'mistake')).toBe(false);
    expect(Math.max(first.maxHeel, second.maxHeel)).toBeLessThan(24);
  });

  it('gusts with the sheet held: she heels too far and the card says so', () => {
    const result = drive(
      open('gusts', { pauseOnMistake: false }),
      240,
      (s) => s,
      () => false,
    );
    const mistakes = (result.state.exercise?.log ?? []).filter((e) => e.kind === 'mistake');
    expect(mistakes.length).toBeGreaterThan(0);
    const firstMistake = mistakes[0];
    expect(firstMistake?.kind === 'mistake' && firstMistake.mistakeId).toBe('overpowered');
    expect(firstMistake?.atS).toBeLessThan(60);
    expect(result.maxHeel).toBeGreaterThan(30);
  });

  it('counts a gust at 20 % above the mean and re-arms at 10 % above it', () => {
    const base = open('gusts');
    let state = base;
    const counts: number[] = [];
    for (const tws of [15, 18.1, 17.0, 18.5, 16.4, 18.0]) {
      const next: AppState = {
        ...state,
        rig: { ...state.rig, timeS: state.rig.timeS + 0.05 },
        wind: { ...state.wind, twsKn: tws },
      };
      state = stepExercise(state, next);
      counts.push(state.exercise?.gusts ?? -1);
    }
    expect(counts).toEqual([0, 1, 1, 1, 1, 2]);
  });

  it('does not count a gust that is already blowing when the step begins', () => {
    const setup = parseUrlState(exerciseStartLink('gusts', initialState(), 'easy'));
    const mean = setup.controls.ctl_wind_speed;
    // 19 kn is above 1.2 x the 15 kn mean: a gust is blowing at the moment of the start.
    const blowing: AppState = { ...setup, wind: { ...setup.wind, twsKn: 19 } };
    const started = reduce(blowing, { type: 'exercise', command: 'start' });
    expect(started.exercise?.status).toBe('running');
    expect(started.exercise?.gustArmed).toBe(false);
    expect(started.exercise?.gusts).toBe(0);
    // Another frame at 19 kn does not count it; it is counted only after the wind has dropped
    // below 1.1 x the mean and risen again.
    const same = countGusts(0, false, 19, mean);
    expect(same).toEqual({ gusts: 0, gustArmed: false });
    const calm = countGusts(same.gusts, same.gustArmed, mean, mean);
    expect(calm).toEqual({ gusts: 0, gustArmed: true });
    expect(countGusts(calm.gusts, calm.gustArmed, 19, mean).gusts).toBe(1);
    // A start in calm wind arms the counter.
    const quiet = reduce(
      { ...setup, wind: { ...setup.wind, twsKn: mean } },
      { type: 'exercise', command: 'start' },
    );
    expect(quiet.exercise?.gustArmed).toBe(true);
  });

  it('reduce-sail good run: ease the jib sheet, roll the jib and the main in, sheet the main in', () => {
    const times: number[] = [];
    let state = open('reduce-sail');
    const plan: [() => AppState, number][] = [
      [() => controls(controls(state, { ctl_jib_sheet: 100 }), { ctl_jib_furl: 40 }), 10],
      [() => controls(state, { ctl_jib_sheet: 75, ctl_main_furl: 60 }), 10],
      [() => controls(state, { ctl_mainsheet: 35 }), 20],
    ];
    plan.forEach(([act, limit], index) => {
      state = act();
      const result = drive(
        state,
        limit,
        (s) => s,
        (s) => (s.exercise?.step ?? 0) > index || s.exercise?.status === 'mistake',
      );
      times.push(result.took);
      expect(result.state.exercise?.step, `step ${index + 1} within ${limit} s: ${times}`).toBe(
        index + 1,
      );
      state = result.state;
    });
    expect(state.exercise?.status).toBe('done');
    expect(state.exercise?.log.some((e) => e.kind === 'mistake')).toBe(false);
    expect(Math.abs(state.boat.heelDeg)).toBeLessThan(19.5);
  });

  it('PT-13 jib furling needs an eased sheet: with the sheet at 30 % the jib stays out', () => {
    const state = controls(open('reduce-sail'), { ctl_jib_furl: 40 });
    const result = drive(
      state,
      30,
      (s) => s,
      () => false,
    );
    expect(100 * result.state.rig.jibSolution.unfurled).toBeGreaterThanOrEqual(80);
    expect(result.state.exercise?.step).toBe(0);
  });
});

describe('setting and furling the sails (PHASE10_SPEC 11.7)', () => {
  const W = 'winch_primary_starboard';
  const P = 'winch_primary_port';
  const real = (state: AppState, action: RealisticAction): AppState =>
    reduce(state, { type: 'realistic', action });
  /** The key's tail on the winch of the station you are at: three turns, into the self-tailer. */
  const onWinch = (state: AppState, key: string, winch: string): AppState => {
    let next = real(state, { type: 'onWinch', key });
    for (let i = 0; i < 3; i += 1) next = real(next, { type: 'turn', winch, delta: 1 });
    return real(next, { type: 'selfTailer', winch, into: true });
  };
  const button = (state: AppState, winch: string, held: boolean): AppState =>
    real(state, { type: 'button', winch, held });
  /** Opens one of the two exercises with the options of a good run (a rope warning does not stop the script). */
  function opens(id: string, options: Partial<ExerciseOptions> = {}): AppState {
    const setup = parseUrlState(exerciseStartLink(id, initialState(), 'realistic'));
    return reduce(setup, {
      type: 'exercise',
      command: { options: { pauseOnMistake: false, ...options } },
    });
  }
  /** Steps until the run is on `step`, calling `each` after every frame; returns the app seconds it took. */
  function playTo(state: AppState, step: number, limitS: number, each?: (s: AppState) => AppState) {
    const from = state.exercise?.elapsedS ?? 0;
    let next = state;
    while ((next.exercise?.elapsedS ?? 0) - from < limitS && (next.exercise?.step ?? 0) < step) {
      next = reduce(next, { type: 'step', dt: 0.05 });
      if (each) next = each(next);
    }
    return { state: next, took: (next.exercise?.elapsedS ?? 0) - from };
  }
  const mistakes = (state: AppState): string[] =>
    (state.exercise?.log ?? []).flatMap((e) => (e.kind === 'mistake' ? [e.mistakeId] : []));

  it('PT-12 set-sails good run (Realistic, alone, pausing on mistakes as a learner has it): head to wind, main out, bear away, jib out, engine off', () => {
    let s = reduce(opens('set-sails', { pauseOnMistake: true }), {
      type: 'exercise',
      command: 'start',
    });
    const t: number[] = [];
    let r = playTo(s, 1, 15);
    t.push(r.took);
    // (2) the main: starboard station, left Main furling open, right one on the winch, hold the button.
    s = walkThere(real(r.state, { type: 'station', station: 'starboard' }));
    s = real(s, { type: 'clutch', key: 'a2', open: true });
    s = button(onWinch(s, 'a3', W), W, true);
    let held = true;
    r = playTo(s, 2, 40, (n) => {
      if (held && n.controls.ctl_main_furl >= 99) {
        held = false;
        return button(n, W, false);
      }
      return n;
    });
    t.push(r.took);
    // (3) let the line stop, close the clutch, take the line off, Wind autopilot, six taps to port.
    s = run(r.state, 2);
    s = real(s, { type: 'clutch', key: 'a2', open: false });
    s = real(s, { type: 'offWinch', winch: W });
    s = reduce(s, { type: 'autopilot', command: 'wind' });
    s = turn(s, 6);
    r = playTo(s, 3, 60);
    t.push(r.took);
    // (4) the jib: JIB ROLL open at the port station, Genoa sheet on the starboard winch, hold.
    s = walkThere(real(r.state, { type: 'station', station: 'port' }));
    s = real(s, { type: 'clutch', key: 'r1', open: true });
    s = walkThere(real(s, { type: 'station', station: 'starboard' }));
    s = button(onWinch(s, 'a5', W), W, true);
    held = true;
    r = playTo(s, 4, 80, (n) => {
      if (held && n.controls.ctl_jib_sheet < 50) {
        held = false;
        return button(n, W, false);
      }
      return n;
    });
    t.push(r.took);
    // (5) the engine off.
    s = reduce(r.state, { type: 'engine', command: { leverPct: 0 } });
    s = reduce(s, { type: 'engine', command: 'stop' });
    r = playTo(s, 5, 10);
    t.push(r.took);
    // Within 15, 40, 60, 80 and 10 s (prototype 7.8, 20.4, 30.8, 45.8, 5.0 s). The winch
    // cuts out twice while the Genoa sheet is winched (the model); that is not reported as a mistake.
    const limits = [15, 40, 60, 80, 10];
    t.forEach((took, i) => expect(took).toBeLessThan(limits[i] ?? 0));
    expect(r.state.exercise?.status).toBe('done');
    // A learner who follows How? gets no mistake card (the winch cut-outs of the jib step are not
    // reported: the winch model cuts out there, PR 152 review).
    expect(mistakes(r.state)).toEqual([]);
  });

  it('furl-sails good run: engine on, jib in, head to wind, main in', () => {
    let s = reduce(opens('furl-sails', { pauseOnMistake: true }), {
      type: 'exercise',
      command: 'start',
    });
    const t: number[] = [];
    // (1) the engine.
    s = reduce(s, { type: 'engine', command: 'start' });
    let r = playTo(s, 1, 5);
    t.push(r.took);
    // (2) the jib: Genoa sheet clutch open at the starboard station, JIB ROLL on the port winch, hold.
    s = walkThere(real(r.state, { type: 'station', station: 'starboard' }));
    s = real(s, { type: 'clutch', key: 'a5', open: true });
    s = walkThere(real(s, { type: 'station', station: 'port' }));
    s = button(onWinch(s, 'r1', P), P, true);
    let held = true;
    r = playTo(s, 2, 60, (n) => {
      if (held && n.rig.jibSolution.unfurled <= 0.01) {
        held = false;
        return button(n, P, false);
      }
      return n;
    });
    t.push(r.took);
    // (3) slow ahead, Heading autopilot, six taps to starboard.
    s = reduce(r.state, { type: 'engine', command: { leverPct: 30 } });
    s = reduce(s, { type: 'autopilot', command: 'heading' });
    for (let i = 0; i < 6; i += 1) {
      s = reduce(s, { type: 'autopilot', command: { turnDeg: 10 } });
    }
    r = playTo(s, 3, 30);
    t.push(r.took);
    // (4) JIB ROLL off, the outhaul open, the main's "out" clutch open, the "in" line on the winch.
    s = real(r.state, { type: 'offWinch', winch: P });
    s = real(s, { type: 'clutch', key: 'b3', open: true });
    s = walkThere(real(s, { type: 'station', station: 'starboard' }));
    s = real(s, { type: 'clutch', key: 'a3', open: true });
    s = button(onWinch(s, 'a2', W), W, true);
    held = true;
    r = playTo(s, 4, 45, (n) => {
      if (held && n.controls.ctl_main_furl <= 1) {
        held = false;
        return button(n, W, false);
      }
      return n;
    });
    t.push(r.took);
    const limits = [5, 60, 30, 45];
    t.forEach((took, i) => expect(took).toBeLessThan(limits[i] ?? 0));
    expect(r.state.exercise?.status).toBe('done');
    expect(mistakes(r.state)).toEqual([]);
  });

  it('Alone blocks Pause; With crew and Easy ropes do not', () => {
    const alone = reduce(opens('set-sails', { pauseOnMistake: true }), {
      type: 'exercise',
      command: 'start',
    });
    expect(exercisePauseBlocked(alone)).toBe(true);
    expect(reduce(alone, { type: 'setPaused', paused: true })).toBe(alone);
    // While the app plays it is only watched: Pause works (M173).
    const watched = reduce(alone, { type: 'exercise', command: { demo: 'watch' } });
    expect(reduce(watched, { type: 'setPaused', paused: true }).paused).toBe(true);
    // A mistake: the coach pauses, the block lifts, Continue brings it back.
    const written = alone.alerts.written + 1;
    const flagged = stepExercise(alone, {
      ...alone,
      rig: { ...alone.rig, timeS: alone.rig.timeS + 2 },
      alerts: {
        entries: [{ n: written, kind: 'winchCutOut', atS: 2, severity: 'warning' }],
        written,
      },
    });
    expect(flagged.exercise?.status).toBe('mistake');
    expect(exercisePauseBlocked(flagged)).toBe(false);
    const resumed = reduce(flagged, { type: 'exercise', command: 'continue' });
    expect(exercisePauseBlocked(resumed)).toBe(true);

    const crew = reduce(opens('set-sails', { crew: 'crew' }), {
      type: 'exercise',
      command: 'start',
    });
    expect(exercisePauseBlocked(crew)).toBe(false);
    expect(reduce(crew, { type: 'setPaused', paused: true }).paused).toBe(true);

    const easy = reduce(parseUrlState(exerciseStartLink('set-sails', initialState(), 'easy')), {
      type: 'exercise',
      command: 'start',
    });
    expect(exercisePauseBlocked(easy)).toBe(false);
    expect(reduce(easy, { type: 'setPaused', paused: true }).paused).toBe(true);
  });

  it('the crew choice means nothing for an exercise without one', () => {
    const setup = parseUrlState(exerciseStartLink('points-of-sail', initialState(), 'realistic'));
    const next = reduce(setup, { type: 'exercise', command: { options: { crew: 'crew' } } });
    expect(next.exercise?.options.crew).toBe('alone');
    expect(parseUrlState('?m=exercise&ex=points-of-sail&exc=1').exercise?.options.crew).toBe(
      'alone',
    );
  });
});

describe("a step's speed-up (M96, PHASE10_SPEC 26.3)", () => {
  const start = (): AppState =>
    reduce(parseUrlState(exerciseStartLink('maestral', initialState(), 'easy')), {
      type: 'exercise',
      command: 'start',
    });
  const stepTo = (state: AppState, step: number): AppState => {
    let s = state;
    for (let i = 0; i < 40000 && (s.exercise?.step ?? 0) < step; i += 1) {
      s = reduce(s, { type: 'step', dt: 0.05 });
    }
    return s;
  };

  it('Start sets ×16, passing the wait step sets ×1, entering the peak step sets ×16', () => {
    const s0 = start();
    expect(stepSpeedUp(s0)).toBe(16);
    expect(s0.settings.timeScale).toBe(16);
    const s1 = stepTo(s0, 1);
    expect(s1.exercise?.step).toBe(1);
    expect(s1.settings.timeScale).toBe(1);
    expect(stepSpeedUp(s1)).toBeNull();
    // Rolling the sails in (set directly) passes the next two steps.
    let s = reduce(s1, {
      type: 'setControls',
      values: { ctl_jib_sheet: 100, ctl_jib_furl: 40 },
    });
    s = stepTo(s, 2);
    s = reduce(s, {
      type: 'setControls',
      values: { ctl_jib_sheet: 75, ctl_main_furl: 60 },
    });
    s = stepTo(s, 3);
    expect(s.exercise?.step).toBe(3);
    expect(s.settings.timeScale).toBe(16);
  });

  it('a mistake sets ×1 and Carry on sets ×16 again; done sets ×1; Stop sets ×1', () => {
    const s0 = start();
    const hit = reduce(s0, { type: 'step', dt: 0.05 });
    expect(hit.settings.timeScale).toBe(16);
    // A mistake card (status mistake) has no speed-up.
    const flagged: AppState = {
      ...hit,
      exercise: hit.exercise ? { ...hit.exercise, status: 'mistake' } : null,
    };
    const slow = applyStepSpeed(hit, flagged);
    expect(slow.settings.timeScale).toBe(1);
    const carried = reduce(
      { ...slow, exercise: slow.exercise },
      {
        type: 'exercise',
        command: 'continue',
      },
    );
    expect(carried.settings.timeScale).toBe(16);
    const done: AppState = {
      ...carried,
      exercise: carried.exercise ? { ...carried.exercise, status: 'done' } : null,
    };
    expect(applyStepSpeed(carried, done).settings.timeScale).toBe(1);
    expect(reduce(carried, { type: 'exercise', command: 'stop' }).settings.timeScale).toBe(1);
  });

  it('a speed the learner chooses is kept until the step changes', () => {
    const s0 = start();
    const chosen = reduce(s0, { type: 'setTimeScale', scale: 4 });
    expect(chosen.settings.timeScale).toBe(4);
    expect(reduce(chosen, { type: 'step', dt: 0.05 }).settings.timeScale).toBe(4);
  });

  it('leaving Exercises mode during the wait step sets ×1; a load is not touched', () => {
    const s0 = start();
    const real = reduce(s0, { type: 'setAppMode', mode: 'easy' });
    expect(real.settings.timeScale).toBe(1);
    // A `load` (a link opening) is not touched by the coach: it opens in setup at ×1 as before.
    expect(parseUrlState('?m=exercise&ex=maestral').settings.timeScale).toBe(1);
  });

  it('with the Time bar switch off a speed-up does not apply', () => {
    const setup = parseUrlState(exerciseStartLink('maestral', initialState(), 'easy'));
    const off = { ...setup, settings: { ...setup.settings, timeBar: false } };
    expect(reduce(off, { type: 'exercise', command: 'start' }).settings.timeScale).toBe(1);
  });
});

describe('the end of a scripted run (M97, PHASE10_SPEC 27.3)', () => {
  const buraSetup = (): AppState => parseUrlState('?m=exercise&ex=bura');

  it('leaving Exercises mode makes the wind Steady, in whole numbers (3 kn from 45 at 08:00)', () => {
    const running = reduce(buraSetup(), { type: 'exercise', command: 'start' });
    expect(running.windMode.mode).toBe('scripted');
    const left = reduce(running, { type: 'setAppMode', mode: 'easy' });
    expect(left.exercise).toBeNull();
    expect(left.windMode.mode).toBe('steady');
    expect(left.controls.ctl_wind_speed).toBe(3);
    expect(left.controls.ctl_wind_dir).toBe(45);
    expect(left.wind.twsKn).toBeCloseTo(3, 6);
  });

  it('Stop ends the run and the wind too; setup with a link keeps it scripted', () => {
    const stopped = reduce(buraSetup(), { type: 'exercise', command: 'stop' });
    expect(stopped.exercise).toBeNull();
    expect(stopped.windMode.mode).toBe('steady');
  });

  it('the learner cannot choose the scripted wind, and cannot leave it during the run', () => {
    const running = reduce(buraSetup(), { type: 'exercise', command: 'start' });
    expect(reduce(running, { type: 'setWindMode', mode: 'steady' })).toBe(running);
    const plain = initialState();
    expect(reduce(plain, { type: 'setWindMode', mode: 'scripted' })).toBe(plain);
  });

  it('the wind follows the timetable while she runs', () => {
    // No pause on a mistake: doing nothing is overpowered from about 341 s and would stop time.
    let s = reduce(buraSetup(), {
      type: 'exercise',
      command: { options: { pauseOnMistake: false } },
    });
    s = reduce(s, { type: 'exercise', command: 'start' });
    for (let i = 0; i < Math.round(230 / 0.05); i += 1) s = reduce(s, { type: 'step', dt: 0.05 });
    expect(s.controls.ctl_wind_speed).toBeCloseTo(3, 6);
    for (let i = 0; i < Math.round(170 / 0.05); i += 1) s = reduce(s, { type: 'step', dt: 0.05 });
    // 08:06:40 (the clock is 400 s on): the held values, 18 kn.
    expect(s.controls.ctl_wind_speed).toBeCloseTo(18, 6);
  });
});

describe('M98 an anchor alarm in the night', () => {
  /** The night-anchor good run up to the frame the night starts (its last step): every waypoint is held. */
  function atTheNight(): AppState {
    let s = parseUrlState(exerciseStartLink('night-anchor', initialState(), 'easy'));
    s = reduce(s, { type: 'exercise', command: 'start' });
    const pilot = nightPilot();
    for (let t = 0; t < 650 && s.exercise?.status !== 'done' && s.exercise?.step !== 6; t += 0.05) {
      s = pilot(s, t);
      s = reduce(s, { type: 'step', dt: 0.05 });
    }
    expect(s.exercise?.step).toBe(6);
    return s;
  }

  /** The state one 0.05 s later with an anchor alarm written into the alert history. */
  function withAlarm(state: AppState): AppState {
    const written = state.alerts.written + 1;
    return {
      ...state,
      rig: { ...state.rig, timeS: state.rig.timeS + 0.05 },
      clock: { ...state.clock, utcMs: state.clock.utcMs + 50 },
      alerts: {
        entries: [
          ...state.alerts.entries,
          {
            n: written,
            kind: 'anchorAlarm',
            atS: state.rig.timeS + 0.05,
            severity: ALERT_INFO.anchorAlarm.severity,
          },
        ],
        written,
      },
    };
  }

  const lastMistake = (s: AppState) => s.exercise?.log.filter((e) => e.kind === 'mistake').at(-1);

  it('an anchor alarm in the night ends the run; before the night it pauses', () => {
    const end = atTheNight();
    const night = reduce(end, { type: 'exercise', command: 'continue' });
    const base = night.exercise?.status === 'running' ? night : end;
    const failed = stepExercise(base, withAlarm(base));
    expect(failed.exercise?.status).toBe('failed');
    expect(lastMistake(failed)).toMatchObject({ mistakeId: 'dragged-at-night' });

    // Back to a waypoint starts a settle second (alerts in it are ignored): run past it first.
    const before = run(restoreWaypoint(end, 2), 1.1);
    expect(before.exercise?.status).toBe('running');
    const paused = stepExercise(before, withAlarm(before));
    expect(paused.exercise?.status).toBe('mistake');
    expect(lastMistake(paused)).toMatchObject({ mistakeId: 'dragging' });
  });
});
