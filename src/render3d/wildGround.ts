import * as THREE from 'three';
import { SCENE } from './sceneConfig';

/**
 * The ground of the real coast, painted by the pixel: dry grass and olive green in patches, bare
 * pale rock on steep slopes and along the water. The mesh's points are many metres apart, so its
 * own colours can only say what is land, sand or paving (`wild`: 1 where nobody has paved).
 */
export function addWildGround(material: THREE.MeshStandardMaterial, pavingTurn = 0): void {
  const q = SCENE.realShore.paving;
  const g = SCENE.realTerrain.wild;
  const colour = (hex: string) => ({ value: new THREE.Color(hex) });
  const uniforms = {
    uGrass: colour(g.grass),
    uDry: colour(g.dry),
    uScrub: colour(g.scrub),
    uRock: colour(g.rock),
    uSlab: colour(q.colour),
    uBand: colour(q.bandColour),
    uTurn: { value: new THREE.Vector2(Math.cos(pavingTurn), Math.sin(pavingTurn)) },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float wild;
attribute float inland;
varying float vInland;
varying float vWild;
varying vec3 vGround;
varying float vSteep;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vWild = wild;
vInland = inland;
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
uniform vec3 uSlab;
uniform vec3 uBand;
uniform vec2 uTurn;
varying float vInland;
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
if (vWild < 0.99 && vInland < 300.0 && vGround.y > 0.2) {
  // The town's ground: pale slabs along the water with darker bands, then gardens between the houses.
  vec2 at = vec2(dot(vGround.xz, uTurn), dot(vGround.xz, vec2(-uTurn.y, uTurn.x)));
  vec2 slab = at / vec2(${q.slabM[0].toFixed(2)}, ${q.slabM[1].toFixed(2)});
  slab.x += 0.5 * mod(floor(slab.y), 2.0);
  vec2 w = fwidth(slab);
  float seen = 1.0 - smoothstep(0.3, 0.9, max(w.x, w.y));
  vec2 edge = smoothstep(vec2(0.0), vec2(0.03, 0.06) + w, fract(slab)) * smoothstep(vec2(0.0), vec2(0.03, 0.06) + w, 1.0 - fract(slab));
  vec3 stoneFloor = uSlab * mix(0.96, (0.88 + 0.2 * groundHash(floor(slab) + 7.0)) * mix(0.76, 1.0, edge.x * edge.y), seen);
  float band = abs(fract(at.x / ${q.bandM.toFixed(1)}) - 0.5) * ${q.bandM.toFixed(1)};
  float bw = fwidth(at.x) + 0.02;
  stoneFloor = mix(stoneFloor, uBand, 0.75 * (1.0 - smoothstep(0.3, 0.3 + bw, band)));
  float gardenNoise = groundNoise(vGround.xz / 9.0);
  vec3 garden = mix(uGrass, uDry, groundNoise(vGround.xz / 4.0 + 20.0)) * (0.86 + 0.28 * groundNoise(vGround.xz / 1.3));
  float isGarden = smoothstep(${q.promenadeM.toFixed(1)}, ${(q.promenadeM + 0.6).toFixed(1)}, vInland) * smoothstep(0.38, 0.44, gardenNoise);
  diffuseColor.rgb = mix(mix(stoneFloor, garden, isGarden), diffuseColor.rgb, smoothstep(0.3, 0.9, vWild));
}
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
