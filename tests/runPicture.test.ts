import { describe, expect, it } from 'vitest';
import { pilotFor, type Pilot } from '../src/app/exercisePilots';
import { createRunRecorder, hasPicture } from '../src/app/runRecorder';
import { initialState, reduce, type AppState } from '../src/app/store';
import { exerciseStartLink, parseUrlState } from '../src/app/urlState';
import { NO_ZONES, createTrimZones, zoneInput } from '../src/app/trimZones';
import { wrap180 } from '../src/model/angles';
import { EXERCISES } from '../src/model/exercises';
import {
  judgeTrim,
  runPicture,
  searchBest,
  type Judgement,
  type RunPicture,
  type RunSample,
} from '../src/model/runPicture';
import { finish } from '../src/model/trimZone';

// M164 (PHASE_DESKTOP2_SPEC section 13): the run as a picture.
const started = (id: string): AppState =>
  reduce(parseUrlState(exerciseStartLink(id, initialState(), 'easy')), {
    type: 'exercise',
    command: 'start',
  });

/** A frame every 0.05 s of app time, on a clock on which the sums cost little. */
function recorded() {
  let ms = 0;
  const recorder = createRunRecorder(() => (ms += 0.2));
  return {
    recorder,
    frame: (state: AppState) => {
      ms += 40;
      recorder.frame(state);
    },
  };
}

/** The scripted learner's run; `meddle` changes what it does. */
function sail(
  id: string,
  meddle: (s: AppState, pilot: Pilot, t: number) => AppState,
  limitS = 400,
) {
  const pilot = pilotFor(id, 'easy', 'easy') as Pilot;
  const { recorder, frame } = recorded();
  let s = started(id);
  for (let t = 0; s.exercise?.status !== 'done' && t < limitS; t += 0.05) {
    if (s.exercise?.stepPause && s.paused) s = reduce(s, { type: 'setPaused', paused: false });
    s = reduce(meddle(s, pilot, t), { type: 'step', dt: 0.05 });
    frame(s);
  }
  const run = s.exercise;
  if (run?.status !== 'done') throw new Error(`${id} not finished`);
  for (let i = 0; recorder.picture(run) === 'working' && i < 3000; i += 1) frame(s);
  return { state: s, picture: recorder.picture(run) as RunPicture | null };
}
const asTaught = (s: AppState, pilot: Pilot, t: number) => pilot(s, t);

describe('M164 what a trim is worth', () => {
  const judged = (search: string): Judgement | null => {
    const s = parseUrlState(search);
    const input = zoneInput(s);
    return input && finish(judgeTrim(input, finish(searchBest(input))));
  };
  // 12 kn of wind; she heads 0, so the wind's direction is its angle.
  const link = (twa: number, main: number, jib: number) =>
    `?b=sailing&wd=${twa}&ws=12&ms=${main}&js=${jib}`;

  it('the best speed is the one that comes with the green zones', () => {
    const s = parseUrlState(link(90, 20, 20));
    let ms = 0;
    const zones = createTrimZones(() => (ms += 0.01));
    for (let i = 0; i < 400; i += 1) zones.frame(s, (ms += 100), true);
    const now = zones.now();
    expect(now).not.toBe(NO_ZONES);
    expect(judged(link(90, 20, 20))?.possibleKn).toBeCloseTo(now.possibleKn ?? NaN, 1);
    expect(judged(link(90, 20, 20))?.kn).toBeCloseTo(now.settledKn ?? NaN, 1);
  });

  it('names the sheet that costs the speed, and how', () => {
    expect(judged(link(90, 10, 10))?.cause?.how).toBe('tight');
    expect(judged(link(60, 100, 10))?.cause).toEqual({ how: 'flaps', sheets: 'main' });
    expect(judged(link(60, 21, 13))?.cause).toBeNull();
  });

  it('does not judge where no trim helps: bow to the wind', () => {
    expect(judged(link(10, 20, 20))).toBeNull();
  });
});

