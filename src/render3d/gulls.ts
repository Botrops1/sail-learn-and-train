import * as THREE from 'three';
import { DEG, smoothstep } from '../model/angles';
import { mulberry32 } from '../model/random';
import { requirePartId } from '../model/registry';
import { motionTime } from './motionTime';
import { SCENE } from './sceneConfig';

export interface Gulls {
  object: THREE.InstancedMesh;
  /** `headingDeg` keeps their circles on the compass; they roost at night (0 by day … 1). */
  update(timeS: number, headingDeg: number, night: number): void;
}

/** One gull, 1 across the wings, flying towards +x. `wing` is −1 … 1 along the wings (0 on the body). */
export function gullGeometry(): THREE.BufferGeometry {
  const c = SCENE.motion.gulls;
  const positions: number[] = [];
  const colours: number[] = [];
  const wings: number[] = [];
  const white = new THREE.Color(c.white);
  const grey = new THREE.Color(c.grey);
  const tip = new THREE.Color(c.tip);
  const beak = new THREE.Color(c.beak);
  const face = (points: [number, number, number][], colour: THREE.Color) => {
    for (let k = 1; k + 1 < points.length; k += 1) {
      for (const i of [0, k, k + 1]) {
        const p = points[i] ?? [0, 0, 0];
        positions.push(...p);
        colours.push(colour.r, colour.g, colour.b);
        wings.push(Math.abs(p[2]) < 0.03 ? 0 : p[2] * 2);
      }
    }
  };
  // The body: a slim spindle of four sides, then the tail and the beak.
  const rings: [number, number][] = [
    [0.24, 0.012],
    [0.17, 0.035],
    [0.02, 0.045],
    [-0.17, 0.014],
  ];
  const corner = (x: number, r: number, k: number): [number, number, number] => [
    x,
    r * Math.sin((k * Math.PI) / 2),
    Math.min(0.029, r) * Math.cos((k * Math.PI) / 2),
  ];
  for (let i = 0; i + 1 < rings.length; i += 1) {
    const [x1, r1] = rings[i] ?? [0, 0];
    const [x2, r2] = rings[i + 1] ?? [0, 0];
    for (let k = 0; k < 4; k += 1) {
      face(
        [corner(x1, r1, k), corner(x2, r2, k), corner(x2, r2, k + 1), corner(x1, r1, k + 1)],
        white,
      );
    }
  }
  face(
    [
      [-0.15, 0.005, 0],
      [-0.29, 0, 0.055],
      [-0.29, 0, -0.055],
    ],
    white,
  );
  face(
    [
      [0.24, 0.012, 0],
      [0.29, -0.006, 0],
      [0.24, -0.012, 0],
    ],
    beak,
  );
  for (const side of [1, -1]) {
    face(
      [
        [0.09, 0.02, 0.02 * side],
        [0.13, 0.02, 0.22 * side],
        [0, 0.02, 0.24 * side],
        [-0.05, 0.02, 0.02 * side],
      ],
      grey,
    );
    face(
      [
        [0.13, 0.02, 0.22 * side],
        [0.05, 0.02, 0.42 * side],
        [-0.03, 0.02, 0.41 * side],
        [0, 0.02, 0.24 * side],
      ],
      grey,
    );
    face(
      [
        [0.05, 0.02, 0.42 * side],
        [-0.05, 0.02, 0.5 * side],
        [-0.03, 0.02, 0.41 * side],
      ],
      tip,
    );
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setAttribute('wing', new THREE.Float32BufferAttribute(wings, 1));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * A few gulls that circle the boat, gliding and now and then beating their wings (the shader
 * folds them). Scenery only: a tap goes through them.
 */
export function buildGulls(): Gulls {
  const c = SCENE.motion.gulls;
  const random = mulberry32(7);
  const birds = Array.from({ length: c.count }, (_, i) => ({
    radius: c.radiusM[0] + (c.radiusM[1] - c.radiusM[0]) * random(),
    height: c.heightM[0] + (c.heightM[1] - c.heightM[0]) * random(),
    east: (random() - 0.5) * 2 * c.offCentreM,
    north: (random() - 0.5) * 2 * c.offCentreM,
    phase: random() * 2 * Math.PI,
    way: i % 3 === 0 ? -1 : 1,
    speed: c.speedMps * (0.85 + 0.3 * random()),
  }));
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    emissive: c.white,
    emissiveIntensity: 0.18,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uMotionTime = motionTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uMotionTime;\nattribute float wing;\nattribute float birdPhase;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  // Some seconds of gliding on slightly raised wings, then a few beats.
  float beats = smoothstep(0.1, 0.5, sin(uMotionTime * 0.55 + birdPhase * 3.0));
  float out_ = abs(wing);
  float beat = sin(uMotionTime * ${c.beatsPerS.toFixed(1)} * 6.2831853 + birdPhase - out_ * 0.9);
  transformed.y += out_ * (0.07 + beats * 0.2 * beat) - out_ * out_ * 0.05;
}`,
      );
  };
  material.customProgramCacheKey = () => 'gulls';
  const geometry = gullGeometry();
  geometry.setAttribute(
    'birdPhase',
    new THREE.InstancedBufferAttribute(new Float32Array(birds.map((b) => b.phase)), 1),
  );
  const object = new THREE.InstancedMesh(geometry, material, c.count);
  object.name = 'gulls';
  object.frustumCulled = false;
  object.userData = { partId: requirePartId('env_wind'), noPick: true };
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const scale = new THREE.Vector3().setScalar(c.wingspanM);
  const matrix = new THREE.Matrix4();
  return {
    object,
    update(timeS, headingDeg, night) {
      object.visible = night < 0.5;
      if (!object.visible) return;
      object.rotation.y = headingDeg * DEG;
      birds.forEach((bird, i) => {
        const a = bird.phase + (bird.way * bird.speed * timeS) / bird.radius;
        const rise = Math.sin(timeS * 0.21 + bird.phase * 2);
        position.set(
          bird.north + bird.radius * Math.cos(a),
          bird.height + c.riseM * rise,
          bird.east + bird.radius * Math.sin(a),
        );
        // Nose along the circle, leaning into the turn.
        const lean = c.bankDeg * DEG * (0.7 + 0.3 * smoothstep(-1, 1, rise));
        euler.set(bird.way * lean, -a - (bird.way * Math.PI) / 2, 0);
        matrix.compose(position, quaternion.setFromEuler(euler), scale);
        object.setMatrixAt(i, matrix);
      });
      object.instanceMatrix.needsUpdate = true;
    },
  };
}
