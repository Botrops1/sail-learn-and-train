import * as THREE from 'three';
import { boat } from '../model/boat';
import { halfBeamAtHeight } from '../model/hullShape';
import { seededRandom } from './boat/textures';
import { SCENE } from './sceneConfig';
import type { WaterMirror } from './waterMirror';

/**
 * How the sea is painted, at both details: crossing ripples, lighter water in the crests, the sky
 * at a flat angle, glints of the sun, and foam drawn as crisp patches: the white horses, a collar
 * round the hull and the two arms of the bow wave when she moves. The heights and the colours per
 * vertex still come from `waterSurface.ts`; this only adds to three.js's own materials.
 */

/** Everything that repeats on the water repeats after this many metres, so offsets can wrap. */
export const WATER_PERIOD_M = 36;

let foam: THREE.DataTexture | undefined;

/** Foam: a net of bubbles (red) and soft patches (green), tileable. */
export function foamTexture(): THREE.DataTexture {
  if (foam) return foam;
  const size = 256;
  const cells = 12;
  const random = seededRandom(1851);
  const points = Array.from({ length: cells * cells }, () => [random(), random()] as const);
  const soft = Array.from({ length: 6 }, () => ({
    kx: Math.round((random() - 0.5) * 8),
    ky: Math.round((random() - 0.5) * 8) || 1,
    phase: random() * 2 * Math.PI,
  }));
  const wrap = (i: number) => ((i % cells) + cells) % cells;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = (x / size) * cells;
      const v = (y / size) * cells;
      const ci = Math.floor(u);
      const cj = Math.floor(v);
      let first = 9;
      let second = 9;
      for (let j = cj - 1; j <= cj + 1; j += 1) {
        for (let i = ci - 1; i <= ci + 1; i += 1) {
          const [px, py] = points[wrap(j) * cells + wrap(i)] ?? [0.5, 0.5];
          const d = Math.hypot(i + px - u, j + py - v);
          if (d < first) {
            second = first;
            first = d;
          } else if (d < second) second = d;
        }
      }
      // Round holes with soft walls between them, thickest where three cells meet.
      const wall = 1 - Math.min(1, (second - first) / 0.6);
      const web = Math.min(1, Math.max(0, 0.45 * wall + 0.75 * (first - 0.12)));
      let patch = 0;
      for (const w of soft) {
        patch += Math.sin((2 * Math.PI * (w.kx * x + w.ky * y)) / size + w.phase);
      }
      const k = (y * size + x) * 4;
      data[k] = Math.round(255 * web);
      data[k + 1] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + patch / 7)));
      data[k + 3] = 255;
    }
  }
  foam = new THREE.DataTexture(data, size, size);
  foam.wrapS = THREE.RepeatWrapping;
  foam.wrapT = THREE.RepeatWrapping;
  foam.magFilter = THREE.LinearFilter;
  foam.minFilter = THREE.LinearMipmapLinearFilter;
  foam.generateMipmaps = true;
  foam.anisotropy = 2;
  foam.colorSpace = THREE.NoColorSpace;
  foam.needsUpdate = true;
  return foam;
}

/** Distance from the hull's outline at the waterline, metres (+ outside), as a small map round her. */
function hullDistanceMap(): { texture: THREE.DataTexture; box: THREE.Vector4 } {
  const { stemX, transomX } = boat.hull;
  const length = stemX - transomX;
  const margin = SCENE.waterFoam.mapMarginM;
  const steps = 60;
  const outline = Array.from({ length: steps + 1 }, (_, i) => {
    const x = transomX + (length * i) / steps;
    return [x, halfBeamAtHeight(x, SCENE.waterFoam.waterlineY)] as const;
  }).filter(([, half]) => half > 0);
  const columns = 160;
  const rows = 48;
  const x0 = transomX - margin;
  const width = length + 2 * margin;
  const maxHalf = Math.max(...outline.map(([, half]) => half));
  const depth = maxHalf + margin;
  const data = new Uint16Array(columns * rows * 4);
  for (let j = 0; j < rows; j += 1) {
    const z = ((j + 0.5) / rows) * depth;
    for (let i = 0; i < columns; i += 1) {
      const x = x0 + ((i + 0.5) / columns) * width;
      let nearest = Infinity;
      let inside = false;
      for (let k = 0; k + 1 < outline.length; k += 1) {
        const [ax, az] = outline[k] as readonly [number, number];
        const [bx, bz] = outline[k + 1] as readonly [number, number];
        const t = Math.min(
          1,
          Math.max(
            0,
            ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2),
          ),
        );
        nearest = Math.min(nearest, Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)));
        if (x >= ax && x < bx) inside = z < az + ((x - ax) / (bx - ax)) * (bz - az);
      }
      const index = (j * columns + i) * 4;
      data[index] = THREE.DataUtils.toHalfFloat(inside ? -nearest : nearest);
      data[index + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const texture = new THREE.DataTexture(data, columns, rows, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, box: new THREE.Vector4(x0, 1 / width, 1 / depth, stemX) };
}

