import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import harbourFile from '../content/areas/trogir-harbour.json';
import trogirFile from '../content/areas/trogir.json';
import { AREAS, useArea, type AreaData } from '../src/model/area';
import type { RealAreaData } from '../src/model/realArea';
import type { RealHarbourData } from '../src/model/realHarbour';
import { sailToGoal } from './goalLearner';
import { expectInBerth } from './berthHelpers';

/** PHASE_GOAL_B_SPEC 5.4: into our berth in the Trogir marina by the captain's advice alone. */

const trogir = trogirFile as unknown as AreaData;
beforeAll(() => {
  (trogir.real as RealAreaData).harbour = harbourFile as unknown as RealHarbourData;
  useArea(trogir);
});
afterAll(() => useArea(AREAS.adriatic as AreaData));

const IN_CHANNEL = '?ar=trogir&pl=trogir&pe=100&pn=-45&hdg=90&bs=1.5&eng=1&mf=0&jf=0';

describe('into our berth in the Trogir marina by the captain’s advice', () => {
  it.each([
    [0, 5, true],
    [90, 8, true],
    [180, 7, false],
    [-90, 8, true],
    [90, 10, true],
    [-45, 10, true],
  ])('from the channel, wind from %i°, %i kn, reading everything: %s', (wd, ws, slow) => {
    const r = sailToGoal(`${IN_CHANNEL}&wd=${wd}&ws=${ws}`, 'berth', { maxS: 600, slow });
    expectInBerth(r, 'aci');
    expect(r.ids.outAgain ?? 0).toBeLessThanOrEqual(1);
  });

  it('from open water west of the channel, under sail', () => {
    const link = '?ar=trogir&pl=trogir&pe=-600&pn=-300&hdg=60&bs=2&mf=100&jf=100&eng=0&wd=-90&ws=7';
    const r = sailToGoal(link, 'berth', { maxS: 1200 });
    expectInBerth(r, 'aci');
    expect(r.order.indexOf('mainAway')).toBeLessThan(r.order.indexOf('fendersOut'));
    expect(r.minDepthM).toBeGreaterThan(2.6);
  });
}, 60_000);
