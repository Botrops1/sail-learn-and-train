import * as THREE from 'three';
import { SCENE } from '../sceneConfig';

/**
 * How the figure's one material tells cloth from gold and leather, and the soft shade between the
 * parts of the body. The shade is painted into the vertex colours once (both details); the folds,
 * the seams and the shine are drawn by the shader (High).
 */

export interface Ball {
  pos: THREE.Vector3;
  r: number;
}

/** Roughness, metalness and 1 for cloth, per colour of the figure. */
export function glossOf(
  colour: number,
  c: Record<keyof typeof SCENE.people.colours, number>,
): [number, number, number] {
  switch (colour) {
    case c.gold:
      return [0.3, 0.75, 0];
    case c.zip:
      return [0.35, 0.8, 0];
    case c.visor:
      return [0.22, 0, 0];
    case c.shoe:
      return [0.42, 0, 0];
    case c.skin:
      return [0.62, 0, 0];
    case c.hair:
      return [0.55, 0, 0];
    case c.sole:
    case c.capWhite:
    case c.capBand:
      return [0.85, 0, 0];
    default:
      return [0.92, 0, 1];
  }
}

const p = new THREE.Vector3();
const n = new THREE.Vector3();

/** How much light reaches vertex `i` of a part of bone `bone` past the balls of the other bones, 0 … 1. */
export function softShade(
  geometry: THREE.BufferGeometry,
  i: number,
  bone: number,
  balls: readonly (Ball & { bone: number })[],
): number {
  const { strength, least } = SCENE.people.shade;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  p.fromBufferAttribute(position, i);
  n.fromBufferAttribute(normal, i);
  let taken = 0;
  for (const ball of balls) {
    if (ball.bone === bone) continue;
    const dx = ball.pos.x - p.x;
    const dy = ball.pos.y - p.y;
    const dz = ball.pos.z - p.z;
    const d = Math.max(ball.r, Math.hypot(dx, dy, dz));
    const facing = (dx * n.x + dy * n.y + dz * n.z) / d;
    taken += Math.max(0, facing) * (ball.r / d) ** 2;
  }
  return Math.max(least, 1 - strength * taken);
}

/** Folds and seams in the cloth, the shine of the gold and leather, and a light edge. */
export function clothShading(material: THREE.Material): void {
  const c = SCENE.people.cloth;
  material.customProgramCacheKey = () => 'figure-cloth';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFold = {
      value: new THREE.Vector4(c.foldM, c.foldsPerM[0], c.foldsPerM[1], c.seam),
    };
    shader.uniforms.uEdge = {
      value: new THREE.Color(c.edgeColour).multiplyScalar(c.edge),
    };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 gloss;
varying vec3 vGloss;
varying vec3 vRest;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vGloss = gloss;
vRest = position;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec4 uFold;
uniform vec3 uEdge;
varying vec3 vGloss;
varying vec3 vRest;
float clothHash(vec3 q) {
  return fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}
float clothNoise(vec3 q) {
  vec3 i = floor(q);
  vec3 f = fract(q);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(clothHash(i), clothHash(i + vec3(1, 0, 0)), f.x),
        mix(clothHash(i + vec3(0, 1, 0)), clothHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(clothHash(i + vec3(0, 0, 1)), clothHash(i + vec3(1, 0, 1)), f.x),
        mix(clothHash(i + vec3(0, 1, 1)), clothHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
/** Height of the cloth: folds that lie across a limb and slope a little, metres. */
float clothHeight(vec3 q) {
  vec3 s = vec3(q.x * uFold.z, q.y * uFold.y + (q.x + q.z) * uFold.z, q.z * uFold.z);
  float a = clothNoise(s);
  float b = clothNoise(s * 2.1 + 7.0);
  return uFold.x * (1.0 - abs(2.0 * a - 1.0) + 0.4 * b);
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = vGloss.x;`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
metalnessFactor = vGloss.y;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // The seam of the yoke across the chest and back, and the side seams of the trousers.
  float yoke = abs(vRest.y - 1.335 - 0.25 * abs(vRest.x));
  float e = fwidth(yoke) + 1e-5;
  float line = (1.0 - smoothstep(0.0016, 0.0016 + e, yoke)) * step(abs(vRest.x), 0.17);
  float side = abs(vRest.z);
  float s = fwidth(side) + 1e-5;
  line = max(line, (1.0 - smoothstep(0.0014, 0.0014 + s, side)) * step(vRest.y, 0.8));
  diffuseColor.rgb *= 1.0 - uFold.w * line * vGloss.z;
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
if (vGloss.z > 0.5) {
  vec3 dpx = dFdx(-vViewPosition);
  vec3 dpy = dFdy(-vViewPosition);
  float h = clothHeight(vRest);
  float hx = clothHeight(vRest + dFdx(vRest)) - h;
  float hy = clothHeight(vRest + dFdy(vRest)) - h;
  vec3 r1 = cross(dpy, normal);
  vec3 r2 = cross(normal, dpx);
  float det = dot(dpx, r1) * faceDirection;
  vec3 grad = sign(det) * (hx * r1 + hy * r2);
  normal = normalize(abs(det) * normal - grad);
}`,
      )
      .replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
#if NUM_HEMI_LIGHTS > 0
{
  // The sky behind him catches the edge of the cloth.
  float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
  reflectedLight.indirectDiffuse += uEdge * rim * (0.35 + 0.65 * vGloss.z)
    * dot(hemisphereLights[0].skyColor, vec3(0.333)) * RECIPROCAL_PI;
}
#endif`,
      );
  };
}
