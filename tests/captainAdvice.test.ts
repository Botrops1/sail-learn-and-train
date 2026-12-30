import { describe, expect, it } from 'vitest';
import {
  ADVICE_IDS,
  adviseCaptain,
  reefFor,
  sheetFor,
  type AdviceId,
} from '../src/app/captainAdvice';
import type { GoalLeg, GoalMemo, GoalState } from '../src/app/goal';
import { reduce, type AppState } from '../src/app/store';
import { parseUrlState, serializeUrlState } from '../src/app/urlState';
import { knToMps } from '../src/model/angles';
import { initialEngine } from '../src/model/engine';
import type { BoatState } from '../src/model/motion';
import type { Controls } from '../src/model/controls';
import { UI_STRINGS } from '../src/model/languages';
import type { Point } from '../src/model/route';
import { adviceText } from '../src/ui/captainBubble';
import { sailToGoal } from './goalLearner';

/** PHASE_GOAL_SPEC 7.7: what the captain says, and that following him brings her to the goal. */

const TARGET: Point = [300, 1300];
const sail = (link: string, maxS: number) => sailToGoal(link, TARGET, { maxS });

describe('sailed by the captain’s advice alone', () => {
  it('PT-86: upwind in 12 kn she gets there in a zigzag', () => {
    const r = sail('?wd=0&ws=12&hdg=60', 900);
    expect(r).toMatchObject({ done: true, bumps: 0 });
    expect(r.ids.tack).toBeGreaterThanOrEqual(2);
    expect(r.ids.tack).toBeLessThanOrEqual(5);
  });

  it('upwind in light wind', () => {
    expect(sail('?wd=0&ws=6&hdg=60', 1400)).toMatchObject({ done: true, bumps: 0 });
  });

  it('starting head to wind: out of irons first', () => {
    const r = sail('?wd=40&ws=12&hdg=60', 1050);
    expect(r).toMatchObject({ done: true, bumps: 0 });
    expect(r.order[0]).toBe('irons');
  });

  it('PT-85: in 20 kn he has both sails made smaller, and she is not overpowered', () => {
    const r = sail('?wd=0&ws=20&hdg=60', 900);
    expect(r).toMatchObject({ done: true, bumps: 0 });
    expect(r.order.slice(0, 3)).toEqual(['reefMain', 'easeJibToRoll', 'reefJib']);
    expect(r.overpoweredS).toBeLessThanOrEqual(5);
  });

  it.each([16, 20, 22, 25])('in %i kn with less sail she gets through every tack', (ws) => {
    const r = sail(`?wd=0&ws=${ws}&hdg=60`, 900);
    expect(r).toMatchObject({ done: true, bumps: 0 });
    expect(r.ids.tack).toBeGreaterThanOrEqual(2);
    expect(r.ids.irons).toBeUndefined();
  });

  it('in 25 kn, starting the wrong way', () => {
    expect(sail('?wd=0&ws=25&hdg=200', 1100)).toMatchObject({ done: true, bumps: 0 });
  });

  it('with the wind from the side he says little', () => {
    const r = sail('?wd=90&ws=12&hdg=0', 400);
    expect(r).toMatchObject({ done: true, bumps: 0 });
    expect(r.order.length - 1).toBeLessThanOrEqual(8);
  });

  it('PT-58: downwind every gybe comes after the main sheet is hauled in', () => {
    const r = sail('?wd=180&ws=12&hdg=0', 650);
    expect(r).toMatchObject({ done: true, bumps: 0 });
    expect(r.ids.gybe).toBeGreaterThanOrEqual(1);
    r.order.forEach((id, i) => {
      if (id === 'gybe') expect(r.order[i - 1]).toBe('gybePrepare');
    });
    const gybes = r.state.alerts.entries.filter((entry) => entry.kind === 'gybe');
    expect(gybes.length).toBeGreaterThanOrEqual(1);
    expect(gybes.some((entry) => entry.report?.accidental)).toBe(false);
  });

  it('in gusts', () => {
    const r = sail('?wd=0&ws=12&hdg=60&wm=gusty&sea=coastal', 900);
    expect(r).toMatchObject({ done: true, bumps: 0 });
  });

  it('in a calm: engine on, sails away, and there under engine', () => {
    const r = sail('?wd=0&ws=3&hdg=60', 600);
    expect(r).toMatchObject({ done: true, bumps: 0 });
    for (const id of ['engineOn', 'jibAway', 'mainAway', 'motorOn']) expect(r.ids[id], id).toBe(1);
    expect(r.order).not.toContain('tack');
    expect(r.order).not.toContain('irons');
  });

  it('in a calm with the bow in the wind too: the engine, not the sails, gets her going', () => {
    const r = sail('?wd=0&ws=2&hdg=5', 600);
    expect(r).toMatchObject({ done: true, bumps: 0 });
    expect(r.order[0]).toBe('engineOn');
    expect(r.order).not.toContain('irons');
  });

  it('in a shifty wind', () => {
    const r = sail('?wd=0&ws=12&hdg=60&wm=shifty&sea=coastal', 1400);
    expect(r).toMatchObject({ done: true, bumps: 0 });
    expect(r.replans).toBeLessThanOrEqual(14);
  });
}, 30_000);

