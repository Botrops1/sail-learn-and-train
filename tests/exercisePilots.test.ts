import { afterEach, describe, expect, it, vi } from 'vitest';
import { barRowOf, barRowsFor, rowMatches } from '../src/app/exerciseBar';
import {
  parseProgress,
  PROGRESS_KEY,
  readProgress,
  recordDone,
  recordWatched,
} from '../src/app/exerciseProgress';
import { pilotActions, pilotFor, type Pilot } from '../src/app/exercisePilots';
import { initialState, reduce, type Action, type AppState } from '../src/app/store';
import { exerciseStartLink, parseUrlState, serializeUrlState } from '../src/app/urlState';
import { exerciseDef, type ExerciseLevel } from '../src/model/exercises';
import { gennakerTrimState } from '../src/model/gennaker';
import { sailTrim } from '../src/model/trim';
import { goodRun, runFrom } from './harbourPilot';

/** PHASE10_PHONE_SPEC 8.6, 8.7: step limits (s), `ceil(1.2 × prototype + 3)`. */
const SAILING_LIMITS: Record<string, number[]> = {
  'points-of-sail': [10, 21, 20, 22, 25],
  tacking: [72, 22, 61, 32],
  irons: [5, 67, 36],
  gybing: [8, 22, 9, 23],
  gusts: [173, 13],
  'reduce-sail': [8, 7, 15],
  'set-sails': [13, 7, 49, 11, 9],
  'furl-sails': [6, 7, 20, 7],
  maestral: [101, 8, 7, 220],
  // M97 (PHASE10_SPEC 27.5): the prototype's app seconds are 3.6, 2.7 and 392.3 (the last at ×4).
  bura: [8, 7, 121],
  // M103 (PHASE_FEEDBACK_SPEC 10.6): measured in frame seconds (a step's speed-up applies in `reduce`):
  // weather-helm 31.2, 6.35 (the same from each step); wind-shift 22.5, 20.6, 25.05, 15.7.
  'weather-helm': [41, 11],
  'wind-shift': [30, 28, 34, 22],
  // M108 (PHASE_RIGGING_SPEC 10.4): measured in app seconds: rig 0.05, 0.05, 0.05, 1.2, 0.05, 0.05, 5.05;
  // gybe 11.6, 3.35, 12.35, 5.05, 19; douse 23.7, 0.05, 0.05, 0.2, 2.3.
  'gennaker-rig': [4, 4, 4, 5, 4, 4, 10],
  'gennaker-gybe': [17, 8, 18, 10, 26],
  'gennaker-douse': [32, 4, 4, 4, 6],
};

/** Show me from each step: harbour limits per level (8.7); stern-to-anchor measured in the M81 PR (57.1, 14.6, 146.5, 1.0, 17.6 s). */
const HARBOUR_SHOW_ME: Record<string, Partial<Record<ExerciseLevel, number[]>>> = {
  'leave-berth': {
    easy: [5, 5, 45, 34],
    normal: [5, 5, 45, 35],
    hard: [5, 5, 35, 35],
  },
  'enter-berth': {
    easy: [5, 103, 103, 5, 27, 35],
    normal: [5, 90, 107, 5, 28, 28],
    hard: [5, 93, 121, 5, 27, 14],
  },
  'turn-own-length': { easy: [29, 44] },
  'mooring-buoy': { easy: [142, 5, 15, 5, 50] },
  'anchor-shore': { easy: [96, 33, 88, 53, 75, 99] },
  // M98 (PHASE10_SPEC 28.5): anchor-shore's six, then the night: 44,700 app seconds at ×240, about 186 frame seconds.
  'night-anchor': { easy: [96, 33, 88, 53, 75, 99, 227] },
  'stern-to-anchor': { easy: [72, 21, 179, 5, 25] },
};

const startState = (id: string, level: ExerciseLevel = 'easy'): AppState =>
  parseUrlState(exerciseStartLink(id, initialState(), 'easy', { level }));
const started = (id: string, level: ExerciseLevel = 'easy'): AppState =>
  reduce(startState(id, level), { type: 'exercise', command: 'start' });
const dt = (s: AppState): AppState => reduce(s, { type: 'step', dt: 0.05 });

