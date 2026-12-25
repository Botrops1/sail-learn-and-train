import * as THREE from 'three';
import type { AppState } from '../app/store';
import { chainPoints, rollerPoint } from '../model/anchor';
import { DEG } from '../model/angles';
import { boat } from '../model/boat';
import { SEABED_ENV } from '../model/harbourForces';
import { pointToMap } from '../model/lowSpeed';
import { vec3, type Vec3 } from '../model/vec3';
import { buildAnchor } from './boat/bowGear';
import { createMaterials } from './boat/materials';
import { type PartUserData } from './boat/parts';
import type { RopeView } from './boat/ropes';
import { createTube, pickSegments, writeTube } from './mooringLines';
import { SCENE } from './sceneConfig';
import type { Detail } from '../model/settings';

export interface AnchorChain {
  /** Added to the world group, like the marina: its position follows the boat so meshes sit at map positions. */
  object: THREE.Group;
  update(state: AppState, view?: RopeView): void;
  /**
   * For the close-up under water (M144): a piece of bottom of its own under the anchor. The one the
   * large view draws is coloured as seen through the water, and too coarse from this near.
   */
  showGround(on: boolean): void;
}

/** Sand with ripples and pebbles, grey, tinted by the kind of bottom; it repeats without a seam. */
function groundTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const image = ctx.createImageData(size, size);
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const turn = (2 * Math.PI) / size;
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const bend = 1.2 * Math.sin(y * turn * 2) + 0.7 * Math.sin((x + y) * turn);
        const ripple = Math.sin(x * turn * 9 + bend * 2);
        const pebble = random() > 0.985 ? -45 : 0;
        const value = 212 + 16 * ripple + 22 * (random() - 0.5) + pebble;
        image.data.set([value, value, value, 255], (y * size + x) * 4);
      }
    }
    ctx.putImageData(image, 0, 0);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/**
 * The chain from the bow roller to the anchor, and the anchor itself at its end (M46,
 * PHASE7_SPEC 12.6): the chain is one tube through the model's points (the catenary), the anchor
 * is Phase 6's, built a second time with its shackle at the chain's last point and its crown
 * pointing away from the boat, lying level. In the world group x is north, y up, z east.
 */
export function buildAnchorChain(detail: Detail = 'high'): AnchorChain {
  const a = SCENE.anchor;
  const object = new THREE.Group();
  object.name = 'anchorChain';
  const tube = createTube('fit_anchor_chain', a.points, 1, a.chainColour);
  tube.mesh.visible = false;
  object.add(tube.mesh);

  // The shackle is the origin of `anchor`, so placing it at the chain's end ties them together.
  const shackle = vec3(boat.deckFittings.anchor.shackle);
  const body = buildAnchor(createMaterials(detail), detail);
  body.position.set(-shackle[0], -shackle[1], -shackle[2]);
  const anchor = new THREE.Group();
  anchor.name = 'anchorAtChainEnd';
  anchor.add(body);
  anchor.visible = false;
  object.add(anchor);

  let last: AppState | null = null;
  /** The chain and the anchor as the large view has them. */
  let drawn: {
    points: Vec3[];
    offset: Vec3;
    view: RopeView | undefined;
    anchorY: number;
    turned: THREE.Quaternion;
  } | null = null;
  const g = SCENE.closeUp.ground;
  let ground: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | null = null;
  const placeGround = (state: AppState) => {
    if (!ground) return;
    const { eastM, northM } = state.anchor;
    const { boat: at } = state;
    const lies = state.anchor.phase !== 'hanging';
    const { x: rollerX, z: rollerZ } = rollerPoint();
    const [bowE, bowN] = pointToMap(at, rollerX, rollerZ);
    const [e, n] = lies ? [eastM, northM] : [bowE, bowN];
    const depth = SEABED_ENV.depthAt(e, n);
    // Tilted as the bottom is there, from the depths a few metres off to the north and east.
    const d = g.slopeOverM;
    const slope = (east: number, north: number) =>
      (depth - SEABED_ENV.depthAt(e + east, n + north)) / d;
    const [northSlope, eastSlope] = [slope(0, d), slope(d, 0)];
    ground.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(-northSlope, 1, -eastSlope).normalize(),
    );
    ground.position.set(n, -depth - g.underM, e);
    ground.material.color.set(g.colours[SEABED_ENV.seabedAt(e, n)]);
    // The pattern stays with the map, so a dragging anchor is seen to slide over it.
    ground.material.map?.offset.set((n / g.tileM) % 1, (-e / g.tileM) % 1);
  };

  return {
    object,
    showGround(on) {
      if (on && !ground) {
        const map = groundTexture();
        map.repeat.set(g.sizeM / g.tileM, g.sizeM / g.tileM);
        ground = new THREE.Mesh(
          new THREE.PlaneGeometry(g.sizeM, g.sizeM),
          new THREE.MeshStandardMaterial({ map, roughness: 1 }),
        );
        object.add(ground);
        ground.raycast = () => {};
      }
      if (!ground || !last || !drawn) return;
      ground.visible = on;
      if (!on) {
        writeTube(tube, drawn.points, drawn.offset, drawn.view, a.chainRadiusM);
        anchor.position.y = drawn.anchorY;
        anchor.quaternion.copy(drawn.turned);
        return;
      }
      placeGround(last);
      const up = new THREE.Vector3(0, 0, 1).applyQuaternion(ground.quaternion);
      const at = ground.position;
      // Lying chain lies on this ground, on a slope too.
      const lying = drawn.points.map(([x, y, z]): Vec3 => {
        const level = at.y - (up.x * (x - at.x) + up.z * (z - at.z)) / up.y;
        return [x, Math.max(y, level + a.chainRadiusM), z];
      });
      writeTube(tube, lying, drawn.offset, undefined, a.chainRadiusM);
      // Dug in, its point is under the sand.
      if (last.anchor.phase === 'set') anchor.rotateZ(-g.dugInDeg * DEG);
      object.updateMatrixWorld(true);
    },
    update(state, view) {
      last = state;
      const { anchor: down } = state;
      const shown = down.phase !== 'stowed';
      tube.mesh.visible = shown;
      anchor.visible = shown;
      if (!shown) return;
      const { boat: boatState } = state;
      object.position.set(-boatState.northM, 0, -boatState.eastM);
      const map = chainPoints(down, boatState, SEABED_ENV, a.points);
      const points = map.map(([east, north, height]): Vec3 => [north, height, east]);
      const offset: Vec3 = [object.position.x, 0, object.position.z];
      // The chain is `chainRadiusM` thick, or what it needs to stay visible from far away.
      writeTube(tube, points, offset, view, a.chainRadiusM);
      (tube.mesh.userData as PartUserData).pickSegments = pickSegments(points);

      const end = points[points.length - 1] as Vec3;
      const before = points[points.length - 2] as Vec3;
      let north = end[0] - before[0];
      let east = end[2] - before[2];
      // Hanging straight down: the crown points the way the boat heads.
      if (Math.hypot(north, east) < 1e-3) {
        const heading = (boatState.headingDeg * Math.PI) / 180;
        north = Math.cos(heading);
        east = Math.sin(heading);
      }
      anchor.position.set(end[0], end[1], end[2]);
      // Turning about the vertical: the anchor's forward (+x) points along the chain's last segment.
      anchor.rotation.set(0, Math.atan2(-east, north), 0);
      drawn = { points, offset, view, anchorY: end[1], turned: anchor.quaternion.clone() };
    },
  };
}