interface Case {
  headingDeg?: number;
  speedKn?: number;
  boat?: Partial<BoatState>;
  controls?: Partial<Controls>;
  autopilot?: 'off' | 'heading';
  state?: Partial<AppState>;
  goal?: Partial<GoalState>;
  memo?: Partial<GoalMemo>;
}

const legTo = (to: Point, kind: GoalLeg['kind'] = 'reach', from: Point = [0, 0]): GoalLeg => ({
  from,
  to,
  kind,
  way: 0,
});
const NORTH = legTo([0, 1000]);

/** The advice in wind 90°, 12 kn, sailing north at 6 kn along one leg, sails set for it, but for the changes. */
function say(change: Case = {}) {
  const base = reduce(parseUrlState('?wd=90&ws=12&hdg=0'), {
    type: 'setGoal',
    target: { eastM: 0, northM: 1000 },
  });
  const s: AppState = {
    ...base,
    autopilot: { ...base.autopilot, mode: change.autopilot ?? 'off' },
    boat: {
      ...base.boat,
      headingDeg: change.headingDeg ?? 0,
      speedMps: knToMps(change.speedKn ?? 6),
      ...change.boat,
    },
    controls: { ...base.controls, ctl_mainsheet: 40, ctl_jib_sheet: 100, ...change.controls },
    ...change.state,
  };
  const g: GoalState = {
    ...(base.goal as GoalState),
    legs: [NORTH],
    advice: null,
    ...change.goal,
    memo: { ...(base.goal as GoalState).memo, last: 'good', ...change.memo },
  };
  return adviseCaptain(s, g);
}
const advice = (change?: Case) => say(change).advice;
/** Wind from ahead: the leg is one board of a zigzag to the north, starboard tack. */
const WEST_BOARD = legTo([-766, 643], 'beat');
const upwind = { goal: { windDeg: 0, legs: [WEST_BOARD, legTo([0, 1286], 'beat', [-766, 643])] } };

/** The same with the wind from the north (`say` has it from the east). */
function sayUpwind(change: Case = {}) {
  const base = reduce(parseUrlState('?wd=0&ws=12&hdg=310'), {
    type: 'setGoal',
    target: { eastM: 0, northM: 1100 },
  });
  const goal = base.goal as GoalState;
  return adviseCaptain(
    {
      ...base,
      autopilot: { ...base.autopilot, mode: 'off' },
      boat: {
        ...base.boat,
        headingDeg: change.headingDeg ?? 310,
        speedMps: knToMps(change.speedKn ?? 6),
        ...change.boat,
      },
      controls: { ...base.controls, ctl_mainsheet: 10, ctl_jib_sheet: 0, ...change.controls },
    },
    {
      ...goal,
      ...upwind.goal,
      ...change.goal,
      advice: null,
      memo: { ...goal.memo, last: 'good', ...change.memo },
    },
  ).advice;
}

