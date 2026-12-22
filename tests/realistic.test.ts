import { describe, expect, it } from 'vitest';
import { walkSecondsLeft } from '../src/model/people';
import { walkThere } from './motionHelpers';
import { initialState, reduce, type Action, type AppState } from '../src/app/store';
import { parseUrlState, serializeUrlState } from '../src/app/urlState';
import { boat } from '../src/model/boat';
import { trimState } from '../src/model/trim';
import type { Controls } from '../src/model/controls';
import {
  initialRealistic,
  isOpen,
  reduceRealistic,
  stepRealistic,
  tailSpec,
  tailSpecs,
  type RealisticAction,
  type StationId,
} from '../src/model/realistic';
import {
  capstanFactor,
  easesSmoothly,
  holdingForceN,
  motorCutOut,
  runningSpeedMps,
  winchSpeedMps,
} from '../src/model/winch';

/**
 * Realistic mode (PHASE1_SPEC 7.2.2, M4b): rules PT-15 … PT-19a from docs/PHYSICS_TRUTHS.md,
 * each test named after its rule id, plus the station, pause and furling rules of the spec.
 * The rules are not to be edited to match the code.
 */

const rm = boat.realisticMode;
const PORT = 'winch_primary_port';
const STBD = 'winch_primary_starboard';
/** Clutch keys (bank key + slot): Vang, Boom lift, Main outhaul, MAIN SHEET (port end). */
const VANG = 'b5';
const LIFT = 'b2';
const OUTHAUL = 'b3';
const MAIN_PORT = 'b4';
/** Bank A: Main sheet (starboard end), Main furling in / out, Genoa sheet. */
const MAIN_STBD = 'a1';
const FURL_IN = 'a2';
const FURL_OUT = 'a3';
const GENOA = 'a5';
const JIB_ROLL = 'r1';

/** A Realistic-mode app state for a link with these controls. */
function start(values: Partial<Controls>, station: StationId = 'port'): AppState {
  const state = initialState({
    controls: values,
    settings: { ropesMode: 'realistic' },
    boat: { mode: 'held' },
  });
  return act(state, { type: 'station', station });
}

/**
 * Actions through the store. A station change walks (M112): unless time is paused, the walk is
 * walked out, so these tests keep working the lines at the new station at once.
 */
function act(state: AppState, ...actions: RealisticAction[]): AppState {
  return actions.reduce((s, action) => {
    const next = reduce(s, { type: 'realistic', action });
    return action.type === 'station' && !next.paused ? walkThere(next) : next;
  }, state);
}

/** Runs the store's frame step at 60 fps for `seconds`. */
function run(state: AppState, seconds: number, every?: (s: AppState) => AppState): AppState {
  let s = state;
  for (let t = 0; t < seconds; t += 1 / 60) {
    if (every) s = every(s);
    s = reduce(s, { type: 'step', dt: 1 / 60 } satisfies Action);
  }
  return s;
}

/** Puts a tail on its winch with `turns` turns (negative: anticlockwise), tail in the hand. */
function onWinch(state: AppState, key: string, turns: number): AppState {
  const winch = tailSpec(key)?.winchId ?? '';
  let s = act(state, { type: 'onWinch', key });
  for (let i = 0; i < Math.abs(turns); i += 1) {
    s = act(s, { type: 'turn', winch, delta: turns > 0 ? 1 : -1 });
  }
  return s;
}

describe('Realistic mode data (hanse508.json → realisticMode, cockpitHardware)', () => {
  it('every clutch has a key, a station and its side’s winch (owner: each side on its own winch)', () => {
    const specs = tailSpecs();
    expect(specs.map((s) => s.key)).toEqual([
      'a1',
      'a2',
      'a3',
      'a4',
      'a5',
      'b1',
      'b2',
      'b3',
      'b4',
      'b5',
      'r1',
      'g1',
      'g2',
    ]);
    for (const spec of specs) {
      const side = spec.station === 'port' ? PORT : STBD;
      expect(spec.winchId, spec.key).toBe(side);
    }
    expect(tailSpec(JIB_ROLL)?.station).toBe('port');
    expect(tailSpec(GENOA)?.station).toBe('starboard');
  });

  it('halyards are static; every other clutch moves its control with rope at a known rate', () => {
    for (const spec of tailSpecs()) {
      if (spec.ropeId.endsWith('halyard')) {
        expect(spec.controlId, spec.key).toBeNull();
        continue;
      }
      expect(spec.controlId, spec.key).not.toBeNull();
      expect(spec.metresPerPct, spec.key).toBeGreaterThan(0);
    }
    // The furl tails and the outhaul work against each other (PT-12).
    expect(tailSpec(FURL_IN)?.payOutSign).toBe(1);
    expect(tailSpec(FURL_OUT)?.payOutSign).toBe(-1);
    expect(tailSpec(OUTHAUL)?.payOutSign).toBe(-1);
  });

  it('values are sane: cut-out below the fighting load, restart below the cut-out', () => {
    const w = rm.electricWinch;
    expect(rm.loads.fightingN).toBeGreaterThan(w.cutOutLoadN);
    expect(w.restartBelowFraction).toBeGreaterThan(0);
    expect(w.restartBelowFraction).toBeLessThan(1);
    expect(w.slowestFraction).toBeGreaterThan(0);
    expect(w.slowestFraction).toBeLessThan(1);
    expect(rm.capstan.maxTurns).toBe(5);
  });
});