/** The good run frame by frame; `at[k]` is the state when step k began (the pilot's own calls). */
function goodRunStates(id: string, level: ExerciseLevel): { at: AppState[]; end: AppState } {
  const pilot = pilotFor(id, level, 'easy');
  if (pilot === null) throw new Error(`no pilot for ${id}`);
  let s = started(id, level);
  const at: AppState[] = [s];
  let t = 0;
  while (s.exercise?.status === 'running' && t < 900) {
    // M161: First sail stops between its steps until the learner goes on.
    if (s.exercise.stepPause && s.paused) s = reduce(s, { type: 'setPaused', paused: false });
    s = dt(pilot(s, t));
    t += 0.05;
    if (s.exercise !== null && s.exercise.step > at.length - 1 && s.exercise.status === 'running') {
      at.push(s);
    }
  }
  return { at, end: s };
}

describe('M81 good runs of the sailing exercises (Easy ropes)', () => {
  for (const [id, limits] of Object.entries(SAILING_LIMITS)) {
    it(`${id}: done, no mistake, each step within its limit`, () => {
      const pilot = pilotFor(id, 'easy', 'easy');
      expect(pilot).not.toBeNull();
      const total = limits.reduce((a, b) => a + b, 0) + 5;
      const result = goodRun(id, 'easy', pilot as Pilot, total);
      expect(result.status).toBe('done');
      expect(result.mistakes).toEqual([]);
      limits.forEach((limit, i) => {
        expect(result.durations[i] ?? Infinity, `step ${i + 1}`).toBeLessThanOrEqual(limit);
      });
    });
  }
});

describe('M97 the bura run keeps her upright (PHASE10_SPEC 27.5)', () => {
  it('the good run heels at most 10°', () => {
    const pilot = pilotFor('bura', 'easy', 'easy') as Pilot;
    let s = started('bura');
    let t = 0;
    let largest = 0;
    while (s.exercise?.status === 'running' && t < 600) {
      s = dt(pilot(s, t));
      t += 0.05;
      largest = Math.max(largest, Math.abs(s.boat.heelDeg));
    }
    expect(s.exercise?.status).toBe('done');
    expect(largest).toBeLessThanOrEqual(10);
    expect(pilotFor('bura', 'easy', 'realistic')).toBeNull();
  });
});

describe('M81 Show me from every step', () => {
  for (const [id, byLevel] of Object.entries(HARBOUR_SHOW_ME)) {
    for (const [level, limits] of Object.entries(byLevel) as [ExerciseLevel, number[]][]) {
      // The night (M98) replays seven Show me runs, the last 186 frame seconds at ×240.
      it(`${id} (${level})`, { timeout: id === 'night-anchor' ? 150_000 : undefined }, () => {
        const { at } = goodRunStates(id, level);
        expect(at.length).toBe(exerciseDef(id)?.steps.length);
        at.forEach((base, k) => {
          const shown = reduce(base, { type: 'exercise', command: { demo: 'showMe' } });
          expect(shown.exercise?.demo).toBe('showMe');
          expect(shown.exercise?.demoStep).toBe(k);
          const fresh = pilotFor(id, level, 'easy') as Pilot;
          const result = runFrom(
            shown,
            fresh,
            (s) => (s.exercise?.step ?? 0) > k || s.exercise?.status === 'done',
            600,
          );
          const run = result.state.exercise;
          expect(
            run?.status === 'done' || run?.stepPause,
            `${id} ${level} step ${k + 1} ends`,
          ).toBe(true);
          expect(result.mistakes, `${id} ${level} step ${k + 1} mistakes`).toBe(0);
          const limit = limits[k];
          if (limit !== undefined) {
            expect(result.timeS, `${id} ${level} step ${k + 1}`).toBeLessThanOrEqual(limit);
          }
        });
      });
    }
  }
  for (const [id, limits] of Object.entries(SAILING_LIMITS)) {
    it(`${id}`, () => {
      const { at } = goodRunStates(id, 'easy');
      expect(at.length).toBe(limits.length);
      at.forEach((base, k) => {
        const shown = reduce(base, { type: 'exercise', command: { demo: 'showMe' } });
        const result = runFrom(
          shown,
          pilotFor(id, 'easy', 'easy') as Pilot,
          (s) => (s.exercise?.step ?? 0) > k || s.exercise?.status === 'done',
          600,
        );
        const run = result.state.exercise;
        expect(run?.status === 'done' || run?.stepPause, `step ${k + 1} ends`).toBe(true);
        expect(result.mistakes, `step ${k + 1} mistakes`).toBe(0);
        expect(result.timeS, `step ${k + 1}`).toBeLessThanOrEqual(limits[k] ?? 0);
      });
    });
  }
});