describe('the rules, one by one', () => {
  it('there, and no way', () => {
    expect(advice({ goal: { done: true } })).toMatchObject({ id: 'arrived', act: {} });
    expect(advice({ goal: { legs: [] } })).toMatchObject({ id: 'noWay', act: {} });
  });

  it('irons: the rudder to the side the wind comes from, and the side is kept', () => {
    const port = sayUpwind({ headingDeg: 10, speedKn: 0.5 });
    expect(port).toMatchObject({
      id: 'irons',
      act: { rudder: -30, controls: { ctl_mainsheet: 60, ctl_jib_sheet: 60 } },
      params: { side: 'port' },
      urgent: true,
    });
    expect(sayUpwind({ headingDeg: 350, speedKn: 0.5 }).act.rudder).toBe(30);
    const kept = sayUpwind({ headingDeg: 320, speedKn: 1.5, memo: { last: 'irons', side: -1 } });
    expect(kept).toMatchObject({ id: 'irons', act: { rudder: -30 } });
    expect(sayUpwind({ headingDeg: 314, speedKn: 1.5 }).id).not.toBe('irons');
  });

  it('no irons while she still goes ahead and turns out of the wind', () => {
    // Wind 25° to port, turning to starboard: away from it.
    const slow = (boat: Partial<BoatState>) =>
      advice({ headingDeg: 115, speedKn: 0.9, boat, memo: { last: 'tack' } }).id;
    expect(slow({ yawRateDegS: 1.5 })).not.toBe('irons');
    expect(slow({ yawRateDegS: 0.2 })).toBe('irons');
    expect(slow({ yawRateDegS: -1.5 })).toBe('irons');
    expect(slow({ yawRateDegS: 1.5, speedMps: -0.1 })).toBe('irons');
  });

  it('fallOff: sheets in, and steering only once she moves', () => {
    const drifting = sayUpwind({ headingDeg: 310, speedKn: 0.1, memo: { last: 'irons' } });
    expect(drifting.id).toBe('fallOff');
    expect(drifting.act.rudder).toBe(0);
    const { main, jib } = sheetFor(65, 12, 100);
    expect(drifting.act.controls).toEqual({ ctl_mainsheet: main, ctl_jib_sheet: jib });
    const moving = sayUpwind({ headingDeg: 310, speedKn: 3, memo: { last: 'fallOff' } });
    expect(moving.act.steer).toBeCloseTo(295, 5);
    expect(sayUpwind({ speedKn: 5, memo: { last: 'fallOff' } }).id).not.toBe('fallOff');
  });

  it('steerLand: land on the bow, and the way leads elsewhere', () => {
    // The shore of the practice waters lies to the north.
    const near = { boat: { northM: 1300, eastM: 0 }, goal: { legs: [legTo([-1000, 1300])] } };
    expect(advice(near)).toMatchObject({ id: 'steerLand', urgent: true, params: { side: 'port' } });
    expect(advice({ ...near, boat: { northM: 0 }, goal: { legs: [legTo([-1000, 0])] } }).id).toBe(
      'steer',
    );
  });

  it('PT-84: less sail: the main, then the jib sheet out, then the jib', () => {
    const goal = { twsKn: 18 };
    expect(advice({ goal })).toMatchObject({
      id: 'reefMain',
      act: { controls: { ctl_main_furl: 65 } },
      params: { pct: 65 },
      urgent: true,
    });
    const reefed = { ctl_main_furl: 65 };
    expect(advice({ goal, controls: { ...reefed, ctl_jib_sheet: 80 } })).toMatchObject({
      id: 'easeJibToRoll',
      act: { controls: { ctl_jib_sheet: 100 } },
    });
    expect(advice({ goal, controls: reefed })).toMatchObject({
      id: 'reefJib',
      act: { controls: { ctl_jib_furl: 65 } },
    });
  });

  it('steer: on from 8°, off below 4° while he is steering', () => {
    expect(advice({ headingDeg: 7 }).id).toBe('good');
    expect(advice({ headingDeg: 9 })).toMatchObject({
      id: 'steer',
      params: { side: 'port', deg: 10, hdg: '000' },
      urgent: false,
    });
    expect(advice({ headingDeg: 7, memo: { last: 'steer' } }).id).toBe('steer');
    expect(advice({ headingDeg: 3, memo: { last: 'steer' } }).id).toBe('good');
  });

  it('steer: the figures stay as shown until they are 10° out', () => {
    const shown = advice({ headingDeg: 40 });
    expect(shown.params).toEqual({ side: 'port', deg: 40, hdg: '000' });
    const memo = { last: 'steer' };
    const less = advice({ headingDeg: 34, memo, goal: { advice: shown } });
    expect(less.params).toEqual(shown.params);
    expect(advice({ headingDeg: 29, memo, goal: { advice: shown } }).params.deg).toBe(30);
    expect(advice({ headingDeg: -39, memo, goal: { advice: shown } }).params.side).toBe(
      'starboard',
    );
  });

  it('meet: she already turns fast enough, steered by hand only', () => {
    const turning = {
      headingDeg: 12,
      boat: { yawRateDegS: -5 },
      controls: { ctl_rudder: -20 },
      memo: { last: 'steer' },
    };
    expect(advice(turning).id).toBe('meet');
    expect(advice({ ...turning, autopilot: 'heading' }).id).toBe('steer');
    expect(advice({ ...turning, boat: { yawRateDegS: 5 } }).id).toBe('steer');
    expect(advice({ ...turning, controls: { ctl_rudder: 2 } }).id).toBe('steer');
  });

  it('tack: through the wind, but only with speed enough', () => {
    expect(sayUpwind({ headingDeg: 50 })).toMatchObject({
      id: 'tack',
      params: { side: 'port', deg: 100, hdg: '310' },
      urgent: true,
    });
    const slow = sayUpwind({ headingDeg: 50, speedKn: 3 });
    expect(slow.id).toBe('gainSpeed');
    expect(slow.act.steer).toBeCloseTo(65, 5);
    expect(sayUpwind({ headingDeg: 50, speedKn: 3, memo: { last: 'tack' } }).id).toBe('tack');
  });

  it('PT-58: gybePrepare before gybe', () => {
    // Wind from the east, heading west-south-west (wind over the port quarter), to go west-north-west.
    const run = {
      headingDeg: 245,
      goal: { legs: [legTo([-906, 423], 'run')] },
      controls: { ctl_jib_sheet: 100 },
    };
    expect(advice({ ...run, controls: { ctl_mainsheet: 100 } })).toMatchObject({
      id: 'gybePrepare',
      act: { controls: { ctl_mainsheet: 5 } },
    });
    expect(advice({ ...run, controls: { ctl_mainsheet: 5 } })).toMatchObject({
      id: 'gybe',
      params: { side: 'starboard', hdg: '295' },
      urgent: true,
    });
  });

  it('sails out', () => {
    expect(advice({ controls: { ctl_main_furl: 0 } })).toMatchObject({
      id: 'mainOut',
      act: { controls: { ctl_main_furl: 100 } },
    });
    expect(advice({ controls: { ctl_jib_furl: 0 } })).toMatchObject({
      id: 'jibOut',
      act: { controls: { ctl_jib_furl: 100, ctl_jib_sheet: 30 } },
    });
  });

  it('PT-22: the sheets, with a wide band until he speaks and a narrow one while he does', () => {
    const main = (pct: number, last = 'good') =>
      advice({ controls: { ctl_mainsheet: pct }, memo: { last } });
    expect(main(20)).toMatchObject({ id: 'easeMain', params: { pct: 40 } });
    expect(main(60)).toMatchObject({ id: 'trimMain', params: { pct: 40 } });
    expect(main(30).id).toBe('good');
    expect(main(30, 'easeMain').id).toBe('easeMain');
    const jib = (pct: number, last = 'good') =>
      advice({ controls: { ctl_jib_sheet: pct }, memo: { last } });
    expect(jib(70)).toMatchObject({ id: 'easeJib', params: { pct: 100 } });
    expect(jib(85).id).toBe('good');
    expect(jib(85, 'easeJib').id).toBe('easeJib');
    expect(sayUpwind({ controls: { ctl_jib_sheet: 40 } })).toMatchObject({
      id: 'trimJib',
      params: { pct: 0 },
    });
  });

  it('good: what comes next, and when', () => {
    // 6 kn is 3.09 m/s: 1000 m take 5.4 minutes.
    expect(advice()).toMatchObject({ id: 'good', params: { turn: 'goal', min: 5 } });
    expect(advice().act.steer).toBeCloseTo(0, 5);
    expect(sayUpwind().params).toEqual({ turn: 'tack', min: 5 });
    const bend = [NORTH, legTo([300, 2000], 'reach', [0, 1000])];
    expect(advice({ goal: { legs: bend } }).params.turn).toBe('turn');
    const runs = [legTo([-906, 423], 'run'), legTo([-1812, 0], 'run', [-906, 423])];
    const downwind = { headingDeg: 295, controls: { ctl_mainsheet: 100 }, goal: { legs: runs } };
    expect(advice(downwind).params.turn).toBe('gybe');
    expect(advice({ boat: { northM: 950 } }).params).toEqual({ turn: 'goal', min: 0 });
  });

  const engine = (leverPct: number, running = true) => ({
    engine: { ...initialEngine({ running, leverPct }) },
  });
  const NARROW = { legs: [legTo([0, 1000], 'motor')] };
  const FURLED = { ctl_main_furl: 0, ctl_jib_furl: 0 };

  it('narrow water: engine, jib, bow to the wind, mainsail, ahead', () => {
    expect(advice({ goal: NARROW })).toMatchObject({
      id: 'engineOn',
      act: { engine: 'start' },
      params: { why: 'narrow' },
    });
    expect(advice({ goal: NARROW, memo: { calm: true } }).params.why).toBe('calm');
    const lines = parseUrlState('').lines;
    expect(advice({ goal: NARROW, state: { lines: { ...lines, fouled: true } } })).toMatchObject({
      id: 'clearPropeller',
      urgent: true,
    });
    const on = { goal: NARROW, state: engine(0) };
    expect(advice({ ...on, controls: { ctl_jib_sheet: 60 } }).id).toBe('easeJibToRoll');
    expect(advice(on)).toMatchObject({ id: 'jibAway', act: { controls: { ctl_jib_furl: 0 } } });
    const jibIn = { ...on, controls: { ctl_jib_furl: 0 } };
    expect(advice(jibIn)).toMatchObject({
      id: 'headUp',
      act: { steer: 90, lever: 30 },
      params: { side: 'starboard', hdg: '090', why: 'furl' },
    });
    const rollIn = { controls: { ctl_main_furl: 0 }, steer: 90, lever: 25 };
    expect(advice({ ...jibIn, headingDeg: 70 })).toMatchObject({ id: 'mainAway', act: rollIn });
    expect(advice({ ...jibIn, memo: { last: 'mainAway' } }).id).toBe('mainAway');
    expect(advice({ ...on, controls: FURLED })).toMatchObject({
      id: 'motorOn',
      act: { steer: 0, lever: 40 },
      params: { pct: 40, hdg: '000' },
    });
  });

  it('with land close to windward she is not turned towards it', () => {
    const near = { boat: { eastM: 0, northM: 1300 }, state: { ...engine(20) } };
    const s = advice({
      ...near,
      headingDeg: 270,
      goal: { legs: [legTo([-1000, 1300], 'motor', [0, 1300])] },
      controls: { ctl_jib_furl: 0 },
      state: { ...near.state, wind: { ...parseUrlState('?wd=0&ws=12').wind } },
    });
    expect(s.id).toBe('mainAway');
    expect(s.act.steer).toBeCloseTo(270, 5);
  });

  it('under engine to a leg she can sail: sails out, lever back, engine off', () => {
    const out = (controls: Partial<Controls>, leverPct = 40, headingDeg = 0) =>
      advice({ headingDeg, controls, state: engine(leverPct) });
    expect(out(FURLED)).toMatchObject({
      id: 'headUp',
      act: { steer: 65, lever: 30 },
      params: { side: 'starboard', why: 'set' },
    });
    expect(out(FURLED, 30, 60)).toMatchObject({
      id: 'mainOut',
      act: { controls: { ctl_main_furl: 100, ctl_mainsheet: 30 } },
    });
    // Asked for it, he waits until nearly all of it is out.
    const rolling = (ctl_main_furl: number, last: string) =>
      advice({
        headingDeg: 60,
        controls: { ctl_main_furl, ctl_jib_furl: 0 },
        state: engine(30),
        memo: { last },
      }).id;
    expect(rolling(21, 'mainOut')).toBe('mainOut');
    expect(rolling(91, 'mainOut')).toBe('mainOut');
    expect(rolling(93, 'mainOut')).toBe('steer');
    expect(rolling(50, 'steer')).toBe('steer');
    expect(out({ ctl_jib_furl: 0 }).id).toBe('jibOut');
    expect(out({})).toMatchObject({ id: 'leverZero', act: { lever: 0 } });
    expect(out({}, 0)).toMatchObject({ id: 'engineOff', act: { engine: 'stop' } });
  });

  it('out of the made-up marina: the way in, the other way round', () => {
    const s = parseUrlState('?pl=marina&go=sea');
    expect(s.goal?.memo.out).toBe(false);
    expect(s.goal?.legs.slice(0, 3).every((l) => l.kind === 'motor' && l.way === -1)).toBe(true);
    // In the lane between the yachts she turns round without moving on.
    const lane = '?pl=marina&go=sea&pe=-50&pn=1468&hdg=90&eng=1&mf=0&jf=0';
    expect(parseUrlState(`${lane}&bs=1`).goal?.advice).toMatchObject({
      id: 'stop',
      params: { why: 'turn' },
    });
    expect(parseUrlState(`${lane}&bs=0`).goal?.advice?.id).toBe('turnRound');
    // Outside the entrance she is out.
    expect(parseUrlState('?pl=marina&go=sea&pe=-250&pn=1466').goal?.memo.out).toBe(true);
  });

  it('the same instruction is the same object', () => {
    const first = advice();
    expect(advice({ goal: { advice: first } })).toBe(first);
  });
});

