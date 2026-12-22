import * as THREE from 'three';

export interface GlowPoint {
  at: readonly [number, number, number];
  colour: string;
  /** Width of the glow, metres. */
  sizeM: number;
}

export interface GlowPoints {
  object: THREE.Points;
  /** How bright each light is (0 … 1); one number for all of them, or one each. */
  setPower(power: number | readonly number[]): void;
}

/**
 * Lamps as soft round glows with a bright heart, all in one drawn piece. A far lamp keeps a least
 * size on the screen, so it still shows as a point of light. They ignore the light of the scene.
 */
export function buildGlowPoints(points: readonly GlowPoint[]): GlowPoints {
  const geometry = new THREE.BufferGeometry();
  const colours = new Float32Array(points.length * 3);
  points.forEach((p, i) => new THREE.Color(p.colour).toArray(colours, i * 3));
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      points.flatMap((p) => [...p.at]),
      3,
    ),
  );
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geometry.setAttribute(
    'glowM',
    new THREE.Float32BufferAttribute(
      points.map((p) => p.sizeM),
      1,
    ),
  );
  const power = new Float32Array(points.length);
  geometry.setAttribute('power', new THREE.BufferAttribute(power, 1));
  const material = new THREE.PointsMaterial({
    size: 1,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float glowM;\nattribute float power;\nvarying float vPower;',
      )
      .replace('gl_PointSize = size;', 'gl_PointSize = size * glowM;\nvPower = power;')
      .replace(
        '#include <logdepthbuf_vertex>',
        '#include <logdepthbuf_vertex>\ngl_PointSize = power > 0.0 ? max(gl_PointSize, 7.0) : 0.0;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vPower;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float halo = pow(max(0.0, 1.0 - r), 2.5);
  float heart = 1.0 - smoothstep(0.05, 0.16, r);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), heart * 0.7) * (1.0 + 2.0 * heart);
  diffuseColor.a *= vPower * min(1.0, 0.55 * halo + heart);
}`,
      );
  };
  material.customProgramCacheKey = () => 'glow-points';
  const object = new THREE.Points(geometry, material);
  object.renderOrder = 3;
  object.visible = false;
  return {
    object,
    setPower(next) {
      let any = false;
      for (let i = 0; i < power.length; i += 1) {
        power[i] = typeof next === 'number' ? next : (next[i] ?? 0);
        any ||= (power[i] ?? 0) > 0.001;
      }
      geometry.getAttribute('power').needsUpdate = true;
      object.visible = any;
    },
  };
}