export interface WaterUniforms {
  [name: string]: THREE.IUniform;
  /** The map position of the water mesh's origin (north, east), wrapped at `WATER_PERIOD_M`. */
  uMapOffset: { value: THREE.Vector2 };
  /** The ripples' drift, metres, wrapped. */
  uDrift: { value: THREE.Vector2 };
  /** Strength of the ripples (it grows with the wind). */
  uRipple: { value: number };
  /** 0 (still) … 1 (full bow wave). */
  uSpeed: { value: number };
  /** 1 by day … 0 at night. */
  uDay: { value: number };
  uSky: { value: THREE.Color };
  /** How grey the cloud cover makes the sea (0 … 1). */
  uGrey: { value: number };
  /** How dark a strong wind makes the sea (0 … 1). */
  uStorm: { value: number };
  /** How rough the sea is (0 … 1): it breaks up what it mirrors. */
  uRough: { value: number };
  /** Foam streaks: where the wind comes from (north, east) and how many (0 … 1). */
  uStreaks: { value: THREE.Vector3 };
  /** Rain on the water (0 … 1) and its clock, seconds. */
  uRain: { value: THREE.Vector2 };
}

export function waterUniforms(
  ripples: THREE.Texture,
  mirror?: WaterMirror['uniforms'],
): WaterUniforms {
  const w = SCENE.waterFoam;
  const hull = hullDistanceMap();
  return {
    uRipples: { value: ripples },
    uFoam: { value: foamTexture() },
    uHullMap: { value: hull.texture },
    uHullBox: { value: hull.box },
    uHullLength: { value: boat.hull.stemX - boat.hull.transomX },
    uMapOffset: { value: new THREE.Vector2() },
    uDrift: { value: new THREE.Vector2() },
    uRipple: { value: 1 },
    uSpeed: { value: 0 },
    uDay: { value: 1 },
    uSky: { value: new THREE.Color() },
    uGrey: { value: 0 },
    uStorm: { value: 0 },
    uStormSea: { value: new THREE.Color(SCENE.weather.sea.stormColour) },
    uGreySea: { value: new THREE.Color(SCENE.weather.sea.colour) },
    uRain: { value: new THREE.Vector2() },
    uRough: { value: 0 },
    uStreaks: { value: new THREE.Vector3(1, 0, 0) },
    uCrest: { value: new THREE.Color(w.crestColour) },
    uFoamColour: { value: new THREE.Color(w.colour) },
    uGlint: { value: w.glint },
    ...(mirror ?? {
      uMirror: { value: null },
      uMirrorMatrix: { value: new THREE.Matrix4() },
      uMirrorOn: { value: 0 },
    }),
    uMirrorLook: {
      value: new THREE.Vector3(...SCENE.waterMirror.strength, SCENE.waterMirror.breakUp),
    },
  };
}

const VERTEX_HEAD = /* glsl */ `
#include <common>
attribute float whitecap;
#ifdef STANDARD
uniform mat4 uMirrorMatrix;
varying vec4 vMirrorAt;
#endif
varying float vWhitecap;
varying float vRise;
varying vec2 vMapM;
varying vec2 vSceneM;
varying float vAway;
`;

const VERTEX_BODY = /* glsl */ `
#include <begin_vertex>
vWhitecap = whitecap;
vRise = position.y;
vMapM = position.xz;
vSceneM = (modelMatrix * vec4(transformed, 1.0)).xz;
#ifdef STANDARD
// The flat sea's point, so a wave does not tear the mirrored picture.
vec4 flatPoint = modelMatrix * vec4(transformed, 1.0);
vMirrorAt = uMirrorMatrix * vec4(flatPoint.x, 0.0, flatPoint.z, 1.0);
#endif
vAway = length(cameraPosition - (modelMatrix * vec4(transformed, 1.0)).xyz);
`;

