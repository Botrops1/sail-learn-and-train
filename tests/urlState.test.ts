import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import trogirFile from '../content/areas/trogir.json';
import { AREAS, useArea, type AreaData } from '../src/model/area';
import { createStore, initialState, reduce, type AppState } from '../src/app/store';
import {
  exerciseStartLink,
  jibReachedParam,
  parseUrlState,
  serializeUrlState,
  waypointLink,
} from '../src/app/urlState';
import type { ExerciseWaypoint } from '../src/app/exerciseRun';
import { HANSE_508, boat, useBoat } from '../src/model/boat';
import { twaSignedDeg } from '../src/model/exercises';
import { clockParam, defaultClockUtcMs } from '../src/model/clock';
import { knToMps, mpsToKn } from '../src/model/angles';
import { steadyState } from '../src/model/motion';
import { waveTrains } from '../src/model/waves';
import { defaultControls, type Controls } from '../src/model/controls';
import {
  CAMERA_PRESETS,
  DEFAULT_CAMERA,
  DEFAULT_HELM_VIEW,
  DEFAULT_SETTINGS,
  defaultDetail,
} from '../src/model/settings';

/** The controls part of the default URL (M2: boom and wind; M3: jib; M4a: wheel). */
const DEFAULT_CONTROLS_QUERY = 'ms=30&js=30&vg=50&tl=100&mf=100&jf=100&rd=0&wd=60&ws=12';

/** M6: a sailing boat writes her speed; with the default controls she settles at 6.8 kn. */
const DEFAULT_BOAT_QUERY = 'bs=6.8';

/** M6: the boat in a state that is compared whole after a round trip (no speed to round). */
const HELD = { mode: 'held' } as const;

/** The default boat's speed as a link writes it (6.8 kn), so a round trip gives the same state. */
const AT_6_8_KN = { speedMps: knToMps(6.8) };

