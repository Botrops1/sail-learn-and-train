import { afterEach, describe, expect, it } from 'vitest';
import {
  goalProblem,
  newGoal,
  stepGoal,
  turnsLeft,
  wayAhead,
  type GoalState,
} from '../src/app/goal';
import { initialState, reduce, type AppState } from '../src/app/store';
import { exerciseStartLink, parseUrlState, serializeUrlState } from '../src/app/urlState';
import { DINGHY, HANSE_508, useBoat } from '../src/model/boat';
import { bearing, distance, goPoint, type Point } from '../src/model/route';
import { goalDistance, goalStatus } from '../src/ui/goalPanel';

/** PHASE_GOAL_SPEC 6.8: the goal in the store, its step and its link. */

const open = (query = '?wd=0&ws=12&hdg=50') => parseUrlState(query);
const goalOf = (s: AppState) => s.goal as GoalState;
const setSea = (s: AppState) => reduce(s, { type: 'setGoal', target: { id: 'sea' } });

/** The state `dt` seconds on, with the boat at a point (and the wind turned), then `stepGoal`. */
function moved(s: AppState, to: Point, dt = 0.1, windDeg = s.wind.dirDeg): AppState {
  const next: AppState = {
    ...s,
    rig: { ...s.rig, timeS: s.rig.timeS + dt },
    boat: { ...s.boat, eastM: to[0], northM: to[1] },
    wind: { ...s.wind, dirDeg: windDeg },
  };
  return { ...next, goal: stepGoal(s, next) };
}

/** A point `along` metres on the current leg and `aside` metres to the right of it. */
function onLeg(s: AppState, along: number, aside = 0): Point {
  const l = goalOf(s).legs[goalOf(s).leg] as GoalState['legs'][number];
  const b = bearing(l.from, l.to);
  return goPoint(goPoint(l.from, b, along), b + 90, aside);
}

afterEach(() => useBoat(HANSE_508.meta.id, HANSE_508.meta.name, HANSE_508));

describe('setGoal', () => {
  it('by id and by point', () => {
    const s = setSea(open());
    expect(goalOf(s).target).toEqual({ id: 'sea', kind: 'point', eastM: 300, northM: 1100 });
    expect(goalOf(s).legs.length).toBeGreaterThan(1);
    expect(goalOf(s).legs.every((l) => l.kind === 'beat')).toBe(true);
    const tapped = reduce(s, { type: 'setGoal', target: { eastM: 400, northM: 20 } });
    expect(goalOf(tapped).target).toEqual({ id: null, kind: 'point', eastM: 400, northM: 20 });
    expect(reduce(tapped, { type: 'setGoal', target: null }).goal).toBeNull();
  });

  it('is refused on land, too near and for an unknown id: the goal before stays', () => {
    const s = setSea(open());
    expect(goalProblem(s, 0, 1470)).toBe('land');
    expect(goalProblem(s, 20, 20)).toBe('near');
    expect(goalProblem(s, 300, 1100)).toBeNull();
    expect(reduce(s, { type: 'setGoal', target: { eastM: 0, northM: 1470 } })).toBe(s);
    expect(reduce(s, { type: 'setGoal', target: { eastM: 20, northM: 20 } })).toBe(s);
    expect(reduce(s, { type: 'setGoal', target: { id: 'nowhere' } })).toBe(s);
    expect(reduce(s, { type: 'setGoal', target: { eastM: NaN, northM: 20 } })).toBe(s);
  });

  it('is refused with an exercise loaded, in Learn mode and on the dinghy', () => {
    const link = exerciseStartLink('tacking', open(), 'easy');
    const run = parseUrlState(link);
    expect(run.exercise).not.toBeNull();
    expect(setSea(run)).toBe(run);
    const learn = open('?m=learn');
    expect(setSea(learn)).toBe(learn);
    useBoat('dinghy', 'Training dinghy', DINGHY.data);
    const dinghy = open();
    expect(setSea(dinghy)).toBe(dinghy);
  });

  it('Held still becomes Sailing, and Held still afterwards keeps the goal as it is', () => {
    const sailing = setSea(open('?held=1'));
    expect(sailing.boat.mode).toBe('sailing');
    const held = reduce(sailing, { type: 'setBoatMode', mode: 'held' });
    expect(reduce(held, { type: 'step', dt: 0.1 }).goal).toBe(sailing.goal);
  });

  it('a change of place keeps the goal and plans from the new place', () => {
    const s = reduce(setSea(open()), { type: 'goToPlace', place: 'bay' });
    expect(goalOf(s).target.id).toBe('sea');
    expect(goalOf(s).legs.length).toBeGreaterThan(0);
    expect(goalOf(s).legs[0]?.from).toEqual([s.boat.eastM, s.boat.northM]);
  });

  it('Reset, Learn mode, Exercises mode and loading an exercise clear it', () => {
    const s = setSea(open());
    expect(reduce(s, { type: 'reset' }).goal).toBeNull();
    expect(reduce(s, { type: 'setAppMode', mode: 'learn' }).goal).toBeNull();
    expect(reduce(s, { type: 'setAppMode', mode: 'exercise' }).goal).toBeNull();
    expect(reduce(s, { type: 'setAppMode', mode: 'realistic' }).goal).toBe(s.goal);
    const run = parseUrlState(exerciseStartLink('tacking', s, 'easy'));
    expect(reduce(s, { type: 'load', state: run }).goal).toBeNull();
    // A scene opened from Learn stays in Learn mode: no goal there.
    expect(reduce(s, { type: 'load', state: { ...s, appMode: 'learn' } }).goal).toBeNull();
  });
});