const FRAGMENT_HEAD = /* glsl */ `
#include <common>
#ifdef STANDARD
uniform sampler2D uMirror;
uniform float uMirrorOn;
uniform vec3 uMirrorLook;
varying vec4 vMirrorAt;
#endif
uniform sampler2D uRipples;
uniform sampler2D uFoam;
uniform sampler2D uHullMap;
uniform vec4 uHullBox;
uniform float uHullLength;
uniform vec2 uMapOffset;
uniform vec2 uDrift;
uniform float uRipple;
uniform float uSpeed;
uniform float uDay;
uniform vec3 uSky;
uniform float uGrey;
uniform vec3 uGreySea;
uniform float uStorm;
uniform vec3 uStormSea;
uniform vec2 uRain;
uniform float uRough;
uniform vec3 uStreaks;
uniform vec3 uCrest;
uniform vec3 uFoamColour;
uniform float uGlint;
varying float vWhitecap;
varying float vRise;
varying vec2 vMapM;
varying vec2 vSceneM;
varying float vAway;

/** Slopes of the ripples at a map point: three layers that never line up. */
vec2 rippleSlope(vec2 m) {
  #ifdef PLAIN_SEA
  return vec2(0.0);
  #else
  vec2 p = m / ${WATER_PERIOD_M.toFixed(1)};
  vec2 d = uDrift / ${WATER_PERIOD_M.toFixed(1)};
  vec2 a = texture2D(uRipples, p * 4.0 + d * 4.0).xy - 0.5;
  vec2 b = texture2D(uRipples, vec2(p.y, -p.x) * 7.0 - d * 7.0).yx - 0.5;
  #ifdef STANDARD
  vec2 c = texture2D(uRipples, p * 17.0 + d.yx * 17.0).xy - 0.5;
  return a * 0.75 + vec2(b.x, -b.y) * 0.85 + c * 0.75;
  #else
  // Low detail: two layers, a little stronger.
  return a * 0.95 + vec2(b.x, -b.y) * 1.1;
  #endif
  #endif
}

/** Rings where drops fall: one per cell at a time, in a new place each time. */
vec2 rainRings(vec2 m) {
  vec2 sum = vec2(0.0);
  for (int k = 0; k < 2; k += 1) {
    vec2 p = m / ${SCENE.weather.rain.ringCellM.toFixed(2)} + float(k) * vec2(3.7, 8.1);
    vec2 cell = floor(p);
    vec3 h = fract(vec3(cell.xyx) * 0.1031);
    h += dot(h, h.yzx + 33.33);
    float own = fract((h.x + h.y) * h.z);
    float t = uRain.y / ${SCENE.weather.rain.ringS.toFixed(2)} + own * 7.0;
    float turn = floor(t);
    float age = t - turn;
    vec2 at = 0.25 + 0.5 * fract(vec2(own * 91.7, own * 47.3) + turn * vec2(0.618, 0.367));
    vec2 d = fract(p) - at;
    float r = length(d);
    float ring = (r - age * 0.24) * 26.0;
    sum += d / max(r, 0.01) * sin(ring) * exp(-ring * ring * 0.35) * (1.0 - age);
  }
  return sum * 0.55;
}

/** Crisp foam: how much of it there is (0 … 1) decides how much of the web shows. */
float crisp(float amount, vec2 web) {
  float v = amount * 1.3 - (1.0 - web.x) * 0.5 - (1.0 - web.y) * 0.5;
  return smoothstep(0.0, 0.34, v) * step(0.001, amount) * 0.94;
}

/** Where the hull's own foam can be: from a little ahead of the bow to the end of the bow wave. */
bool nearHull(vec2 p) {
  float aft = uHullBox.w - p.x;
  return aft > -4.0 && aft < uHullLength * 1.7 && abs(p.y) < 5.0 + aft * 0.4;
}

/** Foam round the hull and along the bow wave, in the boat's own frame. */
float hullFoam(vec2 p, vec2 web) {
  vec2 q = vec2((p.x - uHullBox.x) * uHullBox.y, abs(p.y) * uHullBox.z);
  float aft = uHullBox.w - p.x;
  float along = clamp(aft / uHullLength, 0.0, 1.0);
  float amount = 0.0;
  if (q.x > 0.0 && q.x < 1.0 && q.y < 1.0) {
    float d = texture2D(uHullMap, q).r;
    float reach = uHullLength * mix(0.012, 0.022 + 0.045 * along, uSpeed);
    // Inside the outline it thins out too: aft, where she rises out of the water, that edge shows.
    // It breaks up on its way aft.
    amount = (1.0 - smoothstep(-0.1, reach, d)) * smoothstep(-0.45, 0.0, d)
      * mix(0.6, 0.85, uSpeed) * (1.0 - 0.28 * along);
  }
  // The two arms of the bow wave.
  float reachAft = uHullLength * (0.5 + 1.1 * uSpeed);
  float arm = abs(p.y) - (0.12 + aft * 0.27);
  float wide = 0.1 + 0.05 * aft;
  float arms = (1.0 - smoothstep(0.0, wide, abs(arm))) * step(0.0, aft)
    * (1.0 - smoothstep(reachAft * 0.3, reachAft, aft)) * smoothstep(0.2, 0.8, uSpeed);
  return crisp(max(amount, arms * 0.62), web);
}
`;

