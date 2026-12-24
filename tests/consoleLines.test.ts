import { afterEach, describe, expect, it } from 'vitest';
import { initialState } from '../src/app/store';
import { DINGHY, HANSE_508, boat, useBoat } from '../src/model/boat';
import { panelEntries } from '../src/model/panelEntries';
import { consoleSize, helmAtStation } from '../src/ui/console';
import { linesOfSide, ropeOnSide, sidesOfEntry } from '../src/ui/consoleLines';
import { ropeCss } from '../src/ui/ropeColours';

const controlIds = (list: { controlId: string | null }[]) => list.map((entry) => entry.controlId);
const entryOf = (id: string, data = HANSE_508) => {
  const found = panelEntries(data).find((entry) => entry.controlId === id);
  if (!found) throw new Error(`no entry ${id}`);
  return found;
};

describe('console line blocks (M121, 9.6)', () => {
  const home = boat;
  afterEach(() => useBoat(home.meta.id, home.meta.name, home));

  it('1: the Hanse 508 lines on each side, in clutch-slot order', () => {
    expect(controlIds(linesOfSide('port', HANSE_508, 4))).toEqual([
      'ctl_topping_lift',
      'ctl_mainsheet',
      'ctl_vang',
      'ctl_jib_furl',
      'ctl_gennaker_sheet',
      'ctl_gennaker_sock',
    ]);
    expect(controlIds(linesOfSide('starboard', HANSE_508, 4))).toEqual([
      'ctl_mainsheet',
      'ctl_main_furl',
      'ctl_jib_sheet',
      'ctl_gennaker_sheet',
    ]);
    const early = [
      ...controlIds(linesOfSide('port', HANSE_508, 0)),
      ...controlIds(linesOfSide('starboard', HANSE_508, 0)),
    ];
    expect(early).not.toContain('ctl_gennaker_sheet');
    expect(early).not.toContain('ctl_gennaker_sock');
  });

  it('2: the sides of an entry come from its own ropes', () => {
    expect(new Set(sidesOfEntry(entryOf('ctl_mainsheet'), HANSE_508))).toEqual(
      new Set(['starboard', 'port']),
    );
    expect(sidesOfEntry(entryOf('ctl_vang'), HANSE_508)).toEqual(['port']);
    expect(sidesOfEntry(entryOf('ctl_jib_sheet'), HANSE_508)).toEqual(['starboard']);
    // The outhaul inside the furling is not worked at bank B.
    expect(sidesOfEntry(entryOf('ctl_main_furl'), HANSE_508)).toEqual(['starboard']);
    expect(new Set(sidesOfEntry(entryOf('ctl_gennaker_sheet'), HANSE_508))).toEqual(
      new Set(['port', 'starboard']),
    );
    expect(sidesOfEntry(entryOf('ctl_gennaker_sock'), HANSE_508)).toEqual([]);
  });

  it('3: the dinghy has every line on the port side', () => {
    expect(controlIds(linesOfSide('port', DINGHY.data))).toEqual(['ctl_mainsheet', 'ctl_vang']);
    expect(linesOfSide('starboard', DINGHY.data)).toEqual([]);
  });

  it('4: the wheel is on neither side', () => {
    for (const side of ['port', 'starboard'] as const) {
      expect(controlIds(linesOfSide(side, HANSE_508, 4))).not.toContain('ctl_rudder');
      expect(controlIds(linesOfSide(side, DINGHY.data))).not.toContain('ctl_rudder');
    }
  });

  it('5: a two-sided gennaker sheet row names and selects the rope led to its own side', () => {
    const sheet = entryOf('ctl_gennaker_sheet');
    expect(ropeOnSide(sheet, 'port', HANSE_508)).toBe('rope_gennaker_sheet_port');
    expect(ropeOnSide(sheet, 'starboard', HANSE_508)).toBe('rope_gennaker_sheet_starboard');
    const jib = entryOf('ctl_jib_sheet');
    expect(ropeOnSide(jib, 'starboard', HANSE_508)).toBe(jib.selectId);
  });

  it('owner, after M121: the Hanse winches are electric, so the console hides the hand crank', () => {
    expect(HANSE_508.realisticMode.electricWinch.fitted).toBe(true);
  });
});

describe('Wheel and Engine beside the station card (M136, 16.3)', () => {
  it('5: the Engine folds first, then the Wheel gets small; the Wheel never folds', () => {
    const open = { wheel: 'open', engine: 'open' };
    const folded = { wheel: 'open', engine: 'fold' };
    expect(helmAtStation(1440, 900, 'wide')).toEqual(open);
    expect(helmAtStation(1424, 900, 'wide')).toEqual(open);
    expect(helmAtStation(1423, 900, 'wide')).toEqual(folded);
    expect(helmAtStation(1440, 700, 'wide')).toEqual(folded);
    expect(helmAtStation(1446, 700, 'wide')).toEqual(open);
    expect(helmAtStation(904, 840, 'narrow')).toEqual(folded);
    expect(helmAtStation(864, 840, 'narrow')).toEqual(folded);
    expect(helmAtStation(863, 840, 'narrow')).toEqual({ wheel: 'small', engine: 'fold' });
  });
});

describe('the band is as low as its content (PHASE_CONSOLE_SPEC 14)', () => {
  it('plain rows, clutches and the harbour gear each ask for their own height', () => {
    const easy = initialState();
    expect(consoleSize(easy, false)).toBe('easy');
    expect(consoleSize(easy, true)).toBe('harbour');
    const real = { ...easy, settings: { ...easy.settings, ropesMode: 'realistic' as const } };
    expect(consoleSize(real, false)).toBe('real');
    // Learn shows plain rows also with Realistic ropes.
    expect(consoleSize({ ...real, appMode: 'learn' }, false)).toBe('easy');
  });

  it('every line has the colour its rope has in the 3D view', () => {
    for (const side of ['port', 'starboard'] as const) {
      for (const entry of linesOfSide(side, boat, 4)) {
        expect(ropeCss(ropeOnSide(entry, side)), entry.key).toMatch(/^#[0-9a-f]{6}$/i);
      }
    }
    expect(ropeCss('part_hull')).toBeNull();
  });
});
