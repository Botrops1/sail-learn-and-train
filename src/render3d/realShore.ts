import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Landmark, RealHarbourData } from '../model/realHarbour';
import { requirePartId } from '../model/registry';
import { addMasonry } from './facade';
import { harbourTexture } from './harbourTextures';
import { painted } from './mooredYacht';
import { plantShapes } from './plantShapes';
import { SCENE } from './sceneConfig';

/**
 * The built-up shore of the real marina and the old town: stone quays along the coast, palms on
 * the promenade, and the landmarks everyone knows in their own shapes (the castle, the cathedral's
 * bell tower). Built once at map positions; scene x is north, z is east.
 */
type Point = [number, number];

/** Unit normal of a to b, to the left (onto the land). */
function left(a: Point, b: Point): Point {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [-(b[1] - a[1]) / d, (b[0] - a[0]) / d];
}

/** The line moved `by` metres onto the land, its corners kept together. */
export function movedInland(line: readonly Point[], by: number): Point[] {
  const first = line[0] as Point;
  const last = line[line.length - 1] as Point;
  const closed = first[0] === last[0] && first[1] === last[1];
  return line.map((p, i) => {
    const before = line[i - 1] ?? (closed ? line[line.length - 2] : undefined);
    const after = line[i + 1] ?? (closed ? line[1] : undefined);
    const a = before ? left(before, p) : left(p, after as Point);
    const b = after ? left(p, after) : a;
    // Where the two moved sides meet; at a sharp corner that is far off: at most twice the width.
    const [e, n] = [a[0] + b[0], a[1] + b[1]];
    const k =
      by * Math.min(2 / Math.max(e * e + n * n, 1e-6), 2 / Math.max(Math.hypot(e, n), 1e-6));
    return [p[0] + e * k, p[1] + n * k];
  });
}