const COLOUR_BODY = /* glsl */ `
#include <color_fragment>
vec2 mapM = vMapM + uMapOffset;
vec2 slope = rippleSlope(mapM) * uRipple / (1.0 + vAway * 0.012);
#ifndef PLAIN_SEA
if (uRain.x > 0.02) slope += rainRings(mapM) * uRain.x * (1.0 - smoothstep(12.0, 45.0, vAway));
#endif
float foamMask = 0.0;
{
  vec2 foamUv = (mapM + slope * 0.6) / ${WATER_PERIOD_M.toFixed(1)};
  // Broad patches of slightly lighter and darker water, and light in the crests.
  #ifndef PLAIN_SEA
  float patchy = texture2D(uFoam, foamUv).g - 0.5;
  diffuseColor.rgb *= 1.0 + 0.16 * patchy;
  #endif
  diffuseColor.rgb = mix(diffuseColor.rgb, uStormSea * mix(0.12, 1.0, uDay), uStorm);
  diffuseColor.rgb = mix(diffuseColor.rgb, uGreySea * mix(0.12, 1.0, uDay), uGrey);
  diffuseColor.rgb = mix(diffuseColor.rgb, uCrest * mix(0.12, 1.0, uDay), clamp(vRise * 0.55 + slope.x * 0.35, 0.0, 0.45) * (1.0 - 0.65 * max(uGrey, uStorm)));
  // Troughs are darker than crests: big waves read as big.
  diffuseColor.rgb *= 1.0 + clamp(vRise * 0.16, -0.3, 0.16);
  #ifndef PLAIN_SEA
  // Foam drawn out into long streaks along a strong wind.
  if (uStreaks.z > 0.01) {
    vec2 along = vec2(dot(mapM, uStreaks.xy), dot(mapM, vec2(-uStreaks.y, uStreaks.x)));
    // Thin lines, in groups with clear water between them; close by they would look like tracks.
    float lines = texture2D(uFoam, along * vec2(0.012, 0.47) + slope * 0.03).g;
    float groups = texture2D(uFoam, along * vec2(0.0035, 0.043) + 0.37).g;
    float lace = texture2D(uFoam, mapM * 0.31 + slope * 0.05).r;
    foamMask = smoothstep(0.6, 0.78, lines) * smoothstep(0.42, 0.62, groups) * (0.15 + 0.85 * lace)
      * 0.5 * uStreaks.z * smoothstep(38.0, 75.0, vAway) * (1.0 - smoothstep(110.0, 260.0, vAway));
  }
  #endif
  // The foam's pattern is read only where there can be foam: most of the sea has none.
  if (vWhitecap > 0.001 || nearHull(vSceneM)) {
    vec2 fine = texture2D(uFoam, foamUv * 11.0 + slope * 0.05).rg;
    #ifdef STANDARD
    // Two sizes of web laid over each other, bent by the ripples, so no cells can be counted.
    vec2 web = texture2D(uFoam, foamUv * 6.0 + uDrift / ${WATER_PERIOD_M.toFixed(1)}).rg;
    vec2 finer = texture2D(uFoam, foamUv.yx * 23.0 - slope * 0.04).rg;
    fine = vec2(fine.r * 0.6 + finer.r * 0.5, 0.5 * (web.g + finer.g));
    #endif
    foamMask = max(foamMask, max(crisp(vWhitecap * 0.74, vec2(fine.r, 0.2 + 0.8 * fine.g)), hullFoam(vSceneM + slope * 0.12, fine)));
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, uFoamColour * mix(0.3, 1.0, uDay), foamMask);
}
`;