describe('PT-15 closed clutch', () => {
  it('PT-15 a closed clutch holds a loaded rope: nothing runs, easing says "open the clutch"', () => {
    let s = start({ ctl_wind_dir: 90, ctl_wind_speed: 20, ctl_jib_sheet: 30 }, 'starboard');
    s = run(s, 1);
    expect(s.controls.ctl_jib_sheet).toBe(30);
    s = act(s, { type: 'ease', key: GENOA, metres: 0.5 });
    expect(s.realistic.notice?.key).toBe('clutchClosed');
    s = run(s, 1);
    expect(s.controls.ctl_jib_sheet).toBe(30);
  });

  it('PT-15 the winch pulls a rope in through a closed clutch, never out', () => {
    let s = start({ ctl_wind_dir: 90, ctl_wind_speed: 12, ctl_vang: 50 });
    s = onWinch(s, VANG, 3);
    s = act(
      s,
      { type: 'selfTailer', winch: PORT, into: true },
      { type: 'button', winch: PORT, held: true },
    );
    s = run(s, 0.5);
    expect(s.controls.ctl_vang).toBeLessThan(45);
    expect(s.realistic.open[VANG]).toBeUndefined();
    // Easing through the closed clutch is refused.
    s = act(
      s,
      { type: 'button', winch: PORT, held: false },
      { type: 'selfTailer', winch: PORT, into: false },
    );
    const before = s.controls.ctl_vang;
    s = act(s, { type: 'ease', key: VANG, metres: 1 });
    expect(s.realistic.notice?.key).toBe('clutchClosed');
    s = run(s, 1);
    expect(s.controls.ctl_vang).toBe(before);
  });
});

describe('PT-16 turns on the winch', () => {
  it('PT-16 each turn multiplies the hold by about 3.5 (μ = 0.2): 3.5, 12, 43, 150, 530', () => {
    const factors = [1, 2, 3, 4, 5].map((n) => capstanFactor(n));
    [3.5, 12.3, 43.4, 152, 535].forEach((expected, i) => {
      expect(factors[i] ?? 0).toBeCloseTo(expected, expected < 100 ? 0 : -1);
    });
    for (let n = 1; n < 5; n += 1) {
      expect(capstanFactor(n + 1) / capstanFactor(n)).toBeCloseTo(3.51, 1);
    }
    // The self-tailer's jaw grips at least as well as a hand (M4b review).
    expect(holdingForceN(3, 'selfTailer')).toBeGreaterThanOrEqual(holdingForceN(3, 'hand'));
  });

  it('PT-16 jib sheet at 24 kn, tail in hand: 2 turns slip when the clutch opens, 3 turns hold', () => {
    const base = start({ ctl_wind_dir: 90, ctl_wind_speed: 24, ctl_jib_sheet: 30 }, 'starboard');
    const two = run(act(onWinch(base, GENOA, 2), { type: 'clutch', key: GENOA, open: true }), 0.1);
    expect(two.controls.ctl_jib_sheet).toBeGreaterThan(35);
    expect(two.realistic.reports[GENOA]?.note).toBe('slipping');
    const three = run(act(onWinch(base, GENOA, 3), { type: 'clutch', key: GENOA, open: true }), 1);
    expect(three.controls.ctl_jib_sheet).toBe(30);
    expect(three.realistic.reports[GENOA]?.motion).toBe('held');
  });

  it('PT-16 at 12 kn, 2 turns ease smoothly by hand; 4 turns ease in jerks ("take a turn off")', () => {
    const base = start({ ctl_wind_dir: 90, ctl_wind_speed: 12, ctl_jib_sheet: 30 }, 'starboard');
    const easeFor = (turns: number) => {
      let s = act(onWinch(base, GENOA, turns), { type: 'clutch', key: GENOA, open: true });
      s = run(s, 0.1);
      expect(s.controls.ctl_jib_sheet, `${turns} turns hold`).toBe(30);
      const values: number[] = [];
      s = run(s, 1.2, (x) => {
        values.push(x.controls.ctl_jib_sheet);
        return act(x, { type: 'ease', key: GENOA, metres: 0.02 });
      });
      return { s, values };
    };
    const smooth = easeFor(2);
    expect(smooth.s.controls.ctl_jib_sheet).toBeGreaterThan(40);
    expect(smooth.s.realistic.reports[GENOA]?.note).toBeNull();
    // Smooth: the sheet moves on every frame once it has started.
    const stalls = smooth.values.slice(2).filter((v, i) => v === smooth.values[i + 1]).length;
    expect(stalls).toBe(0);

    const jerky = easeFor(4);
    expect(jerky.s.controls.ctl_jib_sheet).toBeGreaterThan(30);
    expect(jerky.s.realistic.reports[GENOA]?.note).toBe('grabby');
    const still = jerky.values.slice(1).filter((v, i) => v === jerky.values[i]).length;
    expect(still).toBeGreaterThan(10);
    expect(easesSmoothly(1000, 2)).toBe(true);
    expect(easesSmoothly(1000, 4)).toBe(false);
  });
});

describe('PT-17 winches turn one way', () => {
  it('PT-17 a rope wrapped anticlockwise is not held: it runs out ("wrapped the wrong way")', () => {
    const base = start({ ctl_wind_dir: 90, ctl_wind_speed: 20, ctl_jib_sheet: 30 }, 'starboard');
    let s = onWinch(base, GENOA, -3);
    expect(s.realistic.winches[STBD]?.turns).toBe(-3);
    expect(capstanFactor(-3)).toBe(1);
    s = run(act(s, { type: 'clutch', key: GENOA, open: true }), 0.1);
    expect(s.controls.ctl_jib_sheet).toBeGreaterThan(35);
    expect(s.realistic.reports[GENOA]?.note).toBe('wrongWay');
    // The same turns clockwise hold it.
    const right = run(act(onWinch(base, GENOA, 3), { type: 'clutch', key: GENOA, open: true }), 1);
    expect(right.controls.ctl_jib_sheet).toBe(30);
  });

  it('PT-17 the winch button cannot haul a rope wrapped the wrong way', () => {
    let s = start({ ctl_wind_dir: 90, ctl_wind_speed: 12, ctl_vang: 50 });
    s = act(onWinch(s, VANG, -3), { type: 'button', winch: PORT, held: true });
    s = run(s, 1);
    expect(s.controls.ctl_vang).toBe(50);
    expect(s.realistic.reports[VANG]?.note).toBe('wrongWay');
  });
});