describe('M81 the demo commands', () => {
  it('watch goes on from the start of the step in a run (M169), showMe is refused outside running', () => {
    const setup = startState('points-of-sail');
    const running = reduce(setup, { type: 'exercise', command: 'start' });
    let sailed = reduce(running, { type: 'setControls', values: { ctl_mainsheet: 40 } });
    for (let i = 0; i < 40; i += 1) sailed = dt(sailed);
    const taken = reduce(sailed, { type: 'exercise', command: { demo: 'watch' } });
    expect(taken.boat).toEqual(sailed.exercise?.waypoints[0]?.state.boat);
    expect(taken.exercise).toMatchObject({ demo: 'watch', demoStep: -1, status: 'running' });
    expect(reduce(setup, { type: 'exercise', command: { demo: 'showMe' } })).toBe(setup);
    const watching = reduce(setup, { type: 'exercise', command: { demo: 'watch' } });
    expect(watching.exercise?.demo).toBe('watch');
  });

  it('showMe puts the boat back at the step waypoint and sets demoStep', () => {
    let s = started('points-of-sail');
    s = reduce(s, { type: 'setControls', values: { ctl_mainsheet: 40 } });
    for (let i = 0; i < 40; i += 1) s = dt(s);
    const moved = s.boat.eastM !== s.exercise?.waypoints[0]?.state.boat.eastM;
    expect(moved).toBe(true);
    const shown = reduce(s, { type: 'exercise', command: { demo: 'showMe' } });
    expect(shown.boat).toEqual(s.exercise?.waypoints[0]?.state.boat);
    expect(shown.exercise).toMatchObject({ demo: 'showMe', demoStep: 0, status: 'running' });
  });

  it('a step the app played stops time even without "pause after each step"', () => {
    let s = reduce(startState('points-of-sail'), { type: 'exercise', command: { demo: 'watch' } });
    s = reduce(s, { type: 'exercise', command: 'start' });
    const pilot = pilotFor('points-of-sail', 'easy', 'easy') as Pilot;
    for (let i = 0; i < 800 && s.exercise?.step === 0; i += 1) {
      s = dt(reduce(s, { type: 'demo', actions: pilotActions(pilot, s) }));
    }
    expect(s.exercise?.options.pauseOnStep).toBe(false);
    expect(s.exercise).toMatchObject({ step: 1, stepPause: true });
    expect(s.paused).toBe(true);
  });

  it('{ demo: null } clears both fields; a run with a demo has no new link key', () => {
    const watching = reduce(startState('points-of-sail'), {
      type: 'exercise',
      command: { demo: 'watch' },
    });
    const plain = startState('points-of-sail');
    expect(serializeUrlState(watching)).toBe(serializeUrlState(plain));
    const cleared = reduce(watching, { type: 'exercise', command: { demo: null } });
    expect(cleared.exercise).toMatchObject({ demo: null, demoStep: -1 });
  });

  it('back ends a demo, in watch and in showMe', () => {
    let s = started('points-of-sail');
    s = reduce(s, { type: 'exercise', command: { demo: 'showMe' } });
    expect(s.exercise?.demo).toBe('showMe');
    s = reduce(s, { type: 'exercise', command: { back: 0 } });
    expect(s.exercise).toMatchObject({ demo: null, demoStep: -1 });
    let w = reduce(startState('points-of-sail'), { type: 'exercise', command: { demo: 'watch' } });
    w = reduce(w, { type: 'exercise', command: 'start' });
    w = reduce(w, { type: 'exercise', command: { back: 0 } });
    expect(w.exercise?.demo).toBeNull();
  });
});

describe('M81 the demo action', () => {
  it('equals applying the action but writes no log entry; a learner action still logs', () => {
    const s = started('points-of-sail');
    const action: Action = { type: 'setControls', values: { ctl_mainsheet: 33 } };
    const demo = reduce(s, { type: 'demo', actions: [action] });
    const own = reduce(s, action);
    expect(demo.controls.ctl_mainsheet).toBe(33);
    expect(demo.exercise?.log.filter((e) => e.kind === 'action')).toEqual([]);
    expect(own.exercise?.log.filter((e) => e.kind === 'action')).toHaveLength(1);
    expect({ ...own, exercise: { ...own.exercise, log: demo.exercise?.log } }).toEqual(demo);
  });
});

