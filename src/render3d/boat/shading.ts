import * as THREE from 'three';
import { SCENE } from '../sceneConfig';
import { foamTexture } from '../waterShading';
import type { DeckShade } from './deckShade';

/**
 * What the boat's materials add to three.js's own shading, at both details (Lambert and standard
 * share the chunks used here): the soft shade in the corners (`deckShade.ts`), the paint on the
 * hull by height (`hull`) and the sails' cloth with the sun shining through it (`sail`).
 */
export type Finish = 'plain' | 'hull' | 'sail' | 'window';

/** The light behind the boat's own windows (0: dark). The scene sets it once a frame. */
export const cabinLight = { value: 0 };

/** The time of the light that plays on the topsides, seconds; every boat shares it. */
export const shimmerTime = { value: 0 };

/** The sails' cloth: the time, seconds, and how hard the wind on board works on it (0 … 1). */
export const sailAir = { value: new THREE.Vector2(0, 0) };

const VERTEX_HEAD = /* glsl */ `
#include <common>
uniform mat4 uBoatInverse;
varying vec3 vBoatPos;
varying vec3 vBoatNormal;
#ifdef SAIL_CLOTH
attribute vec3 cloth;
uniform vec2 uSailAir;
uniform vec4 uFlutter;
varying vec3 vCloth;
#endif
#ifdef HULL_PAINT
varying vec2 vPaint;
#endif
`;

const VERTEX_BODY = /* glsl */ `
#include <begin_vertex>
vBoatPos = (uBoatInverse * modelMatrix * vec4(transformed, 1.0)).xyz;
vBoatNormal = mat3(uBoatInverse) * mat3(modelMatrix) * normal;
#ifdef SAIL_CLOTH
vCloth = cloth;
{
  // The free edge works a little: least at the corners, nothing away from the leech.
  float reach = exp(-cloth.x / uFlutter.x) * smoothstep(0.3, 2.5, cloth.y);
  float fold = sin(cloth.y * uFlutter.y * 0.5 - uSailAir.x * uFlutter.z + cloth.x);
  transformed += normal * uFlutter.w * uSailAir.y * reach * fold;
}
#endif
#ifdef HULL_PAINT
vPaint = vec2(transformed.y, uSheer.x + uSheer.y * transformed.x + uSheer.z * transformed.x * transformed.x);
#endif
`;

const FRAGMENT_HEAD = /* glsl */ `
#include <common>
#ifdef LIT_WINDOW
uniform float uCabinLight;
uniform vec3 uCabinColour;
#endif
uniform sampler2D uShadeMap;
uniform vec4 uShadeBox;
uniform float uShadeFloor;
uniform vec4 uShade;
uniform vec3 uShadeTint;
varying vec3 vBoatPos;
varying vec3 vBoatNormal;
#ifdef SAIL_CLOTH
uniform vec3 uGlow;
uniform vec3 uAccent;
uniform vec3 uEmblem;
uniform vec4 uClothMarks;
uniform vec2 uSailAir;
uniform vec4 uFlutter;
uniform float uFlutterLight;
varying vec3 vCloth;
#endif
#ifdef HULL_PAINT
uniform vec3 uAntifoul;
uniform vec3 uStripe;
uniform vec4 uBands;
uniform vec2 uCove;
uniform sampler2D uNet;
uniform float uShimmerTime;
uniform vec3 uShimmerColour;
uniform vec4 uShimmer;
varying vec2 vPaint;
float band(float value, float low, float high) {
  float e = fwidth(value) + 1e-4;
  return smoothstep(low - e, low + e, value) * (1.0 - smoothstep(high - e, high + e, value));
}
#endif
/** 0 in the open … 1 deep in a corner. */
float deckShade() {
  vec3 n = normalize(vBoatNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  vec2 near = (vBoatPos.xz + n.xz * uShade.x * 0.5 - uShadeBox.xy) * uShadeBox.zw;
  vec2 far = (vBoatPos.xz + n.xz * uShade.y * 0.5 - uShadeBox.xy) * uShadeBox.zw;
  float a = texture2D(uShadeMap, near).r - vBoatPos.y;
  float b = texture2D(uShadeMap, far).g - vBoatPos.y;
  vec2 inside = step(vec2(0.0), near) * step(near, vec2(1.0));
  float open = clamp(a / uShade.x, 0.0, 1.0) * 0.55 + clamp(b / uShade.y, 0.0, 1.0) * 0.6;
  // Only from the cockpit floor up: the topsides and the keel stand in the open.
  return min(open, 1.0) * inside.x * inside.y * smoothstep(uShadeFloor - 0.2, uShadeFloor - 0.02, vBoatPos.y);
}
`;