describe('PT-18 opening a loaded clutch with the rope off the winch', () => {
  it('PT-18 at 20 kn the jib sheet runs out fast; at 4 kn it barely moves', () => {
    const open = (speed: number) =>
      run(
        act(start({ ctl_wind_dir: 90, ctl_wind_speed: speed, ctl_jib_sheet: 30 }, 'starboard'), {
          type: 'clutch',
          key: GENOA,
          open: true,
        }),
        1,
      );
    const strong = open(20);
    expect(strong.controls.ctl_jib_sheet).toBeGreaterThan(90);
    const light = open(4);
    expect(light.controls.ctl_jib_sheet - 30).toBeLessThan(2);
    expect(runningSpeedMps(3000, 0)).toBeGreaterThan(10 * runningSpeedMps(150, 0));
  });

  it('PT-18 the main sheet runs and the boom flies out in about a second, then the rope stops', () => {
    let s = start({ ctl_wind_dir: 90, ctl_wind_speed: 20, ctl_mainsheet: 30 }, 'starboard');
    const before = Math.abs(s.rig.solution.thetaDeg);
    s = act(s, { type: 'clutch', key: MAIN_STBD, open: true });
    s = run(s, 1.5);
    expect(Math.abs(s.rig.solution.thetaDeg)).toBeGreaterThan(before + 25);
    expect(s.realistic.reports[MAIN_STBD]?.motion).not.toBe('running');
    // The other end, held by its closed clutch, does not change that: one rope, two ends.
    expect(s.realistic.open[MAIN_PORT]).toBeUndefined();
  });

  it('PT-18 a slack rope does not run: head to wind, opening the main sheet clutch moves nothing', () => {
    let s = start({ ctl_wind_dir: 0, ctl_wind_speed: 12, ctl_mainsheet: 30 }, 'starboard');
    s = run(act(s, { type: 'clutch', key: MAIN_STBD, open: true }), 1);
    expect(s.controls.ctl_mainsheet).toBe(30);
  });
});

describe('PT-19a electric winch', () => {
  it('PT-19a the drum slows as the load grows and stops above the safe load', () => {
    const w = rm.electricWinch;
    const speeds = [0, 1000, 3000, 5000, w.cutOutLoadN - 1].map((load) =>
      winchSpeedMps(load, false),
    );
    for (let i = 1; i < speeds.length; i += 1) {
      expect(speeds[i] ?? 0).toBeLessThan(speeds[i - 1] ?? 0);
    }
    expect(speeds[0]).toBeCloseTo(w.noLoadSpeedMps, 6);
    expect(winchSpeedMps(w.cutOutLoadN + 1, false)).toBe(0);
  });

  it('PT-19a it cuts out above the safe load and restarts only when the load has dropped', () => {
    const cut = rm.electricWinch.cutOutLoadN;
    expect(motorCutOut(cut + 1, false)).toBe(true);
    expect(motorCutOut(cut - 1, false)).toBe(false);
    // Once off, it stays off just below the cut-out, and restarts clearly below it.
    expect(motorCutOut(cut - 1, true)).toBe(true);
    expect(motorCutOut(cut * 0.5, true)).toBe(false);
  });

  it('PT-19a winching against a fighting rope goes straight to the cut-out (vang vs topping lift)', () => {
    let s = start({ ctl_wind_speed: 0, ctl_topping_lift: 0, ctl_vang: 0 });
    expect(s.rig.solution.vang.state).toBe('fighting');
    s = onWinch(s, VANG, 4);
    s = act(
      s,
      { type: 'selfTailer', winch: PORT, into: true },
      { type: 'button', winch: PORT, held: true },
    );
    s = run(s, 1);
    expect(s.realistic.winches[PORT]?.cutOut).toBe(true);
    expect(s.realistic.reports[VANG]?.note).toBe('cutOutFighting');
    expect(s.controls.ctl_vang).toBe(0);
    // Letting go of the button resets it.
    s = act(s, { type: 'button', winch: PORT, held: false });
    expect(s.realistic.winches[PORT]?.cutOut).toBe(false);
  });

  /** The jib step of Setting the sails as How? says: JIB ROLL open (port), Genoa sheet on the winch (starboard). */
  function jibStep(jibFurl: number, rollOpen: boolean, sheet = 100): AppState {
    let s = start(
      { ctl_wind_dir: 45, ctl_wind_speed: 12, ctl_jib_furl: jibFurl, ctl_jib_sheet: sheet },
      'port',
    );
    s = run(s, 1);
    if (rollOpen) s = act(s, { type: 'clutch', key: JIB_ROLL, open: true });
    // The test is about the rope, not the walk (M112): he is at the winch at once, and the open
    // JIB ROLL has not yet let the wind unroll the jib, as when the exercise's How? is followed.
    s = reduce(s, { type: 'realistic', action: { type: 'station', station: 'starboard' } });
    s = { ...s, realistic: { ...s.realistic, walk: null } };
    s = onWinch(s, GENOA, 3);
    return act(
      s,
      { type: 'selfTailer', winch: STBD, into: true },
      { type: 'button', winch: STBD, held: true },
    );
  }

  it('issue #153 following How?: JIB ROLL open, the Genoa sheet winched: the jib unrolls, the winch does not cut out', () => {
    let s = jibStep(0, true);
    expect(s.rig.jibSolution.furled).toBe(true);
    let out = 0;
    for (let t = 0; t < 40; t += 1) {
      s = run(s, 1);
      expect(s.realistic.winches[STBD]?.cutOut, `t ${t}`).toBe(false);
      const note = s.realistic.reports[GENOA]?.note;
      expect(note === 'cutOutFighting' || note === 'slipping', `t ${t} ${note}`).toBe(false);
      out = s.rig.jibSolution.unfurled;
      // While the jib comes out, the sheet itself stays eased and the rope is seen moving.
      if (out < 0.9) {
        expect(s.controls.ctl_jib_sheet).toBeGreaterThan(99);
        expect(s.realistic.reports[GENOA]?.motion).toBe('hauling');
      }
      if (out >= 1) break;
    }
    expect(out).toBe(1);
    // Once it is out, hauling trims the sheet as usual, until the jib reads Good (the step's goal:
    // 90-100 % out and Good). The wind is 45 degrees off the bow (apparent wind on a close reach).
    let good = false;
    for (let t = 0; t < 200 && !good; t += 1) {
      s = run(s, 0.1);
      expect(s.realistic.winches[STBD]?.cutOut, `trim ${t}`).toBe(false);
      good = trimState('jib', s.rig, 45) === 'good';
    }
    expect(good).toBe(true);
    expect(s.rig.jibSolution.unfurled * 100).toBeGreaterThanOrEqual(90);
    expect(s.controls.ctl_jib_sheet).toBeLessThan(100);
  });

  it('issue #153 the Genoa sheet clutch open as well: the rope does not slip', () => {
    let s = jibStep(0, true);
    s = act(s, { type: 'clutch', key: GENOA, open: true });
    s = run(s, 5);
    expect(s.realistic.reports[GENOA]?.note).not.toBe('slipping');
    expect(s.realistic.reports[GENOA]?.motion).toBe('hauling');
    expect(s.rig.jibSolution.unfurled).toBeGreaterThan(0.05);
  });

  it('issue #153 with JIB ROLL closed the rolled jib is held: the sheet fights it and the winch cuts out (PT-19a)', () => {
    let s = jibStep(0, false);
    s = run(s, 3);
    expect(s.rig.jibSolution.sheet.state).toBe('fighting');
    expect(s.realistic.winches[STBD]?.cutOut).toBe(true);
    expect(s.realistic.reports[GENOA]?.note).toBe('cutOutFighting');
    expect(s.rig.jibSolution.unfurled).toBe(0);
  });

  it('PT-84 a partly rolled jib held by JIB ROLL is trimmed by its sheet: the winch pulls it in', () => {
    let s = jibStep(50, false);
    const eased = s.controls.ctl_jib_sheet;
    s = run(s, 3);
    expect(s.rig.jibSolution.furled).toBe(false);
    expect(s.rig.jibSolution.unfurled).toBeCloseTo(0.5, 2);
    expect(s.rig.jibSolution.sheet.state).not.toBe('fighting');
    expect(s.realistic.reports[GENOA]?.note).not.toBe('cutOutFighting');
    expect(s.controls.ctl_jib_sheet).toBeLessThan(eased - 5);
  });

  it('PT-19a hauling a light rope works, and stops at the end with the cut-out ("fully hauled")', () => {
    let s = start({ ctl_wind_dir: 90, ctl_wind_speed: 12, ctl_vang: 30 });
    s = onWinch(s, VANG, 3);
    s = act(
      s,
      { type: 'selfTailer', winch: PORT, into: true },
      { type: 'button', winch: PORT, held: true },
    );
    s = run(s, 3);
    expect(s.controls.ctl_vang).toBe(0);
    expect(s.realistic.winches[PORT]?.cutOut).toBe(true);
    expect(s.realistic.reports[VANG]?.note).toBe('cutOutEnd');
  });
});

