import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AppState } from '../app/store';
import { area, type AreaData, marinaOf } from '../model/area';
import {
  distanceToRect,
  marinaBounds,
  marinaGeometry,
  type MarinaGeometry,
  type Rect,
} from '../model/marina';
import { mulberry32 } from '../model/random';
import { requirePartId } from '../model/registry';
import { addFacade, addRoofTiles, glowAtNight, townNight } from './facade';
import { buildGlowPoints, type GlowPoint, type GlowPoints } from './glowPoints';
import { harbourTexture, metreUvs } from './harbourTextures';
import { plantShapes } from './plantShapes';
import { buildStrollers, strolls } from './strollers';
import { SCENE } from './sceneConfig';

export interface HarbourDetail {
  /** Added to the world group; positioned like the marina's (shifted with the boat each frame). */
  object: THREE.Group;
  update(state: AppState): void;
}

/**
 * The marina's surroundings in 3D (M73, PHASE10_SPEC 15.5): the rock breakwater with its two
 * lights, the paved land, six low buildings, lamp posts and bollards on the quay and the floats
 * under the pontoon; at High detail also awnings, stone edging, power posts, benches, palms,
 * trees and people. Built and moved like `marina.ts`: every mesh sits at its absolute map
 * position (scene x = north, z = east) in a group shifted with the boat each frame, rebuilt when
 * the layout or the traffic changes, and hidden beyond `maxDrawM`.
 */
