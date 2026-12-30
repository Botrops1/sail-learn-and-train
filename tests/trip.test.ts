import { notHeldKey } from '../src/ui/tripCard';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import harbourFile from '../content/areas/trogir-harbour.json';
import trogirFile from '../content/areas/trogir.json';
import { adviseCaptain, type Advice, type AdviceId } from '../src/app/captainAdvice';
import { turnsLeft, type GoalState } from '../src/app/goal';
import { reduce, type Action, type AppState } from '../src/app/store';
import { rewound } from '../src/app/rewind';
import { stepTrip, type TripState } from '../src/app/trip';
import { parseUrlState, serializeUrlState } from '../src/app/urlState';
import { AREAS, useArea, type AreaData } from '../src/model/area';
import { boat } from '../src/model/boat';
import { localParts } from '../src/model/clock';
import type { RealAreaData } from '../src/model/realArea';
import type { RealHarbourData } from '../src/model/realHarbour';
import { areaGoals } from '../src/model/route';
import { nextLocalTime, QUICK, settleFrom, TRIPS, tripPart } from '../src/model/trips';
import { sailToGoal } from './goalLearner';

/** The day out (PHASE_DAYOUT_SPEC 4), in the real area. */
const trogir = trogirFile as unknown as AreaData;
beforeAll(() => {
  (trogir.real as RealAreaData).harbour = harbourFile as unknown as RealHarbourData;
  useArea(trogir);
});
afterAll(() => useArea(AREAS.adriatic as AreaData));

const day = (part: string, rest = '') => parseUrlState(`?ar=trogir&day=${part}${rest}`);
const go = (s: AppState) => reduce(s, { type: 'trip', command: 'go' });
const clock = (s: AppState) => {
  const { hour, minute } = localParts(s.clock.utcMs);
  return hour * 60 + minute;
};
/** Steps of the app, `dt` seconds of the learner's time each, until `until` or `maxS`. */
function run(from: AppState, maxS: number, until: (s: AppState) => boolean): AppState {
  let s = from;
  for (let t = 0; t < maxS && !until(s); t += 1 / 60) s = reduce(s, { type: 'step', dt: 1 / 60 });
  return s;
}

describe('the parts of the day', () => {
  it('each part has a goal of its area or an end time, never both', () => {
    for (const trip of TRIPS) {
      expect(trip.area).toBe('trogir');
      const goals = new Set(areaGoals().map((goal) => goal.id));
      for (const part of trip.parts) {
        expect((part.goal === undefined) !== (part.until === undefined)).toBe(true);
        if (part.goal) expect(goals).toContain(part.goal);
      }
    }
    expect(tripPart('leave', 'adriatic')).toBeNull();
    expect(tripPart('nowhere')).toBeNull();
  });

  it('the next local time, also past midnight, and where the clock starts to run', () => {
    const evening = Date.UTC(2026, 5, 1, 18, 45, 30);
    const morning = nextLocalTime(evening, '06:00');
    expect(new Date(morning).toISOString()).toBe('2026-06-02T04:00:00.000Z');
    expect(new Date(settleFrom(evening, morning)).toISOString()).toBe('2026-06-02T03:40:00.000Z');
    expect(settleFrom(morning - 60_000, morning)).toBe(morning - 60_000);
  });

  it('every part starts as its link says: at the berth, or held by the anchor', () => {
    for (const [i, part] of (TRIPS[0]?.parts ?? []).entries()) {
      const s = day(part.id);
      expect(s.trip).toMatchObject({ part: i, phase: 'plan', quick: true });
      expect(s.goal).toBeNull();
      if (i > 0) expect(s.anchor.phase, part.id).toBe('set');
      else expect(s.lines.lines).not.toHaveLength(0);
    }
  });

  it('its link brings the same part back, before it and under way', () => {
    const before = day('sail');
    expect(serializeUrlState(before)).toContain('day=sail');
    const under = go(before);
    expect(under.trip?.phase).toBe('sail');
    const back = parseUrlState(serializeUrlState(under));
    expect(back.trip).toMatchObject({ part: 2, phase: 'sail' });
    expect(back.goal?.target.id).toBe('necujam');
    expect(back.boat.eastM).toBeCloseTo(under.boat.eastM, 0);
  });
});

