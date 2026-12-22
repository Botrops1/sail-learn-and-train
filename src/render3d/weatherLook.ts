import * as THREE from 'three';
import type { SkyKind } from '../model/weather';
import type { SkyColours } from './skyColours';
import { SCENE } from './sceneConfig';

/** What a sky looks like, each 0 … 1. */
export interface WeatherLook {
  /** How much of the fair-weather clouds shows. */
  heaps: number;
  /** How closed the grey cloud cover is. */
  cover: number;
  rain: number;
}

const luminance = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/** The look of a sky kind, eased in over a few seconds when it changes; the first one shows at once. */
export function createWeatherLook(): { now: WeatherLook; update(kind: SkyKind, dt: number): void } {
  const now: WeatherLook = { heaps: 0, cover: 0, rain: 0 };
  let started = false;
  return {
    now,
    update(kind, dt) {
      const target = SCENE.weather.kinds[kind];
      const a = started ? 1 - Math.exp(-dt / SCENE.weather.changeS) : 1;
      started = true;
      now.heaps += (target.heaps - now.heaps) * a;
      now.cover += (target.cover - now.cover) * a;
      now.rain += (target.rain - now.rain) * a;
    },
  };
}

const tint = new THREE.Color();
const grey = new THREE.Color();

/** Turns the colours of a clear sky into those under a grey cover (in place), and the sun and stars down. */
export function coverSky(
  colours: SkyColours,
  { cover, rain }: Pick<WeatherLook, 'cover' | 'rain'>,
): SkyColours {
  const w = SCENE.weather;
  tint.set(w.tint);
  const between = ([dry, wet]: readonly number[]) => (dry ?? 0) + ((wet ?? 0) - (dry ?? 0)) * rain;
  const low = luminance(colours.horizon);
  const high = luminance(colours.zenith);
  const towards = (colour: THREE.Color, light: number) =>
    colour.lerp(grey.copy(tint).multiplyScalar(light), cover * w.greyShare);
  towards(colours.horizon, low * between(w.horizonLight));
  towards(colours.zenith, high * 0.6 + low * between(w.zenithLight));
  towards(colours.cloud, luminance(colours.cloud) * 0.6);
  colours.glowStrength *= 1 - cover;
  colours.haloStrength *= 1 - 0.8 * cover;
  colours.stars *= 1 - cover;
  return colours;
}