describe('Realistic mode: stations, setup, pause (PHASE1_SPEC 7.2.2)', () => {
  it('one station at a time: clutches and winches elsewhere cannot be worked', () => {
    let s = start({}, 'port');
    s = act(s, { type: 'clutch', key: GENOA, open: true });
    expect(s.realistic.open[GENOA]).toBeUndefined();
    expect(s.realistic.notice?.key).toBe('notHere');
    s = act(s, { type: 'onWinch', key: GENOA });
    expect(s.realistic.winches[STBD]?.tail).toBeNull();
    s = act(
      s,
      { type: 'station', station: 'starboard' },
      { type: 'clutch', key: GENOA, open: true },
    );
    expect(s.realistic.open[GENOA]).toBe(true);
  });

  it('ropes elsewhere keep their state: a running rope keeps running after switching away', () => {
    let s = start({ ctl_wind_dir: 90, ctl_wind_speed: 20, ctl_jib_sheet: 30 }, 'starboard');
    s = act(s, { type: 'clutch', key: GENOA, open: true }, { type: 'station', station: 'port' });
    s = run(s, 0.5);
    expect(s.controls.ctl_jib_sheet).toBeGreaterThan(60);
  });

  it('walking to another station lets go of the winch button there: that winch stops', () => {
    let s = onWinch(start({ ctl_wind_dir: 90, ctl_wind_speed: 12, ctl_vang: 50 }, 'port'), VANG, 4);
    s = act(
      s,
      { type: 'selfTailer', winch: PORT, into: true },
      { type: 'button', winch: PORT, held: true },
    );
    s = run(s, 0.5);
    const vang = s.controls.ctl_vang;
    expect(vang).toBeLessThan(50);
    s = act(s, { type: 'station', station: 'starboard' });
    expect(s.realistic.winches[PORT]?.button).toBe(false);
    s = run(s, 1);
    expect(s.controls.ctl_vang).toBe(vang);
    // The finger lifted later (the release sent for the Port winch from Starboard) is harmless.
    s = act(s, { type: 'button', winch: PORT, held: false });
    expect(s.realistic.notice).toBeNull();
  });

  it('letting go of a winch button works from any station; pressing one does not', () => {
    // Port winch held down, user at Starboard (a state only an older version could reach).
    const atPort = [
      { type: 'onWinch', key: VANG },
      { type: 'turn', winch: PORT, delta: 1 },
      { type: 'button', winch: PORT, held: true },
    ] satisfies RealisticAction[];
    const held = {
      ...atPort.reduce((r, action) => reduceRealistic(r, action), initialRealistic()),
      station: 'starboard' as const,
    };
    expect(held.winches[PORT]?.button).toBe(true);
    expect(
      reduceRealistic(held, { type: 'button', winch: PORT, held: false }).winches[PORT]?.button,
    ).toBe(false);
    const idle = { ...initialRealistic(), station: 'starboard' as const };
    const pressed = reduceRealistic(idle, { type: 'button', winch: PORT, held: true });
    expect(pressed.winches[PORT]?.button).toBe(false);
    expect(pressed.notice?.key).toBe('notHere');
  });

  it('walking away also stops a hand easing a rope at the old station', () => {
    let s = onWinch(
      start({ ctl_wind_dir: 90, ctl_wind_speed: 12, ctl_jib_sheet: 30 }, 'starboard'),
      GENOA,
      2,
    );
    s = act(s, { type: 'clutch', key: GENOA, open: true }, { type: 'ease', key: GENOA, metres: 1 });
    expect(s.realistic.ease[GENOA]).toBe(1);
    s = act(s, { type: 'station', station: 'port' });
    expect(s.realistic.ease).toEqual({});
    s = run(s, 1);
    expect(s.controls.ctl_jib_sheet).toBe(30);
  });

  it('static ropes (halyards) are not worked; one rope per winch; the jaw needs turns', () => {
    let s = start({}, 'starboard');
    s = act(s, { type: 'clutch', key: 'a4', open: true });
    expect(s.realistic.notice?.key).toBe('staticRope');
    s = act(s, { type: 'onWinch', key: GENOA });
    expect(s.realistic.winches[STBD]?.tail).toBe(GENOA);
    s = act(s, { type: 'onWinch', key: MAIN_STBD });
    expect(s.realistic.notice?.key).toBe('winchBusy');
    s = act(s, { type: 'selfTailer', winch: STBD, into: true });
    expect(s.realistic.notice?.key).toBe('needTurns');
    s = act(
      s,
      { type: 'turn', winch: STBD, delta: 1 },
      { type: 'selfTailer', winch: STBD, into: true },
    );
    expect(s.realistic.winches[STBD]?.selfTailer).toBe(true);
    // Up to five turns either way.
    for (let i = 0; i < 8; i += 1) s = act(s, { type: 'turn', winch: STBD, delta: 1 });
    expect(s.realistic.winches[STBD]?.turns).toBe(5);
    s = act(s, { type: 'offWinch', winch: STBD });
    expect(s.realistic.winches[STBD]?.tail).toBeNull();
  });

  it('JIB ROLL goes on the port winch (owner), bank A on the starboard winch', () => {
    let s = start({}, 'port');
    s = act(s, { type: 'onWinch', key: JIB_ROLL });
    expect(s.realistic.winches[PORT]?.tail).toBe(JIB_ROLL);
  });

  it('Pause: nothing moves; what was prepared happens together on Resume', () => {
    let s = start({ ctl_wind_dir: 90, ctl_wind_speed: 20, ctl_jib_sheet: 30 }, 'starboard');
    s = reduce(s, { type: 'setPaused', paused: true });
    s = act(onWinch(s, MAIN_STBD, 0), { type: 'clutch', key: GENOA, open: true });
    s = act(s, { type: 'station', station: 'port' }, { type: 'clutch', key: VANG, open: true });
    const timeS = s.rig.timeS;
    s = run(s, 1);
    expect(s.controls.ctl_jib_sheet).toBe(30);
    expect(s.rig.timeS).toBe(timeS);
    expect(s.realistic.winches[STBD]?.tail).toBe(MAIN_STBD);
    s = run(reduce(s, { type: 'setPaused', paused: false }), 1);
    expect(s.controls.ctl_jib_sheet).toBeGreaterThan(60);
    expect(s.rig.timeS).toBeGreaterThan(timeS);
  });

  it('Pause works in Easy mode too: the rig stands still until Resume', () => {
    let s = initialState({
      controls: { ctl_wind_dir: 90, ctl_mainsheet: 0 },
      boat: { mode: 'held' },
    });
    s = reduce(s, { type: 'setPaused', paused: true });
    s = reduce(s, { type: 'setControls', values: { ctl_mainsheet: 80 } });
    const theta = s.rig.theta.value;
    s = run(s, 1);
    expect(s.rig.theta.value).toBe(theta);
    s = run(reduce(s, { type: 'setPaused', paused: false }), 1);
    expect(Math.abs(s.rig.theta.value)).toBeGreaterThan(Math.abs(theta) + 10);
  });

  it('Easy mode is untouched: the Realistic state does not move ropes there', () => {
    let s = initialState({
      controls: { ctl_wind_dir: 90, ctl_wind_speed: 20, ctl_jib_sheet: 30 },
      boat: { mode: 'held' },
    });
    s = act(
      s,
      { type: 'station', station: 'starboard' },
      { type: 'clutch', key: GENOA, open: true },
    );
    s = run(s, 1);
    expect(s.controls.ctl_jib_sheet).toBe(30);
  });
});

