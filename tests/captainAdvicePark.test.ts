import { describe, expect, it } from 'vitest';
import { adviseCaptain, type Advice } from '../src/app/captainAdvice';
import type { GoalMemo, GoalState } from '../src/app/goal';
import { reduce, type AppState } from '../src/app/store';
import { parseUrlState } from '../src/app/urlState';
import { ANCHOR_STOWED, type AnchorState } from '../src/model/anchor';
import { adviceText } from '../src/ui/captainBubble';
import { sailToGoal, type SailResult } from './goalLearner';

/** PHASE_GOAL_SPEC 9.3, 9.5: parked by the captain's advice alone, in the made-up bay. */

const SAILS_SET = 'eng=0&mf=100&jf=100&bs=3';
const BAY = `?pl=bay&pe=-1100&pn=60&hdg=270&${SAILS_SET}`;

function expectParked(r: SailResult): void {
  expect(r).toMatchObject({ done: true, bumps: 0 });
  expect(r.state.goal?.advice?.id).toBe('parked');
  expect(r.minDepthM).toBeGreaterThanOrEqual(2.6);
}

describe('parked at anchor by the captain’s advice', () => {
  it.each([
    [-90, 12, 800],
    // The owner's checklist.
    [-90, 10, 800],
    [90, 12, 900],
    [45, 24, 800],
  ])('wind from %i°, %i kn', (wd, ws, maxS) => {
    const r = sailToGoal(`${BAY}&wd=${wd}&ws=${ws}`, 'bay-anchor', { maxS, readS: 1.5 });
    expectParked(r);
    expect(r.state.anchor.phase).toBe('set');
    expect(r.ids.anchorDown).toBeLessThanOrEqual(2);
    expect(r.ids.payOut).toBe(1);
    expect(r.ids.neutral).toBe(1);
    expect(r.state.engine.leverPct).toBe(0);
  });

  it.each([
    ['south', 'pe=-1250&pn=-350&hdg=0', 180, 14],
    ['north', 'pe=-1290&pn=330&hdg=180', 0, 8],
  ])('from behind the headland in the %s, clear of it', (_, start, wd, ws) => {
    const link = `?pl=bay&${start}&${SAILS_SET}&wd=${wd}&ws=${ws}`;
    expectParked(sailToGoal(link, 'bay-anchor', { maxS: 900, readS: 1.5 }));
  });
}, 30_000);

describe('parked at anchor, and then the wind rises', () => {
  const step = (state: AppState, seconds: number, until?: string): AppState => {
    let s = state;
    for (let t = 0; t < seconds && s.goal?.advice?.id !== until; t += 0.1) {
      s = reduce(s, { type: 'step', dt: 0.1 });
    }
    return s;
  };
  const wind = (state: AppState, kn: number) =>
    reduce(state, { type: 'setControls', values: { ctl_wind_speed: kn } });
  const words = (s: AppState) => adviceText(s.goal?.advice as Advice, s);

  it('he says that the anchor slips, then to switch the alarm off, then that she is parked', () => {
    const link = `${BAY}&wd=-90&ws=12`;
    let s = sailToGoal(link, 'bay-anchor', { maxS: 800, readS: 1.5 }).state;
    // In the same wind nothing changes, not even the object.
    const parked = s.goal;
    s = step(s, 300);
    expect(s.goal).toBe(parked);

    // Most of the chain taken in again, then a strong wind.
    s = reduce(s, { type: 'windlass', motion: 'up' });
    while (s.anchor.chainOutM > 25) s = step(s, 0.1);
    s = step(wind(reduce(s, { type: 'windlass', motion: 'off' }), 30), 60, 'dragging');
    expect(s.anchor).toMatchObject({ dragging: true, alarm: true });
    expect(s.goal).toMatchObject({ done: true, advice: { id: 'dragging', urgent: true } });

    // Less wind: "it holds" only once it has held for 10 s.
    s = step(wind(s, 5), 60, 'silence');
    expect(s.goal?.memo.heldS).toBe(10);
    expect(words(s)).toEqual({
      text: 'It holds. Switch the anchor alarm off.',
      why: 'The anchor slipped, and now it holds again.',
    });
    s = step(reduce(s, { type: 'silenceAnchorAlarm' }), 1);
    expect(s.goal).toMatchObject({ done: true, advice: { id: 'parked' } });
  });
}, 30_000);

