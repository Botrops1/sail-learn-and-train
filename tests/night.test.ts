import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { boat } from '../src/model/boat';
import { lightsNeeded, type NavLight, navLightsShown, seenFrom } from '../src/model/navLights';
import { buildNavLamps, navLampAt } from '../src/render3d/boat/navLamps';
import { buildGlowPoints } from '../src/render3d/glowPoints';

const NIGHT = {
  sunElevationDeg: -20,
  engineRunning: false,
  anchorPhase: 'stowed',
  linesOn: 0,
} as const;
const ALL: NavLight[] = ['port', 'starboard', 'stern', 'masthead', 'anchor'];

describe('navigation lights (en.wikipedia.org/wiki/Navigation_light)', () => {
  it('are on from sunset to sunrise only', () => {
    expect(lightsNeeded(5)).toBe(false);
    expect(lightsNeeded(-0.5)).toBe(false);
    expect(lightsNeeded(-1)).toBe(true);
    expect(navLightsShown({ ...NIGHT, sunElevationDeg: 30 })).toEqual([]);
  });

  it('under sail: red, green and stern; the engine adds the masthead light', () => {
    expect(navLightsShown(NIGHT)).toEqual(['port', 'starboard', 'stern']);
    expect(navLightsShown({ ...NIGHT, engineRunning: true })).toEqual([
      'port',
      'starboard',
      'stern',
      'masthead',
    ]);
  });

  it('at anchor only the all-round white light, also with the engine running; none when tied up', () => {
    expect(navLightsShown({ ...NIGHT, anchorPhase: 'set', engineRunning: true })).toEqual([
      'anchor',
    ]);
    expect(navLightsShown({ ...NIGHT, anchorPhase: 'hanging' })).not.toContain('anchor');
    expect(navLightsShown({ ...NIGHT, linesOn: 2 })).toEqual([]);
  });

  it('each is seen from its own arc: together the side lights and the stern light close the circle', () => {
    for (let bearing = -179; bearing <= 180; bearing += 1) {
      const seen = (['port', 'starboard', 'stern'] as const).filter((l) => seenFrom(l, bearing));
      // Two at once only on the edges of the arcs: dead ahead.
      expect(seen).toHaveLength(bearing === 0 ? 2 : 1);
      expect(seenFrom('masthead', bearing)).toBe(seen[0] !== 'stern');
      expect(seenFrom('anchor', bearing)).toBe(true);
    }
    expect(seenFrom('starboard', 90)).toBe(true);
    expect(seenFrom('port', -90)).toBe(true);
    expect(seenFrom('stern', 180)).toBe(true);
  });

  it('hang on the boat: red to port, green to starboard, the mast lights up the mast', () => {
    expect(navLampAt('port')[2]).toBeLessThan(0);
    expect(navLampAt('starboard')[2]).toBeGreaterThan(0);
    expect(navLampAt('stern')[0]).toBeLessThan(boat.hull.transomX + 0.3);
    expect(navLampAt('masthead')[1]).toBeLessThan(boat.rig.mast.topY);
    expect(navLampAt('anchor')[1]).toBeGreaterThan(boat.rig.mast.topY);
  });

  it('the drawn lamps follow the viewer: green from starboard, red from port, white from astern', () => {
    const lamps = buildNavLamps();
    const power = (eye: [number, number, number]) => {
      lamps.update(['port', 'starboard', 'stern'], eye);
      return Array.from(lamps.object.geometry.getAttribute('power').array);
    };
    expect(power([0, 3, 40])).toEqual([0, 1, 0, 0, 0]);
    expect(power([0, 3, -40])).toEqual([1, 0, 0, 0, 0]);
    expect(power([-60, 3, 0])).toEqual([0, 0, 1, 0, 0]);
    lamps.update([], [0, 3, 40]);
    expect(lamps.object.visible).toBe(false);
    expect(ALL).toHaveLength(5);
  });
});

describe('glow points', () => {
  it('are not drawn while every lamp is off', () => {
    const glow = buildGlowPoints([
      { at: [0, 0, 0], colour: '#ff0000', sizeM: 1 },
      { at: [1, 0, 0], colour: '#00ff00', sizeM: 1 },
    ]);
    expect(glow.object).toBeInstanceOf(THREE.Points);
    expect(glow.object.visible).toBe(false);
    glow.setPower([0, 0.5]);
    expect(glow.object.visible).toBe(true);
    glow.setPower(0);
    expect(glow.object.visible).toBe(false);
  });
});