describe('URL state (PHASE1_SPEC 9.2)', () => {
  it('empty query gives the defaults', () => {
    const state = parseUrlState('');
    expect(state.camera).toEqual(DEFAULT_CAMERA);
    expect(state.settings).toEqual(DEFAULT_SETTINGS);
  });

  it('reads cam, step and debug', () => {
    const state = parseUrlState('?v=1&cam=top&step=1&debug=1');
    expect(state.camera.preset).toBe('top');
    expect(state.settings.step).toBe(1);
    expect(state.settings.debug).toBe(true);
  });

  it('unknown or out-of-range values fall back to defaults silently', () => {
    const state = parseUrlState('?cam=underwater&step=3&debug=yes');
    expect(state.camera.preset).toBe(DEFAULT_CAMERA.preset);
    expect(state.settings.step).toBe(DEFAULT_SETTINGS.step);
    expect(state.settings.debug).toBe(DEFAULT_SETTINGS.debug);
    expect(parseUrlState('?step=5.0').settings.step).toBe(DEFAULT_SETTINGS.step);
    expect(parseUrlState('?step=').settings.step).toBe(DEFAULT_SETTINGS.step);
  });

  it('M23: reads lang for an available language; unknown values give English', () => {
    expect(parseUrlState('?lang=ru').settings.language).toBe('ru');
    expect(parseUrlState('?lang=xx').settings.language).toBe('en');
    expect(parseUrlState('?wd=90').settings.language).toBe('en');
  });

  it('M23: writes lang right after detail, and nothing for English', () => {
    const russian = parseUrlState('?lang=ru');
    expect(serializeUrlState(russian)).toContain('&detail=high&lang=ru&');
    expect(serializeUrlState(parseUrlState('?lang=en'))).not.toContain('lang=');
    expect(serializeUrlState(parseUrlState('?wd=90'))).not.toContain('lang=');
  });

  it('M23: reset keeps the language; a loaded link never changes it', () => {
    const russian = parseUrlState('?lang=ru&wd=90');
    expect(reduce(russian, { type: 'reset' }).settings.language).toBe('ru');
    const loaded = reduce(russian, { type: 'load', state: parseUrlState('?wd=30') });
    expect(loaded.settings.language).toBe('ru');
    expect(loaded.controls.ctl_wind_dir).toBe(30);
  });

  it('M3b: reads detail=high|low; without it, the fallback (the screen-size default) is used', () => {
    expect(parseUrlState('?detail=low').settings.detail).toBe('low');
    expect(parseUrlState('?detail=high', 'low').settings.detail).toBe('high');
    expect(parseUrlState('', 'low').settings.detail).toBe('low');
    expect(parseUrlState('?detail=ultra', 'low').settings.detail).toBe('low');
    expect(parseUrlState('').settings.detail).toBe('high');
    const low = {
      ...initialState(),
      settings: { ...initialState().settings, detail: 'low' as const },
    };
    expect(parseUrlState(serializeUrlState(low), 'high').settings.detail).toBe('low');
  });

  it('M3b: the default detail is low on phone screens and high on bigger ones', () => {
    expect(defaultDetail(390, 844)).toBe('low');
    expect(defaultDetail(844, 390)).toBe('low');
    expect(defaultDetail(820, 1000)).toBe('high');
    expect(defaultDetail(1440, 900)).toBe('high');
  });

  it('ignores parameters it does not know yet', () => {
    const state = parseUrlState('?zz=5&cam=bow');
    expect(state.camera.preset).toBe('bow');
    expect(state.controls).toEqual(defaultControls());
  });

  it('reads the M3 jib controls: js, jf', () => {
    const state = parseUrlState('?js=35&jf=80');
    expect(state.controls.ctl_jib_sheet).toBe(35);
    expect(state.controls.ctl_jib_furl).toBe(80);
    expect(parseUrlState('?js=101&jf=-5').controls).toEqual(defaultControls());
  });

  it('reads the M2 controls: ms, vg, tl, mf, wd, ws', () => {
    const state = parseUrlState('?ms=35&vg=0&tl=20&mf=55&wd=-90&ws=20');
    expect(state.controls.ctl_mainsheet).toBe(35);
    expect(state.controls.ctl_vang).toBe(0);
    expect(state.controls.ctl_topping_lift).toBe(20);
    expect(state.controls.ctl_main_furl).toBe(55);
    expect(state.controls.ctl_wind_dir).toBe(-90);
    expect(state.controls.ctl_wind_speed).toBe(20);
  });

  it('control values out of range or not whole numbers fall back to the defaults', () => {
    const defaults = defaultControls();
    const state = parseUrlState('?ms=101&vg=-1&tl=abc&mf=50.5&wd=181&ws=31');
    expect(state.controls).toEqual(defaults);
    expect(parseUrlState('?wd=-180').controls.ctl_wind_dir).toBe(180);
  });

  it('a link opens with the rig already settled for its controls', () => {
    const state = parseUrlState('?wd=90&ms=100&held=1');
    expect(state.rig.solution.thetaDeg).toBeCloseTo(-boat.rig.boom.maxSwingDeg, 6);
    expect(state.rig.theta.value).toBeCloseTo(-boat.rig.boom.maxSwingDeg, 6);
  });

  it('reads sel when it is a registered id, otherwise ignores it', () => {
    expect(parseUrlState('?sel=part_mast').selection).toBe('part_mast');
    expect(parseUrlState('?sel=part_made_up').selection).toBeNull();
    expect(parseUrlState('').selection).toBeNull();
  });

  it('cam=free is kept as the preset (the free position itself is not stored)', () => {
    expect(parseUrlState('?cam=free').camera).toEqual({ preset: 'free', helm: DEFAULT_HELM_VIEW });
    expect(serializeUrlState(initialState({ camera: { preset: 'free' }, sea: 'coastal' }))).toBe(
      `?v=1&${DEFAULT_CONTROLS_QUERY}&cam=free&step=5&detail=high&${DEFAULT_BOAT_QUERY}`,
    );
  });

  it('writes v=1 and readable parameters', () => {
    const c = DEFAULT_CONTROLS_QUERY;
    const b = DEFAULT_BOAT_QUERY;
    expect(serializeUrlState(initialState({ sea: 'coastal' }))).toBe(
      `?v=1&${c}&cam=side-port&step=5&detail=high&${b}`,
    );
    const withDebug = initialState({ settings: { step: 1, debug: true }, sea: 'coastal' });
    expect(serializeUrlState(withDebug)).toBe(
      `?v=1&${c}&cam=side-port&step=1&detail=high&${b}&debug=1`,
    );
    const withSelection = initialState({ selection: 'part_boom', sea: 'coastal' });
    expect(serializeUrlState(withSelection)).toBe(
      `?v=1&${c}&cam=side-port&sel=part_boom&step=5&detail=high&${b}`,
    );
  });

  it('round-trips the controls', () => {
    const state = initialState({
      controls: {
        ctl_mainsheet: 45,
        ctl_vang: 5,
        ctl_topping_lift: 0,
        ctl_main_furl: 35,
        ctl_wind_dir: -135,
        ctl_wind_speed: 0,
      },
      boat: HELD,
    });
    expect(parseUrlState(serializeUrlState(state))).toEqual(state);
  });

  it('round-trips every camera preset × step × debug × selection', () => {
    for (const preset of CAMERA_PRESETS) {
      for (const step of [1, 5] as const) {
        for (const debug of [false, true]) {
          for (const selection of [null, 'helm_port']) {
            const state = initialState({
              camera: { preset },
              settings: { step, debug },
              selection,
              boat: HELD,
            });
            expect(parseUrlState(serializeUrlState(state))).toEqual(state);
          }
        }
      }
    }
  });

  it('reads the wheel (M4a): rd = rudder angle in degrees, + = to starboard', () => {
    expect(parseUrlState('?rd=-20').controls.ctl_rudder).toBe(-20);
    expect(parseUrlState('?rd=35').controls.ctl_rudder).toBe(35);
    expect(parseUrlState('?rd=36').controls.ctl_rudder).toBe(0);
    expect(parseUrlState('?rd=2.5').controls.ctl_rudder).toBe(0);
  });

  it('round-trips every control, the wheel included', () => {
    const controls: Controls = {
      ctl_mainsheet: 45,
      ctl_jib_sheet: 85,
      ctl_vang: 5,
      ctl_topping_lift: 0,
      ctl_main_furl: 35,
      ctl_jib_furl: 70,
      ctl_gennaker_sheet: 30,
      ctl_gennaker_sock: 100,
      ctl_rudder: -15,
      ctl_wind_dir: -135,
      ctl_wind_speed: 0,
    };
    const state = initialState({ controls, boat: HELD });
    const back = parseUrlState(serializeUrlState(state));
    expect(back.controls).toEqual(controls);
    expect(back).toEqual(state);
  });

  it('M38: an old link with lg (the rope colour legend, removed) opens the same picture and is not written again', () => {
    const plain = parseUrlState('');
    expect(parseUrlState('?lg=0')).toEqual(plain);
    expect(parseUrlState('?lg=1')).toEqual(plain);
    expect(serializeUrlState(parseUrlState('?lg=0'))).not.toContain('lg=');
  });

  it('Ropes-tab mode (mode) is read; an unknown one falls back to Easy', () => {
    expect(parseUrlState('?mode=easy').settings.ropesMode).toBe('easy');
    expect(parseUrlState('?mode=realistic').settings.ropesMode).toBe('realistic');
    // An unknown mode falls back to Easy.
    expect(parseUrlState('?mode=hard').settings.ropesMode).toBe('easy');
  });

  it('PR 152: labels in 3D are off by default in Realistic ropes and follow the link', () => {
    expect(parseUrlState('?mode=realistic').settings.labels).toBe(false);
    expect(parseUrlState('?mode=realistic&lb=1').settings.labels).toBe(true);
    expect(parseUrlState('?mode=easy').settings.labels).toBe(false);
    const realistic = parseUrlState('?mode=realistic');
    expect(serializeUrlState(realistic)).not.toContain('lb=');
    const shown = { ...realistic, settings: { ...realistic.settings, labels: true } };
    expect(serializeUrlState(shown)).toContain('lb=1');
    expect(parseUrlState(serializeUrlState(shown)).settings.labels).toBe(true);
  });

  it('labels in 3D (lb) are off by default (owner, PR 344) and written only when on', () => {
    expect(parseUrlState('').settings.labels).toBe(false);
    expect(parseUrlState('?lb=1').settings.labels).toBe(true);
    expect(parseUrlState('?lb=0').settings.labels).toBe(false);
    expect(parseUrlState('?lb=yes').settings.labels).toBe(false);
    const on = initialState({ settings: { labels: true }, boat: AT_6_8_KN, sea: 'coastal' });
    expect(serializeUrlState(on)).toBe(
      `?v=1&${DEFAULT_CONTROLS_QUERY}&cam=side-port&step=5&detail=high&lb=1&${DEFAULT_BOAT_QUERY}`,
    );
    expect(parseUrlState(serializeUrlState(on))).toEqual(on);
    expect(serializeUrlState(initialState())).not.toContain('lb=');
  });
});

