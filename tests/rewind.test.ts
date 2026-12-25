import { describe, expect, it } from 'vitest';
import { pilotFor, type Pilot } from '../src/app/exercisePilots';
import { createRewind, REWIND, rewindAllowed } from '../src/app/rewind';
import { createRunRecorder } from '../src/app/runRecorder';
import { createStore, initialState, type Action, type AppState } from '../src/app/store';
import { exerciseStartLink, parseUrlState } from '../src/app/urlState';
import { keyAction } from '../src/ui/keyboard';

// M145 (PHASE_PRACTISE_SPEC section 8): going back in time.
const DT = 0.05;

/** The app's loop without a screen. */
function sailing(start: AppState) {
  const store = createStore(start);
  const rewind = createRewind(store);
  const frame = () => {
    store.dispatch({ type: 'step', dt: DT });
    rewind.frame();
  };
  rewind.frame();
  return {
    store,
    rewind,
    get: () => store.getState(),
    act: (action: Action) => store.dispatch(action),
    run: (seconds: number, each: () => void = () => {}) => {
      for (let i = 0; i < Math.round(seconds / DT); i += 1) {
        each();
        frame();
      }
    },
  };
}
const at = (query: string) => parseUrlState(`?sea=flat&hdg=0&${query}`);
/** What she does and how she is rigged, without what the looking changes. */
const boatOf = ({ boat, rig, controls, wind, clock, track }: AppState) => ({
  boat,
  rig,
  controls,
  wind,
  clock,
  track,
});
/** Turning slowly past dead before the wind, the mainsail out: it comes over by itself. */
const TO_A_GYBE = 'wd=-170&ws=14&ms=90&js=60&ap=off&rd=8';

