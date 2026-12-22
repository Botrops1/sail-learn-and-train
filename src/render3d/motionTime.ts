import type * as THREE from 'three';
import { SCENE } from './sceneConfig';

/**
 * The time that moves the scenery (gulls, people on the quay, trees), seconds of the simulation
 * clock, so Pause stops it with the rest. The scene sets it once a frame.
 */
export const motionTime = { value: 0 };

/** Lets plants drawn as instances (1 high, standing on y = 0) sway a little, each in its own time. */
export function addSway(material: THREE.Material): void {
  const s = SCENE.motion.sway;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uMotionTime = motionTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uMotionTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#ifdef USE_INSTANCING
{
  float own = dot(instanceMatrix[3].xz, vec2(0.37, 0.61));
  float bend = max(0.0, position.y) * max(0.0, position.y) * ${s.share.toFixed(4)};
  transformed.x += bend * sin(uMotionTime * ${s.perS.toFixed(2)} + own);
  transformed.z += bend * 0.7 * sin(uMotionTime * ${(s.perS * 0.73).toFixed(2)} + own * 1.7);
}
#endif`,
      );
  };
  material.customProgramCacheKey = () => 'sway';
}