const NORMAL_BODY = /* glsl */ `
#include <normal_fragment_maps>
normal = normalize(normal + (viewMatrix * vec4(-slope.x, 0.0, -slope.y, 0.0)).xyz * (1.0 - 0.7 * foamMask));
`;

const LIGHT_BODY = /* glsl */ `
#include <aomap_fragment>
// Water is lit from inside as well: a shadow on it is soft, never black.
reflectedLight.directDiffuse *= 0.55;
#ifdef STANDARD
// The glitter below stands for the sun's image; an even patch of white would burn out.
reflectedLight.directSpecular *= 0.12;
#endif
reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.34 * uDay;
`;

const FINAL_BODY = /* glsl */ `
{
  vec3 view = normalize(vViewPosition);
  float flat_ = 1.0 - max(dot(normal, view), 0.0);
  float sheen = pow(flat_, 4.0);
  #ifndef STANDARD
  outgoingLight = mix(outgoingLight, uSky, sheen * 0.75 * (1.0 - foamMask));
  #endif
  float seen = 0.0;
  #ifdef STANDARD
  if (uMirrorOn > 0.5) {
    // The mirrored yacht and shore, broken by the ripples; drawn out downwards, as on real water.
    vec2 at = vMirrorAt.xy / vMirrorAt.w;
    vec2 push = slope * uMirrorLook.z * (1.0 + 2.5 * uRough) / (1.0 + vAway * 0.02);
    // Far off, waves smear it sideways too: no hard edge under a cloud's.
    vec2 smear = vec2(0.022 * smoothstep(25.0, 150.0, vAway), 0.0);
    vec4 mirror = texture2D(uMirror, at + push * vec2(0.5, 1.0)) * 0.4
      + texture2D(uMirror, at + smear + push * vec2(0.8, 2.2)) * 0.3
      + texture2D(uMirror, at - smear + push * vec2(-0.4, 3.4)) * 0.3;
    float strength = mix(uMirrorLook.x, uMirrorLook.y, smoothstep(0.35, 0.95, flat_)) * (1.0 - foamMask) * (1.0 - 0.6 * uRough);
    if (uDay < 0.6) {
      // On dark water a lamp's image is drawn out into a trembling streak.
      vec3 streak = vec3(0.0);
      for (int k = 1; k <= 4; k += 1) {
        float away = float(k) * 0.25;
        vec2 reach = vec2(push.x * 0.6, away * ${SCENE.night.streaks.reach.toFixed(3)});
        vec3 above = texture2D(uMirror, at + reach).rgb;
        vec3 below = texture2D(uMirror, at + reach * vec2(1.0, -1.0)).rgb;
        vec3 lamp = above * smoothstep(0.5, 1.4, max(above.r, max(above.g, above.b)))
          + below * smoothstep(0.5, 1.4, max(below.r, max(below.g, below.b)));
        streak += lamp * (1.1 - away);
      }
      mirror.rgb += streak * ${SCENE.night.streaks.strength.toFixed(2)} * (1.0 - uDay) * (0.6 + 0.4 * sin(mapM.y * 9.0 + mapM.x * 5.0 + slope.x * 40.0));
    }
    seen = mirror.a * strength;
    outgoingLight = outgoingLight * (1.0 - seen) + mirror.rgb * strength;
  }
  #endif
  diffuseColor.a = max(max(mix(diffuseColor.a, 1.0, sheen), foamMask), seen);
  #if NUM_DIR_LIGHTS > 0
  // Glints: small bright scales where a ripple mirrors the sun.
  vec3 mirrored = reflect(-directionalLights[0].direction, normal);
  // A path of glitter: small facets, each with a tilt of its own, that catch the sun or do not.
  #ifdef PLAIN_SEA
  vec2 facet = vec2(0.0);
  #else
  vec2 fine = mapM / ${WATER_PERIOD_M.toFixed(1)};
  vec2 fineAt = uDrift / ${WATER_PERIOD_M.toFixed(1)};
  vec2 facet = texture2D(uRipples, fine * 29.0 + fineAt * 58.0).xy + texture2D(uRipples, fine.yx * 41.0 - fineAt.yx * 82.0).xy - 1.0;
  #endif
  vec3 tilted = normalize(normal + (viewMatrix * vec4(facet.x, 0.0, facet.y, 0.0)).xyz * (0.55 + 0.25 * uRipple));
  float glint = smoothstep(0.985, 0.994, dot(reflect(-directionalLights[0].direction, tilted), view));

  // The path thins out to its sides instead of ending at a line.
  float facing = max(dot(mirrored, view), 0.0);
  #ifndef PLAIN_SEA
  float sparse = texture2D(uRipples, fine * 13.0 - fineAt * 20.0).x;
  glint *= smoothstep(0.35, 0.75, pow(facing, 34.0) + 0.9 * (sparse - 0.5));
  #endif
  // Far away: bright only in the middle, in bars where the waves tilt towards the sun.
  float bars = 0.55 + 0.9 * clamp(0.5 + slope.x * 2.0 + slope.y * 1.3, 0.0, 1.0);
  glint = mix(glint, bars * (0.1 * pow(facing, 220.0) + 0.018 * pow(facing, 40.0)), smoothstep(12.0, 60.0, vAway));
  outgoingLight += directionalLights[0].color * uGlint * glint * (1.0 - foamMask);
  #endif
}
#include <opaque_fragment>
`;

