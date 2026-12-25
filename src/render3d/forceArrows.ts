import * as THREE from 'three';
import type { Pushes } from '../app/pushes';
import { boat } from '../model/boat';
import type { Vec3 } from '../model/vec3';
import { SCENE } from './sceneConfig';

export type PushId = 'forward' | 'sideways' | 'keel';

export interface ForceArrowsView {
  /** In the boat's frame: the arrows heel with her. */
  object: THREE.Group;
  update(pushes: Pushes | null): void;
  /** The arrows' tips in the boat's frame, for the words beside them; an arrow too small to draw has none. */
  tips(): { id: PushId; tip: Vec3 }[];
}

export interface Arrow {
  id: PushId;
  from: Vec3;
  /** Metres along x (forwards) or z (to starboard). */
  along: 'x' | 'z';
  length: number;
}

/** One scale for all three arrows and every wind: more push is always a longer arrow. */
export function metresPerNewton(): number {
  return SCENE.forceArrows.mPerKn / 1000;
}

/** Pure: the three arrows. */
export function forceArrows(pushes: Pushes): Arrow[] {
  const scale = metresPerNewton();
  const sails: Vec3 = [pushes.sailsAt.x, pushes.sailsAt.y, 0];
  const { finRoot } = boat.hull.keel;
  // On the keel, where the water's sideways push acts.
  const keel: Vec3 = [(finRoot.fwdX + finRoot.aftX) / 2, -boat.physics.hull.clrDepthM, 0];
  return [
    { id: 'forward', from: sails, along: 'x', length: pushes.forwardN * scale },
    { id: 'sideways', from: sails, along: 'z', length: pushes.sidewaysN * scale },
    { id: 'keel', from: keel, along: 'z', length: pushes.keelN * scale },
  ];
}

/** The three arrows of "Why?" (PHASE_DESKTOP_SPEC 11), drawn through everything. Not a tap target. */
export function buildForceArrows(): ForceArrowsView {
  const c = SCENE.forceArrows;
  const object = new THREE.Group();
  object.name = 'forceArrows';
  object.visible = false;
  const shaft = new THREE.CylinderGeometry(1, 1, 1, 20).translate(0, 0.5, 0);
  const head = new THREE.ConeGeometry(1, 1, 28).translate(0, 0.5, 0);
  const up = new THREE.Vector3(0, 1, 0);
  const drawn = (['keel', 'sideways', 'forward'] as const).map((id, order) => {
    const material = new THREE.MeshBasicMaterial({
      color: c.colours[id],
      transparent: true,
      opacity: c.opacity,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    });
    const group = new THREE.Group();
    const parts = [new THREE.Mesh(shaft, material), new THREE.Mesh(head, material)] as const;
    for (const mesh of parts) {
      mesh.raycast = () => undefined;
      mesh.renderOrder = 30 + order;
      group.add(mesh);
    }
    object.add(group);
    return { id, group, parts };
  });
  let shown: { id: PushId; tip: Vec3 }[] = [];

  return {
    object,
    update(pushes) {
      object.visible = pushes !== null;
      shown = [];
      if (!pushes) return;
      const arrows = forceArrows(pushes);
      for (const { id, group, parts } of drawn) {
        const arrow = arrows.find((each) => each.id === id);
        const length = Math.abs(arrow?.length ?? 0);
        group.visible = arrow !== undefined && length >= c.minM;
        if (!arrow || !group.visible) continue;
        const sign = Math.sign(arrow.length);
        const direction =
          arrow.along === 'x' ? new THREE.Vector3(sign, 0, 0) : new THREE.Vector3(0, 0, sign);
        group.position.set(...arrow.from);
        group.quaternion.setFromUnitVectors(up, direction);
        const tipM = Math.min(length * 0.45, c.headM);
        parts[0].scale.set(c.radiusM, length - tipM, c.radiusM);
        parts[1].position.y = length - tipM;
        parts[1].scale.set(c.headRadiusM, tipM, c.headRadiusM);
        const [x, y, z] = arrow.from;
        const tip: Vec3 = arrow.along === 'x' ? [x + arrow.length, y, z] : [x, y, z + arrow.length];
        shown.push({ id, tip });
      }
    },
    tips: () => shown,
  };
}