describe('sheets and reefs', () => {
  it('sheetFor', () => {
    expect(sheetFor(50, 12, 100)).toEqual({ main: 10, jib: 0 });
    expect(sheetFor(90, 18, 65)).toEqual({ main: 50, jib: 75 });
    expect(sheetFor(150, 12, 100)).toEqual({ main: 100, jib: 100 });
    expect(sheetFor(-150, 12, 100)).toEqual({ main: 100, jib: 100 });
  });

  it('PT-22: from close-hauled to a run no sheet is ever pulled in', () => {
    let before = sheetFor(40, 12, 100);
    for (let twa = 41; twa <= 180; twa += 1) {
      const now = sheetFor(twa, 12, 100);
      expect(now.main).toBeGreaterThanOrEqual(before.main);
      expect(now.jib).toBeGreaterThanOrEqual(before.jib);
      before = now;
    }
  });

  it('reefFor keeps a reef until the wind is 2 kn below its row', () => {
    const cases: [number, number, number][] = [
      [15, 100, 100],
      [18, 100, 65],
      [15, 65, 65],
      [13, 65, 100],
      [24, 65, 45],
    ];
    for (const [tws, now, want] of cases) {
      expect(reefFor(tws, now)).toEqual({ main: want, jib: want });
    }
  });
});