/** Adds the sea's paint to a Lambert or a standard material. */
export function addWaterShading(material: THREE.Material, uniforms: WaterUniforms): void {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_HEAD)
      .replace('#include <begin_vertex>', VERTEX_BODY);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_HEAD)
      .replace('#include <color_fragment>', COLOUR_BODY)
      .replace('#include <normal_fragment_maps>', NORMAL_BODY)
      .replace('#include <aomap_fragment>', LIGHT_BODY)
      .replace('#include <opaque_fragment>', FINAL_BODY);
  };
  material.customProgramCacheKey = () => 'sea';
}

/**
 * The wake's ribbon as foam: `uv` is the map position in metres (wrapped by whole periods), the
 * vertex alpha how much foam there is, `side` −1 … 1 across the ribbon.
 */
export function addWakeShading(material: THREE.Material): void {
  const uniforms = {
    uFoam: { value: foamTexture() },
    uBubbles: { value: new THREE.Color(SCENE.waterFoam.bubbles) },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 mapM;\nattribute float side;\nattribute float toEnd;\nvarying vec2 vMapM;\nvarying float vSide;\nvarying float vToEnd;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvMapM = mapM;\nvSide = side;\nvToEnd = toEnd;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform sampler2D uFoam;\nuniform vec3 uBubbles;\nvarying vec2 vMapM;\nvarying float vSide;\nvarying float vToEnd;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec2 uv = vMapM / ${WATER_PERIOD_M.toFixed(1)};
  vec2 web = texture2D(uFoam, uv * 11.0).rg;
  web.r = web.r * 0.6 + texture2D(uFoam, uv.yx * 23.0).r * 0.5;
  float broad = texture2D(uFoam, uv * 3.0).g;
  // The outline is bitten into by the pattern, so the ribbon has no straight edge.
  float across = abs(vSide) + (broad - 0.5) * 0.35 + (0.5 - web.x) * 0.25;
  float within = 1.0 - smoothstep(0.62, 0.95, across);
  float end = vToEnd / ${SCENE.wake.endM.toFixed(2)} + (broad - 0.5) * 0.7 + (web.x - 0.5) * 0.5;
  within *= smoothstep(0.15, 0.8, end) * smoothstep(0.0, 0.12, vToEnd);
  // Thick at the transom and along both edges, thin in the middle and as it ages.
  float edge = smoothstep(0.35, 0.65, across);
  float amount = diffuseColor.a * (0.58 + 0.27 * edge) * within;
  float v = amount * 1.35 - (1.0 - web.x) * 0.55 - (1.0 - broad) * 0.45;
  // Between the foam the water is full of bubbles: pale turquoise.
  float white = smoothstep(0.0, 0.3, v);
  diffuseColor.rgb *= mix(uBubbles, vec3(1.0), white);
  diffuseColor.a = max(white * 0.9, amount * 0.42);
}`,
      );
  };
  material.customProgramCacheKey = () => 'wake';
}