/** Runs the app's frame step for `seconds` at 60 fps. */
function settle(store: ReturnType<typeof createStore>, seconds: number): AppState {
  for (let t = 0; t < seconds; t += 1 / 60) store.dispatch({ type: 'step', dt: 1 / 60 });
  return store.getState();
}

describe('URL state: the jib sheet hauled against a partly furled jib (M3 → M4a, jr)', () => {
  /** Jib furled to 40 % with the sheet released, then the sheet hauled to 30 %. */
  function hauledAgainstFurl(): AppState {
    const store = createStore(
      initialState({ controls: { ctl_jib_sheet: 100 }, boat: { mode: 'held' } }),
    );
    store.dispatch({ type: 'setControls', values: { ctl_jib_furl: 40 } });
    settle(store, 6);
    store.dispatch({ type: 'setControls', values: { ctl_jib_sheet: 30 } });
    return settle(store, 9);
  }

  it('PT-84 the state itself: the jib stays at 40 % and its sheet trims it', () => {
    const state = hauledAgainstFurl();
    expect(state.rig.jibSolution.unfurled).toBeCloseTo(0.4, 9);
    expect(state.rig.jibSolution.sheet.state).toBe('taut');
    // The same setting gives the smaller jib the full one's angle.
    const full = parseUrlState('?js=30&jf=100&held=1').rig.jibSolution;
    expect(Math.abs(state.rig.jibSolution.headingDeg)).toBeCloseTo(Math.abs(full.headingDeg), 1);
    expect(state.rig.jibSolution.furlBlocked).toBe(false);
  });

  it('without jr the same controls give a different jib (the furl is blocked instead)', () => {
    const fresh = parseUrlState('?js=30&jf=40');
    expect(fresh.rig.jibSolution.furlBlocked).toBe(true);
    expect(fresh.rig.jibSolution.unfurled).toBeGreaterThan(0.5);
  });

  it('the link carries jr=40 and opens exactly the same state', () => {
    const state = hauledAgainstFurl();
    const query = serializeUrlState(state);
    expect(query).toContain('&jf=40&rd=0');
    expect(query).toContain('&jr=40&');
    const opened = parseUrlState(query);
    expect(opened.controls).toEqual(state.controls);
    expect(opened.rig.jibSolution.unfurled).toBeCloseTo(state.rig.jibSolution.unfurled, 9);
    expect(opened.rig.jibSolution.sheet).toEqual(state.rig.jibSolution.sheet);
    expect(opened.rig.jibSolution.phiDeg).toBeCloseTo(state.rig.jibSolution.phiDeg, 6);
    expect(opened.rig.jibSolution.furlBlocked).toBe(false);
    // And it stays there: the opened link is already settled.
    const store = createStore(opened);
    expect(settle(store, 3).rig.jibSolution.unfurled).toBeCloseTo(0.4, 9);
    expect(serializeUrlState(store.getState())).toBe(query);
  });

  it('jr is only written when it changes something', () => {
    expect(jibReachedParam(initialState())).toBeNull();
    expect(jibReachedParam(parseUrlState('?js=30&jf=40'))).toBeNull();
    expect(jibReachedParam(parseUrlState('?js=100&jf=40'))).toBeNull();
    expect(serializeUrlState(parseUrlState('?js=0&jf=0'))).not.toContain('jr=');
  });

  it('while a reefed jib rolls out again the link never says jr=100', () => {
    const store = createStore(hauledAgainstFurl());
    store.dispatch({ type: 'setControls', values: { ctl_jib_furl: 100 } });
    for (let i = 0; i < 30; i += 1) {
      store.dispatch({ type: 'step', dt: 0.1 });
      expect(jibReachedParam(store.getState())).toBeNull();
    }
  });

  it('a jr below "Jib out" or out of range is ignored', () => {
    const blocked = parseUrlState('?js=30&jf=40');
    expect(parseUrlState('?js=30&jf=40&jr=20').rig).toEqual(blocked.rig);
    expect(parseUrlState('?js=30&jf=40&jr=101').rig).toEqual(blocked.rig);
    expect(parseUrlState('?js=30&jf=40&jr=4x').rig).toEqual(blocked.rig);
  });
});

describe('URL state: Realistic mode (M4b: st, co, wp, wsb)', () => {
  const realistic = (query: string) => parseUrlState(`?mode=realistic&${query}`).realistic;

  it('reads the station, the open clutches and the winch setup', () => {
    const r = realistic('st=starboard&co=a5,b3&wp=b5.3.t&wsb=a5.-2.h');
    expect(r.station).toBe('starboard');
    expect(r.open).toEqual({ a5: true, b3: true });
    expect(r.winches.winch_primary_port).toMatchObject({ tail: 'b5', turns: 3, selfTailer: true });
    expect(r.winches.winch_primary_starboard).toMatchObject({
      tail: 'a5',
      turns: -2,
      selfTailer: false,
    });
  });

  it('ignores what cannot be: unknown or static clutches, the wrong winch, too many turns', () => {
    const r = realistic('st=deck&co=a4,zz,b5&wp=a5.3.t&wsb=a1.9.h');
    expect(r.station).toBe('port');
    expect(r.open).toEqual({ b5: true });
    expect(r.winches.winch_primary_port?.tail).toBeNull();
    expect(r.winches.winch_primary_starboard?.tail).toBeNull();
    // No turns: the tail cannot be in the self-tailer.
    expect(realistic('wp=b5.0.t').winches.winch_primary_port?.selfTailer).toBe(false);
  });

  it('round-trips through the link, and a default state writes nothing extra', () => {
    const query = `?v=1&${DEFAULT_CONTROLS_QUERY}&cam=side-port&step=5&detail=high&mode=realistic&${DEFAULT_BOAT_QUERY}`;
    expect(serializeUrlState(parseUrlState(query))).toBe(query);
    const set = `${query}&st=starboard&co=a5,b3&wp=b5.3.t&wsb=a5.-2.h`;
    expect(serializeUrlState(parseUrlState(set))).toBe(set);
  });

  it('a rope running out is not stored: its clutch is written closed (the link opens held)', () => {
    const store = createStore(
      parseUrlState('?mode=realistic&wd=90&ws=20&js=30&st=starboard&co=a5,a2&wsb=a1.3.t'),
    );
    store.dispatch({ type: 'step', dt: 1 / 60 });
    const link = serializeUrlState(store.getState());
    expect(store.getState().realistic.reports.a5?.motion).toBe('running');
    expect(link).toContain('co=a2&');
    expect(link).not.toContain('a5,');
    expect(link).toContain('wsb=a1.3.t');
    expect(link).not.toContain('paused');
  });
});

