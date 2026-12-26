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
  const done = new WeakSet<THREE.Object3D>();
  let model: BoatModel | null = null;
  let drawn: GhostNow['state'] | null = null;

  /** Pale, and only the big shapes; again after every redraw, for what is drawn for the first time. */
  const pale = (root: THREE.Object3D) => {
    root.traverse((node) => {
      if (done.has(node)) return;
      done.add(node);
      node.castShadow = false;
      node.receiveShadow = false;
      node.raycast = () => {};
      const { partId = '' } = node.userData as { partId?: string };
      // It is no part of this boat: nothing points at it.
      node.userData = {};
      const drawnAt = node instanceof THREE.Mesh && !(node instanceof THREE.SkinnedMesh);
      if (drawnAt && SHAPES.has(partId)) {
        node.material = material;
        node.renderOrder = SCENE.ghost.renderOrder;
      } else if ('material' in node) {
        // On no layer: `visible` belongs to the boat's own update.
        node.layers.disableAll();
      }
    });
  };

  const top = new THREE.Vector3();
  return {
    object,
    update(ghost, boat) {
      object.visible = ghost !== null && ghost.shown > 0.01;
      if (!ghost || !object.visible) return;
      if (!model) {
        model = buildBoat(undefined, undefined, 'low');
        rolled.add(model.root);
      }
      if (drawn !== ghost.state) {
        drawn = ghost.state;
        const { rig, controls, gennaker } = drawn;
        model.update(rig, controls, undefined, undefined, undefined, undefined, gennaker);
        pale(model.root);
      }
      material.opacity = SCENE.ghost.opacity * ghost.shown;
      object.position.set(ghost.northM - boat.northM, 0, ghost.eastM - boat.eastM);
      object.rotation.y = -ghost.headingDeg * DEG;
      rolled.position.y = ghost.heaveM;
      rolled.rotation.set(ghost.heelDeg * DEG, 0, ghost.pitchDeg * DEG);
    },
    tip() {
      if (!object.visible) return null;
      return object.localToWorld(top.set(0, SCENE.ghost.labelUpM, 0));
    },
  };
}