describe('Realistic mode: furling (PHASE1_SPEC 7.2.2, PT-12, PT-13)', () => {
  it('furling the main needs the "out" tail and the outhaul to run free (else the winch cuts out)', () => {
    let s = start({ ctl_wind_dir: 90, ctl_wind_speed: 12, ctl_main_furl: 100 }, 'starboard');
    s = onWinch(s, FURL_IN, 4);
    s = act(
      s,
      { type: 'selfTailer', winch: STBD, into: true },
      { type: 'button', winch: STBD, held: true },
    );
    s = run(s, 1);
    expect(s.controls.ctl_main_furl).toBe(100);
    expect(s.realistic.reports[FURL_IN]?.note).toBe('cutOutBlocked');
    expect(s.realistic.reports[FURL_IN]?.blockers.sort()).toEqual([OUTHAUL, FURL_OUT].sort());
    // Open both (the outhaul is at the port station), then the main rolls in.
    s = act(
      s,
      { type: 'button', winch: STBD, held: false },
      { type: 'clutch', key: FURL_OUT, open: true },
    );
    s = act(s, { type: 'station', station: 'port' }, { type: 'clutch', key: OUTHAUL, open: true });
    s = act(
      s,
      { type: 'station', station: 'starboard' },
      { type: 'button', winch: STBD, held: true },
    );
    s = run(s, 3);
    expect(s.controls.ctl_main_furl).toBeLessThan(90);
  });

  it('a released "in" furling tail lets the wind unroll the main slowly; the "out" tail hauls it out', () => {
    let s = start({ ctl_wind_dir: 90, ctl_wind_speed: 12, ctl_main_furl: 0 }, 'starboard');
    s = run(act(s, { type: 'clutch', key: FURL_IN, open: true }), 2);
    const byWind = s.controls.ctl_main_furl;
    expect(byWind).toBeGreaterThan(0);
    expect(byWind).toBeLessThan(5);
    s = onWinch(s, FURL_OUT, 3);
    s = act(
      s,
      { type: 'selfTailer', winch: STBD, into: true },
      { type: 'button', winch: STBD, held: true },
    );
    s = run(s, 2);
    expect(s.controls.ctl_main_furl - byWind).toBeGreaterThan(5);
  });

  it('PT-13 furling the jib pulls a free jib sheet out; with its clutch closed the furl stops', () => {
    const base = start({ ctl_wind_dir: 60, ctl_wind_speed: 12, ctl_jib_sheet: 30 }, 'port');
    const furl = (s: AppState) => {
      let x = onWinch(s, JIB_ROLL, 3);
      x = act(
        x,
        { type: 'selfTailer', winch: PORT, into: true },
        { type: 'button', winch: PORT, held: true },
      );
      return run(x, 15);
    };
    const blocked = furl(base);
    expect(blocked.controls.ctl_jib_furl).toBeGreaterThan(50);
    expect(blocked.controls.ctl_jib_sheet).toBe(30);
    expect(blocked.realistic.reports[JIB_ROLL]?.note).toBe('cutOutBlocked');
    expect(blocked.realistic.reports[JIB_ROLL]?.blockers).toEqual([GENOA]);

    let free = act(
      base,
      { type: 'station', station: 'starboard' },
      { type: 'clutch', key: GENOA, open: true },
    );
    free = act(free, { type: 'station', station: 'port' });
    free = furl(free);
    expect(free.controls.ctl_jib_furl).toBeLessThan(blocked.controls.ctl_jib_furl - 10);
    expect(free.controls.ctl_jib_sheet).toBeGreaterThan(30);
  });

  it('a released JIB ROLL line lets the wind unroll the jib', () => {
    let s = start({ ctl_wind_dir: 60, ctl_wind_speed: 12, ctl_jib_furl: 20, ctl_jib_sheet: 100 });
    s = run(act(s, { type: 'clutch', key: JIB_ROLL, open: true }), 2);
    expect(s.controls.ctl_jib_furl).toBeGreaterThan(20);
  });
});