describe('M145: going back in time', () => {
  it('shows her exactly as she was, and sailing on from there does the same again', () => {
    const app = sailing(at('wd=60&ws=14&ms=22&js=30&ap=off&rd=2&wm=gusty'));
    const seen: { atS: number; state: AppState }[] = [];
    app.run(30, () => seen.push({ atS: app.get().rig.timeS, state: app.get() }));
    const end = app.get();
    app.rewind.show(12);
    const shown = app.get();
    expect(app.rewind.browsing()).toBe(true);
    expect(shown.paused).toBe(true);
    expect(app.rewind.backS()).toBeGreaterThanOrEqual(12 - 1e-6);
    expect(app.rewind.backS()).toBeLessThan(12 + REWIND.everyS);
    const then = seen.find((one) => one.atS === shown.rig.timeS);
    expect(then && boatOf(then.state)).toEqual(boatOf(shown));
    const backS = app.rewind.backS();
    app.rewind.sailOn();
    expect(app.get().paused).toBe(false);
    app.run(backS);
    expect(app.rewind.browsing()).toBe(false);
    expect(app.get().boat.eastM).toBeCloseTo(end.boat.eastM, 6);
    expect(app.get().boat.headingDeg).toBeCloseTo(end.boat.headingDeg, 6);
  });

  it('"Back to now" changes nothing but what the learner looks at', () => {
    const app = sailing(at('wd=60&ws=14&ms=22&js=30'));
    app.run(20);
    const before = app.get();
    app.rewind.show(10);
    app.rewind.show(4);
    app.act({ type: 'setCameraPreset', preset: 'top' });
    app.rewind.cancel();
    expect(app.get()).toEqual({ ...before, camera: app.get().camera });
    expect(app.get().camera.preset).toBe('top');
    app.run(5);
    expect(app.rewind.lengthS()).toBeGreaterThan(20);
  });

  it('keeps two minutes, not more, and only while time runs', () => {
    const app = sailing(at('wd=60&ws=14&ms=22&js=30'));
    app.run(1);
    expect(app.rewind.lengthS()).toBe(0);
    app.act({ type: 'setTimeScale', scale: 4 });
    app.run(40);
    expect(app.rewind.lengthS()).toBeLessThanOrEqual(REWIND.keepS + 4 * DT + 1e-6);
    expect(app.rewind.lengthS()).toBeGreaterThan(REWIND.keepS - 1);
    const kept = app.rewind.lengthS();
    app.act({ type: 'setPaused', paused: true });
    app.run(10);
    expect(app.rewind.lengthS()).toBe(kept);
    // Asked for more than there is: the first moment.
    app.rewind.show(500);
    expect(app.rewind.backS()).toBe(kept);
  });

  it('a mistake offers the way back: 10 seconds before the gybe she has not gybed, and need not', () => {
    const app = sailing(at(TO_A_GYBE));
    for (let i = 0; i < 90 && app.rewind.mistake() === null; i += 1) app.run(1);
    const mistake = app.rewind.mistake();
    expect(mistake?.kind).toBe('gybe');
    const written = app.get().alerts.written;
    const gybes = () => app.get().alerts.entries.filter(({ kind }) => kind === 'gybe').length;
    expect(gybes()).toBe(1);
    app.rewind.show(app.get().rig.timeS - (mistake?.atS ?? 0) + REWIND.beforeMistakeS);
    expect((mistake?.atS ?? 0) - app.get().rig.timeS).toBeGreaterThanOrEqual(10 - 1e-6);
    expect(gybes()).toBe(0);
    expect(app.rewind.mistake()).toBeNull();
    // The learner turns the wheel the other way, still looking, and sails on.
    app.act({ type: 'setControls', values: { ctl_rudder: -8 } });
    app.rewind.sailOn();
    app.run(25);
    expect(gybes()).toBe(0);
    expect(app.rewind.mistake()).toBeNull();
    // A number of the list is never used twice: what comes new is seen as new.
    expect(app.get().alerts.written).toBeGreaterThanOrEqual(written);
  });

  it('the offer goes away by itself after 30 seconds', () => {
    const app = sailing(at(TO_A_GYBE));
    for (let i = 0; i < 90 && app.rewind.mistake() === null; i += 1) app.run(1);
    app.act({ type: 'setControls', values: { ctl_rudder: 0 } });
    app.run(REWIND.offerS - 5);
    expect(app.rewind.mistake()?.kind).toBe('gybe');
    app.run(6);
    expect(app.rewind.mistake()).toBeNull();
  });

  it('Pause let go while an earlier moment shows is sailing on from there', () => {
    const app = sailing(at('wd=60&ws=14&ms=22&js=30'));
    app.run(20);
    const end = app.get().rig.timeS;
    app.rewind.show(10);
    app.act({ type: 'setPaused', paused: false });
    app.run(2);
    expect(app.rewind.browsing()).toBe(false);
    expect(app.get().rig.timeS).toBeCloseTo(end - app.rewind.backS() - 8, 0);
    expect(app.rewind.lengthS()).toBeLessThan(13);
  });

  it('another place, a link or held still begins a new story; held still has no way back', () => {
    const app = sailing(at('wd=60&ws=14&ms=22&js=30'));
    app.run(10);
    app.act({ type: 'goToPlace', place: 'bay' });
    app.run(1);
    expect(app.rewind.lengthS()).toBe(0);
    app.run(10);
    expect(app.rewind.lengthS()).toBeGreaterThan(9);
    app.act({ type: 'load', state: at('wd=60&ws=14&ms=22&js=30') });
    app.run(1);
    expect(app.rewind.lengthS()).toBe(0);
    app.run(10);
    app.act({ type: 'setBoatMode', mode: 'held' });
    app.run(5);
    expect(rewindAllowed(app.get())).toBe(false);
    expect(app.rewind.lengthS()).toBe(0);
    app.rewind.show(3);
    expect(app.rewind.browsing()).toBe(false);
  });

  it('Reset begins a new story too, also when she lies still', () => {
    const app = sailing(at('wd=0&ws=5&ms=100&js=100&mf=0&jf=0'));
    app.run(12);
    expect(app.rewind.lengthS()).toBeGreaterThan(11);
    app.act({ type: 'reset' });
    app.run(1);
    expect(app.rewind.lengthS()).toBe(0);
    app.act({ type: 'setBoatMode', mode: 'sailing' });
    app.run(10);
    expect(app.rewind.lengthS()).toBeGreaterThan(8);
    app.act({ type: 'setRopesMode', mode: 'realistic' });
    app.run(1);
    expect(app.rewind.lengthS()).toBe(0);
  });

  it('what a hand held then is let go: thruster, windlass, winch, handle', () => {
    const app = sailing(
      at('mode=realistic&wd=60&ws=14&ms=30&mf=100&js=60&wsb=a5.3.t&co=a5&st=starboard'),
    );
    const held = (state: AppState): AppState => ({
      ...state,
      thrusters: { bow: 1, stern: -1 },
      anchor: { ...state.anchor, phase: 'hanging', chainOutM: 2, windlass: 'down' },
      realistic: {
        ...state.realistic,
        handle: { ...state.realistic.handle, crank: 1 },
        winches: Object.fromEntries(
          Object.entries(state.realistic.winches).map(([id, one]) => [
            id,
            { ...one, button: true },
          ]),
        ),
      },
    });
    const holding = ({ thrusters, anchor, realistic }: AppState) => [
      thrusters.bow,
      thrusters.stern,
      anchor.windlass,
      realistic.handle.crank,
      ...Object.values(realistic.winches).map(({ button }) => button),
    ];
    app.act({ type: 'load', state: held(app.get()) });
    app.run(1);
    app.act({ type: 'load', state: held(app.get()) });
    app.run(5, () => app.act({ type: 'load', state: held(app.get()) }));
    const nothing = [0, 0, 'off', 0, false, false];
    expect(holding(app.get())).not.toEqual(nothing);
    app.rewind.show(3);
    expect(holding(app.get())).toEqual(nothing);
    app.rewind.cancel();
    expect(holding(app.get())).toEqual(nothing);
    app.rewind.show(3);
    app.rewind.sailOn();
    expect(holding(app.get())).toEqual(nothing);
  });

  it('Learn opened while an earlier moment shows stays open', () => {
    const app = sailing(at('wd=60&ws=14&ms=22&js=30'));
    app.run(10);
    app.rewind.show(5);
    app.act({ type: 'setAppMode', mode: 'learn' });
    app.act({ type: 'openLearn', id: 'sail_main' });
    app.rewind.show(3);
    expect([app.get().appMode, app.get().learn]).toEqual(['learn', 'sail_main']);
    app.rewind.cancel();
    expect([app.get().appMode, app.get().learn]).toEqual(['learn', 'sail_main']);
  });

  it('what counts as a mistake', () => {
    const contact = (severity: string) => ({ obstacleId: 'quay', severity });
    const alerts: [object, string | null][] = [
      [{ kind: 'gybe', severity: 'danger', report: { accidental: true } }, 'gybe'],
      [{ kind: 'gybe', severity: 'info', report: { accidental: false } }, null],
      [{ kind: 'roundUp', severity: 'danger' }, 'roundUp'],
      [{ kind: 'capsized', severity: 'danger' }, 'capsized'],
      [{ kind: 'contact', severity: 'warning', contact: contact('bump') }, 'contact'],
      [{ kind: 'contact', severity: 'info', contact: contact('soft') }, null],
      [{ kind: 'tack', severity: 'info' }, null],
      [{ kind: 'sailWorn', severity: 'warning', sail: 'main' }, null],
    ];
    for (const [entry, kind] of alerts) {
      const app = sailing(at('wd=60&ws=14&ms=22&js=30'));
      app.run(3);
      const { alerts: log, rig } = app.get();
      const n = log.written + 1;
      const added = { ...entry, n, atS: rig.timeS } as (typeof log.entries)[number];
      app.act({
        type: 'load',
        state: { ...app.get(), alerts: { ...log, entries: [...log.entries, added], written: n } },
      });
      app.rewind.frame();
      expect(app.rewind.mistake()?.kind ?? null, JSON.stringify(entry)).toBe(kind);
    }
  });

  it('B goes back on a computer, not on a phone', () => {
    const state = at('wd=60&ws=14');
    expect(keyAction('KeyB', 'b', false, state, true)).toBe('rewind');
    expect(keyAction('KeyB', 'b', false, state, false)).toBeNull();
  });
});

