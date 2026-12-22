import * as THREE from 'three';
import { area, type AreaData } from '../model/area';
import { DEG } from '../model/angles';
import { HORIZON_LAYERS, horizonProfile, type HorizonLayer } from '../model/horizonLand';
import { requirePartId } from '../model/registry';
import { SCENE } from './sceneConfig';

/**
 * The distant land (PHASE_HORIZON_SPEC 1.5): hills, mountains and islands round the horizon, one
 * ring (a strip standing on the sea) per layer. The strips follow the camera across the sea but
 * never up or down, and turn with the map, so the land stays on the compass and is never reached.
 */
export interface HorizonLand {
  object: THREE.Group;
  layers: Readonly<Record<HorizonLayer, THREE.Mesh>>;
  /** Every frame, after the camera has moved. `horizon` is the sky's horizon colour (not changed). */
  /** `haze` 0 … 1: how much of the land thick air hides. */
  update(
    camera: THREE.Camera,
    headingDeg: number,
    horizon: THREE.Color,
    night: number,
    haze?: number,
  ): void;
  /** Replace a layer's heights (degrees of elevation per bearing) and rebuild its strip (M126). */
  setProfile(layer: HorizonLayer, profile: readonly number[]): void;
}

/** One layer's strip: local frame x = north, z = east, y = up (the world group's frame). */
function layerGeometry(profile: readonly number[], radiusM: number): THREE.BufferGeometry {
  const n = profile.length;
  const step = (2 * Math.PI) / n;
  const positions = new Float32Array(2 * (n + 1) * 3);
  const tops = new Float32Array(2 * (n + 1));
  const index: number[] = [];
  for (let i = 0; i <= n; i += 1) {
    const b = i * step;
    const x = radiusM * Math.cos(b);
    const z = radiusM * Math.sin(b);
    const top = radiusM * Math.tan((profile[i % n] as number) * DEG);
    positions.set([x, 0, z, x, top, z], i * 6);
    tops.fill(profile[i % n] as number, 2 * i, 2 * i + 2);
    if (i < n) {
      const a = 2 * i;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  // The outline's height above this bearing, degrees: the slopes are painted between it and the sea.
  geometry.setAttribute('topDeg', new THREE.BufferAttribute(tops, 1));
  geometry.setIndex(index);
  return geometry;
}

interface SlopeUniforms {
  uHorizon: { value: THREE.Color };
  uNight: { value: number };
  uHaze: { value: number };
}

/**
 * Paints a landscape on a strip: ridges and gullies lit from one side, scrub and pale rock, a
 * tree-lined outline, villages near the water (lit windows at night) and haze at the foot. All of
 * it hangs on the bearing, so it stays on the compass.
 */
function addSlopes(
  material: THREE.Material,
  layer: HorizonLayer,
  settings: (typeof SCENE.horizonLand)[HorizonLayer],
  shared: SlopeUniforms,
): void {
  const c = SCENE.horizonLand;
  const uniforms = {
    ...shared,
    uRock: { value: new THREE.Color(c.rockColour) },
    uWall: { value: new THREE.Color(c.wallColour) },
    uRoof: { value: new THREE.Color(c.roofColour) },
    uLamp: { value: new THREE.Color(SCENE.facade.lamp) },
  };
  const number = (value: number) => value.toFixed(3);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float topDeg;\nvarying vec3 vRing;\nvarying float vTop;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvRing = position / ${settings.radiusM.toFixed(1)};\nvTop = topDeg;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uHorizon;
uniform float uNight;
uniform float uHaze;
uniform vec3 uRock;
uniform vec3 uWall;
uniform vec3 uRoof;
uniform vec3 uLamp;
varying vec3 vRing;
varying float vTop;
float landHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float landNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(landHash(i), landHash(i + vec2(1.0, 0.0)), f.x),
    mix(landHash(i + vec2(0.0, 1.0)), landHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
/** Height of the slope's relief: ridges that run down the hill and fork. */
float relief(vec2 p) {
  float sum = 0.0;
  float size = 0.55;
  for (int k = 0; k < 4; k += 1) {
    float n = 1.0 - abs(2.0 * landNoise(p) - 1.0);
    sum += size * n * n;
    p = vec2(p.x * 2.1 + p.y * 0.7, p.y * 1.7 - p.x * 0.3) + 17.3;
    size *= 0.5;
  }
  return sum;
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  float bearing = atan(vRing.z, vRing.x) * 57.29578 + 180.0;
  float up = vRing.y * 57.29578;
  float v = clamp(up / max(vTop, 0.05), 0.0, 1.0);
  float pixel = max(fwidth(up), 0.001);
  // The outline is a line of tree tops and rocks, not a cut edge.
  float bumps = landNoise(vec2(bearing * 5.0, 1.0)) * 0.6 + landNoise(vec2(bearing * 13.0, 7.0)) * 0.4;
  if (vTop > 0.02 && up > vTop - ${number(settings.trees)} * 0.13 * bumps) discard;
  // Ridges as wide as they are high, leaning this way and that, never straight down.
  vec2 p = vec2(bearing, up * 1.35) * ${number(settings.ridgesPerDeg)};
  p += 0.9 * vec2(landNoise(p * 0.7 + 3.0), landNoise(p * 0.7 + 29.0)) - 0.45;
  p.x += up * ${number(settings.ridgesPerDeg)} * 1.1 * (landNoise(vec2(bearing * 0.16, 41.0)) - 0.5);
  float here = relief(p);
  // The light comes from the side: a slope is bright on one flank and dark on the other.
  float flank = relief(p + vec2(0.07, 0.05)) - relief(p - vec2(0.07, 0.05));
  float lit = clamp(flank * 2.2, -1.0, 1.0);
  float fine = landNoise(vec2(bearing * 9.0, up * 11.0));
  float scrub = landNoise(vec2(bearing * 2.3, up * 3.1));
  vec3 ground = diffuseColor.rgb;
  // Green below, bare rock towards the top, broken by gullies; the cliffs lie in layers.
  float high = smoothstep(${number(settings.rockFrom)}, ${number(settings.rockFrom)} + 0.4, v + 0.5 * (here - 0.5) + 0.25 * (scrub - 0.5));
  float bare = max(high, smoothstep(0.62, 0.85, here)) * ${number(settings.rock)};
  float layers = landNoise(vec2(bearing * 0.8, up * 7.0 + 1.5 * landNoise(vec2(bearing * 0.7, 5.0))));
  ground *= 1.0 + 0.16 * bare * (layers - 0.5);
  ground = mix(ground, mix(uRock, uHorizon, ${number(settings.haze)}), bare * (1.0 - uNight));
  ground *= 1.0 + ${number(settings.relief)} * (0.34 * lit + 0.16 * (here - 0.5));
  ground *= 1.0 + 0.3 * ${number(settings.trees)} * (fine - 0.5) * (1.0 - smoothstep(0.05, 0.12, pixel));
  // The air between: paler towards the water.
  ground = mix(ground, uHorizon * mix(1.0, ${number(c.nightShade)}, uNight), 0.38 * (1.0 - smoothstep(0.0, 0.75, v)) * (1.0 - 0.6 * ${number(settings.houses)}));
  ${layer === 'near' ? VILLAGES : ''}
  diffuseColor.rgb = mix(ground, uHorizon, uHaze);
}`,
      );
  };
  material.customProgramCacheKey = () => `horizon-${layer}`;
}

/** Small houses in clusters along the shore: a pale wall under a red roof. */
const VILLAGES = /* glsl */ `
  for (int row = 2; row >= 0; row -= 1) {
    float r = float(row);
    float wide = 0.27;
    float cell = floor(bearing / wide + r * 0.37);
    float x = (fract(bearing / wide + r * 0.37) - 0.5) * wide;
    float h = landHash(vec2(cell, 11.0 + r));
    float cluster = landNoise(vec2(bearing * 0.13, 3.0));
    float half_ = 0.065 + 0.05 * landHash(vec2(cell, 5.0 + r));
    float foot = 0.035 + r * 0.1 + 0.035 * landHash(vec2(cell, 2.0 + r));
    float wall = 0.065 + 0.03 * h;
    if (h < smoothstep(0.42, 0.68, cluster) * (0.95 - 0.22 * r) && vTop > foot + 0.4) {
      float y = up - foot;
      vec3 air = uHorizon;
      float dim = mix(1.0, 0.12, uNight);
      if (abs(x) < half_ && y > 0.0 && y < wall) {
        float window_ = step(0.45, fract(x * 26.0)) * step(0.3, fract(y * 19.0));
        vec3 plaster = mix(uWall, air, 0.12) * (0.82 + 0.25 * step(x, 0.02)) * dim;
        ground = mix(plaster, plaster * 0.8, window_ * (1.0 - uNight));
        ground += uLamp * uNight * window_ * step(0.4, landHash(vec2(cell, 23.0 + r)));
      } else if (y >= wall && y < wall + 0.05 && abs(x) < (half_ + 0.012) * (1.0 - 0.5 * (y - wall) / 0.05)) {
        ground = mix(uRoof, air, 0.12) * dim;
      }
    }
  }`;

/** `painted` false leaves the hills one plain colour (a computer without a graphics chip). */
export function buildHorizonLand(areaData: AreaData = area, painted = true): HorizonLand {
  const config = SCENE.horizonLand;
  const partId = requirePartId('env_distant_land');
  const object = new THREE.Group();
  object.name = 'horizon-land';
  const layers = {} as Record<HorizonLayer, THREE.Mesh>;
  const shared: SlopeUniforms = {
    uHorizon: { value: new THREE.Color() },
    uNight: { value: 0 },
    uHaze: { value: 0 },
  };
  const dayColours = {} as Record<HorizonLayer, THREE.Color>;
  for (const layer of HORIZON_LAYERS) {
    const settings = config[layer];
    const profile = horizonProfile(areaData.horizonLand?.ridges ?? [], layer, config.stepDeg);
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color(settings.dayColour),
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    });
    if (painted) addSlopes(material, layer, settings, shared);
    const mesh = new THREE.Mesh(layerGeometry(profile, settings.radiusM), material);
    mesh.name = `horizon-land-${layer}`;
    mesh.userData.partId = partId;
    // The strip is seen from inside the ring: never cull it by a bounding sphere at its middle.
    mesh.frustumCulled = false;
    layers[layer] = mesh;
    dayColours[layer] = new THREE.Color(settings.dayColour);
    object.add(mesh);
  }
  const nightHorizon = new THREE.Color();
  const mixed = new THREE.Color();
  return {
    object,
    layers,
    setProfile(layer, profile) {
      const mesh = layers[layer];
      mesh.geometry.dispose();
      mesh.geometry = layerGeometry(profile, config[layer].radiusM);
    },
    update(camera, headingDeg, horizon, night, haze = 0) {
      shared.uHaze.value = haze;
      object.position.set(camera.position.x, 0, camera.position.z);
      object.rotation.y = headingDeg * DEG;
      shared.uHorizon.value.copy(horizon);
      shared.uNight.value = night;
      nightHorizon.copy(horizon).multiplyScalar(config.nightShade);
      for (const layer of HORIZON_LAYERS) {
        mixed
          .copy(dayColours[layer])
          .lerp(horizon, config[layer].haze)
          .lerp(nightHorizon, night)
          .lerp(horizon, haze);
        (layers[layer].material as THREE.MeshBasicMaterial).color.copy(mixed);
      }
    },
  };
}
