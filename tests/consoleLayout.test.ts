import { describe, expect, it } from 'vitest';
import { BLOCK_IDS } from '../src/ui/console';
import { MENU_ORDER } from '../src/ui/consoleMenu';
import { WHEEL_DEG_PER_RUDDER_DEG, rudderAfterDrag } from '../src/ui/consoleWheel';
import { SECTION_IDS, consolePlace, type DrawerId } from '../src/ui/modes';

const DRAWERS: DrawerId[] = [
  'exercises',
  'goal',
  'learn',
  'sails',
  'conditions',
  'place',
  'status',
];

describe('M119: where the sections are on the console (PHASE_CONSOLE_SPEC 7.4)', () => {
  it('every section has a place defined for both ropes modes', () => {
    for (const id of SECTION_IDS) {
      for (const ropes of ['easy', 'realistic'] as const) {
        expect(consolePlace(id, ropes), `${id} ${ropes}`).not.toBeUndefined();
      }
    }
  });

  it('every drawer is the place of at least one section', () => {
    for (const drawer of DRAWERS) {
      const used = SECTION_IDS.some((id) => {
        const place = consolePlace(id, 'easy') ?? consolePlace(id, 'realistic');
        return place !== null && 'drawer' in place && place.drawer === drawer;
      });
      expect(used, drawer).toBe(true);
    }
  });

  it('no section is in a block and a drawer at once, and every block is a known one', () => {
    for (const id of SECTION_IDS) {
      for (const ropes of ['easy', 'realistic'] as const) {
        const place = consolePlace(id, ropes);
        if (!place) continue;
        expect(Object.keys(place), `${id} ${ropes}`).toHaveLength(1);
        if ('block' in place) expect(BLOCK_IDS).toContain(place.block);
      }
    }
  });
});

describe('M122: the menu (PHASE_CONSOLE_SPEC 10.6)', () => {
  it('every drawer except Conditions has a menu item, in the menu order', () => {
    expect([...MENU_ORDER].sort()).toEqual(DRAWERS.filter((id) => id !== 'conditions').sort());
    expect(MENU_ORDER).toEqual(['exercises', 'goal', 'learn', 'sails', 'place', 'status']);
  });
});

describe('M120: the wheel drag (PHASE_CONSOLE_SPEC 8.3)', () => {
  it('turns the wheel 12.857 degrees for one degree of rudder (2.5 turns for 70 degrees)', () => {
    expect(WHEEL_DEG_PER_RUDDER_DEG()).toBeCloseTo(12.857, 3);
  });

  it('a quarter turn moves the rudder by 7 degrees', () => {
    expect(rudderAfterDrag(0, 0, 90)).toBeCloseTo(7.0, 2);
    expect(rudderAfterDrag(0, 0, -90)).toBeCloseTo(-7.0, 2);
  });

  it('a drag across the bottom takes the short way round', () => {
    expect(rudderAfterDrag(0, 170, -170)).toBeCloseTo(1.556, 2);
  });

  it('stops at the rudder stop', () => {
    expect(rudderAfterDrag(34, 0, 90)).toBe(35);
    expect(rudderAfterDrag(-34, 0, -90)).toBe(-35);
  });
});
