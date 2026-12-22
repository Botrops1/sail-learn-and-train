import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { initialState, createStore } from '../src/app/store';
import { parseUrlState, serializeUrlState } from '../src/app/urlState';
import { sceneSettings } from '../src/app/urlSync';
import { DEFAULT_SETTINGS } from '../src/model/settings';
import { SKY_SETTINGS, skyKind } from '../src/model/weather';
import { buildRain } from '../src/render3d/rain';
import { skyColours } from '../src/render3d/skyColours';
import { coverSky, createWeatherLook } from '../src/render3d/weatherLook';

describe('the weather', () => {
  it('follows the wind unless a sky is chosen: a clear bura, a wet jugo, fair otherwise', () => {
    expect(skyKind('auto', 'bura')).toBe('clear');
    expect(skyKind('auto', 'jugo')).toBe('rain');
    for (const mode of ['steady', 'gusty', 'summer'] as const)
      expect(skyKind('auto', mode)).toBe('fair');
    expect(skyKind('rain', 'bura')).toBe('rain');
    expect(skyKind('clear', 'jugo')).toBe('clear');
  });

  it('is in the link only when chosen, and a wrong value is ignored', () => {
    expect(serializeUrlState(initialState())).not.toContain('sky=');
    for (const sky of SKY_SETTINGS.filter((s) => s !== 'auto')) {
      const state = parseUrlState(`?sky=${sky}`);
      expect(state.settings.sky).toBe(sky);
      expect(serializeUrlState(state)).toContain(`sky=${sky}`);
    }
    expect(parseUrlState('?sky=snow').settings.sky).toBe('auto');
  });

  it('changes nothing but the setting, and stays when a scene opens', () => {
    const store = createStore(initialState());
    const before = store.getState();
    store.dispatch({ type: 'setSky', sky: 'rain' });
    const after = store.getState();
    expect(after).toEqual({ ...before, settings: { ...before.settings, sky: 'rain' } });
    store.dispatch({ type: 'setSky', sky: 'rain' });
    expect(store.getState()).toBe(after);
    expect(sceneSettings(after.settings, DEFAULT_SETTINGS).sky).toBe('rain');
  });

  it('shows the first sky at once and eases to the next one', () => {
    const look = createWeatherLook();
    look.update('fair', 0);
    expect(look.now).toEqual({ heaps: 1, cover: 0, rain: 0 });
    look.update('rain', 0.5);
    expect(look.now.rain).toBeGreaterThan(0);
    expect(look.now.rain).toBeLessThan(0.5);
    for (let i = 0; i < 60; i += 1) look.update('rain', 0.5);
    expect(look.now.rain).toBeCloseTo(1, 3);
  });

  it('a cover takes the sun, the stars and the blue out of the sky, rain more than cloud', () => {
    const blueness = (c: THREE.Color) => c.b - c.r;
    const clear = skyColours(50).zenith.clone();
    const same = coverSky(skyColours(50), { cover: 0, rain: 0 });
    expect(same.zenith.equals(clear)).toBe(true);
    const cloudy = coverSky(skyColours(50), { cover: 1, rain: 0 });
    expect(cloudy.glowStrength).toBe(0);
    expect(blueness(cloudy.zenith)).toBeLessThan(0.3 * blueness(clear));
    const dry = cloudy.horizon.clone();
    const wet = coverSky(skyColours(50), { cover: 1, rain: 1 });
    expect(wet.horizon.g).toBeLessThan(dry.g);
    expect(coverSky(skyColours(-30), { cover: 1, rain: 0 }).stars).toBe(0);
  });

  it('rain is one drawing, out of the picker, and only there when it rains', () => {
    const rain = buildRain();
    const camera = new THREE.PerspectiveCamera();
    const white = new THREE.Color(1, 1, 1);
    rain.update(camera, 0, 40, 5, 0.1, white);
    expect(rain.object.visible).toBe(false);
    rain.update(camera, 1, 40, 5, 0.1, white);
    expect(rain.object.visible).toBe(true);
    expect(rain.object.userData.noPick).toBe(true);
    const drops = rain.object.geometry as THREE.InstancedBufferGeometry;
    rain.setDetail('high');
    const high = drops.instanceCount;
    rain.setDetail('low');
    expect(drops.instanceCount).toBeLessThan(high / 2);
    const material = rain.object.material as THREE.ShaderMaterial;
    const fall = material.uniforms.uFall?.value as THREE.Vector3;
    // The wind comes from ahead on starboard: the drops fly aft and to port as they fall.
    expect(fall.x).toBeLessThan(0);
    expect(fall.y).toBeLessThan(0);
    expect(fall.z).toBeLessThan(0);
  });
});
