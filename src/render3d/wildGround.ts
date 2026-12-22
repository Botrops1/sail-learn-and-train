import * as THREE from 'three';
import { SCENE } from './sceneConfig';

/**
 * The ground of the real coast, painted by the pixel: dry grass and olive green in patches, bare
 * pale rock on steep slopes and along the water. The mesh's points are many metres apart, so its
 * own colours can only say what is land, sand or paving (`wild`: 1 where nobody has paved).
 */
export function addWildGround(material: THREE.MeshStandardMaterial): void {
  const g = SCENE.realTerrain.wild;
  const colour = (hex: string) => ({ value: new THREE.Color(hex) });
  const uniforms = {
    uGrass: colour(g.grass),
    uDry: colour(g.dry),
    uScrub: colour(g.scrub),
    uRock: colour(g.rock),
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float wild;
varying float vWild;
varying vec3 vGround;
varying float vSteep;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vWild = wild;
vGround = position;
vSteep = 1.0 - normal.y;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uGrass;
uniform vec3 uDry;
uniform vec3 uScrub;
uniform vec3 uRock;
varying float vWild;
varying vec3 vGround;
varying float vSteep;
float groundHash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
float groundNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(groundHash(i), groundHash(i + vec2(1.0, 0.0)), f.x),
    mix(groundHash(i + vec2(0.0, 1.0)), groundHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
if (vWild > 0.01) {
  vec2 p = vGround.xz;
  float broad = groundNoise(p / 70.0);
  float middle = groundNoise(p / 17.0 + 40.0);
  float fine = groundNoise(p / 3.1 + 90.0);
  vec3 wildColour = mix(uGrass, uDry, smoothstep(0.35, 0.75, 0.6 * broad + 0.4 * middle));
  wildColour = mix(wildColour, uScrub, smoothstep(0.5, 0.62, 0.55 * middle + 0.45 * fine) * 0.8);
  float shore = 1.0 - smoothstep(${g.rockShoreM[0].toFixed(1)}, ${g.rockShoreM[1].toFixed(1)}, vGround.y + 1.6 * (fine - 0.5));
  float bare = max(shore, smoothstep(0.1, 0.32, vSteep + 0.12 * (middle - 0.5)));
  bare = max(bare, smoothstep(0.72, 0.8, 0.5 * broad + 0.5 * fine) * 0.8);
  vec3 stone = uRock * (0.72 + 0.4 * fine) * (0.9 + 0.2 * middle);
  // Dark wet edge just above the water.
  stone *= mix(0.55, 1.0, smoothstep(0.05, 0.5, vGround.y + 0.3 * (fine - 0.5)));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(wildColour * (0.86 + 0.28 * fine), stone, bare), smoothstep(0.3, 0.8, vWild));
}`,
      );
  };
  material.customProgramCacheKey = () => 'wild-ground';
}