export function buildHarbourDetail(areaData: AreaData = area): HarbourDetail {
  const h = SCENE.harbour;
  const m = marinaOf(areaData);
  const object = new THREE.Group();
  object.name = 'harbourDetail';
  const layoutGroup = new THREE.Group();
  layoutGroup.name = 'harbourDetailLayout';
  object.add(layoutGroup);

  const breakwaterId = requirePartId('env_breakwater');
  const lightId = requirePartId('env_harbour_light');
  const buildingId = requirePartId('env_harbour_building');
  const quayId = requirePartId('env_quay');

  const standard = (colour: string, roughness = 0.9) =>
    new THREE.MeshStandardMaterial({ color: colour, roughness });
  const rockMaterial = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 1,
  });
  rockMaterial.map = harbourTexture('stone');
  const landMaterial = standard(h.land.colour);
  landMaterial.map = harbourTexture('paving');
  const wallMaterial = standard('#ffffff');
  addFacade(wallMaterial, 0.5);
  const roofMaterial = standard(h.building.roof, 0.8);
  addRoofTiles(roofMaterial);
  const awningMaterial = standard('#ffffff', 0.85);
  awningMaterial.side = THREE.DoubleSide;
  const lampMaterial = standard(h.lamp.colour, 0.6);
  const lampHeadMaterial = standard('#f4efe2', 0.4);
  glowAtNight(lampHeadMaterial, SCENE.facade.lamp);
  const furnitureMaterial = standard('#ffffff', 0.7);
  furnitureMaterial.vertexColors = true;
  const bollardMaterial = standard(h.bollard.colour, 0.5);
  const floatMaterial = standard(h.float.colour, 0.7);
  const towerMaterial = standard(h.light.white, 0.6);

  let bounds: Rect = marinaBounds(marinaGeometry('medium', 'half', areaData));
  let builtFor = '';
  let shown = true;
  let meshes: THREE.Object3D[] = [];
  /** Drawn at High detail only. */
  const highOnly = new Set<THREE.Object3D>();
  let detailHigh = true;
  /** The quay's lamps, the power posts and the entrance lights at night, and the light on the paving. */
  let glow: GlowPoints | null = null;
  const poolMaterial = new THREE.MeshBasicMaterial({
    color: SCENE.night.quayLamp.colour,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  let pools: THREE.Object3D | null = null;
  /** The night the lamps were last set for. */
  let lampsAt = -1;

  const add = (mesh: THREE.Object3D, partId: string) => {
    mesh.userData = { partId };
    if (mesh instanceof THREE.Mesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    layoutGroup.add(mesh);
    return mesh;
  };

  /** A box over a map rectangle from `belowM` under the water to `aboveM` above it (scene frame). */
  const rectBox = (rect: Rect, belowM: number, aboveM: number): THREE.BoxGeometry => {
    const box = new THREE.BoxGeometry(
      rect.north - rect.south,
      belowM + aboveM,
      rect.east - rect.west,
    );
    box.translate(
      (rect.north + rect.south) / 2,
      (aboveM - belowM) / 2,
      (rect.east + rect.west) / 2,
    );
    return box;
  };

  const placed = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    matrices: THREE.Matrix4[],
  ): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    return mesh;
  };

  const at = (x: number, y: number, z: number, scale?: THREE.Vector3): THREE.Matrix4 =>
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion(),
      scale ?? new THREE.Vector3(1, 1, 1),
    );

  /** A pitched roof: a triangle (across x, up y) extruded along z, 1 × 1 × 1 before scaling. */
  const roofGeometry = (): THREE.BufferGeometry => {
    const a = [-0.5, 0, -0.5];
    const b = [0.5, 0, -0.5];
    const c = [0, 1, -0.5];
    const d = [-0.5, 0, 0.5];
    const e = [0.5, 0, 0.5];
    const f = [0, 1, 0.5];
    const triangles = [
      [a, c, b], // north-facing gable (z = −0.5)
      [d, e, f], // z = +0.5
      [a, d, f],
      [a, f, c],
      [b, c, f],
      [b, f, e],
      [a, b, e],
      [a, e, d],
    ];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(triangles.flat(2), 3));
    geometry.computeVertexNormals();
    return geometry;
  };

  /** An awning, 1 × 1 × 1 before scaling: it slopes out from the wall (towards −x) and ends in a flap. */
  const awningGeometry = (): THREE.BufferGeometry => {
    const quads = [
      [
        [0, 0, -0.5],
        [0, 0, 0.5],
        [-1, -1, 0.5],
        [-1, -1, -0.5],
      ],
      [
        [-1, -1, -0.5],
        [-1, -1, 0.5],
        [-1, -1.5, 0.5],
        [-1, -1.5, -0.5],
      ],
    ];
    const points = quads.flatMap((q) => [0, 1, 2, 0, 2, 3].flatMap((k) => q[k] ?? []));
    const awning = new THREE.BufferGeometry();
    awning.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    awning.computeVertexNormals();
    return awning;
  };

  /** Boxes of one colour each, merged: `[x, y, z, sizeX, sizeY, sizeZ, colour]`, standing at the origin. */
  const boxesOf = (
    list: [number, number, number, number, number, number, string][],
  ): THREE.BufferGeometry => {
    const parts = list.map(([x, y, z, sx, sy, sz, hex]) => {
      const box = new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z);
      const colour = new THREE.Color(hex);
      const count = box.getAttribute('position').count;
      const colours = Array.from({ length: count }, () => colour.toArray()).flat();
      box.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
      return box;
    });
    const merged = mergeGeometries(parts);
    if (!merged) throw new Error('the quay furniture does not merge');
    return merged;
  };

  /** Decoration at High detail: a tap goes through it. */
  const addExtra = (mesh: THREE.Mesh, partId: string) => {
    add(mesh, partId);
    (mesh.userData as { noPick?: boolean }).noPick = true;
    highOnly.add(mesh);
  };

  const buildFurniture = (geometry: MarinaGeometry) => {
    const f = h.furniture;
    const face = m.quayFaceNorthM;
    const ground = m.quayHeightM;
    const moleTop = h.breakwater.topAboveM;
    // Pale edging stones along the quay and round the moles.
    const edging: Parameters<typeof boxesOf>[0] = [];
    const w = f.coping.widthM;
    const edge = (rect: Rect, y: number, sides: string) => {
      const [cx, cz] = [(rect.north + rect.south) / 2, (rect.east + rect.west) / 2];
      const [dx, dz] = [rect.north - rect.south, rect.east - rect.west];
      const high = 0.3 + f.coping.proudM;
      const at_ = y + f.coping.proudM - high / 2;
      const c = f.coping.colour;
      if (sides.includes('s')) edging.push([rect.south + w / 2 - 0.03, at_, cz, w, high, dz, c]);
      if (sides.includes('n')) edging.push([rect.north - w / 2 + 0.03, at_, cz, w, high, dz, c]);
      if (sides.includes('w')) edging.push([cx, at_, rect.west + w / 2 - 0.03, dx, high, w, c]);
      if (sides.includes('e')) edging.push([cx, at_, rect.east - w / 2 + 0.03, dx, high, w, c]);
    };
    edge(geometry.quay, ground, 's');
    edge(geometry.breakwater.south, moleTop, 'nse');
    edge(geometry.breakwater.west, moleTop, 'new');
    edge(geometry.breakwater.north, moleTop, 'swe');
    addExtra(new THREE.Mesh(boxesOf(edging), furnitureMaterial), quayId);

    const p = f.pedestal;
    const posts = geometry.rings
      .filter((_, i) => i % p.everyBerths === 1)
      .map(([east]) => at(face + p.insetM, ground, east));
    const post = boxesOf([
      [0, 0.05, 0, 0.34, 0.1, 0.34, f.bench.leg],
      [0, 0.55, 0, 0.22, 0.95, 0.24, p.colour],
      [0, 1.06, 0, 0.27, 0.12, 0.29, p.cap],
      [-0.115, 0.72, 0, 0.02, 0.22, 0.15, p.cap],
    ]);
    addExtra(placed(post, furnitureMaterial, posts), quayId);

    const s = f.bench;
    const benches: THREE.Matrix4[] = [];
    for (let east = m.breakwater.westM + s.everyM; east < m.eastEndEastM; east += s.everyM) {
      benches.push(at(face + s.insetM, ground, east));
    }
    const bench = boxesOf([
      [-0.16, 0.45, 0, 0.13, 0.05, 1.8, s.colour],
      [0.0, 0.45, 0, 0.13, 0.05, 1.8, s.colour],
      [0.16, 0.45, 0, 0.13, 0.05, 1.8, s.colour],
      [0.27, 0.66, 0, 0.05, 0.12, 1.8, s.colour],
      [0.29, 0.84, 0, 0.05, 0.12, 1.8, s.colour],
      [0.05, 0.22, 0.7, 0.42, 0.44, 0.06, s.leg],
      [0.05, 0.22, -0.7, 0.42, 0.44, 0.06, s.leg],
    ]);
    addExtra(placed(bench, furnitureMaterial, benches), quayId);

    const people = buildStrollers(strolls(face, m.westEndEastM, m.eastEndEastM), ground);
    addExtra(people, quayId);
    // A shadow would stay where each walk begins.
    people.castShadow = false;
    people.userData.noMirror = true;

    // Palms along the promenade, trees behind the houses.
    const random = mulberry32(74);
    const shapes = plantShapes(true);
    const far = plantShapes(false);
    const up = new THREE.Vector3(0, 1, 0);
    const plant = (north: number, east: number, size: number, width: number) =>
      new THREE.Matrix4().compose(
        new THREE.Vector3(north, ground - 0.1, east),
        new THREE.Quaternion().setFromAxisAngle(up, random() * 6.28),
        new THREE.Vector3(width, size, width),
      );
    const plantsId = requirePartId('env_land_plants');
    const palms: THREE.Matrix4[] = [];
    for (let east = m.breakwater.westM + 8; east < m.eastEndEastM; east += f.palms.everyM) {
      const size = f.palms.heightM * (0.88 + 0.3 * random());
      palms.push(plant(face + f.palms.insetM, east, size, size));
    }
    addExtra(placed(shapes.palm, shapes.material, palms), plantsId);
    const groves = [far.pine, far.broadTree, far.cypress].map((shape) => ({
      shape,
      list: [] as THREE.Matrix4[],
    }));
    for (let k = 0; k < f.trees.count; k += 1) {
      const east =
        geometry.land.west +
        4 +
        ((geometry.land.east - geometry.land.west - 8) * (k + random())) / f.trees.count;
      const north =
        face + f.trees.fromM + (geometry.land.north - face - f.trees.fromM - 4) * random();
      const size = f.trees.sizeM[0] + (f.trees.sizeM[1] - f.trees.sizeM[0]) * random();
      const kind = Math.floor(random() * 2.5);
      groves[kind]?.list.push(plant(north, east, size, size * (kind === 0 ? 1.2 : 1.1)));
    }
    for (const { shape, list } of groves) {
      if (list.length > 0) addExtra(placed(shape, far.material, list), plantsId);
    }
  };

  /** A round patch of light on the ground: bright in the middle, nothing at its edge. */
  const poolGeometry = (): THREE.BufferGeometry => {
    const q = SCENE.night.quayLamp;
    const rings = 6;
    const circle = new THREE.RingGeometry(0.001, q.poolM, 28, rings).rotateX(-Math.PI / 2);
    const position = circle.getAttribute('position');
    const colours = Array.from({ length: position.count }, (_, i) => {
      const share = Math.hypot(position.getX(i), position.getZ(i)) / q.poolM;
      const v = q.poolStrength * (1 - share) * (1 - share);
      return [v, v, v];
    });
    circle.setAttribute('color', new THREE.Float32BufferAttribute(colours.flat(), 3));
    return circle;
  };

  const rebuild = (geometry: MarinaGeometry, key: string) => {
    builtFor = key;
    highOnly.clear();
    for (const child of [...layoutGroup.children]) {
      layoutGroup.remove(child);
      child.traverse((node) => {
        if (node instanceof THREE.Mesh) node.geometry.dispose();
      });
    }
    const lamps: GlowPoint[] = [];
    bounds = marinaBounds(geometry);
    const b = m.breakwater;
    const top = h.breakwater.topAboveM;

    // The breakwater: the three moles as boxes, one mesh, with a little random shade per vertex.
    {
      const random = mulberry32(73);
      const base = new THREE.Color(h.breakwater.colour);
      const parts = [geometry.breakwater.south, geometry.breakwater.west, geometry.breakwater.north]
        .map((rect) => rectBox(rect, h.breakwater.belowM, top))
        .map((box) => {
          const flat = box.toNonIndexed();
          metreUvs(flat);
          const count = flat.getAttribute('position').count;
          const colours = new Float32Array(count * 3);
          for (let i = 0; i < count; i += 1) {
            base
              .clone()
              .multiplyScalar(1 + h.breakwater.shade * (2 * random() - 1))
              .toArray(colours, i * 3);
          }
          flat.setAttribute('color', new THREE.BufferAttribute(colours, 3));
          box.dispose();
          return flat;
        });
      const merged = mergeGeometries(parts);
      if (!merged) throw new Error('the breakwater boxes do not merge');
      for (const part of parts) part.dispose();
      add(new THREE.Mesh(merged, rockMaterial), breakwaterId);
    }

    // The lights, red first: a white tower and a coloured top band that glows.
    for (const [position, colour] of [
      [geometry.lights.red, h.light.red],
      [geometry.lights.green, h.light.green],
    ] as const) {
      const l = h.light;
      const r = l.towerRadiusM;
      const turned = (profile: [number, number][]) =>
        new THREE.LatheGeometry(
          profile.map(([radius, y]) => new THREE.Vector2(radius, y)),
          24,
        );
      // A plinth, a tower that narrows and a gallery; on it the coloured lantern under a cap.
      const tower = new THREE.Mesh(
        turned([
          [r * 1.5, -l.towerM / 2],
          [r * 1.5, -l.towerM / 2 + 0.35],
          [r * 1.05, -l.towerM / 2 + 0.4],
          [r * 0.72, l.towerM / 2 - 0.35],
          [r * 1.15, l.towerM / 2 - 0.12],
          [r * 1.15, l.towerM / 2],
          [0, l.towerM / 2],
        ]),
        towerMaterial,
      );
      tower.position.set(position[1], top + l.towerM / 2, position[0]);
      add(tower, lightId);
      const band = new THREE.Mesh(
        turned([
          [r * 0.7, -l.topM / 2],
          [r * 0.7, l.topM / 2 - 0.3],
          [r * 0.95, l.topM / 2 - 0.28],
          [r * 0.9, l.topM / 2 - 0.18],
          [r * 0.5, l.topM / 2 + 0.02],
          [r * 0.12, l.topM / 2 + 0.12],
          [r * 0.1, l.topM / 2 + 0.3],
          [0, l.topM / 2 + 0.32],
        ]),
        new THREE.MeshStandardMaterial({
          color: colour,
          emissive: colour,
          emissiveIntensity: l.emissive,
          roughness: 0.4,
          side: THREE.DoubleSide,
        }),
      );
      band.position.set(position[1], top + l.towerM + l.topM / 2, position[0]);
      add(band, lightId);
      lamps.push({
        at: [position[1], top + l.towerM + l.topM / 2, position[0]],
        colour,
        sizeM: SCENE.night.harbourLight.glowM,
      });
    }

    // The paved land behind the quay.
    add(
      new THREE.Mesh(metreUvs(rectBox(geometry.land, h.quayBelowM, m.quayHeightM)), landMaterial),
      quayId,
    );

    // The buildings: walls, pitched roofs and (at High detail) awnings on the side to the water; the windows are painted on.
    {
      const ground = m.quayHeightM;
      const walls: THREE.Matrix4[] = [];
      const roofs: THREE.Matrix4[] = [];
      const awnings: THREE.Matrix4[] = [];
      const bw = h.building;
      for (const building of geometry.buildings) {
        const { eastM, northM, widthM, depthM, heightM } = building;
        walls.push(
          at(northM, ground + heightM / 2, eastM, new THREE.Vector3(depthM, heightM, widthM)),
        );
        roofs.push(
          at(northM, ground + heightM, eastM, new THREE.Vector3(depthM, bw.roofM, widthM)),
        );
        const w = bw.awningM;
        const columns = Math.floor((widthM - 1) / w.everyM);
        for (let column = 0; column < columns; column += 1) {
          awnings.push(
            at(
              northM - depthM / 2,
              ground + w.topM,
              eastM + (column - (columns - 1) / 2) * w.everyM,
              new THREE.Vector3(w.depthM, w.dropM, w.widthM),
            ),
          );
        }
      }
      const boxes = placed(new THREE.BoxGeometry(1, 1, 1), wallMaterial, walls);
      const tint = new THREE.Color();
      walls.forEach((_, i) =>
        boxes.setColorAt(i, tint.set(bw.walls[i % bw.walls.length] ?? '#ffffff')),
      );
      add(boxes, buildingId);
      add(placed(roofGeometry(), roofMaterial, roofs), buildingId);
      const cloths = placed(awningGeometry(), awningMaterial, awnings);
      awnings.forEach((_, i) =>
        cloths.setColorAt(i, tint.set(bw.awnings[(i >> 1) % bw.awnings.length] ?? '#ffffff')),
      );
      add(cloths, buildingId);
      highOnly.add(cloths);
    }

    // Lamp posts along the quay, bollards at the rings.
    {
      const l = h.lamp;
      const posts: THREE.Matrix4[] = [];
      const heads: THREE.Matrix4[] = [];
      const lit: THREE.Matrix4[] = [];
      for (let east = b.westM + l.everyM / 2; east <= m.eastEndEastM; east += l.everyM) {
        const north = m.quayFaceNorthM + l.insetM;
        posts.push(at(north, m.quayHeightM + l.postM / 2, east));
        heads.push(at(north, m.quayHeightM + l.postM + l.headM / 2, east));
        lamps.push({
          at: [north, m.quayHeightM + l.postM + l.headM / 2, east],
          colour: SCENE.night.quayLamp.colour,
          sizeM: SCENE.night.quayLamp.glowM,
        });
        lit.push(at(north, m.quayHeightM + 0.03, east));
      }
      add(
        placed(
          new THREE.LatheGeometry(
            [
              [l.postRadiusM * 2.4, -l.postM / 2],
              [l.postRadiusM * 2.4, -l.postM / 2 + 0.3],
              [l.postRadiusM * 1.2, -l.postM / 2 + 0.55],
              [l.postRadiusM * 0.7, l.postM / 2 - 0.1],
              [l.postRadiusM * 2.2, l.postM / 2],
              [0, l.postM / 2],
            ].map(([radius = 0, y = 0]) => new THREE.Vector2(radius, y)),
            10,
          ),
          lampMaterial,
          posts,
        ),
        quayId,
      );
      add(placed(new THREE.SphereGeometry(l.headM / 2, 14, 10), lampHeadMaterial, heads), quayId);
      pools = add(placed(poolGeometry(), poolMaterial, lit), quayId);
      (pools.userData as { noPick?: boolean }).noPick = true;
      const k = h.bollard;
      const bollards = geometry.rings.map(([east]) =>
        at(m.quayFaceNorthM + k.insetM, m.quayHeightM + k.heightM / 2, east),
      );
      add(
        placed(
          new THREE.LatheGeometry(
            [
              [k.radiusM * 1.5, -k.heightM / 2],
              [k.radiusM * 1.4, -k.heightM / 2 + 0.06],
              [k.radiusM * 0.8, -k.heightM / 2 + 0.12],
              [k.radiusM * 0.75, k.heightM / 2 - 0.16],
              [k.radiusM * 1.35, k.heightM / 2 - 0.08],
              [k.radiusM * 1.1, k.heightM / 2],
              [0, k.heightM / 2],
            ].map(([radius = 0, y = 0]) => new THREE.Vector2(radius, y)),
            12,
          ),
          bollardMaterial,
          bollards,
        ),
        quayId,
      );
    }

    // The pontoon's floats, along both long edges, sticking out a little.
    {
      const f = h.float;
      const p = geometry.pontoon;
      const floats: THREE.Matrix4[] = [];
      for (let east = p.west + f.everyM / 2; east < p.east; east += f.everyM) {
        floats.push(at(p.north - f.widthM / 2 + f.outM, -f.belowM / 2, east));
        floats.push(at(p.south + f.widthM / 2 - f.outM, -f.belowM / 2, east));
      }
      add(
        placed(new THREE.BoxGeometry(f.widthM, f.belowM, f.lengthM), floatMaterial, floats),
        quayId,
      );
    }

    buildFurniture(geometry);
    const p = h.furniture.pedestal;
    geometry.rings.forEach(([east], i) => {
      if (i % p.everyBerths !== 1) return;
      lamps.push({
        at: [m.quayFaceNorthM + p.insetM, m.quayHeightM + 1.1, east],
        colour: SCENE.night.pedestal.colour,
        sizeM: SCENE.night.pedestal.glowM,
      });
    });
    glow = buildGlowPoints(lamps);
    glow.object.userData = { partId: quayId, noPick: true, glows: true };
    layoutGroup.add(glow.object);

    meshes = [];
    layoutGroup.traverse((node) => {
      if (node !== layoutGroup) meshes.push(node);
    });
    applyVisibility();
  };

  const applyVisibility = () => {
    const dark = townNight.value > 0.02;
    for (const mesh of meshes) mesh.visible = shown && (detailHigh || !highOnly.has(mesh));
    if (pools) pools.visible = shown && dark;
    glow?.setPower(shown ? townNight.value : 0);
    poolMaterial.opacity = townNight.value;
    lampsAt = townNight.value;
  };

  return {
    object,
    update(state) {
      const { layout, traffic } = state.harbour;
      const key = `${layout}/${traffic}`;
      const high = state.settings.detail === 'high';
      const rebuilt = key !== builtFor;
      if (rebuilt) rebuild(marinaGeometry(layout, traffic, areaData), key);
      const { boat } = state;
      object.position.set(-boat.northM, 0, -boat.eastM);
      const near = distanceToRect(bounds, boat.eastM, boat.northM) <= h.maxDrawM;
      if (rebuilt || near !== shown || high !== detailHigh || townNight.value !== lampsAt) {
        shown = near;
        detailHigh = high;
        applyVisibility();
      }
    },
  };
}