describe('stepGoal', () => {
  it('through the store: sailing on her leg keeps the plan', () => {
    let s = setSea(open());
    for (let i = 0; i < 100; i += 1) s = reduce(s, { type: 'step', dt: 0.1 });
    expect(goalOf(s).replans).toBe(0);
    expect(goalOf(s).done).toBe(false);
  });

  it('through the store: the wind turned by 40° draws the line again after about half a minute', () => {
    for (const query of ['?wd=0&ws=12&hdg=50', '?mode=realistic&wd=0&ws=12&hdg=50']) {
      let s = setSea(open(query));
      s = reduce(s, { type: 'setControls', values: { ctl_wind_dir: 40 } });
      let plannedAt = 0;
      for (let i = 1; i <= 600 && plannedAt === 0; i += 1) {
        s = reduce(s, { type: 'step', dt: 0.1 });
        if (goalOf(s).replans > 0) plannedAt = i / 10;
      }
      expect(plannedAt, query).toBeGreaterThan(6);
      expect(plannedAt, query).toBeLessThan(35);
    }
  });

  it('paused: the same object', () => {
    const s = reduce(setSea(open()), { type: 'setPaused', paused: true });
    expect(reduce(s, { type: 'step', dt: 0.1 }).goal).toBe(s.goal);
  });

  /** Drives her along the current leg at 3 m/s for `seconds`; when each new plan was made. */
  function sailFor(start: AppState, seconds: number, windDeg: number): number[] {
    let s: AppState = { ...start, boat: { ...start.boat, speedMps: 3 } };
    const plans: number[] = [];
    let along = 0;
    for (let i = 1; i <= seconds * 10; i += 1) {
      along += 0.3;
      const before = goalOf(s);
      s = moved(s, onLeg(s, along), 0.1, windDeg);
      if (goalOf(s).replans > before.replans) plans.push(i / 10);
      if (goalOf(s).legs !== before.legs || goalOf(s).leg !== before.leg) along = 0;
    }
    return plans;
  }

  it('a wind turned by 30° gives one new plan within 60 s, by 5° none', () => {
    const s = setSea(open('?wd=0&ws=12&hdg=310'));
    expect(sailFor(s, 60, 30)).toHaveLength(1);
    expect(sailFor(s, 60, 5)).toHaveLength(0);
  });

  it('100 m beside her leg she gets a new plan after 6 to 9 s', () => {
    let s = setSea(open());
    const aside = onLeg(s, 100, 100);
    let plannedAt = 0;
    for (let i = 1; i <= 120 && plannedAt === 0; i += 1) {
      s = moved(s, aside);
      if (goalOf(s).replans > 0) plannedAt = i / 10;
    }
    expect(plannedAt).toBeGreaterThanOrEqual(6);
    expect(plannedAt).toBeLessThanOrEqual(9);
    expect(distance(goalOf(s).legs[0]?.from as Point, aside)).toBeLessThan(0.001);
  });

  it('past the end of a leg comes the next one, and a turn less', () => {
    const s = setSea(open());
    const first = goalOf(s).legs[0] as GoalState['legs'][number];
    const turns = turnsLeft(goalOf(s));
    expect(turns).toBe(goalOf(s).legs.length - 1);
    const next = moved(s, onLeg(s, distance(first.from, first.to) + 5));
    expect(goalOf(next).leg).toBe(1);
    expect(turnsLeft(goalOf(next))).toBe(turns - 1);
  });

  it('within 50 m of the goal she is there, and stays so', () => {
    const s = moved(setSea(open()), [300, 1055]);
    expect(goalOf(s).done).toBe(true);
    expect(moved(s, [0, 0]).goal).toBe(s.goal);
  });

  it('land in the way: she goes round it', () => {
    const s = moved(setSea(open()), [0, 0]);
    const round = reduce(
      { ...s, boat: { ...s.boat, eastM: -200, northM: 1300 } },
      { type: 'setGoal', target: { eastM: -1565, northM: 10 } },
    );
    expect(goalOf(round).way.length).toBeGreaterThan(1);
    expect(goalOf(round).legs[goalOf(round).legs.length - 1]?.to).toEqual([-1565, 10]);
  });

  it('no way at all: she looks again only 200 m further on', () => {
    // On land, set by hand: `setGoal` refuses it.
    let s = setSea(open());
    const target = { id: null, kind: 'point' as const, eastM: 0, northM: 1470 };
    s = { ...s, goal: newGoal(s, target) };
    expect(goalOf(s).legs).toHaveLength(0);
    expect(goalOf(s).advice?.id).toBe('noWay');
    expect(wayAhead(s)).toEqual([]);
    s = { ...s, goal: { ...goalOf(s), target: { ...target, northM: 1000 } } };
    for (let i = 0; i < 60; i += 1) s = moved(s, [0, 100]);
    expect(goalOf(s).legs).toHaveLength(0);
    s = moved(s, [0, 210]);
    expect(goalOf(s).legs.length).toBeGreaterThan(0);
  });

  it('a calm: one leg under engine to each corner, and sails again above 5 kn', () => {
    const calm = setSea(open('?wd=0&ws=3&hdg=50'));
    expect(goalOf(calm).memo.calm).toBe(true);
    expect(goalOf(calm).legs.map((l) => l.kind)).toEqual(['motor']);
    const blow = (s: AppState, twsKn: number, seconds: number): AppState => {
      let next = s;
      for (let i = 0; i < seconds; i += 1) {
        next = moved({ ...next, wind: { ...next.wind, twsKn } }, [0, 0], 1);
      }
      return next;
    };
    expect(goalOf(blow(calm, 4.8, 200)).memo.calm).toBe(true);
    const wind = blow(calm, 8, 60);
    expect(goalOf(wind).memo.calm).toBe(false);
    expect(goalOf(wind).legs.every((l) => l.kind === 'beat')).toBe(true);
    expect(goalOf(blow(wind, 4.2, 200)).memo.calm).toBe(false);
  });

  it('the way ahead begins at her foot on the leg and ends at the goal', () => {
    const s = setSea(open());
    const ahead = wayAhead(moved(s, onLeg(s, 100, 30)));
    expect(distance(ahead[0] as Point, onLeg(s, 100))).toBeLessThan(0.01);
    expect(ahead[ahead.length - 1]).toEqual([300, 1100]);
    expect(ahead).toHaveLength(goalOf(s).legs.length + 1);
  });
});