describe('time on the day out', () => {
  it('at anchor the clock jumps, runs on fast with the engine off, and the next plan follows', () => {
    const start = reduce(day('lunch'), { type: 'engine', command: 'start' });
    const waiting = go(start);
    expect(waiting.trip?.phase).toBe('wait');
    expect(waiting.engine.running).toBe(false);
    expect(waiting.settings.timeScale).toBe(QUICK.waitScale);
    expect(clock(waiting)).toBe(12 * 60 + 10);
    // The speed the day sets by itself is not in the link.
    expect(serializeUrlState(waiting)).not.toContain('tx=');
    const after = run(waiting, 20, (s) => s.trip?.phase !== 'wait');
    expect(after.trip).toMatchObject({ part: 2, phase: 'plan' });
    expect(after.settings.timeScale).toBe(1);
    expect(clock(after)).toBe(12 * 60 + 30);
    expect(after.anchor.phase).toBe('set');
  });

  it('the night ends the day, and the anchor has held', () => {
    const after = run(go(day('night')), 20, (s) => s.trip?.phase !== 'wait');
    expect(after.trip?.phase).toBe('end');
    expect(clock(after)).toBe(6 * 60);
    expect(after.anchor).toMatchObject({ phase: 'set', alarm: false });
    expect(serializeUrlState(after)).not.toContain('day=');
    expect(reduce(after, { type: 'trip', command: 'stop' }).trip).toBeNull();
  });

  it('the alarm stops the fast clock; without a holding anchor the hours do not pass', () => {
    const waiting = go(day('night'));
    const alarm = { ...waiting, anchor: { ...waiting.anchor, alarm: true } };
    const woken = reduce(alarm, { type: 'step', dt: 1 / 60 });
    expect(woken.trip).toMatchObject({ part: 4, phase: 'plan' });
    expect(woken.settings.timeScale).toBe(1);
    const loose = day('night');
    const slipping = { ...loose, anchor: { ...loose.anchor, phase: 'bottom' as const } };
    expect(go(slipping).trip?.phase).toBe('plan');
    // Nobody but the card says what to do: no goal, or the captain is switched off.
    expect(notHeldKey({ ...slipping, goal: null })).toBe('trip.notHeld.alone');
    const { goal } = go(day('sail'));
    expect(notHeldKey({ ...slipping, goal })).toBe('trip.notHeld');
    const alone = reduce({ ...slipping, goal }, { type: 'setCaptain', on: false });
    expect(notHeldKey(alone)).toBe('trip.notHeld.alone');
  });

  it('time runs fast after some quiet seconds, and slowly again when he speaks', () => {
    const sailing = go(day('sail'));
    /** `seconds` of the app in which the captain says `id`. */
    const says = (from: AppState, id: AdviceId, seconds: number): AppState => {
      const goal = from.goal as GoalState;
      const said = { ...goal, advice: { ...(goal.advice as Advice), id } };
      const next = { ...from, goal: said, rig: { ...from.rig, timeS: from.rig.timeS + seconds } };
      return stepTrip(from, next);
    };
    let s = says(sailing, 'good', QUICK.afterS - 1);
    expect(s.settings.timeScale).toBe(1);
    // A word in between, and the quiet seconds count from the start.
    s = says(says(s, 'steer', 1), 'good', QUICK.afterS - 1);
    expect(s.settings.timeScale).toBe(1);
    s = says(s, 'good', 2);
    expect(s).toMatchObject({ settings: { timeScale: QUICK.scale }, trip: { fast: true } });
    expect(says(s, 'steer', 0.1)).toMatchObject({
      settings: { timeScale: 1 },
      trip: { fast: false },
    });
    // A speed chosen by hand stays.
    const byHand = reduce(s, { type: 'setTimeScale', scale: 4 });
    expect(says(says(byHand, 'good', 9), 'steer', 1).settings.timeScale).toBe(4);
    const slow = reduce(s, { type: 'setTimeScale', scale: 1 });
    expect(slow.trip?.quick).toBe(false);
    expect(says(slow, 'good', 9).settings.timeScale).toBe(1);
    // Switched off, it goes back at once and stays slow.
    const off = reduce(s, { type: 'trip', command: { quick: false } });
    expect(says(off, 'good', 60).settings.timeScale).toBe(1);
  });

  it('going back in time ends the fast time', () => {
    const before = go(day('sail'));
    const fast: AppState = {
      ...before,
      settings: { ...before.settings, timeScale: QUICK.scale },
      trip: { ...(before.trip as TripState), fast: true },
    };
    expect(rewound(fast, before)).toMatchObject({
      settings: { timeScale: 1 },
      trip: { phase: 'sail', fast: false },
    });
    const plan = day('lunch');
    const waiting = go(plan);
    for (const past of [plan, waiting]) {
      expect(rewound(waiting, past)).toMatchObject({
        settings: { timeScale: 1 },
        trip: { part: 1, phase: 'plan' },
      });
    }
  });

  it('another goal, another place or the end of the day leaves it, at the normal speed', () => {
    const waiting = go(day('lunch'));
    for (const action of [
      { type: 'trip', command: 'stop' },
      { type: 'setGoal', target: { id: 'necujam' } },
      { type: 'goToPlace', place: 'necujam' },
    ] as Action[]) {
      const s = reduce(waiting, action);
      expect(s.trip, action.type).toBeNull();
      expect(s.settings.timeScale).toBe(1);
    }
  });
});

