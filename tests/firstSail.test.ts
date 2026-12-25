import { describe, expect, it } from 'vitest';
import { firstSailPilot } from '../src/app/exercisePilots';
import { initialState, reduce, type AppState } from '../src/app/store';
import { exerciseStartLink, parseUrlState } from '../src/app/urlState';
import { roseShown } from '../src/app/windRose';
import { mpsToKn } from '../src/model/angles';
import { asternAngleDeg } from '../src/render3d/cameraPresets';
import { SCENE } from '../src/render3d/sceneConfig';
import {
  circleFromBoat,
  exerciseDef,
  stepTargets,
  twaSignedDeg,
  type ExerciseDef,
} from '../src/model/exercises';

// M161 (First sail, PHASE_DESKTOP2_SPEC section 10).
const def = exerciseDef('first-sail') as ExerciseDef;
const BUOY = 'buoy';

function started(): AppState {
  const setup = parseUrlState(exerciseStartLink('first-sail', initialState(), 'easy'));
  return reduce(setup, { type: 'exercise', command: 'start' });
}
const sheet = (s: AppState, pct: number): AppState =>
  reduce(s, { type: 'setControls', values: { ctl_mainsheet: pct } });
const goOn = (s: AppState): AppState => reduce(s, { type: 'setPaused', paused: false });
const kn = (s: AppState): number => mpsToKn(s.boat.speedMps);
function run(s: AppState, seconds: number, act: (s: AppState) => AppState = (x) => x): AppState {
  let now = s;
  for (let t = 0; t < seconds; t += 0.05) now = reduce(act(now), { type: 'step', dt: 0.05 });
  return now;
}
/** The good run up to the moment step `index` (from 0) begins: time stands still, its card is up. */
function atStep(index: number): AppState {
  const pilot = firstSailPilot();
  let s = started();
  for (let i = 0; i < 20 * 400 && s.exercise?.step !== index; i += 1) {
    if (s.exercise?.stepPause) s = goOn(s);
    s = reduce(pilot(s, i / 20), { type: 'step', dt: 0.05 });
  }
  expect(s.exercise?.step).toBe(index);
  return s;
}

describe('M161 First sail: the mainsheet is the accelerator and the brake', () => {
  it('PT-03 with the sheet right out the sail flaps and she hardly moves', () => {
    expect(Math.abs(kn(run(started(), 20)))).toBeLessThan(1);
  });

  it('about 30 % gets her going within half a minute, from 25 % to 50 %', () => {
    for (const pct of [25, 30, 40, 50]) {
      const s = run(sheet(started(), pct), 35);
      expect(s.exercise?.step, `${pct} %`).toBe(1);
    }
  });

  it('PT-23 pulled in as hard as it goes she stays slow, and the card says why', () => {
    const s = run(sheet(started(), 0), 40);
    expect(kn(s)).toBeLessThan(2);
    expect(s.exercise).toMatchObject({ status: 'mistake', mistake: { mistakeId: 'too-tight' } });
  });

  it('PT-49 let go at five knots she glides on: more than 60 m until she is under 2 knots', () => {
    // The pilot steers at the buoy; it lets the sheet go 95 m before it.
    const pilot = firstSailPilot();
    let fast = goOn(atStep(3));
    while (fast.boat.eastM > -100) {
      fast = reduce(pilot(fast, 0), { type: 'step', dt: 0.05 });
    }
    expect(kn(fast)).toBeGreaterThan(4.8);
    let s = sheet(fast, 100);
    while (kn(s) > 2) s = reduce(s, { type: 'step', dt: 0.05 });
    expect(
      Math.hypot(s.boat.eastM - fast.boat.eastM, s.boat.northM - fast.boat.northM),
    ).toBeGreaterThan(60);
  });
});

