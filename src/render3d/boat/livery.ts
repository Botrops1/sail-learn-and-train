import * as THREE from 'three';
import { smoothstep } from '../../model/angles';
import { boat } from '../../model/boat';
import { halfBeamAt, sheerAt } from '../../model/hullShape';
import type { Detail } from '../../model/settings';
import type { Vec3 } from '../../model/vec3';
import { SCENE } from '../sceneConfig';
import type { BoatMaterials } from './materials';
import {
  asThin,
  boxAt,
  cylinderBetween,
  partMesh,
  pushQuad,
  roundedBoxAt,
  triangles,
  type PartUserData,
} from './parts';

/**
 * What makes her a finished yacht and nobody operates (High detail only): the closed bathing
 * platform with its hinges, ladder and the boat's name on the stern, the steel rubbing strip along
 * the topsides, and the flag at the stern, which streams with the wind on board.
 */
export interface Livery {
  objects: THREE.Object3D[];
  /** The flag for the wind on board (`awaDeg` 0 = from ahead, + = from starboard) at `timeS`. */
  update(awaDeg: number, awsKn: number, timeS: number): void;
}

export function buildLivery(materials: BoatMaterials, detail: Detail): Livery {
  if (detail !== 'high') return { objects: [], update: () => undefined };
  const flag = buildFlag(materials);
  return {
    objects: [...sternPlatform(materials), rubbingStrip(materials), ...flag.objects],
    update: flag.update,
  };
}

/** Drawn on a part but not a part of its own: a tap finds what is behind it. */
function unpicked<T extends THREE.Object3D>(object: T): T {
  (object.userData as PartUserData).noPick = true;
  return object;
}

function sternPlatform(materials: BoatMaterials): THREE.Object3D[] {
  const s = boat.modelDetail.sternPlatform;
  const x = boat.hull.transomX;
  const midY = (s.bottomY + s.topY) / 2;
  const height = s.topY - s.bottomY;
  const slab = (proud: number, extra: number, edge: number) =>
    roundedBoxAt(
      [x - proud / 2 + 0.01, midY, 0],
      [proud + 0.02, height + 2 * extra, 2 * (s.halfWidthM + extra)],
      edge,
      'high',
    );
  const face = x - s.proudM;
  const steel: THREE.BufferGeometry[] = [];
  for (const side of [1, -1]) {
    // A hinge at the lower edge and a catch at the upper one.
    const z = side * (s.halfWidthM - 0.22);
    steel.push(
      cylinderBetween(
        [face - 0.01, s.bottomY, z - 0.09],
        [face - 0.01, s.bottomY, z + 0.09],
        0.014,
        10,
      ),
      roundedBoxAt([face - 0.006, s.topY - 0.07, z], [0.014, 0.05, 0.12], 0.006, 'high', 1),
    );
  }
  const l = s.ladder;
  const out = face - 0.014;
  for (const side of [1, -1]) {
    const z = l.z + (side * l.widthM) / 2;
    steel.push(cylinderBetween([out, l.bottomY, z], [out, l.topY, z], l.tubeRadiusM, 8));
  }
  for (let k = 0; k < l.rungs.count; k += 1) {
    const y = l.bottomY + ((l.topY - l.bottomY) * k) / (l.rungs.count - 1);
    steel.push(
      cylinderBetween([out, y, l.z - l.widthM / 2], [out, y, l.z + l.widthM / 2], l.tubeRadiusM, 8),
    );
  }
  // A teak strip to step on along the cockpit floor's open end.
  const tread = boxAt(
    [x + s.treadM / 2 - 0.035, boat.deck.cockpit.soleY + 0.004, 0],
    [s.treadM, 0.03, 2 * boat.deck.cockpit.wellHalfWidth - 0.04],
  );
  const objects: THREE.Object3D[] = [
    partMesh('part_stern', [slab(s.proudM * 0.4, 0.018, 0.003)], materials.dark),
    partMesh('part_stern', [slab(s.proudM, 0, s.edgeM)], materials.gelcoat),
    partMesh('part_stern', steel, materials.fitting),
    partMesh('part_stern', [tread], materials.teak),
  ];
  const name = nameplate(face - 0.004, s.name);
  if (name) objects.push(name);
  return objects;
}