describe('Realistic mode: pure reducer', () => {
  it('starts with every clutch closed and both winches empty', () => {
    const r = initialRealistic();
    expect(Object.keys(r.open)).toHaveLength(0);
    expect(Object.values(r.winches).every((w) => w.tail === null)).toBe(true);
    expect(reduceRealistic(r, { type: 'station', station: 'port' })).toBe(r);
  });

  it('easing with the tail in the self-tailer asks to take it out first', () => {
    let s = start({}, 'port');
    s = act(onWinch(s, LIFT, 2), { type: 'clutch', key: LIFT, open: true });
    s = act(
      s,
      { type: 'selfTailer', winch: PORT, into: true },
      { type: 'ease', key: LIFT, metres: 1 },
    );
    expect(s.realistic.notice?.key).toBe('inSelfTailer');
  });
});

describe('Realistic mode: robustness', () => {
  it('no NaN and controls stay in 0…100 with every clutch open, across winds and speeds', () => {
    for (const wind of [0, 45, 90, 135, 175, -60, -120]) {
      for (const speed of [0, 4, 12, 30]) {
        let s = start({ ctl_wind_dir: wind, ctl_wind_speed: speed }, 'port');
        for (const spec of tailSpecs().filter((t) => t.controlId)) {
          s = act(
            s,
            { type: 'station', station: spec.station },
            { type: 'clutch', key: spec.key, open: true },
          );
        }
        s = run(s, 1.5);
        for (const [id, value] of Object.entries(s.controls)) {
          expect(Number.isFinite(value), `${id} at ${wind}°/${speed} kn`).toBe(true);
        }
        for (const id of [
          'ctl_mainsheet',
          'ctl_jib_sheet',
          'ctl_vang',
          'ctl_topping_lift',
        ] as const) {
          expect(s.controls[id]).toBeGreaterThanOrEqual(0);
          expect(s.controls[id]).toBeLessThanOrEqual(100);
        }
        expect(Number.isFinite(s.rig.theta.value)).toBe(true);
        expect(Number.isFinite(s.rig.jibPhi.value)).toBe(true);
      }
    }
  }, 60_000);
});

describe('Realistic mode: dragging the rope back to its clutch (take off the winch)', () => {
  it('works with no turns on the drum, and only then; the button works at any time', () => {
    let s = start({ ctl_wind_dir: 90, ctl_wind_speed: 12 }, 'port');
    s = onWinch(s, VANG, 0);
    expect(s.realistic.winches[PORT]?.tail).toBe(VANG);
    // 0 turns: the gesture takes it off.
    const off = act(s, { type: 'offWinch', winch: PORT, needZeroTurns: true });
    expect(off.realistic.winches[PORT]?.tail).toBeNull();
    expect(off.realistic.notice).toBeNull();
    // With a turn on the drum: error, the rope stays on the winch.
    const turned = act(s, { type: 'turn', winch: PORT, delta: 1 });
    const refused = act(turned, { type: 'offWinch', winch: PORT, needZeroTurns: true });
    expect(refused.realistic.winches[PORT]?.tail).toBe(VANG);
    expect(refused.realistic.winches[PORT]?.turns).toBe(1);
    expect(refused.realistic.notice).toEqual({ key: 'turnsOn', tail: VANG });
    // Wrapped the wrong way counts as turns too.
    const wrong = act(
      s,
      { type: 'turn', winch: PORT, delta: -1 },
      { type: 'offWinch', winch: PORT, needZeroTurns: true },
    );
    expect(wrong.realistic.winches[PORT]?.tail).toBe(VANG);
    expect(wrong.realistic.notice?.key).toBe('turnsOn');
    // Take the turn off, then the gesture works.
    const done = act(
      refused,
      { type: 'turn', winch: PORT, delta: -1 },
      { type: 'offWinch', winch: PORT, needZeroTurns: true },
    );
    expect(done.realistic.winches[PORT]?.tail).toBeNull();
    // The button (no needZeroTurns) takes it off with turns on the drum.
    const button = act(turned, { type: 'offWinch', winch: PORT });
    expect(button.realistic.winches[PORT]?.tail).toBeNull();
  });
});

/**
 * M107: the gennaker's sheets on the aft winches (PHASE_RIGGING_SPEC 9). They are led straight to a
 * winch with no clutch: off the winch under load they run out; on it they hold. The Realistic
 * rules PT-16 and PT-18 are the ones that act; no new rule.
 */