describe('the anchor up (PT-92)', () => {
  it('PT-92: the engine brings her to the anchor, the windlass takes in the loose chain', () => {
    const { maxMps } = boat.captain.weigh;
    let pulledTooHard = 0;
    let away = 0;
    const r = sailToGoal(go(day('sail')), null, {
      maxS: 260,
      trace: (_t, s) => {
        if (s.anchor.cutOut) pulledTooHard += 1;
        if (s.anchor.phase === 'stowed') return;
        const off = Math.hypot(s.anchor.eastM - s.boat.eastM, s.anchor.northM - s.boat.northM);
        away = Math.max(away, off);
        if (s.anchor.phase === 'set') expect(s.boat.speedMps).toBeLessThan(maxMps + 0.3);
      },
    });
    expect(r.order.slice(0, 2)).toEqual(['engineOn', 'weigh']);
    expect(r.state.anchor.phase).toBe('stowed');
    expect(pulledTooHard).toBe(0);
    expect(away).toBeLessThan(70);
    // Then a little speed, the sails, and only then the engine off: she never lies in irons.
    const then = r.order.slice(2);
    for (const id of ['wayOn', 'mainOut', 'jibOut', 'engineOff']) expect(then).toContain(id);
    expect(then.indexOf('wayOn')).toBeLessThan(then.indexOf('mainOut'));
    expect(then).not.toContain('irons');
    expect(r.bumps).toBe(0);
  });

  it('pulled too hard the windlass stops, and he asks to come closer first', () => {
    const s = go(day('sail'));
    const running = reduce(s, { type: 'engine', command: 'start' });
    // A little farther from the anchor than the chain likes: it is tight.
    const { eastM, northM } = running.anchor;
    const { boat: hull } = running;
    const off = Math.hypot(hull.eastM - eastM, hull.northM - northM);
    const out = (bow: number, there: number) => there + ((bow - there) * (off + 7)) / off;
    const taut = { ...hull, eastM: out(hull.eastM, eastM), northM: out(hull.northM, northM) };
    const cut = { ...running, boat: taut, anchor: { ...running.anchor, cutOut: true } };
    // Close enough again, he asks for the button once more.
    expect(adviseCaptain({ ...cut, boat: hull }, cut.goal as GoalState).advice).toMatchObject({
      act: { windlass: 'up' },
    });
    expect(adviseCaptain(cut, cut.goal as GoalState).advice).toMatchObject({
      id: 'weigh',
      params: { how: 'tight' },
      act: { windlass: 'off', lever: boat.captain.weigh.leverPct },
    });
  });
});

describe('the anchor up in other places and winds', () => {
  const lie = 'pl=necujam&mf=0&jf=0&bs=0&eng=1&an=50&ax=6585.2,-13861.8&as=1&go=saldun';
  it.each([12, 30])('in %i kn, also after the windlass has switched itself off', (kn) => {
    const start = parseUrlState(`?ar=trogir&${lie}&hdg=315&pe=6622&pn=-13902&wd=-45&ws=${kn}`);
    const cut = { ...start, anchor: { ...start.anchor, cutOut: true } };
    const r = sailToGoal(cut, null, { maxS: 420 });
    expect(r.state.anchor.phase).toBe('stowed');
    expect(r.order).toContain('mainOut');
  });
});

describe('the way to Nečujam', () => {
  it('long runs before the wind: few gybes on the open water', () => {
    const s = go(day('sail'));
    expect(turnsLeft(s.goal as GoalState)).toBeLessThanOrEqual(16);
  });
});

describe('the way back to our berth', () => {
  it.each([18, 22])(
    'from the anchor to the berth in the morning calm, no bump (%i kn by day)',
    (kn) => {
      const start = go(parseUrlState(`?ar=trogir&day=home&wg=${kn}`));
      expect(start.anchor.phase).toBe('set');
      const { state } = sailToGoal(start, null, { maxS: 3000, slow: true, readS: 2, pilot: true });
      expect(state.trip).toMatchObject({ part: 1, phase: 'end' });
      expect(state.trip?.log?.moments.map(({ kind, ok }) => [kind, ok])).toEqual([
        ['weighed', true],
        ['moored', true],
      ]);
      // Before the sea breeze comes up.
      expect(state.clock.utcMs).toBeLessThan(Date.UTC(2026, 5, 2, 8));
      expect(state.wind.twsKn).toBeLessThan(5);
    },
  );
});
