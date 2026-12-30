import { describe, expect, it } from 'vitest';
import { exerciseDef, exerciseWith } from '../src/model/exercises';
import { groupEntries, groupInUse, learnEntry } from '../src/model/glossary';
import { controlOfEntry } from '../src/model/panelEntries';

/** M171 (PHASE_PHONE_SPEC 7): what the phone's card of a part offers. */
const controlFor = (id: string) => {
  const entry = learnEntry(id);
  return entry ? controlOfEntry(entry) : undefined;
};

describe("the phone's part card (M171)", () => {
  it('moves the part itself, or what its entry names first', () => {
    expect(controlFor('rope_vang')).toBe('ctl_vang');
    expect(controlFor('sail_main')).toBe('ctl_mainsheet');
    expect(controlFor('sail_jib')).toBe('ctl_jib_sheet');
    expect(controlFor('helm_port')).toBe('ctl_rudder');
    expect(controlFor('part_mast')).toBeNull();
    // A line that is not adjusted has no slider.
    expect(controlFor('rope_main_halyard')).toBeNull();
  });

  it('offers an exercise that is done on a phone', () => {
    expect(exerciseWith('rope_mainsheet', 'ctl_mainsheet')?.id).toBe('first-sail');
    expect(exerciseWith('rope_jib_sheet', 'ctl_jib_sheet')?.id).toBe('points-of-sail');
    // `feelIt` comes first.
    expect(exerciseWith('rope_gennaker_sock_line', 'ctl_gennaker_sock')?.id).toBe('gennaker-douse');
    expect(exerciseWith('rope_vang', 'ctl_vang')).toBeUndefined();
    expect(exerciseWith('part_mast', null)).toBeUndefined();
    for (const id of ['ctl_rudder', 'ctl_main_furl', 'ctl_jib_furl'] as const) {
      const found = exerciseWith('', id);
      expect(exerciseDef(found?.id ?? '')?.phone).toBeUndefined();
    }
  });

  it('lists a group in the order of use, with the same entries', () => {
    const lines = groupInUse('ropes');
    expect(lines.slice(0, 2)).toEqual(['rope_mainsheet', 'rope_jib_sheet']);
    expect([...lines].sort()).toEqual([...groupEntries('ropes')].sort());
  });
});
