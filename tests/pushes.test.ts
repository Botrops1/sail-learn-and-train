import { describe, expect, it } from 'vitest';
import {
  createSmoothPushes,
  createWhyLine,
  pushesNow,
  pushKg,
  whyInput,
  type Pushes,
  type WhyInput,
} from '../src/app/pushes';
import { createStore, type AppState } from '../src/app/store';
import { boat } from '../src/model/boat';
import { parseUrlState } from '../src/app/urlState';
import { forceArrows, metresPerNewton } from '../src/render3d/forceArrows';

/** She sails for a while with the wind held, the sails as given. */
function sailed(query: string, sheetPct?: number, seconds = 40): AppState {
  const store = createStore(parseUrlState(`${query}&sea=flat&ap=wind&hdg=0`));
  if (sheetPct !== undefined)
    store.dispatch({ type: 'setControls', values: { ctl_mainsheet: sheetPct } });
  for (let t = 0; t < seconds; t += 0.05) store.dispatch({ type: 'step', dt: 0.05 });
  return store.getState();
}
const pushes = (state: AppState): Pushes => {
  const now = pushesNow(state);
  if (!now) throw new Error('no pushes');
  return now;
};
const BEST = '?ms=22&js=30&wd=60&ws=14';

const input = (changes: Partial<WhyInput> = {}): WhyInput => ({
  sheetPct: 22,
  heelDeg: 5,
  speedMps: 4,
  mainPulls: true,
  timeS: 0,
  ...changes,
});
/** The line once each picture has stood for a while. */
function lineAfterRest() {
  const line = createWhyLine();
  let timeS = 0;
  return (now: Pushes, changes: Partial<WhyInput>) => {
    line(now, input({ ...changes, timeS: (timeS += 2) }));
    return line(now, input({ ...changes, timeS: (timeS += 2) }));
  };
}

