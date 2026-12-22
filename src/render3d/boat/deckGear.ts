import * as THREE from 'three';
import { boat } from '../../model/boat';
import {
  channelFairingRings,
  channelPath,
  sprayhoodHalfWidth,
  sprayhoodTopY,
} from '../../model/deckVolumes';
import { sheerAt } from '../../model/hullShape';
import type { Detail } from '../../model/settings';
import { stanchionBases } from '../../model/smallFittings';
import type { Vec3 } from '../../model/vec3';
import type { BoatMaterials } from './materials';
import {
  asThin,
  cylinderBetween,
  partMesh,
  pushQuad,
  triangles,
  v3,
  type PickSegment,
} from './parts';

/** Sprayhood, line channels and lifelines (PHASE1_SPEC 6.1; M3b shapes in deckVolumes.ts). */
export function buildDeckGear(materials: BoatMaterials, detail: Detail = 'high'): THREE.Object3D[] {
  return [
    ...buildSprayhood(materials, detail),
    buildLineChannels(materials),
    buildChannelFairings(materials),
    ...buildLifelines(materials, detail),
  ];
}

/**
 * Sprayhood (M3b): a fabric shell over the companionway and the front of the cockpit, just
 * aft of the mainsheet deck blocks. Arched across, its front slopes up as a windscreen with
 * clear windows; its side edges rest on the covered line channels; open at the back, with a
 * stainless frame bow along the open end.
 */
