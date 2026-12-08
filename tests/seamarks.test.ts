import { describe, expect, it } from 'vitest';
import trogirFile from '../content/areas/trogir.json';
// @ts-expect-error plain JavaScript build script without type declarations
import { seamarkOf } from '../scripts/area/build.mjs';
import type { AreaData } from '../src/model/area';
import type { RealLight, RealSeamark, SeamarkKind } from '../src/model/realArea';
import { lightOn, lightsLit, markPartId, marksNear } from '../src/model/seamarks';

/** PHASE_REAL_AREA_SPEC 9.6: the sea marks' lights, entries and data. */

const trogir = trogirFile as unknown as AreaData;
const light = (character: RealLight['character'], group: number, periodS: number): RealLight => ({
  colour: 'white',
  character,
  group,
  periodS,
});

describe('lightOn', () => {
  it('Fl, one flash every 2 s', () => {
    const l = light('Fl', 1, 2);
    expect(lightOn(l, 0.2)).toBe(true);
    expect(lightOn(l, 0.6)).toBe(false);
    expect(lightOn(l, 1.9)).toBe(false);
  });
  it('Fl(3) every 10 s', () => {
    const l = light('Fl', 3, 10);
    for (const t of [0.1, 1.6, 3.1]) expect(lightOn(l, t)).toBe(true);
    for (const t of [0.7, 4.5]) expect(lightOn(l, t)).toBe(false);
  });
  it('Fl(3) with a 2 s period is raised to 6 s', () => {
    const l = light('Fl', 3, 2);
    expect(lightOn(l, 3.1)).toBe(true);
    expect(lightOn(l, 4.0)).toBe(false);
    expect(lightOn(l, 5.9)).toBe(false);
  });
  it('LFl every 10 s', () => {
    const l = light('LFl', 1, 10);
    expect(lightOn(l, 1.9)).toBe(true);
    expect(lightOn(l, 2.1)).toBe(false);
  });
  it('Q is continuous quick flashing', () => {
    const l = light('Q', 1, 1);
    expect(lightOn(l, 0.1)).toBe(true);
    expect(lightOn(l, 5.2)).toBe(true);
    expect(lightOn(l, 0.5)).toBe(false);
  });
  it('Iso 4 s', () => {
    const l = light('Iso', 1, 4);
    expect(lightOn(l, 1.9)).toBe(true);
    expect(lightOn(l, 2.1)).toBe(false);
  });
  it('Oc 4 s', () => {
    const l = light('Oc', 1, 4);
    expect(lightOn(l, 0.5)).toBe(false);
    expect(lightOn(l, 1.5)).toBe(true);
  });
  it('F is always on', () => {
    for (const t of [0, 0.37, 2.5, 100.1]) expect(lightOn(light('F', 1, 4), t)).toBe(true);
  });
});

describe('lightsLit and markPartId', () => {
  it('lights are lit below the horizon only', () => {
    expect(lightsLit(-1)).toBe(true);
    expect(lightsLit(1)).toBe(false);
  });
  it('every kind opens its entry', () => {
    const expected: Record<SeamarkKind, string> = {
      port: 'env_mark_port',
      starboard: 'env_mark_starboard',
      north: 'env_mark_cardinal',
      east: 'env_mark_cardinal',
      south: 'env_mark_cardinal',
      west: 'env_mark_cardinal',
      danger: 'env_mark_danger',
      special: 'env_mark_special',
      safe: 'env_mark_safe',
      light: 'env_light',
    };
    for (const [kind, id] of Object.entries(expected)) {
      expect(markPartId(kind as SeamarkKind)).toBe(id);
    }
  });
});

describe('the build script reads a mark', () => {
  const project = () => [0, 0];
  const mark = (tags: Record<string, string>) =>
    seamarkOf({ type: 'node', lat: 43.5, lon: 16.2, tags }, project) as RealSeamark;
  it('a starboard buoy tagged red gets green', () => {
    const m = mark({
      'seamark:type': 'buoy_lateral',
      'seamark:buoy_lateral:category': 'starboard',
      'seamark:light:colour': 'red',
    });
    expect(m.light?.colour).toBe('green');
  });
  it('Q(6)+LFl gives Q; group 2+1 gives 3; Mo(U) gives Fl', () => {
    expect(
      mark({ 'seamark:type': 'light_minor', 'seamark:light:character': 'Q(6)+LFl' }).light
        ?.character,
    ).toBe('Q');
    expect(mark({ 'seamark:type': 'light_minor', 'seamark:light:group': '2+1' }).light?.group).toBe(
      3,
    );
    expect(
      mark({ 'seamark:type': 'light_minor', 'seamark:light:character': 'Mo(U)' }).light?.character,
    ).toBe('Fl');
  });
});

describe('the committed file', () => {
  const marks = trogir.real?.seamarks ?? [];
  it('has enough lateral marks and lights', () => {
    expect(marks.filter((m) => m.kind === 'port').length).toBeGreaterThanOrEqual(5);
    expect(marks.filter((m) => m.kind === 'starboard').length).toBeGreaterThanOrEqual(5);
    expect(marks.filter((m) => m.light).length).toBeGreaterThanOrEqual(40);
  });
  it('every lateral mark shows its own colour', () => {
    for (const m of marks) {
      if (m.kind === 'port' && m.light) expect(m.light.colour).toBe('red');
      if (m.kind === 'starboard' && m.light) expect(m.light.colour).toBe('green');
    }
  });
  it('marksNear finds the Trogir channel marks', () => {
    const near = marksNear(trogir, 300, -45, 1000);
    const brute = marks.filter((m) => Math.hypot(m.eastM - 300, m.northM + 45) <= 1000);
    expect(near.length).toBe(brute.length);
    expect(near.filter((m) => m.kind === 'port').length).toBe(4);
    expect(near.filter((m) => m.kind === 'starboard').length).toBeGreaterThanOrEqual(3);
  });
});