describe('M81 the bar covers what the pilots do (the phone promise)', () => {
  const all: Array<[string, ExerciseLevel]> = [
    ...Object.keys(SAILING_LIMITS).map((id): [string, ExerciseLevel] => [id, 'easy']),
    ['leave-berth', 'hard'],
    ['enter-berth', 'hard'],
    ['turn-own-length', 'easy'],
    ['mooring-buoy', 'easy'],
    ['anchor-shore', 'easy'],
    ['night-anchor', 'easy'],
    ['stern-to-anchor', 'easy'],
  ];
  for (const [id, level] of all) {
    it(`${id}: every pilot action is a row of this step's bar or the next`, () => {
      const def = exerciseDef(id);
      if (!def) throw new Error(id);
      const pilot = pilotFor(id, level, 'easy') as Pilot;
      let s = reduce(startState(id, level), { type: 'exercise', command: { demo: 'watch' } });
      s = reduce(s, { type: 'exercise', command: 'start' });
      let frames = 0;
      while (s.exercise?.status === 'running' && frames < 12000) {
        const step = s.exercise.step;
        const actions = pilotActions(pilot, s);
        const allowed = new Set([
          ...barRowsFor(def, step, 'easy'),
          ...(step + 1 < def.steps.length ? barRowsFor(def, step + 1, 'easy') : []),
        ]);
        for (const action of actions) {
          for (const row of barRowOf(action)) {
            expect(allowed.has(row), `${id} step ${step + 1}: ${row}`).toBe(true);
          }
        }
        if (actions.length > 0) s = reduce(s, { type: 'demo', actions });
        s = dt(s);
        // Watch stops after each step: go on, as the Next step button does.
        if (s.paused && s.exercise?.status === 'running')
          s = reduce(s, { type: 'setPaused', paused: false });
        frames += 1;
      }
      expect(s.exercise?.status).toBe('done');
      expect(s.exercise?.log.filter((e) => e.kind === 'mistake')).toEqual([]);
    });
  }
});

describe('M81 the Watched mark', () => {
  const store: Record<string, string> = {};
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => {
      store[k] = v;
    },
  });
  afterEach(() => {
    store[PROGRESS_KEY] = '';
  });

  it('recordWatched sets the mark; recordDone keeps it', () => {
    recordWatched('gybing');
    expect(readProgress().watched['gybing']?.at).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    recordDone('gybing', 70);
    const after = readProgress();
    expect(after.done['gybing']?.bestS).toBe(70);
    expect(after.watched['gybing']).toBeDefined();
  });

  it('an old value without watched reads as {}; one with only watched keeps it', () => {
    expect(parseProgress('{"v":1,"done":{"a":{"bestS":5,"at":"d"}}}').watched).toEqual({});
    const only = parseProgress('{"v":1,"watched":{"a":{"at":"d"}}}');
    expect(only.watched).toEqual({ a: { at: 'd' } });
    expect(only.done).toEqual({});
  });
});

describe('M81 pilotFor', () => {
  it('has no pilot for the sailing exercises in Realistic ropes, but has one for the harbour', () => {
    expect(pilotFor('points-of-sail', 'easy', 'realistic')).toBeNull();
    expect(pilotFor('leave-berth', 'hard', 'realistic')).not.toBeNull();
    expect(pilotFor('nope', 'easy', 'easy')).toBeNull();
  });
});

/**
 * PHASE10_PHONE_SPEC 9.6: Realistic ropes, Alone; step limits (s), `ceil(1.2 × measured + 3)`.
 * M112 (the pilots wait for the walks at 2 m/s) measured, in seconds: set-sails 7.8, 21.5, 33.4,
 * 33.65, 6.05; furl-sails 2.15, 33.4, 13.95, 22.75.
 */
const REALISTIC_LIMITS: Record<string, number[]> = {
  'set-sails': [13, 29, 44, 44, 11],
  'furl-sails': [6, 44, 20, 31],
};

const realisticStart = (id: string, start = true): AppState => {
  const link = exerciseStartLink(id, initialState(), 'realistic', { level: 'easy' });
  let s = reduce(parseUrlState(link), {
    type: 'exercise',
    command: { options: { crew: 'alone' } },
  });
  if (start) s = reduce(s, { type: 'exercise', command: 'start' });
  return s;
};