/** The boat's name in the livery's blue (drawn in the browser only: Node has no canvas). */
function nameplate(
  x: number,
  at: { toPortM: number; y: number; widthM: number },
): THREE.Object3D | undefined {
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) return undefined;
  const look = SCENE.boat.name;
  context.fillStyle = SCENE.boat.accent;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `italic 700 190px ${look.font}`;
  context.fillText(look.text, 512, 118, 980);
  context.fillStyle = SCENE.boat.emblem;
  context.fillRect(262, 226, 500, 12);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const plate = new THREE.PlaneGeometry(at.widthM, at.widthM / 4);
  // It faces aft, and reads from left (port) to right.
  plate.rotateY(-Math.PI / 2);
  plate.translate(x, at.y, -at.toPortM);
  const mesh = new THREE.Mesh(
    plate,
    new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.5 }),
  );
  mesh.name = 'boat_name';
  mesh.userData.partId = 'part_stern';
  return unpicked(mesh);
}

/** A half-round steel strip along both topsides, a little under the deck edge. */
function rubbingStrip(materials: BoatMaterials): THREE.Object3D {
  const r = boat.modelDetail.rubbingStrip;
  const { transomX, stemX } = boat.hull;
  const positions: number[] = [];
  const indices: number[] = [];
  const steps = 72;
  const around = 5;
  for (const side of [1, -1]) {
    const first = positions.length / 3;
    for (let i = 0; i <= steps; i += 1) {
      const x = transomX + 0.02 + ((stemX - transomX - 0.04) * i) / steps;
      const y = sheerAt(x) - r.belowSheerM;
      const z = halfBeamAt(x) - r.sinkM;
      // It runs out to nothing at both ends.
      const size = r.radiusM * Math.min(1, Math.min(i, steps - i) / 2);
      for (let k = 0; k < around; k += 1) {
        const a = -Math.PI / 2 + (Math.PI * k) / (around - 1);
        positions.push(x, y + size * Math.sin(a), side * (z + size * Math.cos(a)));
      }
      if (i === steps) continue;
      for (let k = 0; k < around - 1; k += 1) {
        const a = first + i * around + k;
        const b = a + around;
        if (side > 0) indices.push(a, b, b + 1, a, b + 1, a + 1);
        else indices.push(a, b + 1, b, a, a + 1, b + 1);
      }
    }
  }
  return partMesh('part_hull', [triangles(positions, indices)], materials.fitting);
}

const FLAG_COLUMNS = 14;
const FLAG_ROWS = 6;