describe('parked on the buoy by the captain’s advice', () => {
  it.each([
    [90, 12, 600],
    [0, 8, 600],
    [45, 24, 900],
    // A calm: no wind slows her down, so the engine has to.
    [90, 3, 600],
  ])('wind from %i°, %i kn', (wd, ws, maxS) => {
    const r = sailToGoal(`${BAY}&wd=${wd}&ws=${ws}`, 'bay-buoy', { maxS, readS: 1.5 });
    expectParked(r);
    expect(r.state.lines.lines.map((l) => l.code)).toEqual(['bl']);
    expect(r.state.engine.running).toBe(false);
  });
}, 30_000);

interface Case {
  go?: 'bay-anchor' | 'bay-buoy';
  boat?: Partial<AppState['boat']>;
  leverPct?: number;
  running?: boolean;
  anchor?: Partial<AnchorState>;
  memo?: Partial<GoalMemo>;
  goal?: Partial<GoalState>;
}

/** Wind 270°, 10 kn, sails away, engine on; the anchor's place lies 57 m ahead of the boat. */
function say(change: Case = {}): Advice {
  const s = parseUrlState(
    `?pl=bay&pe=-1500&pn=10&hdg=270&bs=0&wd=-90&ws=10&go=${change.go ?? 'bay-anchor'}`,
  );
  const g = s.goal as GoalState;
  return adviseCaptain(
    {
      ...s,
      boat: { ...s.boat, ...change.boat },
      engine: {
        ...s.engine,
        running: change.running ?? true,
        leverPct: change.leverPct ?? 0,
      },
      anchor: { ...ANCHOR_STOWED, ...change.anchor },
    },
    { ...g, advice: null, ...change.goal, memo: { ...g.memo, ...change.memo } },
  ).advice;
}
const text = (a: Advice, ropesMode: 'easy' | 'realistic' = 'easy') => {
  const s = parseUrlState('');
  return adviceText(a, { settings: { ...s.settings, ropesMode }, autopilot: s.autopilot });
};