function realisticRunStates(id: string): { at: AppState[]; end: AppState } {
  const pilot = pilotFor(id, 'easy', 'realistic') as Pilot;
  let s = realisticStart(id);
  const at: AppState[] = [s];
  let t = 0;
  while (s.exercise?.status === 'running' && t < 400) {
    s = dt(pilot(s, t));
    t += 0.05;
    if (s.exercise !== null && s.exercise.step > at.length - 1 && s.exercise.status === 'running') {
      at.push(s);
    }
  }
  return { at, end: s };
}

describe('M82 Realistic pilots (Setting and Furling the sails, Alone)', () => {
  it('pilotFor has them for these two and for no other sailing exercise', () => {
    expect(pilotFor('set-sails', 'easy', 'realistic')).not.toBeNull();
    expect(pilotFor('furl-sails', 'easy', 'realistic')).not.toBeNull();
    expect(pilotFor('gybing', 'easy', 'realistic')).toBeNull();
  });

  for (const [id, limits] of Object.entries(REALISTIC_LIMITS)) {
    it(`${id}: a good run is done, no mistake, each step within its limit`, () => {
      const pilot = pilotFor(id, 'easy', 'realistic') as Pilot;
      const total = limits.reduce((a, b) => a + b, 0) + 5;
      const result = goodRun(id, 'easy', pilot, total, 'realistic', { crew: 'alone' });
      expect(result.status).toBe('done');
      expect(result.mistakes).toEqual([]);
      limits.forEach((limit, i) => {
        expect(result.durations[i] ?? Infinity, `step ${i + 1}`).toBeLessThanOrEqual(limit);
      });
    });

    it(`${id}: Show me from every step ends within the limit with no mistake`, () => {
      const { at } = realisticRunStates(id);
      expect(at.length).toBe(limits.length);
      at.forEach((base, k) => {
        const shown = reduce(base, { type: 'exercise', command: { demo: 'showMe' } });
        const result = runFrom(
          shown,
          pilotFor(id, 'easy', 'realistic') as Pilot,
          (s) => (s.exercise?.step ?? 0) > k || s.exercise?.status === 'done',
          600,
        );
        const run = result.state.exercise;
        expect(run?.status === 'done' || run?.stepPause, `step ${k + 1} ends`).toBe(true);
        expect(result.mistakes, `step ${k + 1} mistakes`).toBe(0);
        expect(result.timeS, `step ${k + 1}`).toBeLessThanOrEqual(limits[k] ?? 0);
      });
    });

    it(`${id}: Show me works from wherever the learner stood`, () => {
      const { at } = realisticRunStates(id);
      at.forEach((base, k) => {
        for (const station of ['port', 'starboard', 'helm'] as const) {
          const moved = reduce(base, {
            type: 'realistic',
            action: { type: 'station', station },
          });
          const shown = reduce(moved, { type: 'exercise', command: { demo: 'showMe' } });
          const result = runFrom(
            shown,
            pilotFor(id, 'easy', 'realistic') as Pilot,
            (s) => (s.exercise?.step ?? 0) > k || s.exercise?.status === 'done',
            600,
          );
          const run = result.state.exercise;
          expect(run?.status === 'done' || run?.stepPause, `${station} step ${k + 1}`).toBe(true);
        }
      });
    });

    it(`${id}: every pilot action is a row of this step's Realistic bar or the next`, () => {
      const def = exerciseDef(id);
      if (!def) throw new Error(id);
      const pilot = pilotFor(id, 'easy', 'realistic') as Pilot;
      let s = reduce(realisticStart(id, false), { type: 'exercise', command: { demo: 'watch' } });
      s = reduce(s, { type: 'exercise', command: 'start' });
      let frames = 0;
      while (s.exercise?.status === 'running' && frames < 12000) {
        const step = s.exercise.step;
        const actions = pilotActions(pilot, s);
        const allowed = [
          ...barRowsFor(def, step, 'realistic'),
          ...(step + 1 < def.steps.length ? barRowsFor(def, step + 1, 'realistic') : []),
          'stations',
        ];
        // The learner works a station's rows only while standing there (the Helm tab holds the
        // autopilot and the engine); the station gesture moves them.
        let stands = s.realistic.station;
        for (const action of actions) {
          if (action.type === 'realistic' && action.action.type === 'station')
            stands = action.action.station;
          for (const row of barRowOf(action)) {
            expect(
              allowed.some((shown) => rowMatches(shown, row)),
              `${id} step ${step + 1}: ${row}`,
            ).toBe(true);
            const station =
              row.startsWith('clutch:') || row.startsWith('winch:')
                ? row.split(':')[1]
                : /^(autopilot:|engine$)/.test(row)
                  ? 'helm'
                  : null;
            if (station)
              expect(stands, `${id} step ${step + 1}: ${row} at ${stands}`).toBe(station);
          }
        }
        if (actions.length > 0) s = reduce(s, { type: 'demo', actions });
        s = dt(s);
        if (s.paused && s.exercise?.status === 'running')
          s = reduce(s, { type: 'setPaused', paused: false });
        frames += 1;
      }
      expect(s.exercise?.status).toBe('done');
      expect(s.exercise?.log.filter((e) => e.kind === 'mistake')).toEqual([]);
    });
  }
});

