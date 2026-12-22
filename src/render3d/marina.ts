import * as THREE from 'three';
import type { AppState } from '../app/store';
import { area, type AreaData, marinaOf } from '../model/area';
import {
  distanceToRect,
  marinaBounds,
  marinaGeometry,
  type MarinaGeometry,
  type Rect,
} from '../model/marina';
import { requirePartId } from '../model/registry';
import { harbourTexture, metreUvs } from './harbourTextures';
import { createMooredYachts } from './mooredYachts';
import { SCENE } from './sceneConfig';

export interface Marina {
  /** Added to the world group: its position is set each frame so the meshes can sit at map positions. */
  object: THREE.Group;
  /** Moves the group to the boat, rebuilds the yachts when the layout or traffic changed, hides the marina when far. */
  update(state: AppState): void;
}

/**
 * The marina in 3D (M42, PHASE7_SPEC 8.6). The world group's local x is north and z is east, so a
 * map point (east, north) is at (x = north, z = east); the marina group is shifted to
 * (−boat north, 0, −boat east) every frame and every mesh is built at its absolute map position.
 * It is always in the world, whatever the place; it is solid only in the marina (M43). Each mesh
 * is hidden by itself when the marina is far: the raycaster ignores a parent's visibility.
 */
export function buildMarina(areaData: AreaData = area): Marina {
  const h = SCENE.harbour;
  const object = new THREE.Group();
  object.name = 'marina';
  const quayId = requirePartId('env_quay');
  const ringId = requirePartId('env_quay_ring');
  const yachtId = requirePartId('env_moored_yacht');
  const lazyLineId = requirePartId('rope_lazy_line');
  const quayMaterial = new THREE.MeshStandardMaterial({
    color: h.quayColour,
    map: harbourTexture('stone'),
    roughness: 0.9,
  });
  const pontoonMaterial = new THREE.MeshStandardMaterial({
    color: h.pontoonColour,
    map: harbourTexture('planks'),
    roughness: 0.8,
  });
  const ringMaterial = new THREE.MeshStandardMaterial({
    color: h.ringColour,
    roughness: 0.5,
    metalness: 0.4,
  });
  const arrowMaterial = new THREE.MeshStandardMaterial({
    color: h.berthColour,
    emissive: h.berthColour,
    emissiveIntensity: 0.35,
    roughness: 0.6,
  });
  const berthMaterial = new THREE.MeshStandardMaterial({ color: h.berthColour, roughness: 0.7 });
  const moored = createMooredYachts();

  const m = marinaOf(areaData);
  let bounds: Rect = marinaBounds(marinaGeometry('medium', 'half', areaData));

  /** A box over a map rectangle from `belowM` under the water to `aboveM` above it. */
  const box = (rect: Rect, belowM: number, aboveM: number, material: THREE.Material) => {
    const mesh = new THREE.Mesh(
      metreUvs(
        new THREE.BoxGeometry(rect.north - rect.south, belowM + aboveM, rect.east - rect.west),
      ),
      material,
    );
    mesh.position.set(
      (rect.north + rect.south) / 2,
      (aboveM - belowM) / 2,
      (rect.east + rect.west) / 2,
    );
    return mesh;
  };

  const add = (mesh: THREE.Object3D, partId: string, parent: THREE.Object3D = object) => {
    mesh.userData = { partId };
    if (mesh instanceof THREE.Mesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    parent.add(mesh);
    return mesh;
  };

  // The pontoon and the wall depend on the layout (the fairway's width) and the yachts on the
  // traffic, so everything is in `layoutGroup` and rebuilt when either changes.
  const layoutGroup = new THREE.Group();
  layoutGroup.name = 'marinaLayout';
  object.add(layoutGroup);
  let builtFor = '';
  let meshes: THREE.Object3D[] = [];
  let shown = true;
  let arrowMeshes: THREE.Object3D[] = [];
  let arrowOn = true;

  const yachtGroup = new THREE.Group();
  let from: { eastM: number; northM: number } | null = null;
  const placeYachts = (geometry: MarinaGeometry) => {
    for (const child of [...yachtGroup.children]) {
      yachtGroup.remove(child);
      if (child instanceof THREE.InstancedMesh) {
        child.geometry.dispose();
        child.dispose();
      }
    }
    for (const mesh of moored.yachts(geometry.yachts, from)) {
      const beside = mesh.userData.beside === true;
      add(mesh, yachtId, yachtGroup);
      // Only the shadows of the ones beside us fall where anyone sees them.
      mesh.castShadow = beside;
      mesh.visible = shown;
    }
  };

  const rebuild = (geometry: MarinaGeometry, key: string) => {
    builtFor = key;
    for (const child of [...layoutGroup.children]) {
      layoutGroup.remove(child);
      child.traverse((node) => {
        if (node instanceof THREE.Mesh || node instanceof THREE.LineSegments) {
          node.geometry.dispose();
        }
      });
    }
    bounds = marinaBounds(geometry);
    add(box(geometry.quay, h.quayBelowM, m.quayHeightM, quayMaterial), quayId, layoutGroup);
    add(box(geometry.wall, h.quayBelowM, m.quayHeightM, quayMaterial), quayId, layoutGroup);
    add(
      box(geometry.pontoon, h.pontoonBelowM, m.pontoonHeightM, pontoonMaterial),
      quayId,
      layoutGroup,
    );

    // Rings: tori lying flat on the quay's edge, one instanced mesh.
    {
      const ringGeometry = new THREE.TorusGeometry(h.ringRadiusM, h.ringTubeM, 8, 16);
      const rings = new THREE.InstancedMesh(ringGeometry, ringMaterial, geometry.rings.length);
      const matrix = new THREE.Matrix4();
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
      geometry.rings.forEach(([east, north], i) => {
        matrix.compose(
          new THREE.Vector3(north, m.quayHeightM + h.ringTubeM, east),
          turn,
          new THREE.Vector3(1, 1, 1),
        );
        rings.setMatrixAt(i, matrix);
      });
      rings.instanceMatrix.needsUpdate = true;
      add(rings, ringId, layoutGroup);
      // A few centimetres high: their shadow and mirror image are never seen.
      rings.castShadow = false;
      rings.userData.noMirror = true;
    }

    // The arrow over our berth: a cone pointing down on a shaft, floating over the quay.
    arrowMeshes = [];
    {
      const ours0 = geometry.ourBerth;
      const east = ours0.centreEastM;
      const north = m.quayFaceNorthM + h.arrowInsetM;
      const head = new THREE.Mesh(
        new THREE.ConeGeometry(h.arrowHeadRadiusM, h.arrowHeadM, 16),
        arrowMaterial,
      );
      head.rotation.x = Math.PI; // the tip points down
      head.position.set(north, h.arrowTipAboveM + h.arrowHeadM / 2, east);
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(h.arrowShaftRadiusM, h.arrowShaftRadiusM, h.arrowShaftM, 12),
        arrowMaterial,
      );
      shaft.position.set(north, h.arrowTipAboveM + h.arrowHeadM + h.arrowShaftM / 2, east);
      for (const part of [head, shaft]) {
        add(part, quayId, layoutGroup);
        arrowMeshes.push(part);
      }
    }

    // Our berth: a stripe along the quay edge between our two rings.
    const ours = geometry.ourBerth;
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(h.berthStripeM, 0.02, ours.widthM),
      berthMaterial,
    );
    stripe.position.set(
      m.quayFaceNorthM + h.berthStripeM / 2,
      m.quayHeightM + 0.01,
      ours.centreEastM,
    );
    add(stripe, quayId, layoutGroup);

    layoutGroup.add(yachtGroup);
    placeYachts(geometry);
    const lines = moored.bowLines(geometry.yachts);
    if (lines) add(lines, lazyLineId, layoutGroup);
    meshes = [];
    layoutGroup.traverse((node) => {
      if (node !== layoutGroup && node.parent !== yachtGroup) meshes.push(node);
    });
    for (const mesh of meshes) mesh.visible = shown;
    showArrow();
  };

  /** The arrow shows in the marina only, when the marina is near and the Place section's box is ticked. */
  const showArrow = () => {
    for (const mesh of arrowMeshes) mesh.visible = shown && arrowOn;
  };

  return {
    object,
    update(state) {
      const { layout, traffic } = state.harbour;
      const key = `${layout}/${traffic}`;
      const { boat } = state;
      const isNear = distanceToRect(bounds, boat.eastM, boat.northM) <= h.closeYacht.withinM;
      const high = state.settings.detail === 'high' && isNear;
      const { againM } = h.closeYacht;
      const moved = high
        ? !from || Math.hypot(boat.eastM - from.eastM, boat.northM - from.northM) > againM
        : from !== null;
      if (moved) from = high ? { eastM: boat.eastM, northM: boat.northM } : null;
      if (key !== builtFor) rebuild(marinaGeometry(layout, traffic, areaData), key);
      else if (moved) placeYachts(marinaGeometry(layout, traffic, areaData));
      object.position.set(-boat.northM, 0, -boat.eastM);
      const near = distanceToRect(bounds, boat.eastM, boat.northM) <= h.maxDrawM;
      const arrow = state.harbour.place === 'marina' && state.harbour.berthArrow;
      if (near !== shown) {
        shown = near;
        for (const mesh of meshes) mesh.visible = near;
        for (const mesh of yachtGroup.children) mesh.visible = near;
        showArrow();
      }
      if (arrow !== arrowOn) {
        arrowOn = arrow;
        showArrow();
      }
    },
  };
}
