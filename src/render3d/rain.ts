import * as THREE from 'three';
import { DEG } from '../model/angles';
import { requirePartId } from '../model/registry';
import type { Detail } from '../model/settings';
import { SCENE } from './sceneConfig';

/**
 * Rain: streaks that fall through a box of air round the camera. The shader moves them, wrapped at
 * the box, so they fall past the boat and slant with the wind on board, wherever you look from.
 */
export interface Rain {
  object: THREE.Mesh;
  setDetail(detail: Detail): void;
  /** `amount` 0 … 1; the apparent wind (from `awaDeg`, + = starboard; m/s); `dt` seconds of simulation time. */
  update(
    camera: THREE.Camera,
    amount: number,
    awaDeg: number,
    windMps: number,
    dt: number,
    light: THREE.Color,
  ): void;
}

const VERTEX = /* glsl */ `
attribute vec4 seed;
uniform vec3 uFall;
uniform vec3 uMoved;
uniform vec3 uBox;
uniform vec2 uStreak;
varying float vAlong;
varying float vFade;
void main() {
  // The drop's place in the box, which follows the camera while the drops stay in the air.
  vec3 at = mod(seed.xyz * uBox + uMoved - cameraPosition, uBox) - 0.5 * uBox + cameraPosition;
  vec3 along = normalize(uFall);
  vec3 across = normalize(cross(along, cameraPosition - at));
  float far = distance(cameraPosition, at);
  // Never thinner than about a pixel far away.
  float wide = uStreak.y * (0.7 + 0.12 * far);
  vec3 p = at + along * uStreak.x * (0.6 + 0.8 * seed.w) * position.y + across * wide * position.x;
  vAlong = position.y;
  vFade = smoothstep(2.5, 6.0, far) * (1.0 - smoothstep(0.35, 0.5, far / uBox.x)) * step(0.0, at.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uLight;
uniform float uAmount;
varying float vAlong;
varying float vFade;
void main() {
  float ends = 1.0 - abs(2.0 * vAlong - 1.0);
  gl_FragColor = vec4(uLight, uAmount * vFade * ends);
  #include <colorspace_fragment>
}
`;

export function buildRain(): Rain {
  const c = SCENE.weather.rain;
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  const seeds = new Float32Array(c.drops * 4);
  for (let i = 0; i < seeds.length; i += 1) seeds[i] = Math.random();
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  const uniforms = {
    uFall: { value: new THREE.Vector3(0, -1, 0) },
    uMoved: { value: new THREE.Vector3() },
    uBox: { value: new THREE.Vector3(...c.boxM) },
    uStreak: { value: new THREE.Vector2(c.lengthM, c.widthM) },
    uLight: { value: new THREE.Color() },
    uAmount: { value: 0 },
  };
  const object = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  object.name = 'rain';
  object.frustumCulled = false;
  object.visible = false;
  object.renderOrder = 3;
  object.userData = { partId: requirePartId('env_wind'), noPick: true, noMirror: true };
  const moved = uniforms.uMoved.value;
  const box = uniforms.uBox.value;
  return {
    object,
    setDetail(detail) {
      geometry.instanceCount = detail === 'high' ? c.drops : c.dropsLow;
    },
    update(_camera, amount, awaDeg, windMps, dt, light) {
      object.visible = amount > 0.02;
      if (!object.visible) return;
      const fall = uniforms.uFall.value.set(
        -windMps * c.windShare * Math.cos(awaDeg * DEG),
        -c.fallMps,
        -windMps * c.windShare * Math.sin(awaDeg * DEG),
      );
      moved.addScaledVector(fall, dt);
      moved.set(moved.x % box.x, moved.y % box.y, moved.z % box.z);
      uniforms.uAmount.value = amount * c.opacity;
      uniforms.uLight.value.copy(light);
    },
  };
}
