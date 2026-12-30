import { describe, expect, it } from 'vitest';
import type { GoalMemo, GoalState } from '../src/app/goal';
import { adviseCaptain, type Advice } from '../src/app/captainAdvice';
import { nextGear, nextPush } from '../src/app/harbourGuide';
import { reduce, type AppState } from '../src/app/store';
import { parseUrlState } from '../src/app/urlState';
import { berthOf, berthView, type Berth } from '../src/model/berth';
import { boat } from '../src/model/boat';
import { clearWay } from '../src/model/route';
import { adviceText } from '../src/ui/captainBubble';
import { expectInBerth } from './berthHelpers';
import { sailToGoal } from './goalLearner';

/** PHASE_GOAL_B_SPEC 5.4: into our berth by the captain's advice alone, in the made-up marina. */

const IN_FAIRWAY = '?pl=marina&pe=-50&pn=1468&hdg=90&bs=1.2';

describe('into the berth of the made-up marina by the captain’s advice', () => {
  it.each([
    // Wind from, kn, and whether the learner reads every new sentence for 2 s before acting.
    [0, 5, true],
    [90, 5, false],
    [180, 8, true],
    [-90, 8, true],
  ])('wind from %i°, %i kn, reading everything: %s', (wd, ws, slow) => {
    const r = sailToGoal(`${IN_FAIRWAY}&wd=${wd}&ws=${ws}`, 'berth', { maxS: 420, slow });
    expectInBerth(r, 'marina');
    expect(r.order.slice(0, 2)).toEqual(['fendersOut', 'motorIn']);
    expect(r.ids.sternToBerth).toBeGreaterThanOrEqual(1);
    expect(r.ids.outAgain ?? 0).toBeLessThanOrEqual(1);
  });

  // PHASE_GOAL_B_SPEC 6.4: up to the limit from every direction; a third of them bump gently at most.
  it.each([0, 45, 90, 135, 180, -135, -90, -45])('at the limit, wind from %i°', (wd) => {
    const { maxWindKn } = boat.captain.berth;
    const link = `${IN_FAIRWAY}&wd=${wd}&ws=${maxWindKn}`;
    const r = sailToGoal(link, 'berth', { maxS: 600, slow: true });
    expectInBerth(r, 'marina');
    expect(r.ids.outAgain ?? 0).toBeLessThanOrEqual(2);
  });

  it.each([90, 180])('at the limit of the tight marina, wind from %i°', (wd) => {
    const { maxWindTightKn } = boat.captain.berth;
    const link = `${IN_FAIRWAY}&ml=tight&wd=${wd}&ws=${maxWindTightKn}`;
    expectInBerth(sailToGoal(link, 'berth', { maxS: 600, slow: true }), 'marina');
  });

  it('too much wind for the berth: from inside the marina he brings her out and to the bay', () => {
    const { ws, start } = { ws: boat.captain.berth.maxWindKn + 1, start: IN_FAIRWAY };
    const r = sailToGoal(`${start}&wd=90&ws=${ws}`, 'bay-anchor', { maxS: 2400, slow: true });
    expect(r.done).toBe(true);
    expect(r.state.contact.reports.filter((c) => c.severity !== 'fender')).toEqual([]);
  });

  // Issue 417: what he advises after refusing the berth keeps her where she is.
  it.each([
    ['medium', 20, 90],
    ['medium', 20, 0],
    ['tight', 16, -90],
    ['tight', 16, 135],
  ])('too much wind, %s marina, %i kn from %i°: she is held, off the yachts', (ml, ws, wd) => {
    const link = `${IN_FAIRWAY.replace('bs=1.2', 'bs=0')}&eng=1&mf=0&jf=0&fd=1&ml=${ml}&ws=${ws}&wd=${wd}`;
    const r = sailToGoal(link, 'berth', { maxS: 120, slow: true });
    expect(r.order[0]).toBe('berthWind');
    expect(r.state.contact.reports.filter((c) => c.obstacleId !== 'fender')).toEqual([]);
    expect(Math.hypot(r.state.boat.eastM + 50, r.state.boat.northM - 1468)).toBeLessThan(10);
  });

  it('his words name all he asks for: the thrusters in the lane, both parts in a slanting wind', () => {
    const quiet = parseUrlState('');
    const words = (link: string) => {
      const s = parseUrlState(link);
      const advice = s.goal?.advice as Advice;
      return { id: advice.id, text: adviceText(advice, quiet).text };
    };
    const lane = '?pl=marina&pe=-50&pn=1468&eng=1&mf=0&jf=0&fd=1&bs=0&ws=16';
    const slanting = words(`${lane}&hdg=90&wd=45&go=berth`).text;
    expect(slanting).toMatch(/thrusters port \(left\), each while it glows/);
    expect(slanting).toMatch(/a little ahead whenever/);
    expect(words(`${lane}&hdg=90&wd=0&go=berth`).text).not.toMatch(/ahead whenever/);
    expect(words(`${lane}&hdg=90&wd=90&go=berth`).text).not.toMatch(/thrusters/);
    const out = words(`${lane}&hdg=270&wd=0&go=sea`);
    expect(out.id).toBe('motorOut');
    expect(out.text).toContain('Press a thruster whenever it glows.');
  });

  // Issue 417: from the berth to open water in more wind than she could come in with.
  it.each([
    ['medium', 20, 90],
    ['medium', 20, 180],
    ['medium', 20, 0],
    ['spacious', 20, -90],
    ['tight', 9, 45],
  ])('out of the %s marina in %i kn from %i° without a bump', (ml, ws, wd) => {
    const r = sailToGoal(`?pl=marina&ml=${ml}&ws=${ws}&wd=${wd}`, 'sea', {
      maxS: 1500,
      slow: true,
      stop: (s) => s.goal?.memo.out === true,
    });
    expect(r.state.goal?.memo.out).toBe(true);
    expect(r.state.contact.reports.filter((c) => c.obstacleId !== 'fender')).toEqual([]);
  });

  it('PT-91 in a side wind she stops to windward of the berth', () => {
    const b = berthOf('marina', parseUrlState('?pl=marina').harbour) as Berth;
    const stopAt = (wd: number) => {
      const r = sailToGoal(`${IN_FAIRWAY}&wd=${wd}&ws=10`, 'berth', { maxS: 600, slow: true });
      return berthView(b, (r.firstAt.sternToBerth as AppState).boat).middleM;
    };
    // The bow points out of the berth, to the south: a wind from the east comes from port.
    expect(stopAt(90)).toBeGreaterThan(2);
    expect(stopAt(-90)).toBeLessThan(-2);
  });

  it.each([
    // Marina, traffic, wind from, kn: the cases of the review that went wrong at first.
    ['tight', 'busy', 0, 5],
    ['tight', 'busy', -45, 5],
    ['tight', 'empty', 90, 5],
    ['spacious', 'empty', 90, 8],
  ])('the %s marina, %s, wind from %i°, %i kn', (layout, traffic, wd, ws) => {
    const link = `${IN_FAIRWAY}&ml=${layout}&tr=${traffic}&wd=${wd}&ws=${ws}`;
    expectInBerth(sailToGoal(link, 'berth', { maxS: 420, slow: true }), 'marina');
  });

  it('time at ×4: he asks for the normal speed before the berth, then she comes in as always', () => {
    const r = sailToGoal(`${IN_FAIRWAY}&wd=45&ws=6&tx=4`, 'berth', { maxS: 420, slow: true });
    // Known: in this wind the two stern lines pull a corner of the stern onto the quay, gently, once.
    expectInBerth(r, 'marina', 1);
    expect(r.ids.normalTime).toBe(1);
    expect(r.order.indexOf('normalTime')).toBeLessThan(r.order.indexOf('sternToBerth'));
  });

  it.each([
    ['no fenders out', 'hdg=90&fd=0&mf=0&jf=0', 'fendersOut'],
    ['the sails out', 'hdg=180&fd=1&mf=100&jf=100', 'mainAway'],
  ])('set right in front of the berth with %s', (_name, rest, id) => {
    const link = `?pl=marina&wd=0&ws=5&eng=1&pe=2.8&pn=1468&bs=0&${rest}`;
    const r = sailToGoal(link, 'berth', { maxS: 600, slow: true });
    expectInBerth(r, 'marina');
    expect(r.order.indexOf(id)).toBeGreaterThanOrEqual(0);
    expect(r.order.indexOf(id)).toBeLessThan(r.order.indexOf('backIn'));
    expect(r.state.controls.ctl_main_furl).toBeLessThan(5);
  });

  it('bow first in the berth: out astern before she turns', () => {
    const link = '?pl=marina&tr=busy&wd=0&ws=5&eng=1&fd=1&mf=0&jf=0&pe=2.8&pn=1482&hdg=0&bs=0';
    const r = sailToGoal(link, 'berth', { maxS: 600, slow: true });
    expectInBerth(r, 'marina', 1);
    expect(r.order[0]).toBe('outAgain');
    const turning = r.firstAt.sternToBerth as AppState;
    expect(turning.boat.northM).toBeLessThan(1478);
  });

  it('from the sea under sail: over open water, the sails away, then in', () => {
    const link = '?pl=sea&hdg=20&bs=2&mf=100&jf=100&eng=0&wd=-90&ws=7';
    const r = sailToGoal(link, 'berth', { maxS: 1200 });
    expectInBerth(r, 'marina');
    expect(r.order).toContain('mainAway');
    // No word comes and goes: each of the two is said a few times at most.
    expect((r.ids.motorIn ?? 0) + (r.ids.stop ?? 0)).toBeLessThan(12);
  });
}, 60_000);