describe('URL state: the boat (M6: hdg, bs, held, ap, apt)', () => {
  it('an old link opens with heading 0, the same wind picture, Sailing at her steady speed, autopilot holding 0', () => {
    const state = parseUrlState('?wd=90&ws=12&ms=40');
    expect(state.boat.mode).toBe('sailing');
    expect(state.boat.headingDeg).toBe(0);
    expect(state.controls.ctl_wind_dir).toBe(90);
    expect(state.autopilot).toEqual({ mode: 'heading', targetDeg: 0, integralDeg: 0 });
    // A link without `sea` opens in Coastal waves (M15): her steady speed includes their drag.
    const steady = steadyState(state.controls, 0, undefined, {
      heel: true,
      trains: waveTrains(state.sea),
    }).speedMps;
    expect(state.boat.speedMps).toBeCloseTo(steady, 9);
    expect(mpsToKn(steady)).toBeGreaterThan(5);
  });

  it('reads and writes the heading, only when it is not 0', () => {
    expect(parseUrlState('?hdg=315').boat.headingDeg).toBe(315);
    expect(parseUrlState('?hdg=360').boat.headingDeg).toBe(0);
    expect(parseUrlState('?hdg=-5').boat.headingDeg).toBe(0);
    expect(parseUrlState('?hdg=12.5').boat.headingDeg).toBe(0);
    expect(serializeUrlState(parseUrlState('?hdg=315'))).toContain('hdg=315');
    expect(serializeUrlState(parseUrlState('?hdg=0'))).not.toContain('hdg=');
  });

  it('reads and writes the speed in knots with one decimal, and falls back when out of range', () => {
    const state = parseUrlState('?bs=6.3');
    expect(mpsToKn(state.boat.speedMps)).toBeCloseTo(6.3, 9);
    expect(serializeUrlState(state)).toContain('bs=6.3');
    expect(mpsToKn(parseUrlState('?bs=-3.5').boat.speedMps)).toBeCloseTo(-3.5, 9);
    const steady = steadyState(defaultControls(), 0, undefined, {
      heel: true,
      trains: waveTrains(parseUrlState('?bs=16').sea),
    }).speedMps;
    expect(parseUrlState('?bs=16').boat.speedMps).toBeCloseTo(steady, 9);
    expect(parseUrlState('?bs=fast').boat.speedMps).toBeCloseTo(steady, 9);
    expect(serializeUrlState(parseUrlState('?bs=0'))).toContain('bs=0.0');
  });

  it('held=1 holds the boat still: no speed, and no bs in the link', () => {
    const state = parseUrlState('?wd=90&ws=12&held=1&bs=6');
    expect(state.boat.mode).toBe('held');
    expect(state.boat.speedMps).toBe(0);
    const link = serializeUrlState(state);
    expect(link).toContain('held=1');
    expect(link).not.toContain('bs=');
    expect(parseUrlState(link)).toEqual(state);
  });

  it('round-trips the autopilot: ap, and apt for a target that is not the heading', () => {
    expect(parseUrlState('?ap=off').autopilot.mode).toBe('off');
    expect(parseUrlState('?ap=hdg&apt=90')).toMatchObject({
      autopilot: { mode: 'heading', targetDeg: 90 },
    });
    expect(parseUrlState('?hdg=10&ap=hdg').autopilot.targetDeg).toBe(10);
    expect(parseUrlState('?ap=wind&apt=-45').autopilot).toEqual({
      mode: 'wind',
      targetDeg: -45,
      integralDeg: 0,
    });
    // Without a target, wind mode holds the angle the boat has now.
    expect(parseUrlState('?wd=90&ap=wind').autopilot.targetDeg).toBe(90);
    expect(parseUrlState('?ap=wind&apt=500').autopilot.targetDeg).toBe(60);
    expect(parseUrlState('?ap=banana').autopilot.mode).toBe('heading');

    for (const query of [
      '?wd=90&hdg=20&bs=7.0&ap=wind&apt=70',
      '?wd=90&hdg=20&bs=7.0&ap=hdg&apt=100',
      '?wd=90&hdg=20&bs=7.0&ap=off',
      '?wd=-120&hdg=300&bs=5.5&ap=wind&apt=-60',
    ]) {
      const state = parseUrlState(query);
      const link = serializeUrlState(state);
      const back = parseUrlState(link);
      expect(back.boat).toEqual(state.boat);
      expect(back.autopilot).toEqual(state.autopilot);
    }
  });

  it('writes ap only when the autopilot does not simply hold the heading', () => {
    const holding = serializeUrlState(parseUrlState('?hdg=40&ap=hdg&apt=40'));
    expect(holding).not.toContain('ap=');
    expect(holding).not.toContain('apt=');
    const turning = serializeUrlState(parseUrlState('?hdg=40&ap=hdg&apt=60'));
    expect(turning).toContain('ap=hdg&apt=60');
    const wind = serializeUrlState(parseUrlState('?wd=90&ap=wind'));
    expect(wind).toContain('ap=wind&apt=90');
    expect(serializeUrlState(parseUrlState('?ap=off'))).toContain('ap=off');
  });
});