const COLOUR_BODY = /* glsl */ `
#include <color_fragment>
#ifdef HULL_PAINT
{
  float y = vPaint.x;
  float e = fwidth(y) + 1e-4;
  diffuseColor.rgb = mix(uAntifoul, diffuseColor.rgb, smoothstep(uBands.x - e, uBands.x + e, y));
  diffuseColor.rgb = mix(diffuseColor.rgb, uStripe, band(y, uBands.y, uBands.z));
  diffuseColor.rgb = mix(diffuseColor.rgb, uStripe, band(vPaint.y - y, uCove.x, uCove.y));
}
#endif
#ifdef SAIL_CLOTH
{
  // vCloth: metres from the leech, metres from the foot, metres to the emblem's height.
  float edge = fwidth(vCloth.x) + 1e-4;
  // The doubled cloth along the leech and the sun strip's colour on it.
  float tape = 1.0 - smoothstep(uClothMarks.x - edge, uClothMarks.x + edge, vCloth.x);
  diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, tape * uClothMarks.w);
  // The doubled cloth at the clew, in two layers that spread from the corner.
  float corner = length(vCloth.xy * vec2(1.0, 0.8));
  float ce = fwidth(corner) + 1e-4;
  float layers = (1.0 - smoothstep(0.75 - ce, 0.75 + ce, corner)) + (1.0 - smoothstep(1.35 - ce, 1.35 + ce, corner));
  diffuseColor.rgb *= 1.0 - 0.05 * layers * uClothMarks.w - 0.05 * layers * step(0.01, uClothMarks.z);
  // The emblem: a disc with two waves through it.
  vec2 q = vec2(vCloth.x - uClothMarks.y, vCloth.z);
  float r = length(q);
  float f = fwidth(r) + 1e-4;
  float disc = 1.0 - smoothstep(uClothMarks.z - f, uClothMarks.z + f, r);
  float wave = q.y + 0.09 * sin(q.x * 6.2831853 / (uClothMarks.z * 0.9)) + uClothMarks.z * 0.35;
  float gap = smoothstep(0.05 - f, 0.05 + f, abs(wave)) ;
  float low = step(wave, 0.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(uEmblem, uAccent, low), disc * gap * step(0.01, uClothMarks.z));
}
#endif
`;

/** After the lights: the sky's light is less in the corners, and tinted; the sun is a little less. */
const LIGHT_BODY = /* glsl */ `
#include <aomap_fragment>
{
  float shade = deckShade();
  vec3 kept = mix(vec3(1.0), uShadeTint, shade * uShade.z);
  reflectedLight.indirectDiffuse *= kept;
  #ifdef STANDARD
  reflectedLight.indirectSpecular *= kept;
  #endif
  reflectedLight.directDiffuse *= 1.0 - shade * uShade.w;
}
#if defined( HULL_PAINT ) && NUM_DIR_LIGHTS > 0
{
  // Sunlight thrown up by the sea: an even tint and a net of light that moves over the paint.
  float height = vBoatPos.y / uShimmer.z;
  float low = (1.0 - smoothstep(0.0, 1.0, height)) * smoothstep(-0.12, 0.05, height);
  vec2 at = vec2(vBoatPos.x, vBoatPos.y * 2.4) * uShimmer.w;
  float t = uShimmerTime * uShimmer.w;
  // Thin lines where two moving patterns meet, as light through ripples makes them.
  float a = texture2D(uNet, at + vec2(t, 0.3 * t)).r;
  float b = texture2D(uNet, at.yx * vec2(1.3, 0.8) + vec2(0.4 * t, -t)).r;
  float net = pow(max(0.0, 1.0 - 3.5 * abs(a - b)), 5.0);
  reflectedLight.indirectDiffuse *= 1.3;
  reflectedLight.indirectDiffuse += diffuseColor.rgb * uShimmerColour * directionalLights[0].color
    * low * (uShimmer.y + uShimmer.x * net) * RECIPROCAL_PI;
}
#endif
#if defined( SAIL_CLOTH ) && NUM_DIR_LIGHTS > 0
{
  // Sunlight that comes through the cloth from its other side.
  float through = max(0.0, dot(-normal, directionalLights[0].direction));
  reflectedLight.indirectDiffuse *= 1.3;
  // Folds of light that run along the leech, and slow ones that breathe through the whole sail.
  float reach = exp(-vCloth.x / uFlutter.x) * smoothstep(0.2, 1.5, vCloth.y);
  float run = vCloth.y * uFlutter.y - uSailAir.x * uFlutter.z;
  float folds = reach * (sin(run + vCloth.x * 1.5) + 0.5 * sin(run * 1.7 - vCloth.x))
    + 0.22 * sin(vCloth.y * 0.55 + vCloth.x * 0.8 - uSailAir.x * 0.9);
  float worked = 1.0 + uFlutterLight * uSailAir.y * folds;
  reflectedLight.directDiffuse *= worked;
  reflectedLight.indirectDiffuse *= worked;
  reflectedLight.directDiffuse += worked * diffuseColor.rgb * uGlow * directionalLights[0].color * through * RECIPROCAL_PI;
}
#endif
`;

