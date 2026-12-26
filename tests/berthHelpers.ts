import { expect } from 'vitest';
import { reduce } from '../src/app/store';
import { berthOf, berthView, type Berth } from '../src/model/berth';
import type { SailResult } from './goalLearner';

/** She lies tied up in the berth of `place`, the engine off, and has bumped into nothing. */
export function expectInBerth(r: SailResult, place: string, bumps = 0): void {
  const s = r.state;
  expect(r.done, `${s.goal?.memo.stage} ${s.goal?.advice?.id}`).toBe(true);
  expect(s.goal?.advice?.id).toBe('parked');
  expect(s.lines.lines.map((l) => l.code).sort()).toEqual(['ll', 'sp', 'ss']);
  expect(s.engine.running).toBe(false);
  // The lines still pull her into place: half a minute later she lies clear of the quay.
  let later = s;
  for (let t = 0; t < 30; t += 0.1) later = reduce(later, { type: 'step', dt: 0.1 });
  const view = berthView(berthOf(place, later.harbour) as Berth, later.boat);
  expect(view.gapM).toBeGreaterThan(0.3);
  expect(view.gapM).toBeLessThan(4);
  expect(Math.abs(view.asideM)).toBeLessThan(2.5);
  expect(Math.abs(view.turnDeg)).toBeLessThan(20);
  // The fenders may touch the neighbours; nothing harder.
  const hard = later.contact.reports.filter(
    (c) => c.severity !== 'fender' && c.severity !== 'touch',
  );
  expect(hard.length, hard.map((c) => c.obstacleId + c.severity).join()).toBeLessThanOrEqual(bumps);
}
