import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { forgetTeaching, setTeaching, teachingOn } from '../src/app/teaching';
import {
  createTrimZones,
  inZone,
  NO_ZONES,
  zoneInput,
  zoneOf,
  zonesMoved,
} from '../src/app/trimZones';
import type { AppState } from '../src/app/store';
import { parseUrlState } from '../src/app/urlState';
import { DINGHY, HANSE_508, useBoat, type BoatData } from '../src/model/boat';
import { defaultControls } from '../src/model/controls';
import { initialRig } from '../src/model/sim';
import { steadyState } from '../src/model/motion';
import { trimState } from '../src/model/trim';
import {
  finish,
  searchPossibleKn,
  searchZone,
  type TrimZone,
  type ZoneInput,
  type ZoneSheet,
} from '../src/model/trimZone';
import { best, trimmed } from './motionHelpers';

const input = (tws: number, twa: number, main: number, jib: number): ZoneInput => ({
  controls: trimmed(tws, twa, main, jib),
  headingDeg: 0,
  windDirDeg: twa,
  twsKn: tws,
});
const zone = (i: ZoneInput, sheet: ZoneSheet) => finish(searchZone(i, sheet));

/** How a sail stands at a setting once she has settled. */
function stateAt(i: ZoneInput, sheet: ZoneSheet, value: number, data: BoatData = HANSE_508) {
  const controls = { ...i.controls, [sheet]: value };
  const { dinghy } = i;
  const steady = steadyState(controls, 0, data, { heel: true, ...(dinghy ? { dinghy } : {}) });
  if (steady.capsize !== 'none') return 'capsized';
  const rig = initialRig(
    controls,
    data,
    {},
    { velocity: [steady.speedMps, 0, 0], headingDeg: 0, heelDeg: steady.heelDeg },
  );
  const state = trimState(sheet === 'ctl_mainsheet' ? 'main' : 'jib', rig, rig.wind.awaDeg, data);
  const tooFar = Math.abs(steady.heelDeg) > data.physics.heel.overpoweredHeelDeg;
  return tooFar && state !== 'luffing' ? 'heeled' : state;
}

/** A main sheet near its best for a course, so that the jib is judged beside a working mainsail. */
const NEAR_MAIN: Record<number, number> = {
  45: 15,
  60: 23,
  75: 32,
  90: 46,
  105: 64,
  120: 84,
  135: 97,
  150: 97,
  165: 100,
  180: 100,
};
const COURSES = Object.entries(NEAR_MAIN).map(([twa, main]) => [Number(twa), main] as const);