describe('what pushes her (PHASE_DESKTOP_SPEC 11)', () => {
  it("shows the model's own sail forces, and the keel's as the sideways push turned round", () => {
    for (const wd of [60, -60, 100, 150]) {
      const state = sailed(`?ms=40&js=40&wd=${wd}&ws=14`, undefined, 5);
      const now = pushes(state);
      expect(now.forwardN).toBe(state.motion?.forces.driveN);
      expect(Math.abs(now.sidewaysN)).toBe(state.motion?.forces.sideN);
      // To leeward: away from the side the wind comes over.
      expect(Math.sign(now.sidewaysN)).toBe(-Math.sign(wd));
      expect(now.keelN).toBe(-now.sidewaysN);
    }
  });

  it('PT-47: too slow for the keel to grip, it has no arrow and the line says so', () => {
    const now = pushes(sailed(`${BEST}&bs=0.5`, undefined, 0.1));
    expect(now.keelHolds).toBe(false);
    expect(now.keelN).toBe(0);
    expect(now.sidewaysN).not.toBe(0);
    expect(createWhyLine()(now, input({ speedMps: 0.25 }))).toBe('slow');
  });

  it('a keel that holds lets go only well below the speed at which it took hold', () => {
    const state = sailed(BEST, undefined, 0.1);
    const grip = boat.physics.lowSpeed.windageFadeSpeedMps;
    const at = (share: number, held: boolean) =>
      pushesNow({ ...state, boat: { ...state.boat, speedMps: grip * share } }, held)?.keelHolds;
    expect(at(1.01, false)).toBe(true);
    expect(at(0.9, true)).toBe(true);
    expect(at(0.9, false)).toBe(false);
    expect(at(0.7, true)).toBe(false);
  });

  it('at 14 knots and 60 degrees about 440 kg forward and 710 kg sideways', () => {
    const now = pushes(sailed(BEST));
    expect(pushKg(now.forwardN)).toBeGreaterThan(380);
    expect(pushKg(now.forwardN)).toBeLessThan(500);
    expect(pushKg(now.sidewaysN)).toBeGreaterThan(620);
    expect(pushKg(now.sidewaysN)).toBeLessThan(800);
  });

  it('easing the main shortens the sideways arrow and she stands up, from close-hauled to a broad reach', () => {
    for (const [wd, sheet] of [
      [45, 10],
      [60, 22],
      [90, 35],
      [120, 50],
      [135, 70],
      [-60, 22],
      [-120, 50],
    ] as const) {
      const query = `?ms=${sheet}&js=30&wd=${wd}&ws=14`;
      const before = sailed(query);
      const after = sailed(query, sheet + 20);
      const length = (state: AppState) =>
        Math.abs(forceArrows(pushes(state)).find(({ id }) => id === 'sideways')?.length ?? 0);
      expect(length(after), `${wd}`).toBeLessThan(length(before) * 0.93);
      expect(Math.abs(after.boat.heelDeg), `${wd}`).toBeLessThan(Math.abs(before.boat.heelDeg) - 1);
    }
  });

  it('one scale for all three arrows, equal and opposite across the boat', () => {
    const now: Pushes = {
      forwardN: 4000,
      sidewaysN: -8000,
      keelN: 8000,
      sailsAt: { x: 1, y: 8 },
      keelHolds: true,
    };
    const [forward, sideways, keel] = forceArrows(now);
    expect(forward?.length).toBeCloseTo(4000 * metresPerNewton());
    expect(sideways?.length).toBeCloseTo(-2 * (forward?.length ?? 0));
    expect(keel?.length).toBeCloseTo(-(sideways?.length ?? 0));
    expect(keel?.from[1]).toBeLessThan(0);
  });

  it('more wind, more push, a longer arrow, and it still fits the picture', () => {
    let last = 0;
    for (const ws of [8, 14, 20, 26]) {
      const now = pushes(sailed(`?ms=22&js=30&wd=60&ws=${ws}`));
      const length = Math.abs(forceArrows(now).find(({ id }) => id === 'sideways')?.length ?? 0);
      expect(length, `${ws} kn`).toBeGreaterThan(last);
      last = length;
    }
    expect(last).toBeLessThan(11);
  });

  it('the picture follows within about half a second and starts at once', () => {
    const smooth = createSmoothPushes();
    const at = (n: number): Pushes => ({
      forwardN: n,
      sidewaysN: n,
      keelN: -n,
      sailsAt: { x: 0, y: 0 },
      keelHolds: true,
    });
    expect(smooth(at(1000), 10)?.forwardN).toBe(1000);
    const half = smooth(at(2000), 10.5);
    expect(half?.forwardN).toBeGreaterThan(1550);
    expect(half?.forwardN).toBeLessThan(1700);
    expect(half?.keelN).toBe(-(half?.sidewaysN ?? 0));
    // Paused: nothing moves. Switched off and on: no memory.
    expect(smooth(at(5000), 10.5)?.forwardN).toBe(half?.forwardN);
    // The keel lets go: its arrow shrinks, it does not vanish at once.
    const going = smooth({ ...at(2000), keelHolds: false, keelN: 0 }, 11);
    expect(Math.abs(going?.keelN ?? 0)).toBeGreaterThan(300);
    expect(Math.abs(going?.keelN ?? 0)).toBeLessThan(1000);
    expect(smooth({ ...at(2000), keelHolds: false, keelN: 0 }, 15)?.keelN).toBeCloseTo(0, -1);
    smooth(null, 16);
    expect(smooth(at(300), 17)?.forwardN).toBe(300);
  });

  it('says she stands up only after the main was eased and she did', () => {
    const line = lineAfterRest();
    const at = (n: number): Pushes => ({
      forwardN: 4000,
      sidewaysN: -n,
      keelN: n,
      sailsAt: { x: 0, y: 0 },
      keelHolds: true,
    });
    expect(line(at(7000), { sheetPct: 22, heelDeg: 20 })).toBe('try');
    // A lull, the sheet untouched: not his doing.
    expect(line(at(5000), { sheetPct: 22, heelDeg: 14 })).toBe('try');
    expect(line(at(6900), { sheetPct: 40, heelDeg: 20 })).toBe('try');
    expect(line(at(5000), { sheetPct: 40, heelDeg: 14 })).toBe('eased');
    expect(line(at(7000), { sheetPct: 22, heelDeg: 20 })).toBe('try');
    expect(line({ ...at(0), forwardN: 0 }, { sheetPct: 22, heelDeg: 0 })).toBe('none');
  });

  it('another line comes only when it has been true for a second', () => {
    const line = createWhyLine();
    const now = pushes(sailed(BEST));
    const slow = { ...now, keelHolds: false };
    expect(line(now, input({ timeS: 0 }))).toBe('try');
    expect(line(slow, input({ timeS: 1 }))).toBe('try');
    expect(line(now, input({ timeS: 1.5 }))).toBe('try');
    expect(line(slow, input({ timeS: 2 }))).toBe('try');
    expect(line(slow, input({ timeS: 3.1 }))).toBe('slow');
  });

  it('proposes to ease only where that shows, and never says she goes forward when she does not', () => {
    const said = (state: AppState) => createWhyLine()(pushes(state), whyInput(state));
    expect(said(sailed(BEST))).toBe('try');
    // The main flaps already; it is all the way out; it is furled.
    expect(said(sailed('?ms=60&js=30&wd=60&ws=14'))).toBe('holds');
    expect(said(sailed('?ms=100&js=30&wd=135&ws=14'))).toBe('holds');
    expect(said(sailed('?ms=22&js=30&wd=60&ws=14&mf=0'))).toBe('holds');
    expect(said(sailed('?ms=100&js=60&wd=175&ws=14'))).toBe('behind');
    // Head to wind with way on; going backwards.
    expect(said(sailed('?ms=22&js=30&wd=0&ws=20&bs=5.6', undefined, 0.3))).toBe('back');
    const astern = sailed(BEST, undefined, 0.1);
    expect(said({ ...astern, boat: { ...astern.boat, speedMps: -2 } })).toBe('astern');
  });
});