function buildSprayhood(materials: BoatMaterials, detail: Detail): THREE.Object3D[] {
  const hood = boat.modelDetail.sprayhood;
  const alongSteps = detail === 'high' ? 18 : 10;
  const acrossSteps = detail === 'high' ? 28 : 16;
  const point = (i: number, j: number): Vec3 => {
    const x = hood.frontX + ((hood.aftX - hood.frontX) * i) / alongSteps;
    const s = -1 + (2 * j) / acrossSteps;
    return [x, sprayhoodTopY(x, s), s * sprayhoodHalfWidth(x)];
  };
  // One vertex per grid point, shared by the fabric and the windows, so the cloth is smooth.
  const positions: number[] = [];
  const fabric: number[] = [];
  const glass: number[] = [];
  for (let i = 0; i <= alongSteps; i += 1) {
    for (let j = 0; j <= acrossSteps; j += 1) positions.push(...point(i, j));
  }
  const windowEnd = hood.frontX - hood.windscreenLength * 0.92;
  for (let i = 0; i < alongSteps; i += 1) {
    for (let j = 0; j < acrossSteps; j += 1) {
      const midX = (point(i, j)[0] + point(i + 1, j)[0]) / 2;
      const midS = Math.abs(-1 + (2 * (j + 0.5)) / acrossSteps);
      const side = hood.sideWindow;
      const isWindow =
        (midX < hood.frontX - 0.06 && midX > windowEnd && midS < hood.windowHalfWidthFraction) ||
        (midX < side.fwdX && midX > side.aftX && midS > side.fromShare && midS < side.toShare);
      const a = i * (acrossSteps + 1) + j;
      const b = a + acrossSteps + 1;
      (isWindow ? glass : fabric).push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  const aftArch: Vec3[] = Array.from({ length: acrossSteps + 1 }, (_, j) => point(alongSteps, j));
  const frameGeometries: THREE.BufferGeometry[] = [];
  for (let j = 0; j < aftArch.length - 1; j += 1) {
    frameGeometries.push(
      cylinderBetween(aftArch[j] as Vec3, aftArch[j + 1] as Vec3, hood.frameTubeRadius, 6),
    );
  }
  const crown: PickSegment[] = [
    [point(0, acrossSteps / 2), point(alongSteps, acrossSteps / 2)],
    [aftArch[0] as Vec3, aftArch[acrossSteps / 2] as Vec3],
    [aftArch[acrossSteps / 2] as Vec3, aftArch[acrossSteps] as Vec3],
  ];
  const hoodMesh = partMesh(
    'fit_sprayhood',
    [triangles(positions, fabric)],
    materials.fabric,
    crown,
  );
  const windows = partMesh('fit_sprayhood', [triangles(positions, glass)], materials.glass);
  windows.renderOrder = 1;
  return [hoodMesh, windows, partMesh('fit_sprayhood', frameGeometries, materials.fitting)];
}

/**
 * Covered line channels (M3b): a low gelcoat cover along each channel path, from just aft of
 * the mast foot to the clutch banks. Its cross-section is offset in z like the rope lanes, so
 * every lane stays under it. Open at both ends, where the lines go in and come out.
 */
function buildLineChannels(materials: BoatMaterials): THREE.Object3D {
  const channel = boat.rig.lineLead.channel;
  const half = channel.width / 2;
  const h = channel.coverHeight;
  const bevel = Math.min(half / 3, h);
  // Cross-section: [z offset, height above the floor], a low hump closed underneath.
  const profile: [number, number][] = [
    [-half, 0],
    [-half + bevel, h],
    [half - bevel, h],
    [half, 0],
  ];
  const positions: number[] = [];
  const segments: PickSegment[] = [];
  for (const side of [1, -1] as const) {
    const path = channelPath(side);
    const ring = (p: Vec3): Vec3[] => profile.map(([dz, dy]) => [p[0], p[1] + dy, p[2] + dz]);
    for (let i = 0; i < path.length - 1; i += 1) {
      const a = ring(path[i] as Vec3);
      const b = ring(path[i + 1] as Vec3);
      for (let k = 0; k < profile.length; k += 1) {
        const next = (k + 1) % profile.length;
        pushQuad(positions, a[k] as Vec3, b[k] as Vec3, b[next] as Vec3, a[next] as Vec3);
      }
      const lift = (p: Vec3): Vec3 => [p[0], p[1] + h, p[2]];
      segments.push([lift(path[i] as Vec3), lift(path[i + 1] as Vec3)]);
    }
  }
  return partMesh('fit_line_channels', [triangles(positions)], materials.cover, segments);
}

/**
 * Channel fairings (Phase 6): the solid moulding under each channel's slope from the
 * coachroof's aft end down to the coaming, so no deck or cockpit shows under the cover. Quads
 * between neighbouring rings (inner side, outer side, bottom) and an end cap at each end; the
 * channel cover sits on top and closes it.
 */
function buildChannelFairings(materials: BoatMaterials): THREE.Object3D {
  const positions: number[] = [];
  for (const side of [1, -1] as const) {
    const rings = channelFairingRings(side);
    // Corners are [inner-bottom, inner-top, outer-top, outer-bottom]; the corner order of a
    // quad only matters for the computed normal, so port is wound the other way.
    const quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3) =>
      side > 0 ? pushQuad(positions, a, b, c, d) : pushQuad(positions, d, c, b, a);
    for (let i = 0; i < rings.length - 1; i += 1) {
      const a = rings[i] as Vec3[];
      const b = rings[i + 1] as Vec3[];
      for (const [k, next] of [
        [0, 1],
        [2, 3],
        [3, 0],
      ] as const) {
        quad(a[k] as Vec3, a[next] as Vec3, b[next] as Vec3, b[k] as Vec3);
      }
    }
    const first = rings[0] as Vec3[];
    const last = rings[rings.length - 1] as Vec3[];
    quad(first[0] as Vec3, first[3] as Vec3, first[2] as Vec3, first[1] as Vec3);
    quad(last[0] as Vec3, last[1] as Vec3, last[2] as Vec3, last[3] as Vec3);
  }
  return partMesh('part_coachroof', [triangles(positions)], materials.gelcoat);
}

/**
 * Stainless stanchions with a foot along both deck edges, carrying an upper and a lower
 * lifeline (dark, covered wire as in the photos). On the reference boat the jib furling line
 * runs along the stanchion bases.
 */
function buildLifelines(materials: BoatMaterials, detail: Detail): THREE.Object3D[] {
  const l = boat.modelDetail.lifelines;
  const radial = detail === 'high' ? 10 : 6;
  const posts: THREE.BufferGeometry[] = [];
  const wires: THREE.BufferGeometry[] = [];
  const segments: PickSegment[] = [];
  const at = (p: Vec3, height: number): Vec3 => [p[0], p[1] + height, p[2]];
  const all = stanchionBases();
  const perSide = all.length / 2;
  const sides = [all.slice(0, perSide), all.slice(perSide)];
  for (const bases of sides) {
    bases.forEach((basePoint, i) => {
      const topPoint = at(basePoint, l.height);
      posts.push(cylinderBetween(basePoint, topPoint, l.stanchionDiameter / 2, radial));
      // Foot: a short wider tube where the stanchion meets the deck.
      posts.push(
        cylinderBetween(basePoint, at(basePoint, l.footHeight), l.footDiameter / 2, radial),
      );
      if (detail === 'high') {
        // M65: a round base plate under the foot, and a sleeve where each wire ends or passes.
        posts.push(
          cylinderBetween(
            basePoint,
            at(basePoint, l.basePlate.thicknessM),
            l.basePlate.diameterM / 2,
            16,
          ),
        );
        const previous = bases[i - 1];
        const next = bases[i + 1];
        const from = previous ?? basePoint;
        const to = next ?? basePoint;
        const dir = new THREE.Vector3(
          to[0] - from[0],
          to[1] - from[1],
          to[2] - from[2],
        ).normalize();
        for (const height of [l.height, l.lowerWireHeight]) {
          const centre = at(basePoint, height);
          const half = l.endSleeve.lengthM / 2;
          posts.push(
            cylinderBetween(
              [centre[0] - dir.x * half, centre[1] - dir.y * half, centre[2] - dir.z * half],
              [centre[0] + dir.x * half, centre[1] + dir.y * half, centre[2] + dir.z * half],
              l.endSleeve.radiusM,
              8,
            ),
          );
        }
      }
      segments.push([basePoint, topPoint]);
      const next = bases[i + 1];
      if (!next) return;
      for (const height of [l.height, l.lowerWireHeight]) {
        const a = at(basePoint, height);
        const b = at(next, height);
        wires.push(cylinderBetween(a, b, l.wireRadius, 5));
        segments.push([a, b]);
      }
    });
  }
  posts.push(...rails(sides, detail));
  return [
    asThin(partMesh('part_lifelines', posts, materials.fitting, segments)),
    asThin(partMesh('part_lifelines', wires, materials.dark)),
  ];
}

/**
 * The bow rail (two bent tubes a side that end on the foredeck beside the stem) and the stern
 * rails (round each corner to a foot on the rope box), from the first and the last stanchion.
 */
function rails(sides: readonly (readonly Vec3[])[], detail: Detail): THREE.BufferGeometry[] {
  const l = boat.modelDetail.lifelines;
  const r = boat.modelDetail.rails;
  const [along, round] = detail === 'high' ? [12, 6] : [8, 5];
  const tube = (points: Vec3[]) =>
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(points.map(v3), false, 'catmullrom', 0.35),
      along,
      r.tubeRadiusM,
      round,
    );
  const result: THREE.BufferGeometry[] = [];
  for (const bases of sides) {
    const ordered = [...bases].sort((a, b) => a[0] - b[0]);
    const aft = ordered[0];
    const fwd = ordered[ordered.length - 1];
    if (!aft || !fwd) continue;
    const side = Math.sign(fwd[2]) || 1;
    const bowY = sheerAt(r.bow.footX);
    for (const height of [l.height, l.lowerWireHeight]) {
      const middleX = (fwd[0] + r.bow.tipX) / 2;
      const points: Vec3[] = [
        [fwd[0], fwd[1] + height, fwd[2]],
        [middleX, sheerAt(middleX) + height, side * ((Math.abs(fwd[2]) + r.bow.tipZ) / 2 + 0.02)],
        height === l.height
          ? [r.bow.tipX, bowY + height, side * r.bow.tipZ]
          : [r.bow.footX, bowY + height, side * (r.bow.tipZ + r.bow.footZ) * 0.55],
      ];
      // The upper tube bends down to the deck; the lower one ends on its leg.
      if (height === l.height) {
        points.push(
          [r.bow.footX, bowY + height * 0.55, side * (r.bow.tipZ + r.bow.footZ) * 0.55],
          [r.bow.footX, bowY, side * r.bow.footZ],
        );
      }
      result.push(tube(points));
    }
    const deckY = boat.deck.cockpit.coamingTopY;
    const railY = aft[1] + l.height;
    result.push(
      tube([
        [aft[0], railY, aft[2]],
        [r.stern.cornerX + 0.08, railY, aft[2] - side * 0.02],
        [r.stern.cornerX, railY, aft[2] - side * 0.12],
        [r.stern.cornerX, railY, side * (r.stern.innerZ + 0.1)],
        [r.stern.cornerX, railY - 0.1, side * r.stern.innerZ],
        [r.stern.cornerX, deckY, side * r.stern.innerZ],
      ]),
    );
  }
  return result;
}