describe('M14: the Waves setting (sea)', () => {
  it('round-trips every setting; Coastal writes no sea, Flat writes sea=flat', () => {
    for (const setting of ['flat', 'sheltered', 'coastal', 'open'] as const) {
      const state = initialState({ sea: setting, controls: { ctl_wind_dir: 60 } });
      expect(parseUrlState(serializeUrlState(state)).sea.setting).toBe(setting);
    }
    expect(serializeUrlState(initialState({ sea: 'coastal' }))).not.toContain('sea=');
    expect(serializeUrlState(initialState({ sea: 'flat' }))).toContain('&sea=flat');
    expect(serializeUrlState(initialState({ sea: 'open' }))).toContain('&sea=open');
  });

  it('links without sea, or with an unknown value, open Coastal', () => {
    expect(parseUrlState('?wd=60').sea.setting).toBe('coastal');
    expect(parseUrlState('?sea=storm').sea.setting).toBe('coastal');
    expect(parseUrlState('?wd=60&sea=open').sea.setting).toBe('open');
  });

  it('a link opens with waves that already match its wind', () => {
    const state = parseUrlState('?wd=90&ws=15');
    expect(state.sea.windKn).toBe(15);
    expect(state.sea.dirDeg).toBe(90);
  });

  it('sea is written after the wind-mode parameters and before the engine', () => {
    const query = serializeUrlState(
      initialState({ sea: 'flat', engine: { running: true }, boat: { speedMps: 3 } }),
    );
    expect(query.indexOf('&bs=')).toBeLessThan(query.indexOf('&sea=flat'));
    expect(query.indexOf('&sea=flat')).toBeLessThan(query.indexOf('&eng=1'));
  });
});

describe('M17: the clock (clk, clock)', () => {
  it('opens a link at the local time it names', () => {
    expect(parseUrlState('?clk=202612211200').clock.utcMs).toBe(Date.UTC(2026, 11, 21, 11, 0));
  });

  it('round-trips, and the default writes no clk', () => {
    const state = parseUrlState('?wd=60&clk=202612211200');
    expect(serializeUrlState(state)).toContain('&clk=202612211200');
    expect(parseUrlState(serializeUrlState(state)).clock.utcMs).toBe(state.clock.utcMs);
    expect(serializeUrlState(initialState())).not.toContain('clk=');
  });

  it('61 s after the default the link has clk=202606011201', () => {
    const state = { ...initialState(), clock: { utcMs: defaultClockUtcMs() + 61_000 } };
    expect(clockParam(state.clock.utcMs)).toBe('202606011201');
    expect(serializeUrlState(state)).toContain('&clk=202606011201');
  });

  it('clock=0 round-trips, and is written only when hidden', () => {
    const hidden = parseUrlState('?clock=0');
    expect(hidden.settings.clock).toBe(false);
    expect(serializeUrlState(hidden)).toContain('&clock=0');
    expect(serializeUrlState(initialState())).not.toContain('clock=');
    expect(parseUrlState('?clock=1').settings.clock).toBe(true);
  });

  it('M28: mm=0 hides the mini-map; it is written only when off, right after lb', () => {
    const off = parseUrlState('?mm=0', 'low');
    expect(off.settings.miniMap).toBe(false);
    expect(serializeUrlState(off)).toContain('&detail=low&mm=0');
    const both = parseUrlState('?mm=0&lb=1', 'low');
    expect(serializeUrlState(both)).toContain('&detail=low&lb=1&mm=0');
    const on = parseUrlState('?', 'low');
    expect(on.settings.miniMap).toBe(true);
    expect(serializeUrlState(on)).not.toContain('mm=');
    const one = parseUrlState('?mm=1', 'low');
    expect(one.settings.miniMap).toBe(true);
    expect(serializeUrlState(one)).not.toContain('mm=');
    expect(parseUrlState('?mm=yes').settings.miniMap).toBe(true);
    const store = createStore(off);
    store.dispatch({ type: 'reset' });
    expect(store.getState().settings.miniMap).toBe(true);
  });

  it('an invalid or missing clk opens the default (noon, 1 June)', () => {
    for (const link of ['?wd=60', '?clk=abc', '?clk=202602301200', '?clk=12']) {
      expect(parseUrlState(link).clock.utcMs, link).toBe(defaultClockUtcMs());
    }
  });

  it('the clock is written after the engine and before Realistic mode', () => {
    const query = serializeUrlState(parseUrlState('?eng=1&clk=202612211200&st=helm&co=a5'));
    expect(query.indexOf('&eng=1')).toBeLessThan(query.indexOf('&clk='));
    expect(query.indexOf('&clk=')).toBeLessThan(query.indexOf('&st='));
  });
});

describe('M45: the bay place (pl=bay)', () => {
  it('a bay link fills in the ready state: the bay start, sheltered water, sails away, engine in neutral', () => {
    const state = parseUrlState('?pl=bay');
    expect(state.harbour.place).toBe('bay');
    expect(state.boat.eastM).toBe(-1250);
    expect(state.boat.northM).toBe(0);
    expect(state.boat.headingDeg).toBe(270);
    expect(state.sea.setting).toBe('sheltered');
    expect(state.engine).toMatchObject({ running: true, leverPct: 0 });
    expect(state.controls.ctl_jib_sheet).toBe(100);
    expect(state.autopilot.mode).toBe('off');
  });

  it('the place and the position are written and read back; the marina keys are ignored in the bay', () => {
    const state = parseUrlState('?pl=bay&pe=-1640.0&pn=-40.0&hdg=90&ml=tight&tr=busy');
    expect(state.harbour).toMatchObject({ place: 'bay', layout: 'medium', traffic: 'half' });
    const written = serializeUrlState(state);
    expect(written).toContain('pl=bay');
    expect(written).toContain('pe=-1640.0');
    expect(written).toContain('pn=-40.0');
    expect(written).not.toContain('ml=');
    expect(serializeUrlState(parseUrlState(written))).toBe(written);
  });

  it('goToPlace bay puts her at the bay start, sails away, engine in neutral', () => {
    const state = reduce(initialState(), { type: 'goToPlace', place: 'bay' });
    expect(state.harbour.place).toBe('bay');
    expect(state.boat).toMatchObject({ mode: 'sailing', eastM: -1250, northM: 0, headingDeg: 270 });
    expect(state.engine).toMatchObject({ running: true, leverPct: 0 });
    expect(state.sea.setting).toBe('sheltered');
  });
});