function quayGeometry(line: Point[], heightM: number, inlandM: number): THREE.BufferGeometry {
  const inner = movedInland(line, inlandM);
  const positions: number[] = [];
  const uvs: number[] = [];
  let along = 0;
  const vertex = (p: Point, y: number, u: number, v: number) => {
    positions.push(p[1], y, p[0]);
    uvs.push(u, v);
  };
  const { belowM } = SCENE.realShore.quay;
  for (let i = 0; i + 1 < line.length; i += 1) {
    const [a, b] = [line[i] as Point, line[i + 1] as Point];
    const [c, d] = [inner[i] as Point, inner[i + 1] as Point];
    const next = along + Math.hypot(b[0] - a[0], b[1] - a[1]);
    // The top, then the wall down into the water.
    vertex(a, heightM, along, 0);
    vertex(d, heightM, next, inlandM);
    vertex(c, heightM, along, inlandM);
    vertex(a, heightM, along, 0);
    vertex(b, heightM, next, 0);
    vertex(d, heightM, next, inlandM);
    vertex(a, -belowM, along, -belowM);
    vertex(b, -belowM, next, -belowM);
    vertex(b, heightM, next, heightM);
    vertex(a, -belowM, along, -belowM);
    vertex(b, heightM, next, heightM);
    vertex(a, heightM, along, heightM);
    along = next;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

/** A box standing on `y`, its long side along x. */
const block = (l: number, h: number, w: number, x: number, y: number, z: number) =>
  new THREE.BoxGeometry(l, h, w).translate(x, y + h / 2, z);

/** Teeth along the top of a wall from (x0, z0) to (x1, z1). */
function battlements(x0: number, z0: number, x1: number, z1: number, y: number) {
  const { toothM } = SCENE.realShore.castle;
  const length = Math.hypot(x1 - x0, z1 - z0);
  const count = Math.max(1, Math.floor(length / (2 * toothM)));
  return Array.from({ length: count }, (_, i) => {
    const t = (i + 0.5) / count;
    return block(toothM, toothM, toothM, x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t);
  });
}

/** A fortress: four walls round a yard, round towers at three corners and the high keep at the fourth. */
function castle(m: Landmark): THREE.BufferGeometry {
  const c = SCENE.realShore.castle;
  const [l, w, h] = [m.lengthM / 2, m.widthM / 2, m.heightM];
  const t = c.wallM;
  const stone: THREE.BufferGeometry[] = [
    block(2 * l, h, t, 0, 0, -w + t / 2),
    block(2 * l, h, t, 0, 0, w - t / 2),
    block(t, h, 2 * w, -l + t / 2, 0, 0),
    block(t, h, 2 * w, l - t / 2, 0, 0),
    ...battlements(-l, -w + 0.4, l, -w + 0.4, h),
    ...battlements(-l, w - 0.4, l, w - 0.4, h),
    ...battlements(-l + 0.4, -w, -l + 0.4, w, h),
    ...battlements(l - 0.4, -w, l - 0.4, w, h),
  ];
  const corners: [number, number, number, number][] = [
    [-l, -w, c.towerRadiusM, h + 4],
    [-l, w, c.towerRadiusM, h + 4],
    [l, w, c.towerRadiusM, h + 4],
    [l, -w, c.keepRadiusM, m.towerM],
  ];
  for (const [x, z, radius, height] of corners) {
    stone.push(
      new THREE.CylinderGeometry(radius, radius * 1.08, height, 12).translate(x, height / 2, z),
    );
    // A wider crown with teeth.
    stone.push(
      new THREE.CylinderGeometry(radius + 0.6, radius + 0.6, 1.4, 12).translate(x, height - 0.7, z),
    );
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * 2 * Math.PI;
      stone.push(
        block(
          1.1,
          1.1,
          1.1,
          x + (radius + 0.05) * Math.cos(a),
          height,
          z + (radius + 0.05) * Math.sin(a),
        ),
      );
    }
  }
  const windows = [-0.45, 0, 0.45].flatMap((s) => [
    block(0.5, 2, 0.2, s * 2 * l, h * 0.55, w + 0.02),
    block(0.5, 2, 0.2, s * 2 * l, h * 0.55, -w - 0.02),
  ]);
  return mergeGeometries([
    ...stone.map((g) => painted(g, c.colour)),
    ...windows.map((g) => painted(g, c.windowColour)),
  ]);
}

/** A bell tower: a square shaft with rows of arched windows and a pointed roof. */
function bellTower(m: Landmark): THREE.BufferGeometry {
  const c = SCENE.realShore.castle;
  const w = m.widthM;
  const parts = [painted(block(w, m.heightM, w, 0, 0, 0), c.towerColour)];
  const floors = 4;
  for (let i = 1; i <= floors; i += 1) {
    const y = m.heightM * (0.2 + 0.2 * i) - 5;
    parts.push(painted(block(w + 0.7, 0.5, w + 0.7, 0, y - 1, 0), c.colour));
    for (const s of [-1, 1]) {
      parts.push(painted(block(w + 0.1, 3.6, 1.2, 0, y, s * w * 0.2), c.windowColour));
      parts.push(painted(block(1.2, 3.6, w + 0.1, s * w * 0.2, y, 0), c.windowColour));
    }
  }
  const roof = new THREE.ConeGeometry(w * 0.72, m.towerM - m.heightM, 4);
  roof.rotateY(Math.PI / 4).translate(0, (m.towerM + m.heightM) / 2, 0);
  parts.push(painted(block(w + 0.9, 0.6, w + 0.9, 0, m.heightM - 0.3, 0), c.colour));
  parts.push(painted(roof, c.roofColour));
  return mergeGeometries(parts);
}

/** The meshes, each with its part id, at map positions. */
export function buildRealShore(data: RealHarbourData): THREE.Object3D[] {
  const s = SCENE.realShore;
  const made: THREE.Object3D[] = [];
  const add = (mesh: THREE.Mesh, partId: string) => {
    mesh.userData = { partId };
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    made.push(mesh);
    return mesh;
  };
  const stone = new THREE.MeshStandardMaterial({
    color: s.quay.colour,
    map: harbourTexture('stone'),
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const { heightM, inlandM, lines } = data.quays;
  add(
    new THREE.Mesh(mergeGeometries(lines.map((l) => quayGeometry(l, heightM, inlandM))), stone),
    requirePartId('env_quay'),
  );

  const { palm, material } = plantShapes(true);
  const palms: THREE.Matrix4[] = [];
  const row = lines.flatMap((line) => {
    const inner = movedInland(line, s.palms.inlandM);
    return inner.slice(1).map((b, i): [Point, Point] => [inner[i] as Point, b]);
  });
  for (const [a, b] of row) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // Along the waterfronts only: the long straight pieces.
    if (length < s.palms.minPieceM) continue;
    for (let d = s.palms.everyM / 2; d < length; d += s.palms.everyM) {
      const [east, north] = [
        a[0] + ((b[0] - a[0]) * d) / length,
        a[1] + ((b[1] - a[1]) * d) / length,
      ];
      const size = s.palms.heightM * (0.85 + 0.3 * Math.abs(Math.sin(east * 3.1 + north)));
      palms.push(
        new THREE.Matrix4().compose(
          new THREE.Vector3(north, heightM - 0.1, east),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), east + north),
          new THREE.Vector3(size, size, size),
        ),
      );
    }
  }
  const trees = new THREE.InstancedMesh(palm, material, palms.length);
  palms.forEach((m, i) => trees.setMatrixAt(i, m));
  trees.computeBoundingSphere();
  add(trees, requirePartId('env_land_plants'));
  trees.userData.noMirror = true;
  // Shadows are only drawn round the boat: these would never be seen.
  trees.castShadow = false;

  const wall = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  addMasonry(wall);
  for (const m of data.landmarks) {
    const mesh = add(
      new THREE.Mesh(m.kind === 'castle' ? castle(m) : bellTower(m), wall),
      requirePartId('env_land_building'),
    );
    // Its long side along (cos a east, sin a north): local x to (sin a, cos a) of (north, east).
    mesh.rotation.y = (m.angleDeg * Math.PI) / 180 - Math.PI / 2;
    mesh.position.set(m.northM, 0, m.eastM);
  }
  return made;
}