interface Case {
  link?: string;
  boat?: Partial<AppState['boat']>;
  leverPct?: number;
  memo?: Partial<GoalMemo>;
  goal?: Partial<GoalState>;
}
const AT_SPOT = 'pe=2.8&pn=1468&hdg=90&bs=0';
const open = (rest: string) =>
  parseUrlState(
    `?pl=marina&fd=1&eng=1&mf=0&jf=0&wd=0&go=berth${/ws=/.test(rest) ? '' : '&ws=5'}&${rest}`,
  );
/** What he says in this moment, with nothing said before. */
function say(change: Case = {}): Advice {
  const s = open(change.link ?? AT_SPOT);
  const g = s.goal as GoalState;
  return adviseCaptain(
    {
      ...s,
      boat: { ...s.boat, ...change.boat },
      engine: { ...s.engine, leverPct: change.leverPct ?? 0 },
    },
    { ...g, advice: null, ...change.goal, memo: { ...g.memo, ...change.memo } },
  ).advice;
}
const text = (a: Advice) => adviceText(a, parseUrlState('')).text;

describe('the rules of the berth, one by one', () => {
  it('on the way in: slowly ahead, and near the berth she glides', () => {
    const far = say({ link: 'pe=-150&pn=1468&hdg=90&bs=1' });
    expect(far).toMatchObject({ id: 'motorIn', act: { lever: 20 }, params: { how: 'ahead' } });
    const near = say({ link: 'pe=-30&pn=1468&hdg=90&bs=1.2' });
    expect(near).toMatchObject({ id: 'motorIn', act: { lever: 0 }, params: { how: 'coast' } });
  });

  it('too much wind: he says so, and that is all', () => {
    const at = (ws: number) => say({ link: `pe=-150&pn=1468&hdg=90&bs=1&ws=${ws}` });
    // In the tight marina the limit is lower.
    const tight = say({ link: 'pe=-150&pn=1468&hdg=90&bs=1&ws=10&ml=tight' });
    expect(tight).toMatchObject({
      id: 'berthWind',
      params: { kn: boat.captain.berth.maxWindTightKn },
    });
    // Also when she waits in front of the berth already.
    expect(say({ link: `${AT_SPOT}&ws=20`, memo: { stage: 'turn' } }).id).toBe('berthWind');
    // In front of it with the stern to it already: he does not begin. Between the yachts he goes on.
    const round = (pn: number) =>
      say({ link: `pe=2.8&pn=${pn}&hdg=180&bs=0&wd=90&ws=20`, memo: { stage: 'back' } }).id;
    expect(round(1468)).toBe('berthWind');
    expect(round(1484)).toBe('backIn');
    // One knot over the limit: the bay instead, with one tap.
    const kn = boat.captain.berth.maxWindKn;
    expect(at(kn + 1)).toMatchObject({ id: 'berthWind', params: { kn, goal: 'bay-anchor' } });
    expect(at(boat.captain.berth.maxWindKn).id).toBe('motorIn');
  });

  it('at rest far beside the berth: she motors up to it, not turn and way in by turns', () => {
    let s = parseUrlState(
      '?pl=marina&eng=1&fd=1&mf=0&jf=0&bs=0&wd=90&ws=6&pe=18&pn=1466&hdg=90&go=berth',
    );
    const stages: string[] = [];
    for (let i = 0; i < 100; i += 1) {
      s = reduce(s, { type: 'step', dt: 0.1 });
      const stage = s.goal?.memo.stage as string;
      if (stage !== stages[stages.length - 1]) stages.push(stage);
    }
    expect(stages.length).toBeLessThanOrEqual(2);
  });

  it('no fenders out: those first', () => {
    const s = open('pe=-150&pn=1468&hdg=90&bs=1&fd=0');
    const bare = { ...s, harbour: { ...s.harbour, fendersOut: false } };
    const { advice } = adviseCaptain(bare, s.goal as GoalState);
    expect(advice).toMatchObject({ id: 'fendersOut', act: { fenders: true } });
  });

  it('the wrong way round in the marina: stop, then turn on the spot', () => {
    const wrong = 'pe=-60&pn=1468&hdg=270&bs=0';
    expect(say({ link: wrong }).id).toBe('turnRound');
    expect(say({ link: wrong, boat: { speedMps: 1 } })).toMatchObject({
      id: 'stop',
      params: { why: 'turn' },
    });
  });

  it('PT-27: in front of the berth both thrusters go opposite ways, and it is a short push', () => {
    const memo = { stage: 'turn' as const };
    const turn = say({ memo });
    expect(turn).toMatchObject({ id: 'sternToBerth', act: { bow: 1, stern: -1, lever: 0 } });
    expect(turn.act.pushS).toBeLessThanOrEqual(boat.captain.berth.maxPushS);
    expect(text(turn)).toMatch(/bow thruster starboard \(right\), stern thruster port \(left\)/);
    // Turning fast already: the other way, before she is round.
    const counter = say({ memo, boat: { headingDeg: 172, yawRateDegS: 4 } });
    expect(counter.act).toMatchObject({ bow: -1, stern: 1 });
    // Moving: first she stops.
    expect(say({ memo, boat: { speedMps: 0.8 } })).toMatchObject({
      id: 'stop',
      params: { why: 'berth' },
    });
  });

  it('beside the berth: both thrusters the same way', () => {
    const at = (eastM: number) =>
      say({ memo: { stage: 'turn' }, boat: { eastM, headingDeg: 180 } });
    // Her bow points south: a berth further east lies to her port side.
    expect(at(-2)).toMatchObject({ id: 'sideways', act: { bow: -1, stern: -1 } });
    expect(at(8)).toMatchObject({ id: 'sideways', act: { bow: 1, stern: 1 } });
  });

  it('on the way back: astern, slower near the quay, the stern thruster points her', () => {
    const at = (northM: number, more: Partial<AppState['boat']> = {}, leverPct = 0) =>
      say({
        leverPct,
        memo: { stage: 'back' },
        boat: { eastM: 2.75, northM, headingDeg: 180, ...more },
      });
    expect(at(1475)).toMatchObject({ id: 'backIn', act: { lever: -25 } });
    expect(at(1475).act.stern).toBeUndefined();
    expect(at(1486, { speedMps: -0.6 }).act.lever).toBe(25);
    // First the lever, then the push.
    expect(at(1475, { headingDeg: 186 }).act.stern).toBeUndefined();
    const push = at(1475, { headingDeg: 186 }, -25);
    expect(push).toMatchObject({ act: { stern: 1, lever: -25 } });
    expect(text(push)).toMatch(/astern.*Stern thruster starboard/);
  });

  it('a push stays asked for until it is done, then he pauses; "let go" comes at once', () => {
    let s = open(AT_SPOT);
    s = reduce(s, { type: 'step', dt: 0.1 });
    const asked = s.goal?.advice as Advice;
    expect(asked).toMatchObject({ id: 'sternToBerth', params: { how: 'push' } });
    for (let t = 0; t < 8; t += 0.1) s = reduce(s, { type: 'step', dt: 0.1 });
    expect(s.goal?.advice?.act).toEqual(asked.act);
    expect([nextPush(s, 'bow'), nextPush(s, 'stern')]).toEqual([1, -1]);

    s = reduce(s, { type: 'thruster', which: 'bow', dir: 1 });
    s = reduce(s, { type: 'thruster', which: 'stern', dir: -1 });
    expect([nextPush(s, 'bow'), nextPush(s, 'stern')]).toEqual([0, 0]);
    for (let t = 0; t < (asked.act.pushS ?? 0) + 0.2; t += 0.1) {
      s = reduce(s, { type: 'step', dt: 0.1 });
    }
    expect(s.goal?.advice).toMatchObject({ params: { how: 'wait' } });
    expect(s.goal?.memo.restS).toBeGreaterThan(0);
  });

  it('crooked in the berth: out again', () => {
    let s = open('pe=5.8&pn=1484&hdg=180&bs=0');
    const g = s.goal as GoalState;
    s = { ...s, goal: { ...g, memo: { ...g.memo, stage: 'back' } } };
    s = reduce(s, { type: 'step', dt: 0.1 });
    expect(s.goal?.advice?.id).toBe('outAgain');
  });

  it('at the quay: the lines one by one, and the harbour gear lights the same one', () => {
    let s = open('pe=2.8&pn=1489.2&hdg=180&bs=0&ws=0');
    const seen: string[] = [];
    for (let t = 0; t < 120 && !s.goal?.done; t += 0.1) {
      const { id, act } = s.goal?.advice as Advice;
      if (seen[seen.length - 1] !== id) seen.push(id);
      const line = act.take ?? act.tighten;
      if (line) {
        expect(nextGear(s)).toEqual([line]);
        s = reduce(s, { type: 'line', code: line, command: act.take ? 'take' : 'tighten' });
      }
      if (act.engine === 'stop') s = reduce(s, { type: 'engine', command: 'stop' });
      s = reduce(s, { type: 'step', dt: 0.1 });
    }
    expect(seen).toEqual(expect.arrayContaining(['takePort', 'takeStarboard', 'takeLazy']));
    expect(seen.indexOf('takeLazy')).toBeGreaterThan(seen.indexOf('takeStarboard'));
    expect(s.goal).toMatchObject({ done: true, advice: { id: 'parked' } });
  });

  it('set aside by the wind while tying up: the line on the other side brings the stern back', () => {
    const s = open('pe=2.8&pn=1489.2&hdg=180&bs=0&ws=0&ln=sp:6,ss:6,ll:12.33');
    const g = s.goal as GoalState;
    const memo = { ...g.memo, stage: 'lines' as const, last: 'pullIn' as const };
    const at = (eastM: number) =>
      adviseCaptain({ ...s, boat: { ...s.boat, eastM } }, { ...g, memo }).advice;
    // The bow points south, so west of the berth is too far to starboard: the port line pulls.
    expect(at(1.2)).toMatchObject({
      id: 'pullIn',
      act: { tighten: 'sp' },
      params: { why: 'aside' },
    });
    expect(at(4.4)).toMatchObject({ id: 'pullIn', act: { tighten: 'ss' } });
    expect(at(2.8).id).toBe('engineOff');
  });

  it('PT-90: the stern line on the side the wind comes from goes first', () => {
    // She lies with her bow to the south: wind from the west comes over her starboard side.
    const first = (wd: number) => {
      const s = open(`pe=2.8&pn=1489.2&hdg=180&bs=0&ws=7`);
      const g = s.goal as GoalState;
      const wind = { ...s.wind, dirDeg: wd, twsKn: 7 };
      return adviseCaptain({ ...s, wind }, { ...g, memo: { ...g.memo, last: null } }).advice;
    };
    expect(first(270)).toMatchObject({ id: 'takeStarboard', params: { why: 'wind' } });
    expect(first(90)).toMatchObject({ id: 'takePort', params: { why: 'wind' } });
    expect(first(180)).toMatchObject({ id: 'takePort', params: { why: 'first' } });
  });

  it('already tied up in the berth: the lazy line tight, then parked', () => {
    const link = '?pl=marina&pe=2.8&pn=1489.2&hdg=180&bs=0&eng=0&ws=3&ln=sp:4,ss:4,ll:12.33';
    const r = sailToGoal(link, 'berth', { maxS: 60 });
    expect(r.done).toBe(true);
    expect(r.order).not.toContain('castOff');
    expect(r.order).not.toContain('engineOn');
  });

  it('one line on, the other out of reach, nothing to tighten: both thrusters bring her back', () => {
    let s = open('pe=2.8&pn=1490&hdg=180&bs=0&ws=0&ln=sp:9');
    // Seven metres west of the berth's middle: too far to throw the other line.
    s = { ...s, boat: { ...s.boat, eastM: -4.2 } };
    const g = s.goal as GoalState;
    const memo = { ...g.memo, stage: 'lines' as const, last: null };
    const { advice } = adviseCaptain(s, { ...g, advice: null, memo });
    expect(advice).toMatchObject({
      id: 'sideways',
      act: { bow: -1, stern: -1 },
      params: { why: 'lines' },
    });
  });

  it('out at sea again: the way over open water, not a course through the breakwater', () => {
    const s = open(AT_SPOT);
    expect(s.goal?.memo.park).toBe(true);
    const away = { ...s, boat: { ...s.boat, eastM: -700, northM: 1000 } };
    const next = reduce(away, { type: 'step', dt: 0.1 });
    const legs = next.goal?.legs ?? [];
    expect(legs.length).toBeGreaterThan(0);
    for (const { from, to } of legs.slice(0, 1)) expect(clearWay(from, to, 5)).toBe(true);
    expect(next.goal?.memo.wayIn).toBe(0);
  });
});
