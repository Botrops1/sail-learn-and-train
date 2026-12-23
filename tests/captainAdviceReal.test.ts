import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import harbourFile from '../content/areas/trogir-harbour.json';
import trogirFile from '../content/areas/trogir.json';
import { AREAS, useArea, type AreaData } from '../src/model/area';
import type { RealAreaData } from '../src/model/realArea';
import type { RealHarbourData } from '../src/model/realHarbour';
import { areaExits, type Point } from '../src/model/route';
import { adviseCaptain } from '../src/app/captainAdvice';
import { stepGoal, type GoalState } from '../src/app/goal';
import { parseUrlState } from '../src/app/urlState';
import { sailToGoal, type SailResult } from './goalLearner';

/**
 * PHASE_GOAL_SPEC 8.6: following the captain round land, and out of the Trogir marina, in the real
 * area. In a file of its own, because it takes the longest and needs the other area.
 */

const trogir = trogirFile as unknown as AreaData;
beforeAll(() => {
  (trogir.real as RealAreaData).harbour = harbourFile as unknown as RealHarbourData;
  useArea(trogir);
});
afterAll(() => useArea(AREAS.adriatic as AreaData));

const SALDUN: Point = [550, -1900];
const CHANNEL_MOUTH: Point = [-420, -140];
const NECUJAM: Point = [6576, -13859];
const SAILS_SET = 'mf=100&jf=100&bs=3&eng=0';
const from = (pe: number, pn: number, rest: string) =>
  `?ar=trogir&pl=trogir&pe=${pe}&pn=${pn}&${SAILS_SET}&${rest}`;

function expectSafe(r: SailResult, minDepthM = 2.6): void {
  expect(r).toMatchObject({ done: true, bumps: 0 });
  expect(r.minDepthM).toBeGreaterThanOrEqual(minDepthM);
}

describe('round land by the captain’s advice', () => {
  it('to Saldun bay with the wind from the north', () => {
    expectSafe(sailToGoal(from(-420, -140, 'hdg=270&wd=0&ws=20'), SALDUN, { maxS: 750 }));
  });

  it('to Saldun bay against the wind', () => {
    expectSafe(sailToGoal(from(-420, -140, 'hdg=270&wd=135&ws=20'), SALDUN, { maxS: 1300 }));
  });

  it('and back in light wind', () => {
    const link = `?ar=trogir&pl=saldun&${SAILS_SET}&hdg=270&wd=-45&ws=9`;
    expectSafe(sailToGoal(link, CHANNEL_MOUTH, { maxS: 1800 }));
  });

  it('all the way to Nečujam', () => {
    expectSafe(sailToGoal(from(-420, -140, 'hdg=270&wd=60&ws=14'), NECUJAM, { maxS: 6000 }), 3);
  });
}, 60_000);

describe('parked at anchor in a real bay by the captain’s advice', () => {
  it.each([
    ['saldun', 'pe=300&pn=-1300', 90, 12, 750],
    ['saldun', 'pe=300&pn=-1300', 0, 3, 900],
    ['necujam', 'pe=6500&pn=-13000', -45, 20, 950],
  ])('%s from %s, wind from %i°, %i kn', (goal, place, wd, ws, maxS) => {
    const link = `?ar=trogir&pl=trogir&${place}&hdg=180&${SAILS_SET}&wd=${wd}&ws=${ws}`;
    const r = sailToGoal(link, goal, { maxS, readS: 1.5 });
    expectSafe(r);
    expect(r.state.goal?.advice?.id).toBe('parked');
    expect(r.state.harbour.place).toBe(goal);
  });
}, 60_000);