describe('M145: going back in an exercise', () => {
  const started = (id: string) => {
    const app = sailing(parseUrlState(exerciseStartLink(id, initialState(), 'easy')));
    app.act({ type: 'exercise', command: 'start' });
    return app;
  };
  const runOf = (app: ReturnType<typeof sailing>) => {
    const run = app.get().exercise;
    if (!run) throw new Error('no run');
    return run;
  };

  it('the step is the one of then; the clock and the log go on and say so', () => {
    const app = started('tacking');
    const pilot = pilotFor('tacking', 'easy', 'easy') as Pilot;
    let t = 0;
    const learner = () => {
      const next = pilot(app.get(), (t += DT));
      if (next !== app.get()) app.act({ type: 'load', state: next });
    };
    for (let i = 0; i < 120 && runOf(app).step === 0; i += 1) app.run(1, learner);
    expect(runOf(app).step).toBe(1);
    const now = runOf(app);
    app.rewind.show(8);
    const back = runOf(app);
    expect(back.step).toBe(0);
    expect(back.status).toBe('running');
    expect(back.elapsedS).toBe(now.elapsedS);
    expect(back.log.at(-1)).toMatchObject({ kind: 'rewind', atS: now.elapsedS });
    expect(back.log.slice(0, -1)).toEqual(now.log);
    app.rewind.cancel();
    expect(runOf(app)).toEqual(now);
    app.rewind.show(8);
    app.rewind.sailOn();
    app.run(1);
    expect(runOf(app).elapsedS).toBeGreaterThan(now.elapsedS);
    expect(runOf(app).log.filter(({ kind }) => kind === 'rewind')).toHaveLength(1);
  });

  it('a mistake of the exercise is offered; the word of an alert comes before it', () => {
    const mistake = { kind: 'mistake', atS: 5, step: 0, mistakeId: 'x', serious: false } as const;
    for (const gybed of [false, true]) {
      const app = started('tacking');
      app.run(6);
      const state = app.get();
      const n = state.alerts.written + 1;
      const report = { accidental: true };
      const gybe = { kind: 'gybe', severity: 'danger', report, n, atS: state.rig.timeS };
      const entries = [...state.alerts.entries, gybe] as typeof state.alerts.entries;
      app.act({
        type: 'load',
        state: {
          ...state,
          alerts: gybed ? { ...state.alerts, entries, written: n } : state.alerts,
          exercise: { ...runOf(app), status: 'mistake', mistake },
        },
      });
      app.rewind.frame();
      expect(app.rewind.mistake()?.kind).toBe(gybed ? 'gybe' : 'exercise');
      app.rewind.show(4);
      expect(runOf(app)).toMatchObject({ status: 'running', mistake: null });
    }
  });

  it('the summary names the seconds she went back, also the second time', () => {
    const app = started('tacking');
    app.run(20);
    for (const backS of [10, 6]) {
      app.rewind.show(backS);
      const went = app.rewind.backS();
      app.rewind.sailOn();
      const last = runOf(app).log.at(-1);
      expect(last?.kind === 'rewind' && last.backS).toBeCloseTo(went, 6);
      expect(runOf(app).elapsedS - runOf(app).stepStartS).toBeLessThan(20);
      app.run(1);
    }
  });

  it('no way back while the app shows it, before the start, after the end or without a crew', () => {
    const state = started('tacking').get();
    const with_ = (change: object): AppState => ({
      ...state,
      exercise: state.exercise && { ...state.exercise, ...change },
    });
    expect(rewindAllowed(state)).toBe(true);
    expect(rewindAllowed(with_({ status: 'failed' }))).toBe(true);
    expect(rewindAllowed(with_({ status: 'mistake' }))).toBe(true);
    expect(rewindAllowed(with_({ status: 'setup' }))).toBe(false);
    expect(rewindAllowed(with_({ status: 'done' }))).toBe(false);
    expect(rewindAllowed(with_({ demo: 'watch' }))).toBe(false);
    const alone = parseUrlState(exerciseStartLink('set-sails', initialState(), 'realistic'));
    const run = alone.exercise;
    if (!run) throw new Error('no run');
    expect(
      rewindAllowed({
        ...alone,
        exercise: { ...run, status: 'running', options: { ...run.options, crew: 'alone' } },
      }),
    ).toBe(false);
  });

  it('starting, stopping or going back to a step begins a new story', () => {
    const app = started('tacking');
    app.run(12);
    expect(app.rewind.lengthS()).toBeGreaterThan(10);
    app.act({ type: 'exercise', command: { back: 0 } });
    app.run(1);
    expect(app.rewind.lengthS()).toBe(0);
    app.run(10);
    app.act({ type: 'exercise', command: 'stop' });
    app.run(1);
    expect(app.rewind.lengthS()).toBe(0);
  });

  it('the picture of the run (M164) shows the way that was sailed on, not the one taken back', () => {
    const app = started('tacking');
    const pilot = pilotFor('tacking', 'easy', 'easy') as Pilot;
    let ms = 0;
    let t = 0;
    const recorder = createRunRecorder(() => (ms += 0.2));
    const learner = () => {
      const next = pilot(app.get(), (t += DT));
      if (next !== app.get()) app.act({ type: 'load', state: next });
      ms += 40;
      recorder.frame(app.get());
    };
    app.run(40, learner);
    app.rewind.show(10);
    const backS = app.rewind.backS();
    app.rewind.sailOn();
    for (let i = 0; i < 300 && runOf(app).status !== 'done'; i += 1) app.run(1, learner);
    const run = runOf(app);
    expect(run.status).toBe('done');
    for (let i = 0; i < 3000 && recorder.picture(run) === 'working'; i += 1) {
      ms += 40;
      recorder.frame(app.get());
    }
    const picture = recorder.picture(run);
    if (picture === null || picture === 'working') throw new Error('no picture');
    const last = picture.samples.at(-1);
    expect(last?.atS).toBeGreaterThan(run.elapsedS - backS - 2.5);
    expect(last?.atS).toBeLessThan(run.elapsedS - backS + 2.5);
  });
});
