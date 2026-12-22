import * as THREE from 'three';
import type { MooredYacht } from '../model/marina';
import { townNight } from './facade';
import { closeYachtGeometry } from './closeYacht';
import { cylinderBetween, mooredYachtGeometry, ROLE_PAINT } from './mooredYacht';
import { SCENE } from './sceneConfig';

/**
 * Each yacht's own colours (`paint`: which set), and at night a light behind the windows of some.
 */
function paintAndLight(material: THREE.MeshStandardMaterial): void {
  const n = SCENE.night;
  const lamp = { value: new THREE.Color(n.cabin.colour).multiplyScalar(n.cabin.atRest) };
  const { paints } = SCENE.harbour.yacht;
  const roles = Object.keys(ROLE_PAINT) as (keyof typeof ROLE_PAINT)[];
  const palette = paints.flatMap((paint) => roles.map((role) => new THREE.Color(paint[role])));
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTownNight: townNight,
      uCabinLamp: lamp,
      uPalette: { value: palette },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float pane;
attribute float role;
attribute float shade;
attribute float paint;
uniform vec3 uPalette[${palette.length}];
varying float vLit;`,
      )
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
if (role > 0.5) vColor.rgb = uPalette[int(paint + 0.5) * ${roles.length} + int(role + 0.5) - 1];
vColor.rgb *= shade;`,
      )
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

/** Which set of colours a yacht has: always the same one for the same berth, neighbours mixed. */
export function paintOf({ id }: MooredYacht): number {
  let hash = 7;
  for (const letter of id) hash = (hash * 31 + letter.charCodeAt(0)) % 9973;
  return (hash * 7) % SCENE.harbour.yacht.paints.length;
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
 * type (length and beam), each yacht in one of the sets of colours, and their bow lines. The ones
 * near our boat are `closeYacht.ts`'s, and those beside her cast shadows (`userData.beside`).
 */
export function createMooredYachts(): {
  /** `from`: our boat, when the yachts near her are to be drawn in full detail. */
  yachts(
    list: readonly MooredYacht[],
    from?: { eastM: number; northM: number } | null,
  ): THREE.InstancedMesh[];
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
  paintAndLight(yachtMaterial);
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
  const shapes = new Map<string, THREE.BufferGeometry>();
  /** A geometry of its own (each mesh has its own `paint`) round the shared shape. */
  const shapeOf = (lengthM: number, beamM: number, close: boolean): THREE.BufferGeometry => {
    const key = `${lengthM}/${beamM}/${close}`;
    const shape =
      shapes.get(key) ??
      (close
        ? closeYachtGeometry(lengthM, beamM)
        : mooredYachtGeometry(lengthM, beamM, ROLE_PAINT));
    shapes.set(key, shape);
    const own = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(shape.attributes)) {
      own.setAttribute(name, attribute);
    }
    return own;
  };
  return {
    yachts(list, from = null) {
      const c = h.closeYacht;
      const near = new Map<MooredYacht, number>();
      if (from) {
        const away = list.map((yacht) => {
          const { berth, lengthM } = yacht;
          const heading = (berth.headingDeg * Math.PI) / 180;
          const east = berth.centreEastM + (lengthM / 2) * Math.sin(heading) - from.eastM;
          const north = berth.sternNorthM + (lengthM / 2) * Math.cos(heading) - from.northM;
          return [yacht, Math.hypot(east, north)] as const;
        });
        away.sort((a, b) => a[1] - b[1]);
        for (const [yacht, m] of away.slice(0, c.most)) if (m <= c.withinM) near.set(yacht, m);
      }
      const groups = new Map<string, MooredYacht[]>();
      for (const yacht of list) {
        const m = near.get(yacht);
        const look = m === undefined ? 'plain' : m <= c.shadowWithinM ? 'beside' : 'close';
        const key = `${yacht.lengthM}/${yacht.beamM}/${look}`;
        groups.set(key, [...(groups.get(key) ?? []), yacht]);
      }
      return [...groups].map(([key, group]) => {
        const { lengthM, beamM } = group[0] as MooredYacht;
        const mesh = new THREE.InstancedMesh(
          shapeOf(lengthM, beamM, !key.endsWith('plain')),
          yachtMaterial,
          group.length,
        );
        mesh.geometry.setAttribute(
          'paint',
          new THREE.InstancedBufferAttribute(Float32Array.from(group.map(paintOf)), 1),
        );
        group.forEach(({ berth }, i) =>
          mesh.setMatrixAt(
            i,
            headingMatrix(matrix, berth.centreEastM, berth.sternNorthM, berth.headingDeg),
          ),
        );
        mesh.userData.beside = key.endsWith('beside');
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
