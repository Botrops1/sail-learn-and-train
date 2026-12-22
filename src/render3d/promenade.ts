import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../model/random';
import type { RealHarbourData } from '../model/realHarbour';
import { requirePartId } from '../model/registry';
import { glowAtNight } from './facade';
import { painted } from './mooredYacht';
import { SCENE } from './sceneConfig';
import { buildStrollers, type Stroll } from './strollers';

type Point = [number, number];

/** A straight piece of the waterfront: from where, which way, how long; the land lies to its left. */
export interface QuayPiece {
  from: Point;
  /** Unit direction (east, north). */
  along: Point;
  lengthM: number;
}

export function quayPieces(data: RealHarbourData, leastM: number): QuayPiece[] {
  return data.quays.lines.flatMap((line) =>
    line.slice(1).flatMap((b, i): QuayPiece[] => {
      const a = line[i] as Point;
      const lengthM = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (lengthM < leastM) return [];
      return [{ from: a, along: [(b[0] - a[0]) / lengthM, (b[1] - a[1]) / lengthM], lengthM }];
    }),
  );
}

export interface Placed {
  eastM: number;
  northM: number;
  /** The way along the quay, compass-free: the angle that turns local +x along it and +z inland or not. */
  turn: number;
  /** A number of its own, 0 … 1. */
  pick: number;
}

export interface PromenadePlan {
  bollards: Placed[];
  lamps: Placed[];
  benches: Placed[];
  planters: Placed[];
  /** Café tables under parasols; `cafe` tells the cafés apart. */
  tables: (Placed & { cafe: number })[];
  walks: Stroll[];
}

/** What stands on the waterfront and where; nothing inside a building or a landmark. */
export function promenadePlan(
  data: RealHarbourData,
  buildings: readonly (readonly number[])[],
): PromenadePlan {
  const c = SCENE.promenade;
  const random = mulberry32(77);
  const free = (e: number, n: number) =>
    !data.landmarks.some((m) => Math.hypot(e - m.eastM, n - m.northM) < m.clearM * 0.8) &&
    !buildings.some(([be = 0, bn = 0, length = 0, width = 0, angleDeg = 0]) => {
      const a = (angleDeg * Math.PI) / 180;
      const [de, dn] = [e - be, n - bn];
      return (
        Math.abs(de * Math.cos(a) + dn * Math.sin(a)) < length / 2 + c.houseClearM &&
        Math.abs(-de * Math.sin(a) + dn * Math.cos(a)) < width / 2 + c.houseClearM
      );
    });
  const plan: PromenadePlan = {
    bollards: [],
    lamps: [],
    benches: [],
    planters: [],
    tables: [],
    walks: [],
  };
  quayPieces(data, c.leastPieceM).forEach((piece, p) => {
    const { from, along, lengthM } = piece;
    const at = (d: number, inland: number): Point => [
      from[0] + along[0] * d - along[1] * inland,
      from[1] + along[1] * d + along[0] * inland,
    ];
    const turn = Math.atan2(-along[0], along[1]);
    const row = (list: Placed[], everyM: number, firstM: number, inland: number) => {
      for (let d = firstM; d < lengthM - 1.5; d += everyM) {
        const [eastM, northM] = at(d, inland);
        const pick = random();
        if (free(eastM, northM)) list.push({ eastM, northM, turn, pick });
      }
    };
    row(plan.bollards, c.bollards.everyM, 4, c.bollards.inlandM);
    row(plan.lamps, c.lamps.everyM, 8, c.lamps.inlandM);
    row(plan.benches, c.benches.everyM, 14, c.benches.inlandM);
    row(plan.planters, c.planters.everyM, 6, c.planters.inlandM);
    // Cafés: a stretch of tables, then a gap.
    let d = 12;
    let cafe = p * 3;
    while (d < lengthM - 12) {
      const wide = c.cafe.lengthM[0] + (c.cafe.lengthM[1] - c.cafe.lengthM[0]) * random();
      for (let t = d; t < Math.min(d + wide, lengthM - 5); t += c.cafe.everyM) {
        for (const inland of c.cafe.inlandM) {
          const [eastM, northM] = at(t, inland);
          const pick = random();
          if (pick > 0.12 && free(eastM, northM)) {
            plan.tables.push({ eastM, northM, turn, pick, cafe });
          }
        }
      }
      cafe += 1;
      d += wide + c.cafe.gapM[0] + (c.cafe.gapM[1] - c.cafe.gapM[0]) * random();
    }
    const walkers = Math.round(lengthM / c.walkerEveryM);
    for (let k = 0; k < walkers; k += 1) {
      const long = Math.min(lengthM - 6, 18 + 45 * random());
      const [eastM, northM] = at(3 + (lengthM - 6 - long) * random(), 6.6 + 2.6 * random());
      plan.walks.push({
        northM,
        startEastM: eastM,
        lengthM: long,
        speedMps: 0.8 + 0.6 * random(),
        offsetM: 2 * long * random(),
        facing: 0,
        heightM: 1.58 + 0.27 * random(),
        turn,
      });
    }
  });
  return plan;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number) =>
  new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/**
 * The life on the real town's waterfront (High detail): bollards, lamps, benches that look at the
 * sea, oleanders in tubs, café tables under parasols and people strolling. One instanced mesh per
 * kind; local +x runs along the quay and +z towards the water.
 */
