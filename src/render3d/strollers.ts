import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../model/random';
import { motionTime } from './motionTime';
import { SCENE } from './sceneConfig';

/** Which part of a person takes the person's own colour: the shirt, the trousers or neither. */
type Cloth = 'shirt' | 'trousers' | null;

/**
 * A simple person, 1 high, standing on y = 0 and walking towards +x. `limb` holds the height a
 * leg or arm swings about and which way it goes first (0: it does not swing); `cloth` marks the
 * shirt (1) and the trousers (2).
 */
export function strollerGeometry(): THREE.BufferGeometry {
  const c = SCENE.motion.strollers;
  const parts: THREE.BufferGeometry[] = [];
  const part = (
    geometry: THREE.BufferGeometry,
    hex: string,
    cloth: Cloth = null,
    pivotY = 0,
    swing = 0,
  ) => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    flat.deleteAttribute('uv');
    const count = flat.getAttribute('position').count;
    const colour = new THREE.Color(hex);
    const fill = (values: number[]) =>
      new THREE.Float32BufferAttribute(
        Array.from({ length: count }, () => values).flat(),
        values.length,
      );
    flat.setAttribute('color', fill(colour.toArray()));
    flat.setAttribute('limb', fill([pivotY, swing]));
    flat.setAttribute('cloth', fill([cloth === 'shirt' ? 1 : cloth === 'trousers' ? 2 : 0]));
    parts.push(flat);
  };
  const rod = (top: number, bottom: number, height: number, y: number, z: number) =>
    new THREE.CylinderGeometry(top, bottom, height, 6).translate(0, y, z);
  for (const side of [1, -1]) {
    part(rod(0.05, 0.036, 0.46, 0.27, side * 0.052), '#ffffff', 'trousers', 0.5, side);
    part(
      new THREE.BoxGeometry(0.13, 0.04, 0.055).translate(0.025, 0.02, side * 0.052),
      c.shoes,
      null,
      0.5,
      side,
    );
    part(rod(0.03, 0.026, 0.2, 0.7, side * 0.135), '#ffffff', 'shirt', 0.79, -side);
    part(rod(0.022, 0.019, 0.2, 0.51, side * 0.14), c.skin, null, 0.79, -side);
  }
  const torso = new THREE.LatheGeometry(
    (
      [
        [0, 0.45],
        [0.095, 0.47],
        [0.088, 0.58],
        [0.105, 0.74],
        [0.09, 0.8],
        [0.04, 0.83],
        [0, 0.835],
      ] as const
    ).map(([r, y]) => new THREE.Vector2(r, y)),
    10,
  ).scale(0.72, 1, 1.12);
  part(torso, '#ffffff', 'shirt');
  part(rod(0.028, 0.032, 0.06, 0.85, 0), c.skin);
  part(
    new THREE.SphereGeometry(0.062, 10, 8).scale(1, 1.15, 0.92).translate(0.006, 0.928, 0),
    c.skin,
  );
  part(
    new THREE.SphereGeometry(0.069, 10, 6, 0, 2 * Math.PI, 0, Math.PI * 0.56)
      .scale(1, 1.12, 0.96)
      .rotateZ(0.32)
      .translate(-0.006, 0.935, 0),
    c.hair,
  );
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error('the strollers do not merge');
  return merged;
}

/** One person's walk: to and fro along `lengthM` from `startEastM`, or standing (speed 0). */
export interface Stroll {
  northM: number;
  startEastM: number;
  lengthM: number;
  speedMps: number;
  offsetM: number;
  facing: number;
  heightM: number;
  /** The turn about the vertical of a walk that does not go east. */
  turn?: number;
}