/** The flag's picture, no country's: a low sun over a pale wave on the livery's blue. */
function flagTexture(): THREE.DataTexture {
  const w = 96;
  const h = 64;
  const data = new Uint8Array(w * h * 4);
  const white = new THREE.Color('#ffffff');
  const blue = new THREE.Color(SCENE.boat.accent);
  const orange = new THREE.Color(SCENE.boat.emblem);
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      const y = (j + 0.5) / h - 0.5;
      const x = ((i + 0.5) / w - 0.5) * (w / h);
      // The texture's first row is its lower edge.
      const wave = y + 0.2 + 0.05 * Math.sin(x * 9);
      const sun = Math.hypot(x, y + 0.08) < 0.3 && wave > 0;
      const colour = Math.abs(wave) < 0.05 ? white : sun ? orange : blue;
      const shade = colour.clone().convertLinearToSRGB();
      data.set([shade.r * 255, shade.g * 255, shade.b * 255, 255].map(Math.round), (j * w + i) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function buildFlag(materials: BoatMaterials): Livery {
  const f = boat.modelDetail.flag;
  const foot: Vec3 = [f.footX, boat.deck.cockpit.coamingTopY, f.z];
  const top: Vec3 = [f.footX - f.leanM, foot[1] + f.staffM, f.z];
  const staff = asThin(
    partMesh(
      'part_stern',
      [
        cylinderBetween(foot, top, f.staffRadiusM, 8),
        new THREE.SphereGeometry(2 * f.staffRadiusM, 10, 8).translate(...top),
      ],
      materials.fitting,
    ),
  );
  const positions = new Float32Array((FLAG_COLUMNS + 1) * (FLAG_ROWS + 1) * 3);
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= FLAG_ROWS; j += 1) {
    for (let i = 0; i <= FLAG_COLUMNS; i += 1) {
      uvs.push(i / FLAG_COLUMNS, 1 - j / FLAG_ROWS);
      if (i === FLAG_COLUMNS || j === FLAG_ROWS) continue;
      const a = j * (FLAG_COLUMNS + 1) + i;
      const b = a + FLAG_COLUMNS + 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  const cloth = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      map: flagTexture(),
      side: THREE.DoubleSide,
      roughness: 0.9,
    }),
  );
  cloth.name = 'flag';
  cloth.frustumCulled = false;
  cloth.userData.partId = 'part_stern';
  unpicked(cloth);
  const down = new THREE.Vector3(foot[0] - top[0], foot[1] - top[1], foot[2] - top[2]).normalize();
  const update = (awaDeg: number, awsKn: number, timeS: number) => {
    const from = (awaDeg * Math.PI) / 180;
    const [ax, az] = [-Math.cos(from), -Math.sin(from)];
    // In a light air it hangs down; from about `fullKn` it streams out.
    const fill = smoothstep(SCENE.boat.flag.hangsKn, SCENE.boat.flag.fullKn, awsKn);
    const droop = (1 - fill) * 1.35 + 0.12;
    const speed = 4 + 5 * fill;
    for (let j = 0; j <= FLAG_ROWS; j += 1) {
      const hoist = 0.04 + (f.heightM * j) / FLAG_ROWS;
      for (let i = 0; i <= FLAG_COLUMNS; i += 1) {
        const u = i / FLAG_COLUMNS;
        const along = f.lengthM * u;
        const wave =
          f.waveM *
          Math.min(1, 1.6 * u) *
          (0.35 + 0.65 * fill) *
          Math.sin(7.5 * u + 0.8 * (j / FLAG_ROWS) - speed * timeS);
        const flat = along * Math.cos(droop);
        positions.set(
          [
            top[0] + down.x * hoist + ax * flat - az * wave,
            top[1] + down.y * hoist - along * Math.sin(droop),
            top[2] + down.z * hoist + az * flat + ax * wave,
          ],
          (j * (FLAG_COLUMNS + 1) + i) * 3,
        );
      }
    }
    geometry.getAttribute('position').needsUpdate = true;
    geometry.computeVertexNormals();
  };
  update(0, 0, 0);
  return { objects: [staff, cloth], update };
}

/**
 * The bow's short sprit seen from above: straight sides that draw in to a round nose, its under
 * side rising towards the tip.
 */
export function spritGeometry(
  rootX: number,
  tipX: number,
  halfWidth: number,
  topY: number,
  heightM: number,
): THREE.BufferGeometry {
  const rings: { x: number; half: number; low: number }[] = [];
  const steps = 14;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = rootX + (tipX - rootX) * (1 - (1 - t) * (1 - t));
    const along = (x - rootX) / (tipX - rootX);
    const nose = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (along - 0.72) / 0.28), 2)));
    rings.push({
      x,
      half: halfWidth * (1 - 0.18 * along) * nose,
      low: topY - heightM * (1.7 - 1.1 * along),
    });
  }
  const edge = heightM * 0.16;
  const section = (r: { x: number; half: number; low: number }): Vec3[] => {
    const inner = Math.max(0, r.half - edge);
    return [
      [r.x, topY, inner],
      [r.x, topY - edge, r.half],
      [r.x, r.low + edge, r.half],
      [r.x, r.low, inner],
      [r.x, r.low, -inner],
      [r.x, r.low + edge, -r.half],
      [r.x, topY - edge, -r.half],
      [r.x, topY, -inner],
    ];
  };
  const positions: number[] = [];
  for (let i = 0; i < steps; i += 1) {
    const a = section(rings[i] as (typeof rings)[number]);
    const b = section(rings[i + 1] as (typeof rings)[number]);
    for (let k = 0; k < 8; k += 1) {
      const n = (k + 1) % 8;
      pushQuad(positions, a[k] as Vec3, a[n] as Vec3, b[n] as Vec3, b[k] as Vec3);
    }
  }
  return triangles(positions);
}
