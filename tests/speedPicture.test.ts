import { describe, expect, it } from 'vitest';
import { pilotFor, type Pilot } from '../src/app/exercisePilots';
import { createRunRecorder } from '../src/app/runRecorder';
import { createSpeedPicture, curveInput } from '../src/app/speedPicture';
import { initialState, reduce, type AppState } from '../src/app/store';
import { createTrimZones, NO_ZONES } from '../src/app/trimZones';
import { exerciseStartLink, parseUrlState } from '../src/app/urlState';
import { EXERCISES } from '../src/model/exercises';
import {
  curveKn,
  curveWords,
  NOT_SAILED,
  parseSailed,
  searchCurve,
  withSailed,
  type CurvePoint,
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

  it('PT-21: nobody sails straight into the wind; the wind from the side is fastest', () => {
    for (const deg of [0, 10, 20, 30]) expect(curveKn(curve, deg)).toBeNull();
    const words = curveWords(curve);
    expect(words?.fastest.course).toBe('beam_reach');
    expect(words?.slowest.course).toBe('run');
  });

  it('breaks off where she heels too far with this much sail', () => {
    const strong = curveIn(26);
    expect(curveKn(strong, 60)).toBeNull();
    expect(curveKn(strong, 100)).toBeGreaterThan(8);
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

  it('sailing freely adds too, where the green zones know the best speed', () => {
    const data = createSpeedPicture(() => 0);
    const s = sailing('wd=90&ws=12&ms=30&js=30');
    data.frame(s, NO_ZONES, false);
    expect(data.sailed()).toBe(NOT_SAILED);
    data.frame(s, { ...NO_ZONES, possibleKn: 8, settledKn: 6 }, false);
    expect(data.sailed().starboard[9]).toBe(0.75);
  });
});