describe('M164 the picture', () => {
  const samples = (n: number): RunSample[] =>
    Array.from({ length: n }, (_, i) => ({
      atS: i,
      eastM: i * 3,
      northM: 0,
      windDirDeg: i % 2 ? 350 : 10,
      twsKn: 12,
      twaDeg: 90,
    }));
  const good: Judgement = { kn: 8, possibleKn: 8, cause: null };
  const tight: Judgement = { kn: 7, possibleKn: 8, cause: { how: 'tight', sheets: 'main' } };
  const flaps: Judgement = { kn: 2, possibleKn: 8, cause: { how: 'flaps', sheets: 'main' } };
  const loose: Judgement = { kn: 6, possibleKn: 8, cause: { how: 'loose', sheets: 'jib' } };
  const fill = (...runs: [Judgement | null, number][]) =>
    runs.flatMap(([verdict, n]) => Array.from({ length: n }, () => verdict));

  it('names at most two losses, the costliest first, each in the middle of its longest stretch', () => {
    const verdicts = fill([good, 20], [loose, 10], [good, 5], [flaps, 10], [tight, 40], [good, 6]);
    const picture = runPicture(samples(verdicts.length), verdicts);
    expect(picture.findings.map((f) => [f.cause.how, f.colour])).toEqual([
      ['flaps', 'much'],
      ['tight', 'some'],
    ]);
    expect(picture.findings[1]).toMatchObject({ course: 'beam_reach', seconds: 40, at: 65 });
    expect(picture.findings[1]?.lostM).toBeCloseTo(40 * 0.514, 0);
    expect(picture.parts.map((p) => p.colour)).toEqual([
      'good',
      'some',
      'good',
      'much',
      'some',
      'good',
    ]);
    // Each part ends where the next begins.
    picture.parts.slice(1).forEach((part, i) => expect(picture.parts[i]?.to).toBe(part.from));
    expect(((picture.wind.fromDeg + 180) % 360) - 180).toBeCloseTo(0, 0);
  });

  it('a short or a small loss is coloured but not named', () => {
    const small: Judgement = { ...tight, kn: 7.3 };
    const verdicts = fill([good, 20], [flaps, 4], [good, 20]);
    expect(runPicture(samples(44), verdicts).findings).toEqual([]);
    expect(runPicture(samples(44), verdicts).parts[1]?.colour).toBe('much');
    const none: Judgement = { ...small, kn: 0.8, possibleKn: 1 };
    expect(runPicture(samples(400), fill([none, 400])).findings).toEqual([]);
  });

  it('draws no line to where she was set anew, and counts no time for it', () => {
    const jumped = samples(20).map((s, i) => (i === 10 ? { ...s, atS: 9, setHere: true } : s));
    const picture = runPicture(jumped, fill([flaps, 20]));
    expect(picture.parts.map(({ from, to }) => [from, to])).toEqual([
      [0, 9],
      [10, 19],
    ]);
  });
});

describe('M164 a sailed run', () => {
  it('the ropes left in on a beam reach: names exactly that', () => {
    // As taught, but on the beam reach the sheets are forgotten for 45 seconds.
    let since: number | null = null;
    const { picture } = sail('points-of-sail', (s, pilot, t) => {
      const next = pilot(s, t);
      const twa = Math.abs(wrap180(s.wind.dirDeg - s.boat.headingDeg));
      if (s.exercise?.step === 2 && twa > 85) since ??= t;
      if (s.exercise?.step !== 2 || (since !== null && t - since > 45)) return next;
      const { ctl_mainsheet, ctl_jib_sheet } = s.controls;
      return { ...next, controls: { ...next.controls, ctl_mainsheet, ctl_jib_sheet } };
    });
    const [first] = picture?.findings ?? [];
    expect(picture?.findings.filter((f) => f.course === 'beam_reach')).toHaveLength(1);
    expect(first).toMatchObject({ cause: { how: 'tight' }, course: 'beam_reach' });
    expect(first?.seconds).toBeGreaterThan(40);
    expect(first?.seconds).toBeLessThan(60);
    expect((first?.possibleKn ?? 0) - (first?.kn ?? 0)).toBeGreaterThan(0.5);
  });

  it('a recipe followed to the letter is not blamed where it asks to give speed away', () => {
    for (const id of ['weather-helm', 'wind-shift']) {
      const { picture } = sail(id, asTaught, 700);
      expect(picture?.findings, id).toEqual([]);
    }
    for (const id of ['first-sail', 'gusts']) expect(sail(id, asTaught).picture, id).toBeNull();
  });

  it('Back undoes what came after: the picture shows the way that was sailed on', () => {
    let went = false;
    const { picture } = sail('reduce-sail', (s, pilot, t) => {
      if (!went && s.exercise?.step === 2) {
        went = true;
        return reduce(s, { type: 'exercise', command: { back: 1 } });
      }
      return pilot(s, t);
    });
    expect(picture?.samples.filter((s) => s.setHere)).toHaveLength(1);
    const times = picture?.samples.map((s) => s.atS) ?? [];
    expect(times.slice(1).every((at, i) => at - (times[i] ?? 0) < 1.2)).toBe(true);
  });

  it('only the exercises under sail have one, and not a run the app sailed', () => {
    for (const def of EXERCISES.filter((exercise) => !exercise.boat)) {
      const run = parseUrlState(exerciseStartLink(def.id, initialState(), 'easy')).exercise;
      if (!run) throw new Error(def.id);
      expect(hasPicture(run), def.id).toBe(def.own !== undefined);
      expect(hasPicture({ ...run, demo: 'watch' })).toBe(false);
    }
  });
});