describe('M46: the anchor (an, ax, as)', () => {
  const SET = 'pl=bay&pe=-1640.0&pn=0.0&hdg=90&an=34.0&ax=-1606.0,0.0&as=1';

  it('a set anchor round-trips: chain, place and set', () => {
    const state = parseUrlState(`?${SET}`);
    expect(state.anchor).toMatchObject({
      phase: 'set',
      chainOutM: 34,
      eastM: -1606,
      northM: 0,
    });
    const written = serializeUrlState(state);
    expect(written).toContain('an=34.0&ax=-1606.0,0.0&as=1');
    expect(serializeUrlState(parseUrlState(written))).toBe(written);
  });

  it('without as=1 the anchor lies on the bottom, not set', () => {
    const state = parseUrlState('?pl=bay&pe=-1640.0&pn=0.0&hdg=90&an=34.0&ax=-1606.0,0.0');
    expect(state.anchor.phase).toBe('bottom');
    expect(serializeUrlState(state)).not.toContain('as=');
  });

  it('an alone is an anchor hanging under the bow', () => {
    const state = parseUrlState('?pl=bay&pe=-1640.0&pn=0.0&hdg=90&an=5.0');
    expect(state.anchor).toMatchObject({ phase: 'hanging', chainOutM: 5 });
    expect(serializeUrlState(state)).toContain('an=5.0');
    expect(serializeUrlState(state)).not.toContain('ax=');
  });

  it('an anchor the chain cannot reach, on land, or with a wrong value is ignored or hangs', () => {
    const far = parseUrlState('?pl=bay&pe=-1640.0&pn=0.0&hdg=90&an=34.0&ax=-1500.0,0.0&as=1');
    expect(far.anchor.phase).toBe('hanging');
    const land = parseUrlState('?pl=bay&pe=-1640.0&pn=0.0&hdg=90&an=34.0&ax=-1900.0,0.0&as=1');
    expect(land.anchor.phase).toBe('hanging');
    expect(parseUrlState('?pl=bay&an=0.0').anchor.phase).toBe('stowed');
    expect(parseUrlState('?pl=bay&an=99.0').anchor.phase).toBe('stowed');
    expect(parseUrlState('?pl=bay&an=abc').anchor.phase).toBe('stowed');
  });

  it('the Swinging link of the checklist (across the wind, 30 m from the bow) opens set', () => {
    const state = parseUrlState(
      '?wd=90&ws=15&cam=top&pl=bay&pe=-1640.0&pn=0.0&hdg=180&an=34.0&ax=-1610.0,-6.9&as=1&m=harbour',
    );
    expect(state.anchor).toMatchObject({ phase: 'set', eastM: -1610, northM: -6.9 });
  });

  it('ap=off next to them is still the autopilot', () => {
    const state = parseUrlState(`?${SET}&ap=off`);
    expect(state.autopilot.mode).toBe('off');
    expect(state.anchor.phase).toBe('set');
  });

  it('no anchor is written for a stowed anchor, and none in open water', () => {
    expect(serializeUrlState(parseUrlState('?pl=bay'))).not.toContain('an=');
    expect(serializeUrlState(parseUrlState('?an=34.0&ax=-1606.0,0.0&as=1'))).not.toContain('an=');
  });
});

describe('M58: boat= in the link (PHASE8_SPEC 16.4)', () => {
  it('another boat is written first, right after v=1; the Hanse 508 writes no boat=', () => {
    expect(serializeUrlState(initialState())).not.toContain('boat=');
    try {
      useBoat('test-boat', 'Test', structuredClone(HANSE_508));
      expect(serializeUrlState(initialState()).startsWith('?v=1&boat=test-boat&')).toBe(true);
    } finally {
      useBoat('hanse508', 'Hanse 508', HANSE_508);
    }
  });

  it('parseUrlState ignores boat=', () => {
    expect(parseUrlState('?v=1&boat=test-boat&wd=90').controls.ctl_wind_dir).toBe(90);
  });
});

describe('M64: the Helm camera in the link (PHASE9_SPEC 4.2)', () => {
  it('5: hw and hl are read and written right after cam', () => {
    const state = parseUrlState('?cam=helm&hw=s&hl=p');
    expect(state.camera).toEqual({ preset: 'helm', helm: { wheel: 'starboard', look: 'panel' } });
    expect(serializeUrlState(state)).toContain('cam=helm&hw=s&hl=p&');
  });

  it('6: a plain cam=helm has the defaults and writes neither key', () => {
    const state = parseUrlState('?cam=helm');
    expect(state.camera.helm).toEqual(DEFAULT_HELM_VIEW);
    expect(serializeUrlState(state)).not.toMatch(/[?&]h[wl]=/);
  });

  it('7: unknown values give the defaults; hw is kept for another camera but not written', () => {
    expect(parseUrlState('?cam=helm&hw=x&hl=q').camera.helm).toEqual(DEFAULT_HELM_VIEW);
    const state = parseUrlState('?cam=side-port&hw=s');
    expect(state.camera.helm.wheel).toBe('starboard');
    expect(serializeUrlState(state)).not.toContain('hw=');
  });
});

describe('exercises in the link (M66, PHASE10_SPEC 4.3)', () => {
  it('m=exercise round-trips and opens the list', () => {
    const state = parseUrlState('?m=exercise');
    expect(state.appMode).toBe('exercise');
    expect(state.exercise).toBeNull();
    expect(parseUrlState(serializeUrlState(state)).appMode).toBe('exercise');
  });

  it('ex= opens the exercise in setup, paused, with its own start', () => {
    const state = parseUrlState('?m=exercise&ex=points-of-sail');
    expect(state.exercise?.status).toBe('setup');
    expect(state.exercise?.step).toBe(0);
    expect(state.paused).toBe(true);
    expect(state.controls.ctl_mainsheet).toBe(30);
    expect(twaSignedDeg(state)).toBeCloseTo(45);
  });

  it('writes a run as its start link', () => {
    const state = parseUrlState('?m=exercise&ex=points-of-sail');
    const text = serializeUrlState(state);
    expect(text).toContain('m=exercise');
    expect(text).toContain('ex=points-of-sail');
    expect(text).toContain('mode=easy');
    expect(text).not.toContain('ms=');
  });

  it('keeps the ropes mode a link names, and ignores an unknown id', () => {
    expect(parseUrlState('?m=exercise&ex=points-of-sail&mode=realistic').settings.ropesMode).toBe(
      'realistic',
    );
    expect(parseUrlState('?m=exercise&ex=nonsense').exercise).toBeNull();
  });

  it('leaves an old link alone', () => {
    const state = parseUrlState('?wd=60&ws=12');
    expect(state.exercise).toBeNull();
    expect(state.appMode).toBe('easy');
  });
});

