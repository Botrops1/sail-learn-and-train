import { beforeEach, describe, expect, it } from 'vitest';
import { createGoodTrims, STAY_MS } from '../src/app/goodTrims';
import type { AppState } from '../src/app/store';
import { NO_ZONES, zoneInput, zonesMoved, type Zones } from '../src/app/trimZones';
import { parseUrlState } from '../src/app/urlState';
import {
  finish,
  searchPossibleKn,
  searchZone,
  speedWith,
  type TrimZone,
  type ZoneInput,
} from '../src/model/trimZone';
import { setLanguage } from '../src/ui/i18n';
import { sailsStatus } from '../src/ui/sailsPanel';
import { createSpeedingUp, sheetNow } from '../src/ui/trimAdvice';

const zonesOf = (state: AppState): Zones => {
  const i = zoneInput(state) as ZoneInput;
  const main = finish(searchZone(i, 'ctl_mainsheet'));
  const jib = finish(searchZone(i, 'ctl_jib_sheet'));
  return {
    ctl_mainsheet: main,
    ctl_jib_sheet: jib,
    possibleKn: finish(searchPossibleKn(i, main, jib)),
    settledKn: null,
    sailed: null,
  };
};
const sailing = (ms: number, js: number, more = '') =>
  parseUrlState(`?ms=${ms}&js=${js}&wd=60&ws=14&hdg=0${more}`);

describe('M139: what to do with a sheet', () => {
  beforeEach(() => setLanguage('en'));

  it('flapping: pull in; too tight: let out; in the green: good', () => {
    const now = (ms: number) => {
      const state = sailing(ms, 40);
      return sheetNow(state, zonesOf(state), 'main');
    };
    expect(now(60)).toBe('flaps');
    expect(now(5)).toBe('tight');
    expect(now(23)).toBe('good');
  });

  it('one advice at a time, the mainsail first, with its key in Easy only', () => {
    const both = sailing(60, 100);
    const [main, jib] = sailsStatus(both, zonesOf(both));
    expect(main).toMatchObject({ word: 'Flaps, pull in', key: 'W', tone: 'warn' });
    expect(jib).toMatchObject({ word: 'Too loose', tone: 'warn' });
    expect(jib?.key).toBeUndefined();
    const tight = sailing(23, 100);
    expect(sailsStatus(tight, zonesOf(tight))[1]).toMatchObject({
      word: 'Too loose, pull in',
      key: 'R',
    });
    const real = sailing(60, 100, '&mode=realistic');
    expect(sailsStatus(real, zonesOf(real))[0]).toMatchObject({ word: 'Flaps, pull in' });
    expect(sailsStatus(real, zonesOf(real))[0]?.key).toBeUndefined();
  });

  it('too close to the wind no sheet helps: turn away', () => {
    const state = parseUrlState('?ms=30&js=30&wd=15&ws=14&hdg=0');
    expect(sheetNow(state, NO_ZONES, 'main')).toBe('noGo');
    expect(sailsStatus(state)[0]?.word).toBe('Flaps, turn away from the wind');
  });

  it('while an exercise is open it names the state: the lesson may want the sheet out of the green', () => {
    // Gusts: the lesson lets the mainsheet out to 45 % in a gust; the first lesson pulls it to 12 %.
    const gust = parseUrlState('?m=exercise&ex=gusts');
    expect(gust.exercise).not.toBeNull();
    const eased = { ...gust, controls: { ...gust.controls, ctl_mainsheet: 45 } };
    expect(sheetNow(eased, zonesOf(eased), 'main')).toBeNull();
    expect(sailsStatus(eased, zonesOf(eased))[0]?.word).not.toMatch(/pull in/);
  });

  it('heeled too far with no setting that helps: ease the mainsail', () => {
    const state = parseUrlState('?ms=25&js=40&wd=60&ws=26&hdg=0');
    const over = { ...state, boat: { ...state.boat, heelDeg: -38 } };
    const zones: Zones = { ...NO_ZONES, settledKn: 9 };
    expect(sailsStatus(over, zones)[0]).toMatchObject({ word: 'Heels too far, ease', key: 'S' });
    expect(sailsStatus(state, NO_ZONES)[0]?.word).not.toMatch(/ease/);
  });

  it('without a zone it names the state, and never the word luffing', () => {
    const state = sailing(60, 40);
    expect(sheetNow(state, NO_ZONES, 'main')).toBeNull();
    expect(sailsStatus(state)[0]).toMatchObject({ word: 'Flaps', tone: 'warn' });
    const furled = sailing(23, 100, '&jf=0');
    expect(sailsStatus(furled, zonesOf(furled))[1]).toMatchObject({ word: 'Furled' });
  });
});