describe('M108 the gennaker exercises teach PT-69 and PT-70', () => {
  it('PT-69 the gybe exercise: the gennaker ends on the new side, drawing, after the boat gybed', () => {
    const { at, end } = goodRunStates('gennaker-gybe', 'easy');
    expect(at[0]?.gennaker).toMatchObject({ stage: 4, side: -1 });
    expect(end.exercise?.status).toBe('done');
    // Wind over port now, so the gennaker is on the starboard side (the clew's z is positive).
    expect(end.gennaker.side).toBe(1);
    expect(end.rig.wind.awaDeg).toBeLessThan(0);
    expect(end.rig.gennaker.thetaDeg).toBeGreaterThan(0);
  });

  it('PT-70 the douse exercise: the sock comes down behind the main, the sail is put away', () => {
    const pilot = pilotFor('gennaker-douse', 'easy', 'easy') as Pilot;
    let s = started('gennaker-douse');
    let t = 0;
    let atSockDown: AppState | null = null;
    while (s.exercise?.status === 'running' && t < 300) {
      const before = s;
      s = dt(pilot(s, t));
      t += 0.05;
      if (
        atSockDown === null &&
        before.controls.ctl_gennaker_sock > 0 &&
        s.controls.ctl_gennaker_sock === 0
      ) {
        atSockDown = before;
      }
    }
    expect(s.exercise?.status).toBe('done');
    // When the sock came down the sail was hidden behind the main (no wind in it).
    expect(atSockDown?.rig.gennaker.blanket ?? 1).toBeLessThan(0.5);
    expect(s.gennaker.stage).toBe(0);
    expect(s.controls.ctl_gennaker_sock).toBe(0);
  });

  it('the main reads good where the exercises start and where the gybe ends (no "Stalled" next to a step that says ease it)', () => {
    const main = (s: AppState) => sailTrim('main', s.rig, s.motion?.awaDeg ?? 0).state;
    const settled = (s: AppState): AppState => {
      for (let i = 0; i < 100; i += 1) s = dt(s);
      return s;
    };
    expect(main(settled(startState('gennaker-rig')))).toBe('good');
    expect(main(settled(startState('gennaker-gybe')))).toBe('good');
    expect(main(goodRunStates('gennaker-gybe', 'easy').end)).toBe('good');
    expect(main(goodRunStates('gennaker-rig', 'easy').end)).toBe('good');
  });

  it("the rig exercise's trim step does not pass by itself: the sheet starts hauled in, so the learner must touch it (M108 review)", () => {
    const { at } = goodRunStates('gennaker-rig', 'easy');
    let s = at[6] as AppState;
    expect(s.exercise?.step).toBe(6);
    for (let i = 0; i < 400; i += 1) s = dt(s);
    expect(gennakerTrimState(s.gennaker, s.rig.gennaker)).not.toBe('good');
    expect(s.exercise?.step).toBe(6);
    expect(s.exercise?.status).toBe('running');
  });

  it('the rig exercise rigs in the order of PT-69: tack line, sheets, halyard, hoist', () => {
    const { at } = goodRunStates('gennaker-rig', 'easy');
    expect(at.map((state) => state.gennaker.stage)).toEqual([0, 1, 2, 3, 3, 4, 4]);
  });
});