describe('out of the Trogir marina by the captain’s advice', () => {
  it('the way: point by point under engine, then round land; a passed point is dropped', () => {
    const s = parseUrlState('?ar=trogir&pl=aci&go=saldun');
    const g = s.goal as GoalState;
    expect(g.memo).toMatchObject({ out: false, exit: 0 });
    expect(g.advice?.id).toBe('letGoLazy');
    const exit = areaExits('trogir').aci as Point[];
    expect(g.legs.slice(0, exit.length).map((l) => l.to)).toEqual(exit);
    expect(g.legs.slice(0, exit.length).every((l) => l.kind === 'motor' && l.way === -1)).toBe(
      true,
    );
    expect(g.legs[exit.length]?.way).toBe(0);
    const [e, n] = exit[0] as Point;
    const next = {
      ...s,
      rig: { ...s.rig, timeS: s.rig.timeS + 0.1 },
      boat: { ...s.boat, eastM: e + 13, northM: n },
    };
    expect(stepGoal(s, next)).toMatchObject({ leg: 1, memo: { exit: 1, out: false } });
  });

  it('beyond the last point she is out, also when she passed it at a distance', () => {
    const s = parseUrlState('?ar=trogir&pl=aci&go=saldun');
    const g = s.goal as GoalState;
    const last = (areaExits('trogir').aci as Point[]).length - 1;
    const on = { ...s, goal: { ...g, leg: last, memo: { ...g.memo, exit: last } } };
    const at = (eastM: number, northM: number) =>
      stepGoal(on, {
        ...on,
        rig: { ...on.rig, timeS: on.rig.timeS + 0.1 },
        boat: { ...on.boat, eastM, northM },
      });
    expect(at(-400, -115)?.memo.out).toBe(false);
    const out = at(-435, -120);
    expect(out?.memo.out).toBe(true);
    expect(out?.legs.every((l) => l.way >= 0)).toBe(true);
    expect(out?.legs.length).toBeGreaterThan(0);
  });

  it('turns on the spot with both thrusters, and brings the fenders in from the fourth point', () => {
    const s = parseUrlState('?ar=trogir&pl=aci&go=saldun');
    const g = s.goal as GoalState;
    const free = { ...s, lines: { ...s.lines, lines: [] } };
    const at = (exit: number, headingDeg: number, last = 'motorOut') =>
      adviseCaptain(
        { ...free, boat: { ...free.boat, eastM: 364, northM: -60, headingDeg } },
        { ...g, memo: { ...g.memo, exit, last } },
      ).advice;
    // The third point of the way out lies to the west-north-west (286°).
    expect(at(2, 0)).toMatchObject({
      id: 'turnOnSpot',
      act: { lever: 20, bow: -1, stern: 1 },
      params: { side: 'port' },
      urgent: true,
    });
    expect(at(2, 270).id).toBe('motorOut');
    expect(at(2, 270, 'turnOnSpot').id).toBe('turnOnSpot');
    expect(at(2, 270).act).toMatchObject({ lever: 30, bow: 1 });
    expect(at(3, 270)).toMatchObject({ id: 'fendersIn', act: { fenders: false } });
  });

  it.each([
    [-90, 12],
    [90, 15],
    [0, 10],
  ])('in wind from %i°, %i kn: under engine, then under sail', (wd, ws) => {
    const r = sailToGoal(`?ar=trogir&pl=aci&wd=${wd}&ws=${ws}`, SALDUN, { maxS: 1600 });
    expect(r.done).toBe(true);
    expect(r.minDepthM).toBeGreaterThanOrEqual(2.6);
    const { reports } = r.state.contact;
    expect(reports.length).toBeLessThanOrEqual(3);
    for (const report of reports) expect(['fender', 'touch']).toContain(report.severity);
    const first = r.order[0] === 'engineOn' ? r.order.slice(1) : r.order;
    expect(first.slice(0, 3)).toEqual(['letGoLazy', 'letGoPort', 'letGoStarboard']);
    expect(r.order).toContain('fendersIn');
    expect(r.state.engine.running).toBe(false);
    expect(r.state.controls.ctl_main_furl).toBeGreaterThan(40);
    expect(r.state.controls.ctl_jib_furl).toBeGreaterThan(40);
  });
}, 60_000);