describe('M139: the speed she could make', () => {
  it('a torn mainsail costs speed, and starts a new search', () => {
    const state = sailing(23, 40);
    const torn = { ...state, sailDamage: { ...state.sailDamage, main: 1 } };
    expect(zonesOf(torn).possibleKn).toBeLessThan((zonesOf(state).possibleKn ?? 0) - 0.5);
    expect(zonesMoved(zoneInput(state) as ZoneInput, zoneInput(torn) as ZoneInput)).toBe(true);
  });

  it('the look ahead: pulling a loose mainsail in gives speed, letting it out from the best costs it', () => {
    const i = zoneInput(sailing(40, 40)) as ZoneInput;
    expect(speedWith(i, 'ctl_mainsheet', 25)).toBeGreaterThan(speedWith(i, 'ctl_mainsheet', 40));
    expect(speedWith(i, 'ctl_mainsheet', 35)).toBeLessThan(speedWith(i, 'ctl_mainsheet', 23));
  });

  it('"speeding up" while she gains and is clearly below the speed she settles at', () => {
    const up = createSpeedingUp();
    for (let s = 0; s <= 5; s += 1) up(5 + s * 0.2, 8, s);
    expect(up(6.2, 8, 6)).toBe(true);
    expect(up(6.2, null, 6.1)).toBe(false);
    expect(up(7.8, 8, 7)).toBe(false);
  });

  it('settled in 20 kn she is not "speeding up", though the sum says she could be faster', () => {
    const up = createSpeedingUp();
    // A wave moves her speed a little up and down, 0.6 kn below the sum.
    const seen = Array.from({ length: 60 }, (_, s) => up(7.4 + 0.04 * Math.sin(s), 8, s));
    expect(seen).not.toContain(true);
  });
});

describe('M139: counting good trims', () => {
  const zone: TrimZone = { from: 20, to: 27, best: 23, bestKn: 8, kind: 'good' };
  const zones: Zones = { ...NO_ZONES, ctl_mainsheet: zone };
  const at = (ms: number) => sailing(ms, 40);

  it('a sheet brought into the green and left there for 5 s counts once', () => {
    const trims = createGoodTrims();
    expect(trims.frame(at(60), zones, 0)).toBe(0);
    expect(trims.frame(at(25), zones, 100)).toBe(0);
    expect(trims.frame(at(25), zones, STAY_MS)).toBe(0);
    expect(trims.frame(at(25), zones, 100 + STAY_MS)).toBe(1);
    expect(trims.frame(at(25), zones, 200 + 2 * STAY_MS)).toBe(0);
  });

  it('what the app does while it shows how does not count', () => {
    const trims = createGoodTrims();
    const shown = (ms: number) =>
      ({ ...at(ms), exercise: { demo: 'showMe' } }) as unknown as AppState;
    trims.frame(shown(60), zones, 0);
    trims.frame(shown(25), zones, 100);
    expect(trims.frame(shown(25), zones, 9000)).toBe(0);
    expect(trims.frame(at(25), zones, 9100)).toBe(0);
    expect(trims.frame(at(25), zones, 20000)).toBe(0);
  });

  it('pulled through the green, or a green that slides under the sheet, does not', () => {
    const trims = createGoodTrims();
    trims.frame(at(60), zones, 0);
    trims.frame(at(25), zones, 100);
    trims.frame(at(10), zones, 200);
    expect(trims.frame(at(10), zones, 9000)).toBe(0);
    const slid: Zones = { ...NO_ZONES, ctl_mainsheet: { ...zone, from: 8, to: 14 } };
    trims.frame(at(10), slid, 9100);
    expect(trims.frame(at(10), slid, 20000)).toBe(0);
  });
});