describe('waypoint links (M67, PHASE10_SPEC 7.4)', () => {
  function atStep2(): AppState {
    let state = reduce(parseUrlState('?m=exercise&ex=points-of-sail'), {
      type: 'exercise',
      command: 'start',
    });
    state = reduce(state, { type: 'setControls', values: { ctl_mainsheet: 12 } });
    for (let i = 0; i < 40 / 0.05 && (state.exercise?.step ?? 0) < 1; i += 1) {
      state = reduce(state, { type: 'step', dt: 0.05 });
    }
    return state;
  }

  it('writes the last waypoint of a running run and opens it in setup at that step', () => {
    const state = atStep2();
    expect(state.exercise?.waypoints.length).toBe(2);
    const link = serializeUrlState(state);
    expect(link).toContain('exw=1');
    expect(link).toContain('ms=12');
    expect(link).toContain('mode=easy');
    const opened = parseUrlState(link);
    expect(opened.exercise?.status).toBe('setup');
    expect(opened.exercise?.step).toBe(1);
    expect(opened.exercise?.startStep).toBe(1);
    expect(opened.controls.ctl_mainsheet).toBe(12);
    expect(opened.paused).toBe(true);
    expect(serializeUrlState(opened)).toContain('exw=1');
  });

  it('round-trips exs=1 (pause after each step) in the start link and a waypoint link', () => {
    const on = parseUrlState('?m=exercise&ex=points-of-sail&exs=1');
    expect(on.exercise?.options.pauseOnStep).toBe(true);
    expect(serializeUrlState(on)).toContain('exs=1');
    expect(parseUrlState('?m=exercise&ex=points-of-sail').exercise?.options.pauseOnStep).toBe(
      false,
    );
    const wp = parseUrlState(serializeUrlState(atStep2()) + '&exs=1');
    expect(wp.exercise?.options.pauseOnStep).toBe(true);
    expect(serializeUrlState(wp)).toContain('exs=1');
  });

  it('round-trips exc=1 (With crew) in the start link and a waypoint link (M71)', () => {
    const crew = parseUrlState('?m=exercise&ex=set-sails&exc=1');
    expect(crew.exercise?.options.crew).toBe('crew');
    expect(serializeUrlState(crew)).toContain('exc=1');
    expect(parseUrlState('?m=exercise&ex=set-sails').exercise?.options.crew).toBe('alone');
    expect(serializeUrlState(parseUrlState('?m=exercise&ex=set-sails'))).not.toContain('exc');
    // The waypoint link itself (PR 152 review): made by waypointLink from a real waypoint.
    const started = reduce(crew, { type: 'exercise', command: 'start' });
    const waypoint = started.exercise?.waypoints[0];
    expect(waypoint).toBeDefined();
    const link = waypointLink(started, waypoint as ExerciseWaypoint);
    expect(link).toContain('exc=1');
    const wp = parseUrlState(link);
    expect(wp.exercise?.options.crew).toBe('crew');
  });

  it('opens set-sails with Easy ropes from ?mode=easy (M71)', () => {
    const state = parseUrlState('?m=exercise&ex=set-sails&mode=easy');
    expect(state.exercise?.id).toBe('set-sails');
    expect(state.settings.ropesMode).toBe('easy');
  });

  it('round-trips exp=0 and ignores a step out of range', () => {
    const off = parseUrlState('?m=exercise&ex=points-of-sail&exp=0');
    expect(off.exercise?.options.pauseOnMistake).toBe(false);
    expect(serializeUrlState(off)).toContain('exp=0');
    const wp = parseUrlState(serializeUrlState(atStep2()) + '&exp=0');
    expect(wp.exercise?.options.pauseOnMistake).toBe(false);
    expect(serializeUrlState(wp)).toContain('exp=0');
    const out = parseUrlState('?m=exercise&ex=points-of-sail&exw=9');
    expect(out.exercise?.step).toBe(0);
    expect(out.controls.ctl_mainsheet).toBe(30);
    expect(parseUrlState('?exw=1').exercise).toBeNull();
  });
});

describe('local winds in the link (M94, PHASE10_SPEC 24.4)', () => {
  const open = (query: string) => parseUrlState(query, DEFAULT_SETTINGS.detail);
  const stateOf = (query: string) => open(query);

  it('reads the bura and its strength', () => {
    expect(stateOf('?wm=bura&wg=20').windMode).toMatchObject({ mode: 'bura', size: 20 });
    expect(stateOf('?wm=bura&wg=40').windMode).toMatchObject({ mode: 'bura', size: 18 });
  });

  it('a summer day ignores wd and ws and does not write them', () => {
    const state = stateOf('?wm=summer&wd=90&ws=3&clk=202606011400');
    expect(Math.abs(state.controls.ctl_wind_speed - 14)).toBeLessThanOrEqual(0.01);
    expect(state.controls.ctl_wind_dir).toBe(-45);
    const params = new URLSearchParams(serializeUrlState(state));
    expect(params.get('wm')).toBe('summer');
    expect(params.get('clk')).toBe('202606011400');
    expect(params.has('wd')).toBe(false);
    expect(params.has('ws')).toBe(false);
  });

  it('an old link without wm still writes wd and ws', () => {
    const params = new URLSearchParams(serializeUrlState(stateOf('?wd=60&ws=12')));
    expect(params.get('wd')).toBe('60');
    expect(params.get('ws')).toBe('12');
    expect(params.has('wm')).toBe(false);
  });
});

describe('time-lapse links (M95)', () => {
  const anchored =
    '?pl=bay&pe=-1660.0&pn=0.0&hdg=90&bs=0&an=60&ax=-1600.0,0.0&as=1&wd=90&ws=6&sea=sheltered';
  const detail = initialState().settings.detail;

  it('the anchored link with tx=240 opens at ×240', () => {
    const state = parseUrlState(`${anchored}&tx=240`, detail);
    expect(state.anchor.phase).toBe('set');
    expect(state.settings.timeScale).toBe(240);
    expect(parseUrlState(`${anchored}&tx=60`, detail).settings.timeScale).toBe(60);
  });

  it('tx=240 in open water opens at ×1; tx=16 is unchanged', () => {
    expect(parseUrlState('?tx=240', detail).settings.timeScale).toBe(1);
    expect(parseUrlState('?tx=16', detail).settings.timeScale).toBe(16);
    expect(parseUrlState(`${anchored}`, detail).settings.timeScale).toBe(1);
  });
});

