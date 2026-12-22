import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AppState } from '../app/store';
import { area, type AreaData } from '../model/area';
import { DEG } from '../model/angles';
import type { MooredYacht } from '../model/marina';
import { realHarbour, type PierPart, type RealHarbour } from '../model/realHarbour';
import { requirePartId } from '../model/registry';
import { buildPromenade } from './promenade';
import { harbourTexture, metreUvs } from './harbourTextures';
import { cylinderBetween, painted } from './mooredYacht';
import { createMooredYachts, headingMatrix } from './mooredYachts';
import { buildRealShore } from './realShore';
import { SCENE } from './sceneConfig';

/**
 * The real marina's piers in 3D, the yachts moored at them and the mark at our berth
 * (`src/model/realHarbour.ts`). Built at map positions in a group that is moved to the boat every
 * frame, as the made-up marina is. Yachts far from the boat are drawn as plain shapes.
 */
export interface RealPiers {
  object: THREE.Group;
  update(state: AppState): void;
}

/** A far yacht: a hull, a cabin and a mast; one unit long and wide, stretched by the instance. */
function plainYacht(): THREE.BufferGeometry {
  const h = SCENE.harbour;
  const { yacht: y, hullAboveM } = h;
  const outline: [number, number][] = [
    [0, -0.45],
    [0.45, -0.5],
    [0.8, -0.3],
    [1, 0],
    [0.8, 0.3],
    [0.45, 0.5],
    [0, 0.45],
  ];
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, z)));
  const hull = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  // The shape's plane is laid flat: its depth points up, its y to starboard.
  hull.rotateX(Math.PI / 2);
  hull.scale(1, hullAboveM, 1);
  hull.translate(0, hullAboveM, 0);
  const cabin = new THREE.BoxGeometry(y.cabinTo - y.cabinFrom, y.cabinM, y.cabinWidth * 0.8);
  cabin.translate((y.cabinFrom + y.cabinTo) / 2, hullAboveM + y.cabinM / 2, 0);
  const mast = cylinderBetween(
    new THREE.Vector3(y.mastAt, hullAboveM, 0),
    new THREE.Vector3(y.mastAt, hullAboveM + SCENE.realPiers.plainMastM, 0),
    1,
    3,
  );
  // The instance squeezes x by the length and z by the beam: a mast stays round and thin.
  mast.translate(-y.mastAt, 0, 0);
  mast.scale(h.mastRadiusM / 14, 1, h.mastRadiusM / 4.3);
  mast.translate(y.mastAt, 0, 0);
  return mergeGeometries([
    painted(hull, h.hullColour),
    painted(cabin, y.cabinColour),
    painted(mast, y.rigColour),
  ]);
}

/** One pier piece as a box at its map place, its texture in metres. */
function pierBox(part: PierPart, belowM: number, landM: number): THREE.BufferGeometry {
  const box = metreUvs(
    new THREE.BoxGeometry(part.lengthM + landM, part.heightM + belowM, part.widthM),
  );
  // `landM` more at the shore end, so the pier starts on the land.
  box.translate(-landM / 2, (part.heightM - belowM) / 2, 0);
  return box.applyMatrix4(
    headingMatrix(new THREE.Matrix4(), part.eastM, part.northM, part.headingDeg),
  );
}

