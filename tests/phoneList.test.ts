import { describe, expect, it } from 'vitest';
import { exercisesForBoat, nextOnPhone } from '../src/model/exercises';

/** M172 (PHASE_PHONE_SPEC 8): the exercise at the top of the phone's list. */
describe("the top of the phone's list (M172)", () => {
  it('is First sail, then the next one not done', () => {
    expect(nextOnPhone({}, 'hanse508')?.id).toBe('first-sail');
    expect(nextOnPhone({ 'first-sail': {} }, 'hanse508')?.id).toBe('points-of-sail');
    // One done out of order does not move it.
    expect(nextOnPhone({ gybing: {} }, 'hanse508')?.id).toBe('first-sail');
    expect(nextOnPhone({}, 'dinghy')?.id).toBe('dinghy-go-stop');
  });

  it('never names a watched one, and is gone when the others are done', () => {
    const here = exercisesForBoat('hanse508').filter(({ phone }) => phone !== 'watch');
    const done = Object.fromEntries(here.map(({ id }) => [id, {}]));
    expect(here).toHaveLength(16);
    expect(nextOnPhone(done, 'hanse508')).toBeUndefined();
  });
});