describe('the texts, the switch and the link', () => {
  it('per cent in Easy ropes only, and the autopilot’s buttons while it steers', () => {
    const trim = advice({ controls: { ctl_mainsheet: 60 } });
    const text = (ropesMode: 'easy' | 'realistic', mode: 'off' | 'heading', a = trim) => {
      const s = parseUrlState('');
      return adviceText(a, {
        settings: { ...s.settings, ropesMode },
        autopilot: { ...s.autopilot, mode },
      }).text;
    };
    expect(text('easy', 'heading')).toBe('Pull the mainsheet in. Set it to about 40 %.');
    expect(text('realistic', 'off')).toBe('Pull the mainsheet in.');
    const steer = advice({ headingDeg: 20 });
    expect(text('easy', 'off', steer)).toBe('Turn 20° to port (left), to 000°.');
    expect(text('easy', 'heading', steer)).toContain('Use the autopilot');
    const under = (id: AdviceId, params: Record<string, number | string>) =>
      text('easy', 'heading', {
        id,
        act: {},
        params: { side: 'port', hdg: '090', pct: 30, ...params },
        urgent: false,
      });
    for (const id of ['motorOut', 'motorOn', 'headUp', 'toGate'] as const) {
      const more = { headUp: { why: 'set' }, motorOut: { how: 'ahead' } };
      expect(under(id, id in more ? more[id as keyof typeof more] : {}), id).toMatch(
        /090°.*\. Use the autopilot's buttons\.$/,
      );
    }
    expect(under('approach', { how: 'ahead' })).toContain('Use the autopilot');
    expect(under('approach', { how: 'astern' })).toBe('A little astern: she is too fast.');
  });

  it('every instruction has its strings', () => {
    const en = UI_STRINGS.en as Readonly<Record<string, string>>;
    const variants: Partial<Record<AdviceId, string[]>> = {
      toGate: ['', '.coast'],
      motorOut: ['.ahead', '.coast', '.help'],
      turnRound: ['.both', '.bow', '.stern', '.lever.ahead', '.lever.astern'],
      berthWind: ['', '.side', '.ahead', '.astern', '.also.side', '.also.ahead', '.also.astern'],
      approach: ['.ahead', '.coast', '.astern'],
      stop: ['.astern', '.ahead', '.wait', '.bow'],
      parked: ['.anchor', '.buoy', '.berth'],
      motorIn: ['.ahead', '.coast'],
      backIn: ['.astern', '.coast', '.ahead'],
      sternToBerth: ['.push', '.wait'],
      outAgain: ['.ahead', '.astern'],
      pullIn: ['.port', '.starboard'],
      castOff: ['.shore', '.buoy'],
      weigh: ['.ahead', '.coast', '.tight', '.up'],
    };
    const has = (id: AdviceId) => {
      for (const how of variants[id] ?? ['']) expect(en[`captain.${id}${how}`], id).toBeTruthy();
      const reasons = {
        engineOn: ['marina', 'calm', 'narrow', 'park', 'anchor'],
        headUp: ['furl', 'set'],
        stop: ['anchor', 'buoy', 'turn', 'berth', 'quay'],
        silence: ['digging', 'slipped'],
        sideways: ['berth', 'lines'],
        pullIn: ['reach', 'aside'],
        takePort: ['first', 'wind', 'second'],
        takeStarboard: ['first', 'wind', 'second'],
      };
      const why = (reasons as Record<string, string[]>)[id];
      if (id === 'sternToBerth' || id === 'outAgain') {
        for (const how of variants[id] ?? []) expect(en[`captain.${id}${how}.why`]).toBeTruthy();
      } else if (why) for (const w of why) expect(en[`captain.${id}.why.${w}`], id).toBeTruthy();
      else if (id !== 'good') expect(en[`captain.${id}.why`], id).toBeTruthy();
    };
    ADVICE_IDS.forEach(has);
    expect(en['captain.neutral.why.still']).toBeTruthy();
    for (const kind of ['stern', 'bow']) expect(en[`captain.push.${kind}`]).toContain('{push}');
    for (const turn of ['tack', 'gybe', 'turn', 'goal']) {
      expect(en[`captain.good.${turn}`]).toContain('{min}');
      expect(en[`captain.good.soon.${turn}`]).toBeTruthy();
    }
  });

  it('ca=0 goes round; without it the captain speaks', () => {
    const params = (s: AppState) => new URLSearchParams(serializeUrlState(s));
    const on = parseUrlState('?go=sea');
    expect(on.settings.captain).toBe(true);
    expect(params(on).has('ca')).toBe(false);
    const off = reduce(on, { type: 'setCaptain', on: false });
    expect(params(off).get('ca')).toBe('0');
    expect(parseUrlState(`?${params(off).toString()}`).settings.captain).toBe(false);
    expect(reduce(off, { type: 'setCaptain', on: false })).toBe(off);
    expect(parseUrlState('?ca=2').settings.captain).toBe(true);
  });

  it('a goal has its advice at once, also while paused, and "there" stays', () => {
    const s = parseUrlState('?wd=0&ws=12&hdg=50&go=sea');
    expect(s.goal?.advice).not.toBeNull();
    const there = parseUrlState('?go=10.0,10.0');
    expect(there.goal).toMatchObject({ done: true, advice: { id: 'arrived' } });
    const later = reduce(there, { type: 'step', dt: 0.1 });
    expect(later.goal).toBe(there.goal);
  });
});