describe('M161 time stops between the steps, and two steps start afresh', () => {
  it('stops after a step without the option, and Next goes on', () => {
    const s = atStep(1);
    expect(s.exercise?.options.pauseOnStep).toBe(false);
    expect(s).toMatchObject({ paused: true, exercise: { stepPause: true, step: 1 } });
    expect(run(s, 5).boat).toEqual(s.boat);
    expect(run(goOn(s), 1).boat).not.toEqual(s.boat);
  });

  it('step 4 puts her back at rest at the start, bow to the buoy, wind from starboard', () => {
    const s = atStep(3);
    expect(s.boat).toMatchObject({ eastM: 0, northM: 0, headingDeg: 270, speedMps: 0 });
    expect(s.controls).toMatchObject({ ctl_mainsheet: 100, ctl_rudder: 0 });
    expect(twaSignedDeg(s)).toBeCloseTo(60);
    expect(s).toMatchObject({ paused: true, exercise: { stepPause: true, status: 'running' } });
  });

  it('step 5 is the same with the wind from port', () => {
    const s = atStep(4);
    expect(s.boat).toMatchObject({ eastM: 0, northM: 0, headingDeg: 270, speedMps: 0 });
    expect(twaSignedDeg(s)).toBeCloseTo(-60);
    expect(s.wind.twsKn).toBeCloseTo(12);
  });

  it('keeps the viewer’s settings and camera, and app time never runs backwards', () => {
    const before = atStep(2);
    const looked = reduce(before, { type: 'setCameraPreset', preset: 'top' });
    const pilot = firstSailPilot();
    let s = goOn(looked);
    let last = s.rig.timeS;
    while (s.exercise?.step === 2) {
      s = reduce(pilot(s, 0), { type: 'step', dt: 0.05 });
      expect(s.rig.timeS).toBeGreaterThanOrEqual(last);
      last = s.rig.timeS;
    }
    expect(s.camera.preset).toBe('top');
    expect(s.settings).toEqual(looked.settings);
  });

  it('Back returns to the step’s own start, not to where step 3 ended', () => {
    const s = run(goOn(atStep(3)), 30, (x) => sheet(x, 30));
    expect(s.boat.eastM).toBeLessThan(-20);
    const back = reduce(s, { type: 'exercise', command: { back: 3 } });
    expect(back.boat).toMatchObject({ eastM: 0, northM: 0, headingDeg: 270, speedMps: 0 });
    expect(back.exercise).toMatchObject({ step: 3, status: 'running' });
  });
});

describe('M161 the view from behind', () => {
  it('keeps the sailing words of the wind ring off the water', () => {
    const s = atStep(1);
    expect(roseShown(s)).toBe(false);
    expect(roseShown({ ...s, exercise: null })).toBe(true);
  });

  const max = SCENE.camera.asternView.targetMaxDeg;

  it('stands a little to the wind’s side of dead astern', () => {
    expect(asternAngleDeg(1, undefined)).toBe(-asternAngleDeg(-1, undefined));
    expect(asternAngleDeg(1, 0)).toBeGreaterThan(0);
  });

  it('turns so that the buoy is never further than the limit from the middle', () => {
    for (const side of [-1, 1] as const) {
      for (const off of [-40, -15, 0, 15, 40]) {
        expect(Math.abs(off + asternAngleDeg(side, off))).toBeLessThanOrEqual(max + 1e-9);
      }
    }
    // Step 2: the buoy 15° to starboard, the wind from starboard: still to the right of the middle.
    expect(15 + asternAngleDeg(1, 15)).toBeCloseTo(max);
  });
});

describe('M161 the buoy', () => {
  it('a wheel left alone in step 2 is told to steer, not to let go earlier', () => {
    const s = run(goOn(atStep(1)), 120, (x) => x);
    expect(s.exercise).toMatchObject({ status: 'mistake', mistake: { mistakeId: 'off-buoy' } });
  });

  it('sailing past it stops the run and says so', () => {
    const pilot = firstSailPilot();
    let s = goOn(atStep(3));
    for (let i = 0; i < 20 * 120 && s.exercise?.status === 'running'; i += 1) {
      const near = Math.hypot(s.boat.eastM + 200, s.boat.northM) < 100;
      s = reduce(near ? s : pilot(s, 0), { type: 'step', dt: 0.05 });
      s = sheet(s, 30);
    }
    expect(s.exercise).toMatchObject({ status: 'mistake', mistake: { mistakeId: 'past-buoy' } });
  });

  it('is seen from the boat as degrees off the bow and metres away', () => {
    const buoy = def.targets?.find((t) => t.id === BUOY);
    const seen = circleFromBoat(buoy, { eastM: 0, northM: 0, headingDeg: 255 });
    expect(seen?.offBowDeg).toBeCloseTo(15);
    expect(seen?.starboardDeg).toBeCloseTo(15);
    expect(seen?.distanceM).toBeCloseTo(200);
    expect(circleFromBoat(buoy, { eastM: 0, northM: 0, headingDeg: 90 })?.offBowDeg).toBeCloseTo(
      180,
    );
    expect(circleFromBoat({ id: 'b', shape: 'berth' }, initialState().boat)).toBeNull();
    expect(circleFromBoat(undefined, initialState().boat)).toBeNull();
  });

  it('every step says what to reach, in the lesson’s own words', () => {
    expect(def.steps.map((step) => stepTargets(def, step).map((row) => row.kind))).toEqual([
      ['speed'],
      ['bowTo'],
      ['control', 'speed'],
      ['distance', 'speed'],
      ['distance', 'speed'],
    ]);
  });
});
