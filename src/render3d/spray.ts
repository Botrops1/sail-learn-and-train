import * as THREE from 'three';
import { mpsToKn, smoothstep } from '../model/angles';
import { boat } from '../model/boat';
import { halfBeamAt } from '../model/hullShape';
import { boatToMap } from '../model/mapFrame';
import { mulberry32 } from '../model/random';
import { requirePartId } from '../model/registry';
import type { Vec3 } from '../model/vec3';
import type { AppState } from '../app/store';
import { SCENE } from './sceneConfig';

export interface Spray {
  /** Lies in the level boat frame (it neither heels nor pitches). */
  object: THREE.Points;
  /** `holder` is the heeling, pitching boat; the drops leave her bow at the drawn water (`heightAt`). `dim`: 1 by day, less at night. */
  update(
    state: AppState,
    holder: THREE.Object3D,
    heightAt: (dEastM: number, dNorthM: number) => number,
    dim: number,
  ): void;
}

const MIST_HEAD = /* glsl */ `
#include <common>
varying float vSolid;
varying vec2 vRagged;
float mistHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float mistNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mistHash(i), mistHash(i + vec2(1.0, 0.0)), f.x),
    mix(mistHash(i + vec2(0.0, 1.0)), mistHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}`;

/** Drops per second: some from speed alone, many more while the bow falls into a wave (`plungeMps` > 0). */
export function sprayRate(speedKn: number, plungeMps: number): number {
  const s = SCENE.motion.spray;
  const way = smoothstep(s.fromKn, s.fullKn, speedKn);
  return way * (s.steadyPerS + s.plungePerS * smoothstep(0.1, s.fullPlungeMps, plungeMps));
}

interface Drop {
  bornS: number;
  lifeS: number;
  at: Vec3;
  speed: Vec3;
  sizeM: number;
  strength: number;
}

/**
 * Water thrown up by the bow: small drops and soft puffs that fly up and out, fall back and are
 * left behind as she sails on. More with speed, most when the bow drops into a wave. All on the
 * simulation clock, so Pause freezes them.
 */
export function buildSpray(): Spray {
  const s = SCENE.motion.spray;
  const random = mulberry32(31);
  const drops: Drop[] = [];
  const positions = new Float32Array(s.maxDrops * 3);
  const looks = new Float32Array(s.maxDrops * 2);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  // Size in metres and how solid it is.
  geometry.setAttribute('look', new THREE.BufferAttribute(looks, 2));
  const material = new THREE.PointsMaterial({
    color: s.colour,
    size: 1,
    transparent: true,
    depthWrite: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 look;\nvarying float vSolid;\nvarying vec2 vRagged;',
      )
      .replace(
        'gl_PointSize = size;',
        'gl_PointSize = size * look.x;\nvSolid = look.y;\nvRagged = vec2(look.x > 0.2 ? 1.0 : 0.0, position.z * 9.0);',
      );
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', MIST_HEAD).replace(
      '#include <color_fragment>',
      `#include <color_fragment>
{
  vec2 q = gl_PointCoord - 0.5;
  float r = length(q) * 2.0;
  float solid = 1.0 - smoothstep(0.35, 1.0, r);
  // Drops are round; mist is a soft cloud with thin and thick places.
  float cloud = 0.65 * mistNoise(q * 5.0 + vRagged.y) + 0.35 * mistNoise(q * 11.0 - vRagged.y);
  solid = mix(solid, (1.0 - smoothstep(0.0, 1.0, r)) * smoothstep(0.25, 0.75, cloud) * 1.5, vRagged.x);
  diffuseColor.a *= vSolid * solid;
}`,
    );
  };
  material.customProgramCacheKey = () => 'spray';
  const object = new THREE.Points(geometry, material);
  object.name = 'spray';
  object.frustumCulled = false;
  object.renderOrder = 2;
  object.visible = false;
  object.userData = { partId: requirePartId('env_wake'), noPick: true };

  const colour = new THREE.Color(s.colour);
  const bow = new THREE.Vector3();
  const stemX = boat.hull.stemX;
  let lastS = 0;
  let lastBowY = 0;
  let owed = 0;
  return {
    object,
    update(state, holder, heightAt, dim) {
      const timeS = state.rig.timeS;
      const dt = timeS - lastS;
      lastS = timeS;
      holder.updateMatrixWorld();
      bow.set(stemX, 0, 0).applyMatrix4(holder.matrixWorld);
      const plunge = dt > 0 ? (lastBowY - bow.y) / dt : 0;
      lastBowY = bow.y;
      // Time ran backwards or jumped (Reset, a link): start with a clean bow.
      if (dt < 0 || dt > 1) {
        drops.length = 0;
        owed = 0;
        object.visible = false;
        return;
      }
      const sailing = state.boat.mode === 'sailing';
      const forward = state.boat.speedMps;
      // A slam throws up a burst of its own.
      const { slam } = state.boat.waves;
      const burst = slam.agoS < s.slamS ? slam.strength : 0;
      const rate = sprayRate(mpsToKn(forward), plunge) + s.slamPerS * burst;
      owed = sailing ? owed + rate * dt : 0;
      while (owed >= 1) {
        owed -= 1;
        const side = random() < 0.5 ? -1 : 1;
        const aft = random() * random() * s.alongM;
        // Mist only comes off a real splash.
        const splash = Math.max(smoothstep(0, s.fullPlungeMps, plunge), burst);
        const puff = random() < s.puffShare * splash;
        const power = 0.6 + 0.4 * splash;
        // Just outside the planking where it meets the water.
        const x = bow.x - 0.05 - aft;
        const z = bow.z + side * (halfBeamAt(stemX - 0.05 - aft) + (puff ? 0.3 : 0.06));
        const y = heightAt(...boatToMap(x, z, state.boat.headingDeg)) + 0.05 + 0.25 * random();
        drops.push({
          bornS: timeS - dt * random(),
          lifeS: s.lifeS * (0.6 + 0.6 * random()),
          at: [x, y, z],
          speed: [
            // Thrown a little forward, then left behind.
            -forward * (0.35 + 0.4 * random()),
            power * s.upMps * (puff ? 0.25 + 0.4 * random() : 0.4 + 0.8 * random()),
            side * power * s.outMps * (0.4 + 0.9 * random()),
          ],
          sizeM: puff ? s.puffM * (0.6 + 0.8 * random()) : s.dropM * (0.6 + 0.9 * random()),
          strength: puff ? 0.3 : 0.9,
        });
      }
      const alive = drops.filter((d) => timeS - d.bornS < d.lifeS).slice(-s.maxDrops);
      drops.length = 0;
      drops.push(...alive);
      let used = 0;
      for (const d of drops) {
        const t = timeS - d.bornS;
        const y = d.at[1] + d.speed[1] * t - 0.5 * 9.81 * t * t;
        if (y < d.at[1] - 0.6) continue;
        positions.set([d.at[0] + d.speed[0] * t, y, d.at[2] + d.speed[2] * t], used * 3);
        const age = t / d.lifeS;
        looks.set([d.sizeM * (1 + age), d.strength * (1 - age * age)], used * 2);
        used += 1;
      }
      geometry.setDrawRange(0, used);
      geometry.getAttribute('position').needsUpdate = true;
      geometry.getAttribute('look').needsUpdate = true;
      material.color.copy(colour).multiplyScalar(dim);
      object.visible = used > 0;
    },
  };
}
