import * as THREE from 'three';
import type { MooredYacht } from '../model/marina';
import { townNight } from './facade';
import { cylinderBetween, mooredYachtGeometry, type YachtPaint } from './mooredYacht';
import { SCENE } from './sceneConfig';

/** At night some of the moored yachts have a light on behind the cabin's windows. */
function lightSomeCabins(material: THREE.MeshStandardMaterial): void {
  const n = SCENE.night;
  const lamp = { value: new THREE.Color(n.cabin.colour).multiplyScalar(n.cabin.atRest) };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTownNight: townNight, uCabinLamp: lamp });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float pane;\nvarying float vLit;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vLit = 0.0;
#ifdef USE_INSTANCING
vLit = pane * step(fract(sin(dot(floor(instanceMatrix[3].xz * 2.0), vec2(12.9898, 78.233))) * 437.585), ${n.yachtsLit.toFixed(2)});
#endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uTownNight;\nuniform vec3 uCabinLamp;\nvarying float vLit;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uCabinLamp * vLit * uTownNight;',
      );
  };
  material.customProgramCacheKey = () => 'moored-yacht';
}

/** Puts an instance at a map point, its x towards the compass direction. The scene's x is north and z is east. */
export function headingMatrix(
  matrix: THREE.Matrix4,
  eastM: number,
  northM: number,
  headingDeg: number,
): THREE.Matrix4 {
  // Local x (towards the bow) → (north, east) = (cos h, sin h); local z (starboard) → (−sin h, cos h).
  const heading = (headingDeg * Math.PI) / 180;
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  return matrix.set(c, 0, -s, northM, 0, 1, 0, 0, s, 0, c, eastM, 0, 0, 0, 1);
}

/**
 * The yachts moored in a marina (the made-up one and the real one): one instanced mesh per yacht
 * type (length and beam), each type in its own colours, and their bow lines.
 */
export function createMooredYachts(): {
  yachts(list: readonly MooredYacht[]): THREE.InstancedMesh[];
  /** M74: every yacht's bow line, one mesh: a thin rod from her bow ahead and down at 45° (owner, PR 157). */
  bowLines(list: readonly MooredYacht[]): THREE.InstancedMesh | null;
} {
  const h = SCENE.harbour;
  const yachtMaterial = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.4,
    side: THREE.DoubleSide,
  });
  lightSomeCabins(yachtMaterial);
  const bowLineMaterial = new THREE.MeshStandardMaterial({
    color: h.bowLine.colour,
    roughness: 0.9,
  });
  const matrix = new THREE.Matrix4();
  const finished = (mesh: THREE.InstancedMesh): THREE.InstancedMesh => {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    return mesh;
  };
  return {
    yachts(list) {
      const byType = new Map<string, MooredYacht[]>();
      for (const yacht of list) {
        const key = `${yacht.lengthM}/${yacht.beamM}`;
        byType.set(key, [...(byType.get(key) ?? []), yacht]);
      }
      const { paints } = h.yacht;
      return [...byType.values()].map((group, type) => {
        const first = group[0] as MooredYacht;
        const mesh = new THREE.InstancedMesh(
          mooredYachtGeometry(
            first.lengthM,
            first.beamM,
            paints[type % paints.length] as YachtPaint,
          ),
          yachtMaterial,
          group.length,
        );
        group.forEach(({ berth }, i) =>
          mesh.setMatrixAt(
            i,
            headingMatrix(matrix, berth.centreEastM, berth.sternNorthM, berth.headingDeg),
          ),
        );
        return finished(mesh);
      });
    },
    bowLines(list) {
      if (list.length === 0) return null;
      const { runM, radiusM } = h.bowLine;
      const deckY = h.hullAboveM;
      const rod = cylinderBetween(
        new THREE.Vector3(0, deckY, 0),
        new THREE.Vector3(runM, deckY - runM, 0),
        radiusM,
        4,
      );
      const mesh = new THREE.InstancedMesh(rod, bowLineMaterial, list.length);
      list.forEach(({ berth, lengthM }, i) => {
        const heading = (berth.headingDeg * Math.PI) / 180;
        const east = berth.centreEastM + lengthM * Math.sin(heading);
        const north = berth.sternNorthM + lengthM * Math.cos(heading);
        mesh.setMatrixAt(i, headingMatrix(matrix, east, north, berth.headingDeg));
      });
      return finished(mesh);
    },
  };
}