export function buildRealPiers(areaData: AreaData = area): RealPiers {
  const h = SCENE.harbour;
  const c = SCENE.realPiers;
  const object = new THREE.Group();
  object.name = 'realPiers';
  const ids = {
    quay: requirePartId('env_quay'),
    breakwater: requirePartId('env_breakwater'),
    ring: requirePartId('env_quay_ring'),
    yacht: requirePartId('env_moored_yacht'),
    lazyLine: requirePartId('rope_lazy_line'),
  };
  const wood = new THREE.MeshStandardMaterial({
    color: c.deckColour,
    map: harbourTexture('planks'),
    roughness: 0.8,
  });
  const stone = new THREE.MeshStandardMaterial({
    color: h.quayColour,
    map: harbourTexture('stone'),
    roughness: 0.9,
  });
  const ringMaterial = new THREE.MeshStandardMaterial({
    color: h.ringColour,
    roughness: 0.5,
    metalness: 0.4,
  });
  const mark = new THREE.MeshStandardMaterial({
    color: h.berthColour,
    emissive: h.berthColour,
    emissiveIntensity: 0.35,
    roughness: 0.6,
  });
  const paintedMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  const moored = createMooredYachts();
  const plain = plainYacht();

  const add = (mesh: THREE.Mesh, partId: string, parent: THREE.Object3D) => {
    mesh.userData = { partId };
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // The piers do not depend on the traffic: built once.
  const piers = new THREE.Group();
  const yachts = new THREE.Group();
  const arrow = new THREE.Group();
  const shore = new THREE.Group();
  object.add(piers, yachts, arrow, shore);

  const buildPiers = (harbour: RealHarbour) => {
    const kinds: [THREE.Material, string, (p: PierPart) => boolean][] = [
      [wood, ids.quay, (p) => p.kind === 'pontoon'],
      [stone, ids.quay, (p) => p.kind === 'jetty'],
      [stone, ids.breakwater, (p) => p.kind === 'breakwater'],
    ];
    for (const [material, partId, belongs] of kinds) {
      const parts = harbour.parts.filter(belongs);
      if (parts.length === 0) continue;
      const boxes = parts.map((p) =>
        pierBox(p, c.belowM, p.kind === 'breakwater' ? 0 : c.rootOnLandM),
      );
      add(new THREE.Mesh(mergeGeometries(boxes), material), partId, piers);
    }
    // Power posts and bollards along the pontoons, both sides in turn.
    const posts: THREE.Matrix4[] = [];
    for (const p of harbour.parts) {
      if (p.kind !== 'pontoon') continue;
      const [ue, un] = [Math.sin(p.headingDeg * DEG), Math.cos(p.headingDeg * DEG)];
      let side = 1;
      for (let s = c.post.firstM; s < p.lengthM - 1; s += c.post.everyM) {
        const along = s - p.lengthM / 2;
        const out = side * (p.widthM / 2 - c.post.insetM);
        posts.push(
          headingMatrix(
            new THREE.Matrix4(),
            p.eastM + ue * along + un * out,
            p.northM + un * along - ue * out,
            p.headingDeg,
          ).multiply(new THREE.Matrix4().makeTranslation(0, p.heightM, 0)),
        );
        side = -side;
      }
    }
    const foot = new THREE.BoxGeometry(0.24, c.post.heightM, 0.24);
    foot.translate(0, c.post.heightM / 2, 0);
    const cap = new THREE.BoxGeometry(0.28, 0.12, 0.28);
    cap.translate(0, c.post.heightM + 0.06, 0);
    const post = mergeGeometries([
      painted(foot, h.furniture.pedestal.colour),
      painted(cap, h.furniture.pedestal.cap),
    ]);
    const mesh = new THREE.InstancedMesh(post, paintedMaterial, posts.length);
    posts.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    add(mesh, ids.quay, piers);
    mesh.userData.noMirror = true;

    // Our berth: its two rings, a yellow stripe between them and the arrow over the pier.
    const { ourRings, ourBerth } = harbour;
    const ringShape = new THREE.TorusGeometry(h.ringRadiusM, h.ringTubeM, 8, 16);
    ringShape.rotateX(Math.PI / 2);
    const y = harbour.ringHeightM ?? 0;
    for (const [east, north] of [ourRings.west, ourRings.east]) {
      const ring = add(new THREE.Mesh(ringShape, ringMaterial), ids.ring, piers);
      ring.position.set(north, y + h.ringTubeM, east);
      ring.userData.noMirror = true;
    }
    const stripe = add(
      new THREE.Mesh(new THREE.BoxGeometry(h.berthStripeM * 2, 0.02, ourBerth.widthM), mark),
      ids.quay,
      piers,
    );
    const inward = -h.berthStripeM;
    headingMatrix(
      stripe.matrix,
      ourBerth.eastM + Math.sin(ourBerth.headingDeg * DEG) * inward,
      ourBerth.northM + Math.cos(ourBerth.headingDeg * DEG) * inward,
      ourBerth.headingDeg,
    ).setPosition(
      ourBerth.northM + Math.cos(ourBerth.headingDeg * DEG) * inward,
      y + 0.01,
      ourBerth.eastM + Math.sin(ourBerth.headingDeg * DEG) * inward,
    );
    stripe.matrixAutoUpdate = false;
    const head = add(
      new THREE.Mesh(new THREE.ConeGeometry(h.arrowHeadRadiusM, h.arrowHeadM, 16), mark),
      ids.quay,
      arrow,
    );
    head.rotation.x = Math.PI;
    head.position.y = h.arrowTipAboveM + h.arrowHeadM / 2;
    const shaft = add(
      new THREE.Mesh(
        new THREE.CylinderGeometry(h.arrowShaftRadiusM, h.arrowShaftRadiusM, h.arrowShaftM, 12),
        mark,
      ),
      ids.quay,
      arrow,
    );
    shaft.position.y = h.arrowTipAboveM + h.arrowHeadM + h.arrowShaftM / 2;
    const [oe, on] = [Math.sin(ourBerth.headingDeg * DEG), Math.cos(ourBerth.headingDeg * DEG)];
    arrow.position.set(
      ourBerth.northM - on * c.arrowInsetM,
      0,
      ourBerth.eastM - oe * c.arrowInsetM,
    );
  };

  const clearYachts = () => {
    for (const child of [...yachts.children]) {
      yachts.remove(child);
      if (child instanceof THREE.InstancedMesh) {
        if (child.geometry !== plain) child.geometry.dispose();
        child.dispose();
      }
    }
  };

  /** The yachts round the boat in full, the rest plain; again when she has moved on or the traffic changed. */
  const placeYachts = (
    harbour: RealHarbour,
    eastM: number,
    northM: number,
    fullWithinM: number,
    high: boolean,
  ) => {
    clearYachts();
    const full: MooredYacht[] = [];
    const far: MooredYacht[] = [];
    for (const yacht of harbour.yachts) {
      const d = Math.hypot(yacht.berth.centreEastM - eastM, yacht.berth.sternNorthM - northM);
      if (d <= fullWithinM) full.push(yacht);
      else if (d <= h.maxDrawM) far.push(yacht);
    }
    for (const mesh of moored.yachts(full, high ? { eastM, northM } : null)) {
      const beside = mesh.userData.beside === true;
      add(mesh, ids.yacht, yachts);
      mesh.castShadow = beside;
    }
    const lines = moored.bowLines(full);
    if (lines) {
      add(lines, ids.lazyLine, yachts);
      lines.castShadow = false;
      lines.userData.noMirror = true;
    }
    if (far.length === 0) return;
    const mesh = new THREE.InstancedMesh(plain, paintedMaterial, far.length);
    const matrix = new THREE.Matrix4();
    const size = new THREE.Matrix4();
    far.forEach(({ berth, lengthM, beamM }, i) => {
      headingMatrix(matrix, berth.centreEastM, berth.sternNorthM, berth.headingDeg);
      mesh.setMatrixAt(i, matrix.multiply(size.makeScale(lengthM, 1, beamM)));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    add(mesh, ids.yacht, yachts);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.noMirror = true;
  };

  let builtFor: RealHarbour | null = null;
  let at = { eastM: NaN, northM: NaN };
  let within = 0;
  let piersBuilt = false;
  let promenade: THREE.Group | null = null;
  const show = (on: boolean) => object.traverse((node) => (node.visible = on));
  let shown = true;
  return {
    object,
    update(state) {
      const harbour = realHarbour(state.harbour.traffic, areaData);
      if (!harbour) return;
      if (!piersBuilt) {
        piersBuilt = true;
        buildPiers(harbour);
        const data = areaData.real?.harbour;
        if (data) {
          shore.add(...buildRealShore(data));
          promenade = buildPromenade(data, areaData.real?.land?.buildings ?? []);
          shore.add(promenade);
        }
      }
      const { eastM, northM } = state.boat;
      object.position.set(-northM, 0, -eastM);
      const near = Math.hypot(eastM - harbour.ourBerth.eastM, northM - harbour.ourBerth.northM);
      const on = near <= c.maxDrawM;
      const high = state.settings.detail === 'high';
      const againM = high ? h.closeYacht.againM : c.sortAgainM;
      const moved = !(Math.hypot(eastM - at.eastM, northM - at.northM) < againM);
      const fullWithinM = high ? c.fullWithinM : c.fullWithinLowM;
      if (on && (harbour !== builtFor || moved || fullWithinM !== within)) {
        within = fullWithinM;
        builtFor = harbour;
        at = { eastM, northM };
        placeYachts(harbour, eastM, northM, fullWithinM, high);
      }
      if (on !== shown) {
        shown = on;
        show(on);
      }
      if (promenade) promenade.visible = on && high;
      // The arrow shows the way back: not while she lies there.
      const arrowOn =
        on &&
        state.harbour.place === 'aci' &&
        state.harbour.berthArrow &&
        state.lines.lines.length === 0;
      for (const part of arrow.children) part.visible = arrowOn;
    },
  };
}