describe('the status line', () => {
  it('distances: miles with one decimal from half a mile, below that metres rounded to 10', () => {
    expect(goalDistance(926)).toBe('0.5 nm');
    expect(goalDistance(925)).toBe('930 m');
    expect(goalDistance(3000)).toBe('1.6 nm');
    expect(goalDistance(64)).toBe('60 m');
  });

  it('says no goal, the turns, straight there, no way and there', () => {
    expect(goalStatus(open())).toBe('No goal yet.');
    const beat = setSea(open());
    const turns = turnsLeft(goalOf(beat));
    expect(goalStatus(beat)).toBe(
      `Out at sea, north: 0.6 nm to go. Turns through the wind on the way: ${turns}.`,
    );
    expect(goalStatus(setSea(open('?wd=90&ws=12&hdg=10')))).toBe(
      'Out at sea, north: 0.6 nm to go.',
    );
    expect(goalStatus({ ...beat, goal: { ...goalOf(beat), legs: [] } })).toContain(
      'No way there by water',
    );
    expect(goalStatus({ ...beat, goal: { ...goalOf(beat), done: true } })).toBe(
      'You are there: Out at sea, north.',
    );
  });
});

describe('the link', () => {
  const params = (s: AppState) => new URLSearchParams(serializeUrlState(s));

  it('go=<id> and go=<E,N> round trip', () => {
    const sea = open('?go=sea');
    expect(goalOf(sea).target.id).toBe('sea');
    expect(params(sea).get('go')).toBe('sea');
    const point = open('?go=300.0,1100.0');
    expect(goalOf(point).target).toEqual({ id: null, kind: 'point', eastM: 300, northM: 1100 });
    expect(serializeUrlState(point)).toContain('go=300.0,1100.0');
    expect(goalOf(parseUrlState(serializeUrlState(point))).target).toEqual(goalOf(point).target);
  });

  it('an unknown id, land and nonsense are ignored', () => {
    for (const go of ['nowhere', '0,1470', '300', '300,1100,5', '3e2,1100', '']) {
      expect(open(`?go=${go}`).goal, go).toBeNull();
    }
  });

  it('held=1 stays Held still; at the goal it is done at once', () => {
    const held = open('?held=1&go=sea');
    expect(held.boat.mode).toBe('held');
    expect(goalOf(held).target.id).toBe('sea');
    expect(goalOf(open('?go=20,20')).done).toBe(true);
  });

  it('is ignored in Learn and Exercises mode, with an exercise and on the dinghy', () => {
    expect(open('?m=learn&go=sea').goal).toBeNull();
    expect(open('?m=exercise&go=sea').goal).toBeNull();
    const link = exerciseStartLink('tacking', open(), 'easy');
    expect(parseUrlState(`${link}&go=sea`).goal).toBeNull();
    expect(parseUrlState(`${link}&exw=1&go=sea`).goal).toBeNull();
    useBoat('dinghy', 'Training dinghy', DINGHY.data);
    const dinghy = open('?go=sea&wy=0');
    expect(dinghy.goal).toBeNull();
    expect(params(dinghy).has('wy')).toBe(false);
  });

  it('wy is the way of the link’s ropes mode, written when it is not the default', () => {
    expect(open().settings.showWay).toEqual({ easy: true, realistic: false });
    const off = open('?go=sea&wy=0');
    expect(off.settings.showWay).toEqual({ easy: false, realistic: false });
    expect(params(off).get('wy')).toBe('0');
    const on = open('?mode=realistic&wy=1');
    expect(on.settings.showWay).toEqual({ easy: true, realistic: true });
    expect(params(on).get('wy')).toBe('1');
    expect(open('?wy=2').settings.showWay).toEqual({ easy: true, realistic: false });
    const back = reduce(off, { type: 'setShowWay', on: true });
    expect(params(back).has('wy')).toBe(false);
    expect(reduce(back, { type: 'setShowWay', on: true })).toBe(back);
  });

  it('an old link has none of the keys', () => {
    expect(open().goal).toBeNull();
    expect(initialState().goal).toBeNull();
    expect(params(open()).has('go')).toBe(false);
    expect(params(open()).has('wy')).toBe(false);
  });
});
