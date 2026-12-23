import { describe, expect, it } from 'vitest';
import { wrap180 } from '../src/model/angles';
import { scopeNeededM } from '../src/model/anchor';
import { depthAt } from '../src/model/seabed';
import { sailToGoal } from './goalLearner';

/** The rules of "Goal rules" in PHYSICS_TRUTHS.md that a whole sail shows (PHASE_GOAL_SPEC 9.5). */
describe('physics truths: sail to a goal', () => {
  it('PT-87: she comes to the anchor’s place against the wind, stops, and only then the anchor goes down', () => {
    const link = '?pl=bay&pe=-1100&pn=60&hdg=270&eng=0&mf=100&jf=100&bs=3&wd=-90&ws=12';
    const r = sailToGoal(link, 'bay-anchor', { maxS: 800, readS: 1.5 });
    expect(r.done).toBe(true);
    const { boat, wind, anchor } = r.firstAt.anchorDown as NonNullable<
      (typeof r.firstAt)['anchorDown']
    >;
    expect(anchor.phase).toBe('stowed');
    expect(Math.abs(wrap180(wind.dirDeg - boat.headingDeg))).toBeLessThanOrEqual(40);
    expect(Math.abs(boat.speedMps)).toBeLessThanOrEqual(0.2);
    expect(r.order.indexOf('digIn')).toBeGreaterThan(r.order.indexOf('payOut'));
  }, 30_000);

  it('PT-31: at the end she lies on enough chain', () => {
    const link = '?pl=bay&pe=-1500&pn=30&hdg=0&eng=0&mf=100&jf=100&bs=3&wd=-90&ws=12';
    const { done, state } = sailToGoal(link, 'bay-anchor', { maxS: 800, readS: 1.5 });
    expect(done).toBe(true);
    const { anchor, wind } = state;
    const need = scopeNeededM(depthAt(anchor.eastM, anchor.northM), wind.twsKn);
    expect(anchor.chainOutM).toBeGreaterThanOrEqual(Math.min(68, need));
  }, 30_000);
});
