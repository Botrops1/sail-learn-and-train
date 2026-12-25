import { describe, expect, it } from 'vitest';
import { pilotFor, type Pilot } from '../src/app/exercisePilots';
import { createRunRecorder } from '../src/app/runRecorder';
import { createSpeedPicture, curveInput } from '../src/app/speedPicture';
import { initialState, reduce, type AppState } from '../src/app/store';
import { createTrimZones } from '../src/app/trimZones';
import { exerciseStartLink, parseUrlState } from '../src/app/urlState';
import { EXERCISES } from '../src/model/exercises';
import {
  curveKn,
  curveWords,
  hasGap,
  NOT_SAILED,
  parseSailed,
  sailedShare,
  searchCurve,
  withSailed,
  type CurvePoint,
  type Sailed,
} from '../src/model/speedPicture';
import { finish } from '../src/model/trimZone';

// M165 (PHASE_DESKTOP2_SPEC section 14): the speed picture.
const sailing = (search: string): AppState => parseUrlState(`?b=sailing&sea=flat&${search}`);
const curveIn = (kn: number): CurvePoint[] =>
  finish(searchCurve(curveInput(sailing(`wd=90&ws=${kn}`))));

/** What the green zones say is possible, on their own clock. */
function possibleKn(state: AppState): number | null {
  let ms = 0;
  const zones = createTrimZones(() => (ms += 0.01));
  for (let i = 0; i < 400; i += 1) zones.frame(state, (ms += 100), true);
  return zones.now().possibleKn;
}

describe('M165 the black line', () => {
  const curve = curveIn(12);

  it.each([-120, -60, 50, 90, 140, 170])('agrees with the green zones at %i degrees', (twa) => {
    const kn = possibleKn(sailing(`wd=${twa}&ws=12&ms=30&js=30`));
    expect(kn).not.toBeNull();
    expect(Math.abs((curveKn(curve, twa) ?? 0) - (kn ?? 0))).toBeLessThan(0.15);
  });

  // The zones start from where the sheets stand and may stay a little below; never above the line.
  it.each([
    [20, 100],
    [26, 100],
    [30, 50],
  ])(
    'agrees with the green zones in %i knots with %i %% of the sails',
    (kn, furl) => {
      const state = sailing(`wd=90&ws=${kn}&mf=${furl}&jf=${furl}`);
      const strong = finish(searchCurve(curveInput(state)));
      for (const twa of [50, 60, 90, 120]) {
        const zones = [
          [40, 40],
          [60, 90],
        ].map(([ms, js]) =>
          possibleKn(sailing(`wd=${twa}&ws=${kn}&mf=${furl}&jf=${furl}&ms=${ms}&js=${js}`)),
        );
        const most = Math.max(...zones.map((z) => z ?? 0));
        expect(Math.abs((curveKn(strong, twa) ?? 0) - most), `${twa} degrees`).toBeLessThan(0.3);
      }
    },
    20000,
  );

  it('PT-21: nobody sails straight into the wind; the wind from the side is fastest', () => {
    for (const deg of [0, 10, 20, 30]) expect(curveKn(curve, deg)).toBeNull();
    const words = curveWords(curve);
    expect(words?.fastest.course).toBe('beam_reach');
    expect(words?.slowest.course).toBe('run');
  });

  it('breaks off where she heels too far with this much sail', () => {
    const strong = curveIn(30);
    expect(curveKn(strong, 60)).toBeNull();
    expect(curveKn(strong, 100)).toBeGreaterThan(8);
    expect(hasGap(strong)).toBe(true);
    expect(hasGap(curve)).toBe(false);
    // Without wind there is no line to break off.
    expect(hasGap(curveIn(0))).toBe(false);
  });

  it('with both sails rolled in shows the full sails', () => {
    const input = curveInput(sailing('wd=90&ws=12&mf=0&jf=0'));
    expect(input.controls).toMatchObject({ ctl_main_furl: 100, ctl_jib_furl: 100 });
  });
});

describe('M165 the blue', () => {
  it('keeps the best share on each course and side, and says when nothing changed', () => {
    const once = withSailed(NOT_SAILED, [
      { twaDeg: 91, share: 0.8 },
      { twaDeg: -88, share: 0.5 },
      { twaDeg: 44, share: 1.2 },
    ]);
    expect(once.starboard[9]).toBe(0.8);
    expect(once.port[9]).toBe(0.5);
    expect(once.starboard[4]).toBe(1);
    expect(withSailed(once, [{ twaDeg: 90, share: 0.7 }])).toBe(once);
    expect(parseSailed(JSON.stringify(once))).toEqual(once);
    for (const junk of [null, '', '{', 'null', '{"port":3,"starboard":[2,"x",-1]}']) {
      expect(parseSailed(junk)).toEqual(NOT_SAILED);
    }
  });

  it('a course sailed alone reaches half a step to both sides', () => {
    const once = withSailed(NOT_SAILED, [{ twaDeg: 90, share: 0.8 }]);
    for (const deg of [85, 88, 90, 92, 95]) expect(sailedShare(once, 'starboard', deg)).toBe(0.8);
    for (const deg of [84, 96]) expect(sailedShare(once, 'starboard', deg)).toBe(0);
  });

  it.each(EXERCISES.filter((def) => def.own).map((def) => def.id))(
    'a finished exercise adds its part: %s',
    (id) => {
      const pilot = pilotFor(id, 'easy', 'easy') as Pilot;
      let ms = 0;
      const recorder = createRunRecorder(() => (ms += 0.2));
      let sailed = NOT_SAILED;
      recorder.onSailed((parts) => {
        sailed = withSailed(sailed, parts);
      });
      let s = parseUrlState(exerciseStartLink(id, initialState(), 'easy'));
      s = reduce(s, { type: 'exercise', command: 'start' });
      const step = () => {
        ms += 40;
        recorder.frame(s);
      };
      for (let t = 0; s.exercise?.status !== 'done' && t < 700; t += 0.05) {
        if (s.exercise?.stepPause && s.paused) s = reduce(s, { type: 'setPaused', paused: false });
        s = reduce(pilot(s, t), { type: 'step', dt: 0.05 });
        step();
      }
      expect(s.exercise?.status).toBe('done');
      for (let i = 0; i < 2000 && sailed === NOT_SAILED; i += 1) step();
      expect(Math.max(...sailed.port, ...sailed.starboard)).toBeGreaterThan(0.5);
    },
  );

  /** Sailing freely through these moments, with the real green zones. */
  function sailedThrough(states: readonly AppState[], framesEach: number): Sailed {
    let ms = 0;
    const clock = () => (ms += 0.01);
    const zones = createTrimZones(clock);
    const data = createSpeedPicture(clock);
    for (const s of states) {
      for (let i = 0; i < framesEach; i += 1) {
        zones.frame(s, (ms += 100), true);
        data.frame(s, zones.now(), false);
      }
    }
    return data.sailed();
  }

  it('sailing freely adds the share on the course it was sailed on, also after a turn', () => {
    const sailed = sailedThrough(
      [sailing('wd=50&ws=12&ms=5&js=5'), sailing('wd=90&ws=12&ms=5&js=5')],
      400,
    );
    expect(sailed.starboard[5]).toBeGreaterThan(0.8);
    expect(sailed.starboard[9]).toBeGreaterThan(0.6);
    expect(sailed.starboard[9]).toBeLessThan(0.75);
  });

  it('heeling too far adds nothing (PT-29, PT-32)', () => {
    expect(sailedThrough([sailing('wd=90&ws=26&ms=60&js=90')], 400)).toEqual(NOT_SAILED);
  });
});
