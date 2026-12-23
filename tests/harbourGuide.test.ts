import { describe, expect, it } from 'vitest';
import {
  chainCheck,
  chainGauge,
  chainOutNext,
  linesHere,
  linesInputs,
  nextGear,
  NO_MEMO,
  PULL_ZONES,
  pullGauge,
} from '../src/app/harbourGuide';
import { reduce, type AppState } from '../src/app/store';
import { exerciseStartLink, parseUrlState } from '../src/app/urlState';
import { consoleTargets } from '../src/app/consoleTargets';
import { boat } from '../src/model/boat';
import { exerciseDef } from '../src/model/exercises';
import { takeGapM } from '../src/model/mooringLines';
import { initialState } from './motionHelpers';

/** The harbour card of the console (PHASE_CONSOLE_SPEC 15): what glows, and the gauges. */

const BERTH = '?pl=marina&m=harbour&pe=2.8&pn=1490.4&hdg=180&bs=0&ws=0';
const take = (s: AppState, code: 'sp' | 'ss' | 'll' | 'bl', command: 'take' | 'letGo' = 'take') =>
  reduce(s, { type: 'line', code, command });

describe('harbour card: the next step glows (PHASE_CONSOLE_SPEC 15.3)', () => {
  it('in the berth: the fenders, both stern lines, the lazy line, then nothing', () => {
    let s = parseUrlState(`${BERTH}&fd=0`);
    expect(nextGear(s)).toEqual(['fenders']);
    s = reduce(s, { type: 'setFenders', out: true });
    expect(nextGear(s)).toEqual(['sp', 'ss']);
    s = take(s, 'sp');
    expect(nextGear(s)).toEqual(['ss']);
    s = take(s, 'ss');
    expect(nextGear(s)).toEqual(['ll']);
    // The crew walks it to the bow: nothing more to do.
    s = take(s, 'll');
    expect(nextGear(s)).toEqual([]);
  });

  it('far from the berth, or too fast to throw a line, nothing glows', () => {
    const far = parseUrlState('?pl=marina&m=harbour&ws=0&fd=0');
    expect(takeGapM('sp', linesInputs(far))?.distanceM).toBeGreaterThan(4 * boat.dimensions.loa);
    expect(nextGear(far)).toEqual([]);
    const berth = parseUrlState(`${BERTH}&fd=1`);
    const fast = { ...berth, boat: { ...berth.boat, speedMps: -1 } };
    expect(nextGear(fast)).toEqual([]);
  });

  it('a line the learner let go does not glow again', () => {
    const s = parseUrlState(`${BERTH}&fd=1`);
    expect(nextGear(s, { ...NO_MEMO, letGo: new Set(['sp']) })).toEqual(['ss']);
  });

  it('in the bay the buoy glows in reach, and at sea the fenders that still hang out', () => {
    const buoy = parseUrlState('?pl=bay&m=harbour&pe=-1457.0&pn=0.0&hdg=90&ws=0');
    expect(linesHere(buoy)).toEqual(['bl', 'sl']);
    expect(nextGear(buoy)).toEqual(['bl']);
    expect(nextGear(take(buoy, 'bl'))).toEqual([]);
    const sea = initialState({ boat: { mode: 'sailing' } });
    expect(linesHere(sea)).toEqual([]);
    expect(nextGear(sea)).toEqual([]);
    expect(nextGear(reduce(sea, { type: 'setFenders', out: true }))).toEqual(['fenders']);
  });

  const anchored = (chainM: number, ws: number) =>
    parseUrlState(
      `?wd=90&ws=${ws}&pl=bay&pe=-1640.0&pn=0.0&hdg=90&an=${chainM}&ax=-1606.0,0.0&as=1&m=harbour`,
    );

  it('PT-31 the anchor glows until enough chain is out, but not while the chain comes in', () => {
    const at = (chainM: number) => anchored(chainM, 8);
    const short = at(10);
    const { aimM: needM, enough, out, all } = chainGauge(short);
    expect(all).toBe(false);
    expect(needM).toBeGreaterThanOrEqual(3 * boat.dimensions.loa);
    expect(enough).toBeCloseTo(needM / boat.physics.anchor.chainLengthM);
    expect(out).toBeCloseTo(10 / boat.physics.anchor.chainLengthM);
    expect(nextGear(short)).toEqual(['anchor']);
    expect(chainOutNext(short, nextGear(short))).toBe(true);
    expect(nextGear(short, { ...NO_MEMO, heaving: true })).toEqual([]);
    expect(nextGear(at(needM + 1))).toEqual([]);
    expect(chainCheck(short)).toMatchObject({ id: 'more', moreM: needM - 10 });
    expect(chainCheck(at(needM + 1)).id).toBe('enough');
  });

  it('in strong wind no more chain is asked for than the captain has let out', () => {
    const max = boat.captain.maxChainM;
    const short = anchored(40, 25);
    const { needM } = chainCheck(short);
    expect(needM).toBeGreaterThan(boat.physics.anchor.chainLengthM);
    expect(chainCheck(short)).toMatchObject({ id: 'moreAll', moreM: max - 40 });
    expect(nextGear(short)).toEqual(['anchor']);
    expect(chainGauge(short)).toMatchObject({ aimM: max, all: true });
    const out = anchored(max, 25);
    expect(chainCheck(out).id).toBe('allOut');
    expect(nextGear(out)).toEqual([]);
    expect(chainGauge(out).out).toBeGreaterThanOrEqual(chainGauge(out).enough as number);
  });

  it('where the water is too deep for the chain the gauge says so and the lever does not glow', () => {
    const sea = initialState({ boat: { mode: 'sailing' } });
    const down: AppState = {
      ...sea,
      anchor: { ...sea.anchor, phase: 'hanging', chainOutM: 20, alarm: true },
    };
    expect(chainGauge(down).enough).toBeNull();
    expect(chainCheck(down).id).toBe('deep');
    expect(nextGear(down)).toEqual(['anchor']);
    expect(chainOutNext(down, nextGear(down))).toBe(false);
  });

  it('in an exercise only what the step needs glows', () => {
    const s = parseUrlState(exerciseStartLink('leave-berth', initialState(), 'easy'));
    // Not started: nothing, although a line could be thrown.
    expect(nextGear(s)).toEqual([]);
    const run = s.exercise;
    if (!run) throw new Error('no exercise');
    const def = exerciseDef(run.id);
    const seen = new Set<string>();
    def?.steps.forEach((_, step) => {
      const at: AppState = { ...s, exercise: { ...run, status: 'running', step } };
      const wanted = consoleTargets(def, step, 'easy').filter((id) => /^(fenders|line:)/.test(id));
      const glow = nextGear(at);
      expect(glow.map((part) => (part === 'fenders' ? part : `line:${part}`))).toEqual(wanted);
      glow.forEach((part) => seen.add(part));
    });
    // Leaving the berth lets go all three lines.
    expect([...seen]).toEqual(expect.arrayContaining(['sp', 'ss', 'll']));
  });
});

describe('harbour card: the pull gauge', () => {
  const crew = boat.physics.lines.crewPullN;
  it('slack, holding and tight are the zones Tighten works by', () => {
    expect(pullGauge(0).zone).toBe('slack');
    expect(pullGauge(crew / 2).zone).toBe('holding');
    expect(pullGauge(crew).zone).toBe('tight');
    expect(pullGauge(100 * crew).zone).toBe('tight');
  });

  it('the needle rises with the pull and stays in its zone', () => {
    let last = -1;
    for (let n = 0; n <= 6 * crew; n += crew / 40) {
      const { zone, at } = pullGauge(n);
      expect(at).toBeGreaterThanOrEqual(last);
      const [from, to] =
        zone === 'slack'
          ? [0, PULL_ZONES.slack]
          : zone === 'holding'
            ? [PULL_ZONES.slack, PULL_ZONES.holding]
            : [PULL_ZONES.holding, 1];
      expect(at).toBeGreaterThanOrEqual(from);
      expect(at).toBeLessThanOrEqual(to);
      last = at;
    }
  });
});