describe('A bura is coming in the link (M97, PHASE10_SPEC 27.3)', () => {
  const notKeys = /[?&](wm|wd|ws|tx)=/;

  it('opens in setup with the scripted wind: 3 kn from the north-east at 08:00', () => {
    const state = parseUrlState('?m=exercise&ex=bura');
    expect(state.exercise?.status).toBe('setup');
    expect(clockParam(state.clock.utcMs)).toBe('202606010800');
    expect(state.windMode.mode).toBe('scripted');
    expect(state.controls.ctl_wind_speed).toBeCloseTo(3, 6);
    expect(state.controls.ctl_wind_dir).toBeCloseTo(45, 6);
    expect(state.wind.twsKn).toBeCloseTo(3, 6);
    // The boat starts at the calm's speed and heel, not the default wind's (review finding 2).
    expect(mpsToKn(state.boat.speedMps)).toBeLessThan(2.5);
    expect(Math.abs(state.boat.heelDeg)).toBeLessThan(1.5);
    expect(exerciseStartLink('bura', state, 'easy')).not.toMatch(notKeys);
    expect(serializeUrlState(state)).not.toMatch(notKeys);
    expect(serializeUrlState(state)).not.toMatch(/[?&](seed|wg)=/);
  });

  it('its waypoint link, made after the first step, also opens scripted', () => {
    let s = reduce(parseUrlState('?m=exercise&ex=bura'), { type: 'exercise', command: 'start' });
    s = reduce(s, { type: 'setControls', values: { ctl_jib_sheet: 100, ctl_jib_furl: 0 } });
    for (let i = 0; i < 400 && (s.exercise?.step ?? 0) < 1; i += 1) {
      s = reduce(s, { type: 'step', dt: 0.05 });
    }
    expect(s.exercise?.step).toBe(1);
    const waypoint = s.exercise?.waypoints[1];
    expect(waypoint).toBeDefined();
    const link = waypointLink(s, waypoint as ExerciseWaypoint);
    expect(link).not.toMatch(notKeys);
    expect(link).not.toMatch(/[?&](seed|wg)=/);
    const opened = parseUrlState(link);
    expect(opened.exercise?.step).toBe(1);
    expect(opened.windMode.mode).toBe('scripted');
    expect(opened.controls.ctl_wind_speed).toBeCloseTo(3, 1);
  });
});

describe('the afternoon maestral in the link (M96, PHASE10_SPEC 26.6)', () => {
  it('opens in setup at 12:20 with the summer day at size 20, and its links carry no wd, ws or tx', () => {
    const state = parseUrlState('?m=exercise&ex=maestral');
    expect(state.exercise?.status).toBe('setup');
    expect(clockParam(state.clock.utcMs)).toBe('202606011220');
    expect(state.windMode.mode).toBe('summer');
    expect(state.windMode.size).toBe(20);
    expect(Math.abs(state.controls.ctl_wind_speed - 12.5)).toBeLessThanOrEqual(0.1);
    expect(state.controls.ctl_wind_dir).toBeCloseTo(-45, 6);
    const started = reduce(state, { type: 'exercise', command: 'start' });
    expect(started.settings.timeScale).toBe(16);
    const waypoint = serializeUrlState(started);
    for (const link of [exerciseStartLink('maestral', started, 'easy'), waypoint]) {
      expect(link).not.toMatch(/[?&](wd|ws|tx)=/);
    }
    expect(waypoint).toContain('exw=0');
    expect(waypoint).toContain('wm=summer');
  });
});

describe('the area in the link (PHASE_REAL_AREA_SPEC 6.4)', () => {
  const adriatic = AREAS.adriatic as AreaData;
  const trogir = trogirFile as unknown as AreaData;
  const params = (link: string) => new URLSearchParams(link);

  it('writes no ar in the Adriatic, and an Adriatic marina link round-trips unchanged', () => {
    const link = serializeUrlState(parseUrlState('?pl=marina&ml=tight&tr=busy'));
    expect(params(link).has('ar')).toBe(false);
    expect(params(link).get('pl')).toBe('marina');
    expect(params(link).get('ml')).toBe('tight');
    expect(params(link).get('tr')).toBe('busy');
    expect(serializeUrlState(parseUrlState(link))).toBe(link);
  });

  describe('in the real area', () => {
    beforeAll(() => useArea(trogir));
    afterAll(() => useArea(adriatic));

    it('ar=trogir alone opens at Trogir, ready as a bay', () => {
      const state = parseUrlState('?ar=trogir');
      expect(state.harbour.place).toBe('trogir');
      expect(state.boat.eastM).toBe(0);
      expect(state.boat.northM).toBe(0);
      expect(state.boat.headingDeg).toBe(90);
      expect(state.engine.running).toBe(true);
      expect(state.engine.leverPct).toBe(0);
      expect(state.sea.setting).toBe('auto');
      expect(state.controls.ctl_main_furl).toBe(0);
      expect(state.controls.ctl_jib_furl).toBe(0);
    });

    it('round-trips ar=trogir&pl=saldun, with ar first after v', () => {
      const link = serializeUrlState(parseUrlState('?ar=trogir&pl=saldun'));
      expect(link.startsWith('?v=1&ar=trogir&')).toBe(true);
      expect(params(link).get('pl')).toBe('saldun');
      const again = parseUrlState(link);
      expect(again.harbour.place).toBe('saldun');
      expect(serializeUrlState(again)).toBe(link);
    });

    it('opens an exercise link as a plain link: the real area has no exercises', () => {
      const state = parseUrlState('?ar=trogir&m=exercise&ex=points-of-sail');
      expect(state.appMode).not.toBe('exercise');
      expect(state.exercise).toBeNull();
      expect(parseUrlState('?ar=trogir&m=exercise').appMode).not.toBe('exercise');
    });

    it('falls back to Trogir for a place of the other area', () => {
      expect(parseUrlState('?ar=trogir&pl=open').harbour.place).toBe('trogir');
    });

    it('keeps a position on the map and drops one off it', () => {
      const kept = parseUrlState('?ar=trogir&pe=12000.5&pn=-8000');
      expect(kept.boat.eastM).toBe(12000.5);
      expect(kept.boat.northM).toBe(-8000);
      const off = parseUrlState('?ar=trogir&pe=40000&pn=0');
      expect(off.boat.eastM).toBe(0);
      expect(off.boat.northM).toBe(0);
    });

    it('writes no position for an open-water place', () => {
      const state = parseUrlState('?ar=trogir&pl=channel');
      const channel = trogir.places.find((p) => p.id === 'channel');
      expect(state.boat.eastM).toBe(channel?.eastM);
      const link = serializeUrlState(state);
      expect(params(link).get('pl')).toBe('channel');
      expect(params(link).has('pe')).toBe(false);
      expect(params(link).has('pn')).toBe(false);
    });
  });
});
