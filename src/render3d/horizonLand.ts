import * as THREE from 'three';
import { area, type AreaData } from '../model/area';
import { DEG } from '../model/angles';
import { HORIZON_LAYERS, horizonProfile, type HorizonLayer } from '../model/horizonLand';
import { requirePartId } from '../model/registry';
import { SCENE } from './sceneConfig';

/**
 * The distant land (PHASE_HORIZON_SPEC 1.5): hills, mountains and islands round the horizon, one
 * ring (a strip standing on the sea) per layer. The strips follow the camera across the sea but
 * never up or down, and turn with the map, so the land stays on the compass and is never reached.
 */
export interface HorizonLand {
  object: THREE.Group;
  layers: Readonly<Record<HorizonLayer, THREE.Mesh>>;
  /** Every frame, after the camera has moved. `horizon` is the sky's horizon colour (not changed). */
  update(camera: THREE.Camera, headingDeg: number, horizon: THREE.Color, night: number): void;
  /** Replace a layer's heights (degrees of elevation per bearing) and rebuild its strip (M126). */
  setProfile(layer: HorizonLayer, profile: readonly number[]): void;
}

/** One layer's strip: local frame x = north, z = east, y = up (the world group's frame). */
function layerGeometry(profile: readonly number[], radiusM: number): THREE.BufferGeometry {
  const n = profile.length;
  const step = (2 * Math.PI) / n;
  const positions = new Float32Array(2 * (n + 1) * 3);
  const index: number[] = [];
  for (let i = 0; i <= n; i += 1) {
    const b = i * step;
    const x = radiusM * Math.cos(b);
    const z = radiusM * Math.sin(b);
    const top = radiusM * Math.tan((profile[i % n] as number) * DEG);
    positions.set([x, 0, z, x, top, z], i * 6);
    if (i < n) {
      const a = 2 * i;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(index);
  return geometry;
}

/** Paints slopes on a strip: lit and shaded folds that run down the hill, and haze at its foot. */
function addSlopes(material: THREE.Material, radiusM: number, slopes: number): void {
  const strength = { value: slopes };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSlopes = strength;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRing;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvRing = position / ${radiusM.toFixed(1)};`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uSlopes;
varying vec3 vRing;
float fold(float a) { return 1.0 - abs(fract(a) * 2.0 - 1.0); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  float bearing = atan(vRing.z, vRing.x) * 57.29578;
  float up = vRing.y * 57.29578;
  float lean = up * 1.6 + 0.8 * sin(bearing * 0.37) + 0.5 * sin(up * 2.3 + bearing);
  float folds = fold((bearing + lean) * 0.21) * 0.55 + fold((bearing - lean * 0.7) * 0.53 + 0.3) * 0.3
    + fold((bearing + lean * 0.4) * 1.37) * 0.15;
  diffuseColor.rgb *= 1.0 + uSlopes * (smoothstep(0.2, 0.8, folds) - 0.5) * smoothstep(0.0, 1.2, up);
}`,
      );
  };
  material.customProgramCacheKey = () => `horizon-${radiusM}`;
}

export function buildHorizonLand(areaData: AreaData = area): HorizonLand {
  const config = SCENE.horizonLand;
  const partId = requirePartId('env_distant_land');
  const object = new THREE.Group();
  object.name = 'horizon-land';
  const layers = {} as Record<HorizonLayer, THREE.Mesh>;
  const dayColours = {} as Record<HorizonLayer, THREE.Color>;
  for (const layer of HORIZON_LAYERS) {
    const settings = config[layer];
    const profile = horizonProfile(areaData.horizonLand?.ridges ?? [], layer, config.stepDeg);
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color(settings.dayColour),
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    });
    addSlopes(material, settings.radiusM, settings.slopes);
    const mesh = new THREE.Mesh(layerGeometry(profile, settings.radiusM), material);
    mesh.name = `horizon-land-${layer}`;
    mesh.userData.partId = partId;
    // The strip is seen from inside the ring: never cull it by a bounding sphere at its middle.
    mesh.frustumCulled = false;
    layers[layer] = mesh;
    dayColours[layer] = new THREE.Color(settings.dayColour);
    object.add(mesh);
  }
  const nightHorizon = new THREE.Color();
  const mixed = new THREE.Color();
  return {
    object,
    layers,
    setProfile(layer, profile) {
      const mesh = layers[layer];
      mesh.geometry.dispose();
      mesh.geometry = layerGeometry(profile, config[layer].radiusM);
    },
    update(camera, headingDeg, horizon, night) {
      object.position.set(camera.position.x, 0, camera.position.z);
      object.rotation.y = headingDeg * DEG;
      nightHorizon.copy(horizon).multiplyScalar(config.nightShade);
      for (const layer of HORIZON_LAYERS) {
        mixed.copy(dayColours[layer]).lerp(horizon, config[layer].haze).lerp(nightHorizon, night);
        (layers[layer].material as THREE.MeshBasicMaterial).color.copy(mixed);
      }
    },
  };
}