describe('M138: the green zone of a sheet', () => {
  afterEach(() => useBoat(HANSE_508.meta.id, HANSE_508.meta.name, HANSE_508));

  it.each([6, 14, 22])(
    'PT-89: at %d kn a sheet inside its zone does not flap, and stalls only where every setting stalls',
    (tws) => {
      for (const [twa, main] of COURSES) {
        for (const side of [1, -1]) {
          const i = input(tws, twa * side, main, 30);
          for (const sheet of ['ctl_mainsheet', 'ctl_jib_sheet'] as const) {
            const z = zone(i, sheet);
            const where = `${sheet} at ${tws} kn, ${twa * side}°`;
            if (z === null) {
              // Only in a wind so strong that she heels too far however this sheet stands.
              expect(tws, where).toBe(22);
              const states = [];
              for (let value = 0; value <= 100; value += 5) states.push(stateAt(i, sheet, value));
              expect(states, where).toContain('heeled');
              for (const state of ['good', 'pushed']) expect(states, where).not.toContain(state);
              continue;
            }
            for (let value = z.from; value <= z.to; value += z.kind === 'any' ? 10 : 1) {
              const state = stateAt(i, sheet, value);
              expect(['luffing', 'heeled'], `${where}, ${value} %`).not.toContain(state);
              if (z.kind === 'good') expect(state, `${where}, ${value} %`).not.toBe('stalled');
            }
            if (z.kind !== 'fastest') continue;
            for (let value = 0; value <= 100; value += 5)
              expect(['stalled', 'luffing', 'heeled'], `${where}, ${value} %`).toContain(
                stateAt(i, sheet, value),
              );
          }
        }
      }
    },
    120000,
  );

  it.each([6, 12, 18])(
    'PT-89 on the dinghy: at %d kn her green neither flaps nor lets her go over',
    (tws) => {
      useBoat(DINGHY.id, DINGHY.name, DINGHY.data);
      let found = 0;
      for (const sit of ['in', 'side', 'out'] as const) {
        for (const twa of [55, 65, 90, 120]) {
          const i: ZoneInput = {
            controls: {
              ...defaultControls(DINGHY.data),
              ctl_wind_dir: twa,
              ctl_wind_speed: tws,
              ctl_mainsheet: 50,
            },
            headingDeg: 0,
            windDirDeg: twa,
            twsKn: tws,
            dinghy: { sit, boardPct: 100, outhaulPct: 100 },
          };
          const z = finish(searchZone(i, 'ctl_mainsheet', DINGHY.data));
          if (z === null) continue;
          found += 1;
          for (let value = z.from; value <= z.to; value += 1) {
            const state = stateAt(i, 'ctl_mainsheet', value, DINGHY.data);
            const where = `${sit}, ${tws} kn, ${twa}°, ${value} %`;
            expect(['luffing', 'capsized', 'heeled'], where).not.toContain(state);
            if (z.kind === 'good') expect(state, where).not.toBe('stalled');
          }
        }
      }
      // Leaning out in 6 kn she goes over to windward at every setting; elsewhere there is a green.
      expect(found).toBeGreaterThanOrEqual(tws === 6 ? 6 : 10);
    },
    120000,
  );

  it('moves out as she bears away (PT-22), the same on both tacks, never too narrow to hit', () => {
    let last = -1;
    for (const [twa, main] of COURSES.slice(0, 7)) {
      const z = zone(input(14, twa, main, 30), 'ctl_mainsheet') as TrimZone;
      expect(z.best).toBeGreaterThan(last);
      expect(z.to - z.from).toBeGreaterThanOrEqual(5);
      last = z.best;
      const mirror = zone(input(14, -twa, main, 30), 'ctl_mainsheet') as TrimZone;
      expect(Math.abs(mirror.best - z.best)).toBeLessThanOrEqual(1);
    }
  });

  it('PT-32: in 20 kn it lies where she stays upright enough, not where she is fastest', () => {
    const i = input(20, 60, 27, 40);
    const heelAt = (value: number) =>
      Math.abs(
        steadyState({ ...i.controls, ctl_mainsheet: value }, 0, undefined, { heel: true }).heelDeg,
      );
    const z = zone(i, 'ctl_mainsheet') as TrimZone;
    const limit = HANSE_508.physics.heel.overpoweredHeelDeg;
    // 27 % is the fastest setting, and heels her 32 degrees.
    expect(heelAt(27)).toBeGreaterThan(limit);
    expect(z.from).toBeGreaterThan(27);
    expect(heelAt(z.from)).toBeLessThanOrEqual(limit);
    // In 26 kn no sheet helps any more: she needs less sail.
    expect(zone(input(26, 60, 27, 40), 'ctl_mainsheet')).toBeNull();
  });

  it('is where the measurements were: 14 kn, 60°, and what a loose sheet costs', () => {
    const i = input(14, 60, 40, 20);
    const z = zone(i, 'ctl_mainsheet') as TrimZone;
    expect(z.from).toBeGreaterThanOrEqual(17);
    expect(z.to).toBeLessThanOrEqual(30);
    expect(z.bestKn).toBeGreaterThan(8);
    expect(zoneOf({ ...NO_ZONES, ctl_mainsheet: z }, 'ctl_mainsheet')).toBe(z);
    expect(inZone(z, 40)).toBe(false);
    expect(inZone(z, z.best)).toBe(true);
  });

  it('finds a possible speed at least as high as the whole grid, less 2 %', () => {
    for (const [tws, twa] of [
      [6, 60],
      [14, 45],
      [14, 90],
      [22, 110],
    ] as const) {
      const i = input(tws, twa, 40, 30);
      const kn = finish(searchPossibleKn(i, zone(i, 'ctl_mainsheet'), zone(i, 'ctl_jib_sheet')));
      expect(kn, `${tws} kn, ${twa}°`).toBeGreaterThan(best(tws, twa, true).speedKn * 0.98);
    }
  });

  it('has no zone in the no-go zone, without wind and for a furled sail; dead downwind any is as good', () => {
    expect(zone(input(14, 20, 10, 10), 'ctl_mainsheet')).toBeNull();
    expect(zone(input(0, 60, 10, 10), 'ctl_mainsheet')).toBeNull();
    const furled = input(14, 60, 20, 20);
    furled.controls = { ...furled.controls, ctl_jib_furl: 0 };
    expect(zone(furled, 'ctl_jib_sheet')).toBeNull();
    const run = zone(input(14, 175, 100, 30), 'ctl_jib_sheet');
    expect(run?.kind).toBe('any');
    expect(zoneOf({ ...NO_ZONES, ctl_jib_sheet: run }, 'ctl_jib_sheet')).toBeNull();
  });
});