/** Marks on a sail, metres; none of them on a sail without marks. */
export interface ClothMarks {
  /** Width of the coloured strip along the leech, and how strong it is (0 … 1). */
  stripM: number;
  strip: number;
  /** The emblem: its middle's distance from the leech and its radius (0: no emblem). */
  emblemFromLeechM: number;
  emblemRadiusM: number;
}

export const NO_MARKS: ClothMarks = {
  stripM: 0,
  strip: 0,
  emblemFromLeechM: 0,
  emblemRadiusM: 0,
};

export interface HullPaint {
  /** The sheer (deck edge) height as a + b·x + c·x², for the stripe that runs along under it. */
  sheer: readonly [number, number, number];
}

/** Adds the shading to a material; clones made with `cloneMaterial` keep it. */
export function addShading(
  material: THREE.Material,
  shade: DeckShade,
  finish: Finish = 'plain',
  options: { marks?: ClothMarks; paint?: HullPaint } = {},
): void {
  const s = SCENE.deckShade;
  const b = SCENE.boat;
  const marks = options.marks ?? NO_MARKS;
  const uniforms: Record<string, THREE.IUniform> = {
    ...shade.uniforms,
    uShade: { value: new THREE.Vector4(s.nearM, s.farM, s.skyShare, s.sunShare) },
    uShadeTint: { value: new THREE.Color(s.tint) },
  };
  if (finish === 'hull') {
    const w = b.waterline;
    Object.assign(uniforms, {
      uAntifoul: { value: new THREE.Color(w.antifouling) },
      uStripe: { value: new THREE.Color(w.stripe) },
      uBands: {
        value: new THREE.Vector4(w.antifoulingTopY, w.stripeFromY, w.stripeTopY, 0),
      },
      uNet: { value: foamTexture() },
      uShimmerTime: shimmerTime,
      uShimmerColour: { value: new THREE.Color(SCENE.shimmer.colour) },
      uShimmer: {
        value: new THREE.Vector4(
          SCENE.shimmer.net,
          SCENE.shimmer.bounce,
          SCENE.shimmer.topM,
          1 / SCENE.shimmer.tileM,
        ),
      },
      uCove: { value: new THREE.Vector2(...b.coveStripe.belowSheerM) },
      uSheer: { value: new THREE.Vector3(...(options.paint?.sheer ?? [0, 0, 0])) },
    });
  }
  if (finish === 'sail') {
    const f = SCENE.motion.flutter;
    Object.assign(uniforms, {
      uSailAir: sailAir,
      uFlutter: { value: new THREE.Vector4(f.reachM, (2 * Math.PI) / f.waveM, f.perS, f.moveM) },
      uFlutterLight: { value: f.light },
      uGlow: { value: new THREE.Color(b.sailGlow).multiplyScalar(b.sailGlowStrength) },
      uAccent: { value: new THREE.Color(b.accent) },
      uEmblem: { value: new THREE.Color(b.emblem) },
      uClothMarks: {
        value: new THREE.Vector4(
          marks.stripM,
          marks.emblemFromLeechM,
          marks.emblemRadiusM,
          marks.strip,
        ),
      },
    });
  }
  if (finish === 'window') {
    Object.assign(uniforms, {
      uCabinLight: cabinLight,
      uCabinColour: { value: new THREE.Color(SCENE.night.cabin.colour) },
    });
  }
  const defines = {
    plain: '',
    hull: '#define HULL_PAINT\n',
    sail: '#define SAIL_CLOTH\n',
    window: '#define LIT_WINDOW\n',
  }[finish];
  const vertexHead =
    finish === 'hull'
      ? VERTEX_HEAD.replace('varying vec2 vPaint;', 'varying vec2 vPaint;\nuniform vec3 uSheer;')
      : VERTEX_HEAD;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = (defines + shader.vertexShader)
      .replace('#include <common>', vertexHead)
      .replace('#include <begin_vertex>', VERTEX_BODY);
    shader.fragmentShader = (defines + shader.fragmentShader)
      .replace('#include <common>', FRAGMENT_HEAD)
      .replace('#include <color_fragment>', COLOUR_BODY)
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n#ifdef LIT_WINDOW\ntotalEmissiveRadiance += uCabinColour * uCabinLight;\n#endif',
      )
      .replace('#include <aomap_fragment>', LIGHT_BODY);
  };
  material.customProgramCacheKey = () => `boat-${finish}`;
}
