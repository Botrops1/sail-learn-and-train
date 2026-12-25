import * as THREE from 'three';
import type { GhostNow } from '../app/ghost';
import { DEG } from '../model/angles';
import type { BoatState } from '../model/motion';
import { buildBoat, type BoatModel } from './boat';
import { SCENE } from './sceneConfig';

export interface GhostBoat {
  /** Added to the world group: its position follows the boat, so it sits at its place on the map. */
  object: THREE.Group;
  update(ghost: GhostNow | null, boat: BoatState): void;
  /** A point above its deck for its label, in the world, or null while it does not show. */
  tip(): THREE.Vector3 | null;
}

/** The big shapes only: a see-through boat with all its fittings would be a cloud of lines. */
const SHAPES: ReadonlySet<string> = new Set(SCENE.ghost.parts);

/** Pale and see-through, and nothing of it under the water, which would shine up through the sea. */
function ghostMaterial(): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({
    color: SCENE.ghost.color,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vGhostY;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvGhostY = (modelMatrix * vec4(transformed, 1.0)).y;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGhostY;')
      .replace(
        '#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\nif (vGhostY < 0.03) discard;',
      );
  };
  return material;
}

/**
 * The last try as a see-through boat beside her (M146, PHASE_PRACTISE_SPEC 9): a second boat of a few
 * big shapes, built when it is first needed. Its sails follow what was recorded, twice a second.
 */
export function createGhostBoat(): GhostBoat {
  const object = new THREE.Group();
  object.name = 'ghost-boat';
  object.visible = false;
  const rolled = new THREE.Group();
  object.add(rolled);
  const material = ghostMaterial();
  let model: BoatModel | null = null;
  let drawn: GhostNow['state'] | null = null;

  const build = (): BoatModel => {
    const built = buildBoat(undefined, undefined, 'low');
    built.root.traverse((node) => {
      node.castShadow = false;
      node.receiveShadow = false;
      node.raycast = () => {};
      if (!(node instanceof THREE.Mesh)) {
        if (node instanceof THREE.Line || node instanceof THREE.Points) node.layers.disableAll();
        return;
      }
      const { partId = '' } = node.userData as { partId?: string };
      // Not drawn on any layer: `visible` belongs to the boat's own update.
      if (!SHAPES.has(partId) || node instanceof THREE.SkinnedMesh) node.layers.disableAll();
      node.material = material;
      node.renderOrder = SCENE.ghost.renderOrder;
      // It is no part of this boat: nothing points at it.
      node.userData = {};
    });
    rolled.add(built.root);
    return built;
  };

  const top = new THREE.Vector3();
  return {
    object,
    update(ghost, boat) {
      object.visible = ghost !== null && ghost.shown > 0.01;
      if (!ghost || !object.visible) return;
      model ??= build();
      if (drawn !== ghost.state) {
        drawn = ghost.state;
        model.update(drawn.rig, drawn.controls);
      }
      material.opacity = SCENE.ghost.opacity * ghost.shown;
      object.position.set(ghost.northM - boat.northM, 0, ghost.eastM - boat.eastM);
      object.rotation.y = -ghost.headingDeg * DEG;
      rolled.rotation.x = ghost.heelDeg * DEG;
    },
    tip() {
      if (!object.visible) return null;
      return object.localToWorld(top.set(0, SCENE.ghost.labelUpM, 0));
    },
  };
}