describe('M138: when the zones are worked out', () => {
  const LINK = '?ms=60&js=30&wd=60&ws=14&hdg=0';
  it('only while the sails decide her speed', () => {
    expect(zoneInput(parseUrlState(LINK))).not.toBeNull();
    for (const more of ['&eng=1&lv=60', '&held=1'])
      expect(zoneInput(parseUrlState(`${LINK}${more}`)), more).toBeNull();
    expect(zoneInput(parseUrlState('?ms=60&wd=60&ws=1&hdg=0'))).toBeNull();
    const sailing = parseUrlState(LINK);
    const anchored = { ...sailing, anchor: { ...sailing.anchor, phase: 'holding' as const } };
    const aground = { ...sailing, contact: { ...sailing.contact, touching: { quay: 1 } } };
    expect(zoneInput(anchored as unknown as AppState)).toBeNull();
    expect(zoneInput(aground as unknown as AppState)).toBeNull();
    useBoat(DINGHY.id, DINGHY.name, DINGHY.data);
    expect(zoneInput(sailing)).not.toBeNull();
    const over = { ...sailing.dinghy, capsize: { ...sailing.dinghy.capsize, phase: 'over' } };
    const capsized = zoneInput({ ...sailing, dinghy: over } as unknown as AppState);
    useBoat(HANSE_508.meta.id, HANSE_508.meta.name, HANSE_508);
    expect(capsized).toBeNull();
  });

  it('again after 1 kn, 3° or 2 % of a rope, not for less', () => {
    const then = zoneInput(parseUrlState(LINK)) as ZoneInput;
    const rope = (ms: number) => ({
      ...then,
      controls: { ...then.controls, ctl_mainsheet: ms },
    });
    expect(zonesMoved(then, { ...then, twsKn: 14.5, headingDeg: 2 })).toBe(false);
    expect(zonesMoved(then, rope(61))).toBe(false);
    expect(zonesMoved(then, { ...then, twsKn: 15 })).toBe(true);
    expect(zonesMoved(then, { ...then, headingDeg: 3 })).toBe(true);
    expect(zonesMoved(then, rope(62))).toBe(true);
  });

  it('one step a frame, then rests; goes away when nothing shows it', () => {
    const state = parseUrlState(LINK);
    // On this clock every step takes 100 ms, so the share of a frame is used up at once.
    let ms = 0;
    const zones = createTrimZones(() => (ms += 100));
    let changes = 0;
    zones.onChange(() => (changes += 1));
    zones.frame(state, 1000, true);
    expect(zones.now()).toBe(NO_ZONES);
    let frames = 1;
    while (zones.now().possibleKn === null && frames < 1500) {
      zones.frame(state, 1000 + frames, true);
      frames += 1;
    }
    expect(frames).toBeGreaterThan(100);
    expect(frames).toBeLessThan(1000);
    expect(changes).toBe(4);
    const done = zones.now();
    for (let i = 0; i < 50; i += 1) zones.frame(state, 5000 + i * 16, true);
    expect(zones.now()).toBe(done);
    zones.frame(state, 9000, false);
    expect(zones.now()).toBe(NO_ZONES);
  });

  it('a long frame gets no long slice of work: a slow machine, or a minute in another tab', () => {
    const state = parseUrlState(LINK);
    // Every step takes 1 ms.
    let ms = 0;
    const zones = createTrimZones(() => (ms += 1));
    zones.frame(state, 1000, true);
    const before = ms;
    zones.frame(state, 1200, true);
    expect(ms - before).toBeLessThan(6);
    const slow = ms;
    zones.frame(state, 61000, true);
    expect(ms - slow).toBeLessThan(6);
  });

  it('a slice ends before its limit when one more step would run over it', () => {
    const state = parseUrlState(LINK);
    // Every step takes 0.75 ms: two fit into 2 ms, a third would end at 2.25 ms.
    let ms = 0;
    const zones = createTrimZones(() => (ms += 0.75));
    zones.frame(state, 1000, true);
    const before = ms;
    zones.frame(state, 1200, true);
    // One reading of the clock at the start, one after each step.
    expect((ms - before) / 0.75 - 1).toBe(2);
  });
});

describe('M138: the switch', () => {
  beforeEach(() => forgetTeaching());
  it('on in Easy, off in Realistic, one choice for each', () => {
    expect(teachingOn('zones', 'easy')).toBe(true);
    expect(teachingOn('zones', 'realistic')).toBe(false);
    setTeaching('zones', 'easy', false);
    expect(teachingOn('zones', 'easy')).toBe(false);
    expect(teachingOn('zones', 'realistic')).toBe(false);
    setTeaching('zones', 'easy', true);
  });
});