export function buildPromenade(
  data: RealHarbourData,
  buildings: readonly (readonly number[])[],
): THREE.Group {
  const c = SCENE.promenade;
  const plan = promenadePlan(data, buildings);
  const y = data.quays.heightM;
  const group = new THREE.Group();
  group.name = 'promenade';
  const colours = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const matrix = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  const place = <T extends Placed>(
    geometry: THREE.BufferGeometry,
    list: readonly T[],
    material: THREE.Material = colours,
    tint?: (item: T) => string,
  ) => {
    if (list.length === 0) return;
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    const colour = new THREE.Color();
    list.forEach((item, i) => {
      matrix.compose(
        new THREE.Vector3(item.northM, y, item.eastM),
        new THREE.Quaternion().setFromAxisAngle(up, item.turn),
        one,
      );
      mesh.setMatrixAt(i, matrix);
      if (tint) mesh.setColorAt(i, colour.set(tint(item)));
    });
    mesh.computeBoundingSphere();
    mesh.receiveShadow = false;
    mesh.userData = { partId: requirePartId('env_quay'), noMirror: true };
    group.add(mesh);
  };

  place(
    mergeGeometries([
      painted(new THREE.CylinderGeometry(0.13, 0.17, 0.5, 8).translate(0, 0.25, 0), c.ironColour),
      painted(new THREE.CylinderGeometry(0.2, 0.16, 0.12, 8).translate(0, 0.52, 0), c.ironColour),
    ]),
    plan.bollards,
  );

  const headY = c.lamps.heightM;
  place(
    mergeGeometries([
      painted(
        new THREE.CylinderGeometry(0.045, 0.075, headY, 6).translate(0, headY / 2, 0),
        c.ironColour,
      ),
      painted(new THREE.CylinderGeometry(0.14, 0.18, 0.35, 8).translate(0, 0.17, 0), c.ironColour),
      painted(box(1.1, 0.05, 0.05, 0, headY - 0.25, 0), c.ironColour),
      painted(new THREE.ConeGeometry(0.2, 0.16, 8).translate(0.52, headY + 0.2, 0), c.ironColour),
      painted(new THREE.ConeGeometry(0.2, 0.16, 8).translate(-0.52, headY + 0.2, 0), c.ironColour),
    ]),
    plan.lamps,
  );
  const glass = new THREE.MeshStandardMaterial({ color: '#f7f1e2', roughness: 0.4 });
  glowAtNight(glass, SCENE.facade.lamp);
  place(
    mergeGeometries([
      new THREE.SphereGeometry(0.17, 10, 8).translate(0.52, headY, 0),
      new THREE.SphereGeometry(0.17, 10, 8).translate(-0.52, headY, 0),
    ]),
    plan.lamps,
    glass,
  );

  place(
    mergeGeometries([
      ...[-0.7, 0.7].map((x) => painted(box(0.08, 0.44, 0.5, x, 0.22, 0), c.stoneColour)),
      ...[-0.17, 0, 0.17].map((z) => painted(box(1.8, 0.045, 0.14, 0, 0.46, z), c.woodColour)),
      ...[0.66, 0.84].map((h) => painted(box(1.8, 0.12, 0.04, 0, h, -0.27), c.woodColour)),
      ...[-0.7, 0.7].map((x) => painted(box(0.05, 0.5, 0.05, x, 0.68, -0.3), c.ironColour)),
    ]),
    plan.benches,
  );

  // Oleanders: a tub, a round bush, and blossom in pink or white on top of it.
  place(
    mergeGeometries([
      painted(box(0.9, 0.55, 0.9, 0, 0.27, 0), c.stoneColour),
      painted(
        new THREE.IcosahedronGeometry(0.62, 1).scale(1, 1.15, 1).translate(0, 1.1, 0),
        c.leafColour,
      ),
    ]),
    plan.planters,
  );
  const blossoms = Array.from({ length: 11 }, (_, i) => {
    const a = i * 2.4;
    const h = 0.25 + (0.75 * i) / 11;
    const r = 0.62 * Math.sqrt(1 - (h - 0.2) ** 2);
    return new THREE.OctahedronGeometry(0.12, 0).translate(
      r * Math.cos(a),
      1.1 + 0.68 * h,
      r * Math.sin(a),
    );
  });
  place(
    mergeGeometries(blossoms),
    plan.planters,
    new THREE.MeshStandardMaterial({ roughness: 0.9 }),
    ({ pick }) => c.blossoms[Math.floor(pick * c.blossoms.length)] ?? '#ffffff',
  );

  const chair = (x: number, z: number, back: number) => [
    painted(box(0.42, 0.05, 0.42, x, 0.45, z), c.chairColour),
    painted(box(0.05, 0.45, 0.42, x + back * 0.2, 0.68, z), c.chairColour),
    painted(box(0.05, 0.45, 0.05, x - 0.17, 0.22, z), c.ironColour),
    painted(box(0.05, 0.45, 0.05, x + 0.17, 0.22, z), c.ironColour),
  ];
  place(
    mergeGeometries([
      painted(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 10).translate(0, 0.74, 0), '#f4f0e6'),
      painted(new THREE.CylinderGeometry(0.03, 0.03, 2.5, 5).translate(0, 1.25, 0), c.woodColour),
      ...chair(-0.75, 0, -1),
      ...chair(0.75, 0, 1),
    ]),
    plan.tables,
  );
  const canopy = new THREE.ConeGeometry(1.62, 0.55, 8, 1, true).translate(0, 2.55, 0);
  const valance = new THREE.CylinderGeometry(1.62, 1.6, 0.2, 8, 1, true).translate(0, 2.18, 0);
  place(
    mergeGeometries([canopy, valance]),
    plan.tables,
    new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide, flatShading: true }),
    ({ cafe }) => c.parasols[cafe % c.parasols.length] ?? '#ffffff',
  );

  const people = buildStrollers(plan.walks, y);
  people.userData = { partId: requirePartId('env_quay'), noMirror: true };
  people.castShadow = false;
  group.add(people);
  return group;
}