describe('the parking rules, one by one', () => {
  it('to the gate: fast when far, slow near it', () => {
    const memo = { final: false };
    const far = say({ memo, boat: { eastM: -1300 } });
    expect(far).toMatchObject({ id: 'toGate', act: { lever: 35 }, params: { pct: 35 } });
    expect(far.act.steer).toBeCloseTo(270, 5);
    expect(say({ memo, boat: { eastM: -1430 } }).act.lever).toBe(20);
    const glide = say({ memo, boat: { eastM: -1430, speedMps: 1.5 } });
    expect(text(glide).text).toMatch(/^Steer 270°, lever to the middle\./);
  });

  it('the approach: slower the nearer she is', () => {
    const at = (bowM: number, speedMps: number) =>
      say({ memo: { final: true }, boat: { eastM: -1565 + bowM + 7.6, speedMps } });
    expect(at(60, 0.9)).toMatchObject({
      id: 'approach',
      act: { lever: 15 },
      params: { how: 'ahead' },
    });
    expect(at(60, 1.2).act.lever).toBe(0);
    expect(at(60, 1.5).act.lever).toBe(-15);
    expect(at(30, 0.9).act.lever).toBe(0);
    expect(at(30, 1).act.lever).toBe(-15);
    expect(at(10, 0.6).act.lever).toBe(0);
    // On the last metres sooner: the crew reaches a buoy only at less than 0.3 m/s.
    expect(at(7, 0.35).act.lever).toBe(-15);
    expect(text(at(7, 0.35)).text).toBe('A little astern: she is too fast.');
    const aside = say({ memo: { final: true }, boat: { headingDeg: 255, speedMps: 0.5 } });
    expect(aside.act.bow).toBe(1);
  });

  it('PT-87: she stands still first, then the anchor goes down', () => {
    const memo = { final: true, stop: true };
    const fast = say({ memo, boat: { speedMps: 0.3, headingDeg: 260 } });
    expect(fast).toMatchObject({ id: 'stop', act: { lever: -20, rudder: 0, bow: 1 } });
    expect(text(fast)).toEqual({
      text: 'Lever a little astern until she stops. Hold her bow into the wind with the bow thruster.',
      why: 'She must stand still before the anchor goes down.',
    });
    expect(say({ memo, boat: { speedMps: -0.3 } }).params.how).toBe('ahead');
    expect(say({ memo, boat: { speedMps: 0.1 } })).toMatchObject({
      id: 'anchorDown',
      act: { lever: 0, rudder: 0, windlass: 'down' },
    });
    const asked = { ...memo, last: 'anchorDown' };
    expect(say({ memo: asked, boat: { speedMps: 0.22 } }).id).toBe('anchorDown');
    expect(say({ memo, boat: { speedMps: 0.22 } }).id).toBe('stop');
    const buoy = { go: 'bay-buoy' as const, memo };
    expect(say({ ...buoy, boat: { speedMps: 0.1, swayMps: 0.29 } }).params.how).toBe('wait');
    expect(say({ ...buoy, boat: { speedMps: 0.2 } })).toMatchObject({
      id: 'takeBuoy',
      act: { lever: 0, take: 'bl' },
    });
  });

  it('PT-31: the chain, dug in, and only then parked', () => {
    const down = (anchor: Partial<AnchorState>, change: Case = {}) =>
      say({
        ...change,
        anchor: { phase: 'bottom', eastM: -1560, northM: 10, chainOutM: 65, ...anchor },
      });
    const over = { boat: { eastM: -1557 } };
    expect(down({ phase: 'hanging', chainOutM: 5 }, over).id).toBe('anchorDown');
    const pay = down({ chainOutM: 20, windlass: 'down' });
    expect(pay).toMatchObject({ id: 'payOut', act: { windlass: 'down', rudder: 0, lever: -15 } });
    const need = Number(pay.params.m);
    expect(need).toBeGreaterThan(50);
    expect(need).toBeLessThanOrEqual(68);
    expect(text(pay).text).toContain(`until ${need} m`);
    expect(text(pay, 'realistic').text).toContain('At the Bow station');
    expect(down({ chainOutM: 20 }, { boat: { speedMps: -0.4 } }).act.lever).toBe(0);
    expect(down({ windlass: 'down' })).toMatchObject({
      id: 'windlassOff',
      act: { windlass: 'off' },
      params: { m: 65 },
    });
    expect(down({})).toMatchObject({ id: 'digIn', act: { lever: -40, rudder: 0 } });
    expect(down({ phase: 'set' }, { memo: { digS: 5 } }).id).toBe('digIn');
    // Two metres to spare while the chain runs, and no more asked for afterwards.
    expect(down({ chainOutM: need - 1 }, { memo: { last: 'payOut' } }).id).toBe('payOut');
    expect(down({ chainOutM: need - 1 }, { memo: { last: 'digIn' } }).id).toBe('digIn');
    // A stopped engine digs nothing in.
    expect(down({}, { running: false })).toMatchObject({ id: 'engineOn', params: { why: 'park' } });
    const dug = { memo: { digS: 12 } };
    expect(down({ phase: 'set' }, { ...dug, leverPct: -40 }).id).toBe('neutral');
    expect(down({ phase: 'set', dragging: true, alarm: true }, dug)).toMatchObject({
      id: 'dragging',
      urgent: true,
    });
    expect(down({ phase: 'set', alarm: true }, dug).act).toEqual({ silence: true });
    const parked = down({ phase: 'set' }, dug);
    expect(parked.id).toBe('parked');
    expect(text(parked).text).toBe('Parked! She lies safely at anchor.');
  });

  it('the anchor dropped on the way, or on the way to a buoy: take it up first', () => {
    const early = { phase: 'bottom', eastM: -1200, northM: 10, chainOutM: 68 } as const;
    const boat = { eastM: -1190 };
    expect(say({ boat, anchor: early }).id).toBe('castOff');
    expect(say({ boat, anchor: { phase: 'hanging', chainOutM: 5 } }).id).toBe('castOff');
    const near = { phase: 'bottom', eastM: -1450, northM: 0, chainOutM: 65 } as const;
    expect(say({ go: 'bay-buoy', anchor: near }).id).toBe('castOff');
  });

  it('with land near she is not turned into the wind to roll the mainsail away', () => {
    const s = parseUrlState(
      '?pl=bay&pe=-1279&pn=-176&hdg=300&bs=2&wd=180&ws=14&mf=100&jf=0&eng=1&go=bay-anchor',
    );
    const g = s.goal as GoalState;
    const { advice } = adviseCaptain(s, { ...g, memo: { ...g.memo, park: true } });
    expect(advice.id).toBe('mainAway');
    expect(Math.abs((advice.act.steer as number) - 180)).toBeGreaterThan(60);
  });
});