describe('M107: gennaker sheets on the winches', () => {
  const PORT_SHEET = 'g1';
  const STBD_SHEET = 'g2';
  /** Wind over starboard (the sail is on port), the port sheet works; the sock is up. */
  function gennakerStart(station: StationId = 'port', sheet = 25): AppState {
    const state = initialState({
      controls: {
        ctl_wind_dir: 120,
        ctl_wind_speed: 12,
        ctl_mainsheet: 60,
        ctl_jib_furl: 0,
        ctl_gennaker_sheet: sheet,
        ctl_gennaker_sock: 100,
      },
      settings: { ropesMode: 'realistic' },
      boat: { mode: 'held' },
      gennaker: { stage: 4, side: -1, crossS: 0, crossFromDeg: 0 },
    });
    return act(state, { type: 'station', station });
  }

  it('the two leads have no clutch, the rest keep theirs; the sheet travel is 12.43 m', () => {
    for (const spec of tailSpecs()) {
      expect(spec.clutch, spec.key).toBe(![PORT_SHEET, STBD_SHEET].includes(spec.key));
    }
    for (const key of [PORT_SHEET, STBD_SHEET]) {
      const spec = tailSpec(key);
      expect(spec?.controlId).toBe('ctl_gennaker_sheet');
      expect((spec?.metresPerPct ?? 0) * 100).toBeCloseTo(12.43, 1);
      expect(Math.abs((spec?.metresPerPct ?? 0) * 100 - 12.43)).toBeLessThan(0.02);
    }
    expect(tailSpec(PORT_SHEET)?.station).toBe('port');
    expect(tailSpec(STBD_SHEET)?.station).toBe('starboard');
  });

  it('a line with no clutch is always open, and the clutch action leaves it alone', () => {
    const state = gennakerStart();
    const spec = tailSpec(PORT_SHEET);
    expect(spec && isOpen(state.realistic, spec)).toBe(true);
    expect(act(state, { type: 'clutch', key: PORT_SHEET, open: true })).toBe(state);
    expect(act(state, { type: 'clutch', key: PORT_SHEET, open: false })).toBe(state);
    expect(Object.keys(state.realistic.open)).not.toContain(PORT_SHEET);
  });

  it('below the step that leads the sheets to the winches, an action on one is not here', () => {
    for (const stage of [0, 1] as const) {
      const next = reduceRealistic(
        initialRealistic(),
        { type: 'onWinch', key: PORT_SHEET },
        boat,
        stage,
      );
      expect(next.notice?.key, `stage ${stage}`).toBe('notHere');
      expect(next.winches[PORT]?.tail).toBeNull();
    }
    const at2 = reduceRealistic(initialRealistic(), { type: 'onWinch', key: PORT_SHEET }, boat, 2);
    expect(at2.winches[PORT]?.tail).toBe(PORT_SHEET);
  });

  it('PT-18: off the winch the working sheet runs out under load', () => {
    let state = gennakerStart();
    expect(state.rig.gennaker.set).toBe(true);
    const before = state.controls.ctl_gennaker_sheet;
    state = run(state, 20);
    expect(state.controls.ctl_gennaker_sheet - before).toBeGreaterThanOrEqual(20);
    expect(state.realistic.reports[PORT_SHEET]?.note).not.toBe('noTurns');
  });

  it('PT-16: on the winch with three turns in the self-tailer it holds', () => {
    let state = onWinch(gennakerStart(), PORT_SHEET, 3);
    state = act(state, { type: 'selfTailer', winch: PORT, into: true });
    const before = state.controls.ctl_gennaker_sheet;
    state = run(state, 10);
    expect(Math.abs(state.controls.ctl_gennaker_sheet - before)).toBeLessThan(1);
  });

  it('the electric winch hauls the working sheet in', () => {
    let state = onWinch(gennakerStart('port', 60), PORT_SHEET, 3);
    state = act(state, { type: 'selfTailer', winch: PORT, into: true });
    state = act(state, { type: 'button', winch: PORT, held: true });
    const before = state.controls.ctl_gennaker_sheet;
    state = run(state, 4);
    expect(state.controls.ctl_gennaker_sheet).toBeLessThan(before - 2);
  });

  it('the lazy sheet can be wrapped and cranked, and moves nothing', () => {
    // The working sheet is held on the port winch; the user then works the lazy one at starboard.
    let state = onWinch(gennakerStart('port'), PORT_SHEET, 3);
    state = act(state, { type: 'selfTailer', winch: PORT, into: true });
    state = act(state, { type: 'station', station: 'starboard' });
    state = onWinch(state, STBD_SHEET, 3);
    state = act(state, { type: 'selfTailer', winch: STBD, into: true });
    state = act(state, { type: 'button', winch: STBD, held: true });
    const before = state.controls.ctl_gennaker_sheet;
    state = run(state, 5);
    expect(state.controls.ctl_gennaker_sheet).toBe(before);
    expect(state.realistic.reports[STBD_SHEET]?.loadN).toBe(0);
    expect(state.realistic.reports[STBD_SHEET]?.motion).toBe('held');
    expect(state.realistic.winches[STBD]?.drumAngle).not.toBe(0);
    // Cranked with the handle in its socket (1st gear): the same, the drum turns, nothing moves.
    let cranked = act(
      state,
      { type: 'station', station: 'port' },
      { type: 'handle', to: 'carry' },
      { type: 'station', station: 'starboard' },
      { type: 'handle', to: 'socket' },
      { type: 'button', winch: STBD, held: false },
    );
    const angle = cranked.realistic.winches[STBD]?.drumAngle ?? 0;
    cranked = act(cranked, { type: 'crank', turnsPerS: 1 });
    cranked = run(cranked, 5);
    expect(cranked.controls.ctl_gennaker_sheet).toBe(before);
    expect(cranked.realistic.reports[STBD_SHEET]?.loadN).toBe(0);
    expect(cranked.realistic.winches[STBD]?.drumAngle).not.toBe(angle);
    // Off the winch it does not run either: nothing pulls it.
    const off = run(gennakerStart('starboard'), 5);
    expect(off.realistic.reports[STBD_SHEET]?.motion).not.toBe('running');
  });

  it('a sheet link survives only while the sheets are led to the winches', () => {
    const base = '?mode=realistic&wd=120&ws=12&ms=60&jf=0&gx=p&gu=100&gs=25&held=1';
    const at4 = parseUrlState(`${base}&gn=4&wsb=g2.3.t`);
    const winch = at4.realistic.winches[STBD];
    expect(winch?.tail).toBe(STBD_SHEET);
    expect(winch?.turns).toBe(3);
    expect(winch?.selfTailer).toBe(true);
    expect(serializeUrlState(at4)).toContain('wsb=g2.3.t');
    const at1 = parseUrlState(`${base}&gn=1&wsb=g2.3.t`);
    expect(at1.realistic.winches[STBD]?.tail).toBeNull();
    // A lead is never in `co`.
    const co = parseUrlState(`${base}&gn=4&co=g1,a5`);
    expect(Object.keys(co.realistic.open)).toEqual(['a5']);
  });

  it('de-rigging the sheets below the winch step lets go of them', () => {
    let state = onWinch(gennakerStart(), PORT_SHEET, 2);
    expect(state.realistic.winches[PORT]?.tail).toBe(PORT_SHEET);
    state = reduce(state, { type: 'setControls', values: { ctl_gennaker_sock: 0 } });
    state = reduce(state, { type: 'gennaker', command: 'stow' });
    expect(state.realistic.winches[PORT]?.tail).toBeNull();
  });
});