/** Who is out on the quay: walkers on the free lanes between its edge and the houses, and some who stand and talk. */
export function strolls(faceNorthM: number, westM: number, eastM: number): Stroll[] {
  const c = SCENE.motion.strollers;
  const random = mulberry32(12);
  const list: Stroll[] = [];
  for (let k = 0; k < c.walkers; k += 1) {
    const lengthM = c.walkM[0] + (c.walkM[1] - c.walkM[0]) * random();
    list.push({
      northM: faceNorthM + (c.lanesM[k % c.lanesM.length] ?? 0) + 0.8 * (random() - 0.5),
      startEastM: westM + 4 + (eastM - westM - 8 - lengthM) * random(),
      lengthM,
      speedMps: c.speedMps[0] + (c.speedMps[1] - c.speedMps[0]) * random(),
      offsetM: 2 * lengthM * random(),
      facing: 0,
      heightM: 1.58 + 0.27 * random(),
    });
  }
  for (let k = 0; k < c.pairs; k += 1) {
    const east = westM + 14 + ((eastM - westM - 28) * (k + random())) / c.pairs;
    const north = faceNorthM + (c.pairLaneM ?? 0) + 2 * (random() - 0.5);
    const turn = random() * 6.28;
    for (const side of [1, -1]) {
      list.push({
        northM: north + side * 0.42 * Math.cos(turn),
        startEastM: east + side * 0.42 * Math.sin(turn),
        lengthM: 0,
        speedMps: 0,
        offsetM: random() * 9,
        // Towards the other one.
        facing: -turn + (side > 0 ? Math.PI : 0),
        heightM: 1.58 + 0.27 * random(),
      });
    }
  }
  return list;
}

/**
 * People on the quay as one instanced mesh (High detail). The shader walks them: it moves each one
 * along the walk, turns at the ends and swings legs and arms with the distance covered.
 */
export function buildStrollers(list: Stroll[], groundY: number): THREE.InstancedMesh {
  const c = SCENE.motion.strollers;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uMotionTime = motionTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uMotionTime;
attribute vec2 limb;
attribute float cloth;
attribute vec4 walk;
attribute vec3 shirt;
attribute vec3 trousers;
vec2 turned(vec2 v, float a) { return vec2(cos(a) * v.x - sin(a) * v.y, sin(a) * v.x + cos(a) * v.y); }`,
      )
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
if (cloth > 1.5) vColor.rgb *= trousers;
else if (cloth > 0.5) vColor.rgb *= shirt;`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
// walk: length, speed, offset, height in metres.
float gone = walk.z + walk.y * uMotionTime;
float lap = walk.x > 0.0 ? mod(gone, 2.0 * walk.x) : 0.0;
bool back = lap > walk.x;
float stride = gone * ${((2 * Math.PI) / c.strideM).toFixed(3)} / (walk.w / 1.7);
float swing = walk.y > 0.0 ? ${c.swing.toFixed(2)} * sin(stride) * limb.y : 0.03 * sin(uMotionTime * 0.9 + walk.z) * limb.y;
objectNormal.xy = turned(objectNormal.xy, swing);
if (back) objectNormal.xz = -objectNormal.xz;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
transformed.xy = vec2(0.0, limb.x) + turned(transformed.xy - vec2(0.0, limb.x), swing);
if (walk.y > 0.0) transformed.y += 0.012 * abs(cos(stride));
if (back) transformed.xz = -transformed.xz;
transformed.x += (back ? 2.0 * walk.x - lap : lap) / walk.w;`,
      );
  };
  material.customProgramCacheKey = () => 'strollers';
  const geometry = strollerGeometry();
  const mesh = new THREE.InstancedMesh(geometry, material, list.length);
  const walk = new Float32Array(list.length * 4);
  const shirt = new Float32Array(list.length * 3);
  const trousers = new Float32Array(list.length * 3);
  const colour = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0);
  list.forEach((s, i) => {
    walk.set([s.lengthM, s.speedMps, s.offsetM, s.heightM], i * 4);
    colour.set(c.shirts[i % c.shirts.length] ?? '#ffffff').toArray(shirt, i * 3);
    colour.set(c.trousers[(i * 3) % c.trousers.length] ?? '#333333').toArray(trousers, i * 3);
    // Local +x (the way they walk) is east: the world's z.
    const turn = s.speedMps > 0 ? (s.turn ?? -Math.PI / 2) : s.facing;
    mesh.setMatrixAt(
      i,
      new THREE.Matrix4().compose(
        new THREE.Vector3(s.northM, groundY, s.startEastM),
        new THREE.Quaternion().setFromAxisAngle(up, turn),
        new THREE.Vector3().setScalar(s.heightM),
      ),
    );
  });
  geometry.setAttribute('walk', new THREE.InstancedBufferAttribute(walk, 4));
  geometry.setAttribute('shirt', new THREE.InstancedBufferAttribute(shirt, 3));
  geometry.setAttribute('trousers', new THREE.InstancedBufferAttribute(trousers, 3));
  // They walk away from where the matrices put them: never cull by those.
  mesh.frustumCulled = false;
  mesh.name = 'strollers';
  return mesh;
}