describe('M112: the captain walks between the stations (PHASE_PEOPLE_SPEC 8.6)', () => {
  const ctx = { awaDeg: 40, helmSide: -1 as const };
  const walkingState = () =>
    reduceRealistic(initialRealistic(), { type: 'station', station: 'bow' }, boat, 0, ctx);

  it('5. a station change starts a walk; gestures are refused, letting go is not', () => {
    const s = walkingState();
    expect(s.station).toBe('bow');
    expect(s.walk).not.toBeNull();
    expect(Math.abs((s.walk?.lengthM ?? 0) - 16.317)).toBeLessThan(0.002);
    expect(s.walk?.nodes.slice(0, 2)).toEqual(['helm_p', 'aftCentre']);
    expect(s.walk?.nodes).toContain('binTop_s');

    const refused = reduceRealistic(s, { type: 'clutch', key: GENOA, open: true }, boat, 0, ctx);
    expect(refused.notice).toEqual({ key: 'walking', tail: GENOA });
    expect({ ...refused, notice: null }).toEqual({ ...s, notice: null });
    for (const action of [
      { type: 'button', winch: PORT, held: false },
      { type: 'pull', key: null },
      { type: 'crank', turnsPerS: 0 },
      { type: 'clearNotice' },
    ] as RealisticAction[]) {
      const next = reduceRealistic(s, action, boat, 0, ctx);
      expect(next.notice?.key, action.type).not.toBe('walking');
    }
    for (const action of [
      { type: 'button', winch: PORT, held: true },
      { type: 'pull', key: GENOA },
      { type: 'crank', turnsPerS: 1 },
      { type: 'ease', key: GENOA, metres: 1 },
    ] as RealisticAction[]) {
      expect(reduceRealistic(s, action, boat, 0, ctx).notice?.key, action.type).toBe('walking');
    }
    // The same station again changes nothing, walking or not.
    expect(reduceRealistic(s, { type: 'station', station: 'bow' }, boat, 0, ctx)).toBe(s);
  });

  it('6. the walk goes on in the step at 2 m/s and ends at the station', () => {
    const base = initialState({ settings: { ropesMode: 'realistic' }, boat: { mode: 'held' } });
    let real = walkingState();
    const first = stepRealistic(real, base.controls, base.rig, 1).state;
    expect(first.walk?.doneM).toBeCloseTo(2, 6);
    // Paused (dt 0): it stands still.
    expect(stepRealistic(real, base.controls, base.rig, 0).state.walk?.doneM).toBe(0);
    for (let i = 0; i < 100 && real.walk; i += 1) {
      real = stepRealistic(real, base.controls, base.rig, 0.5).state;
    }
    expect(real.walk).toBeNull();
    expect(real.station).toBe('bow');
    const clutch = reduceRealistic(real, { type: 'clutch', key: 'bl', open: true }, boat, 0, ctx);
    expect(clutch.notice?.key).not.toBe('walking');
  });

  it('7. without a walk context a station change acts at once', () => {
    const s = reduceRealistic(initialRealistic(), { type: 'station', station: 'bow' });
    expect(s.station).toBe('bow');
    expect(s.walk).toBeNull();
    // A walk held while in Easy ropes ends with the next (instant) station change.
    const held = reduceRealistic(walkingState(), { type: 'station', station: 'helm' });
    expect(held.station).toBe('helm');
    expect(held.walk).toBeNull();
  });

  it('8. the store walks in Realistic ropes only; a link and Reset never start mid-walk', () => {
    const state = initialState({
      settings: { ropesMode: 'realistic' },
      boat: { mode: 'held' },
    });
    const walking = reduce(state, {
      type: 'realistic',
      action: { type: 'station', station: 'mast' },
    });
    expect(walking.realistic.walk).not.toBeNull();
    expect(walking.realistic.station).toBe('mast');
    expect(walkThere(walking).realistic.walk).toBeNull();

    const loaded = reduce(walking, {
      type: 'load',
      state: parseUrlState('?mode=realistic&st=mast'),
    });
    expect(loaded.realistic.walk).toBeNull();
    expect(loaded.realistic.station).toBe('mast');
    expect(reduce(walking, { type: 'reset' }).realistic.walk).toBeNull();

    // Easy ropes: nothing would step a walk, so none starts.
    const easy = initialState({ boat: { mode: 'held' } });
    const moved = reduce(easy, { type: 'realistic', action: { type: 'station', station: 'mast' } });
    expect(moved.realistic.walk).toBeNull();
    expect(moved.realistic.station).toBe('mast');
  });

  it('9. the seconds left are rounded up', () => {
    const s = walkingState();
    expect(s.walk && walkSecondsLeft(s.walk)).toBe(9);
  });
});
