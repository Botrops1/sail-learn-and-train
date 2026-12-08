import * as THREE from 'three';
import type { AppState } from '../app/store';
import { area, type AreaData } from '../model/area';
import type { RealSeamark, SeamarkKind } from '../model/realArea';
import { requirePartId } from '../model/registry';
import { depthAt } from '../model/seabed';
import { lightOn, lightsLit, markLightColour, markPartId, marksNear } from '../model/seamarks';
import { SCENE } from './sceneConfig';

export interface SeamarksView {
  /** Added to the world group; each mark is placed relative to the boat. */
  object: THREE.Group;
  /** Builds and removes marks as the boat moves, places them, and lights them in their rhythm. */
  update(
    state: AppState,
    heightAt: (dEastM: number, dNorthM: number) => number,
    sunElevationDeg: number,
  ): void;
  /** The built marks of one kind, nearest the boat first (the test hook). */
  builtOfKind(kind: SeamarkKind): THREE.Object3D[];
  /** How many marks are built now. */
  count(): number;
  /** How many lights are showing now (the test hook). */
  lightsShowing(): number;
}

type Colour = keyof typeof SCENE.seamarks.colours;

interface Built {
  mark: RealSeamark;
  root: THREE.Group;
  /** A buoy floats on the water; a beacon or tower stands still. */
  floats: boolean;
  /** The X topmark turns to face the boat. */
  cross: THREE.Object3D | null;
  light: THREE.Object3D | null;
  glow: THREE.Sprite | null;
  distanceM: number;
}

/**
 * The real area's sea marks in 3D (PHASE_REAL_AREA_SPEC 9.3), IALA region A: lateral cans and
 * cones, cardinal, danger and safe water pillars, special marks, beacons and light towers, built
 * within 1 km of the boat. A light shows only at night, in its own rhythm. Each mark is tappable
 * and opens its Learn entry. The world group's local x is north and z is east.
 */
export function buildSeamarks(areaData: AreaData = area): SeamarksView {
  const c = SCENE.seamarks;
  const object = new THREE.Group();
  object.name = 'seamarks';
  const built = new Map<RealSeamark, Built>();
  let checkedAt: { e: number; n: number } | null = null;

  // Shared unit shapes, each standing on y = 0 (made once, kept with the scene).
  const cylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 16).translate(0, 0.5, 0);
  const cone = new THREE.CylinderGeometry(0, 0.5, 1, 16).translate(0, 0.5, 0);
  const sphere = new THREE.SphereGeometry(0.5, 12, 8);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const quarters = [0, 1, 2, 3].map((i) =>
    new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, false, (i * Math.PI) / 2, Math.PI / 2).translate(
      0,
      0.5,
      0,
    ),
  );
  const materials = new Map<Colour, THREE.MeshStandardMaterial>();
  const material = (colour: Colour) => {
    let found = materials.get(colour);
    if (!found) {
      found = new THREE.MeshStandardMaterial({ color: c.colours[colour], roughness: c.roughness });
      materials.set(colour, found);
    }
    return found;
  };
  const glowTexture = (() => {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.25, 'rgba(255,255,255,0.6)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    }
    return new THREE.CanvasTexture(canvas);
  })();
  type LightColour = keyof typeof SCENE.seamarks.lightColours;
  const lightMaterials = new Map<
    LightColour,
    { core: THREE.Material; glow: THREE.SpriteMaterial }
  >();
  const lightMaterial = (colour: LightColour) => {
    let found = lightMaterials.get(colour);
    if (!found) {
      found = {
        core: new THREE.MeshBasicMaterial({ color: c.lightColours[colour], fog: false }),
        glow: new THREE.SpriteMaterial({
          map: glowTexture,
          color: c.lightColours[colour],
          blending: THREE.AdditiveBlending,
          depthTest: true,
          depthWrite: false,
          fog: false,
        }),
      };
      lightMaterials.set(colour, found);
    }
    return found;
  };

  /** A mesh of a unit shape, scaled and placed with its foot at y. */
  const part = (
    geometry: THREE.BufferGeometry,
    colour: Colour,
    width: number,
    height: number,
    y: number,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material(colour));
    mesh.scale.set(width, height, width);
    mesh.position.y = y;
    return mesh;
  };
  /** Bands from the bottom up between y0 and y1. */
  const bands = (
    group: THREE.Group,
    colours: Colour[],
    y0: number,
    y1: number,
    width: number,
  ): void => {
    const h = (y1 - y0) / colours.length;
    colours.forEach((colour, i) => group.add(part(cylinder, colour, width, h, y0 + i * h)));
  };
  /** A cone of the cardinal topmark: point up or down, its base at y (up) or its top at y (down). */
  const cardinalCone = (group: THREE.Group, up: boolean, y: number): void => {
    const k = c.cardinalCone;
    const mesh = part(cone, 'black', k.baseM, k.heightM, y);
    if (!up) {
      mesh.rotation.x = Math.PI;
      mesh.position.y = y + k.heightM;
    }
    group.add(mesh);
  };
  /** The topmark of a kind standing on y; returns its top. */
  const topmark = (
    group: THREE.Group,
    kind: SeamarkKind,
    y: number,
  ): { top: number; cross: THREE.Object3D | null } => {
    const k = c.cardinalCone;
    switch (kind) {
      case 'port':
        group.add(part(cylinder, 'red', c.can.topmarkM, c.can.topmarkM, y));
        return { top: y + c.can.topmarkM, cross: null };
      case 'starboard':
        group.add(part(cone, 'green', c.cone.topmarkM, c.cone.topmarkM, y));
        return { top: y + c.cone.topmarkM, cross: null };
      case 'north':
      case 'south':
      case 'east':
      case 'west': {
        // Lower and upper cone: north both up, south both down, east base to base, west point to point.
        const lowerUp = kind === 'north' || kind === 'west';
        const upperUp = kind === 'north' || kind === 'east';
        cardinalCone(group, lowerUp, y);
        cardinalCone(group, upperUp, y + k.heightM + k.gapM);
        return { top: y + 2 * k.heightM + k.gapM, cross: null };
      }
      case 'danger': {
        const b = c.ballM;
        group.add(part(sphere, 'black', b, b, y + b / 2));
        group.add(part(sphere, 'black', b, b, y + b * 1.5 + k.gapM));
        return { top: y + 2 * b + k.gapM, cross: null };
      }
      case 'safe':
        group.add(part(sphere, 'red', c.ballM, c.ballM, y + c.ballM / 2));
        return { top: y + c.ballM, cross: null };
      case 'special': {
        const cross = new THREE.Group();
        cross.position.y = y + c.cross.lengthM / 2;
        for (const angle of [Math.PI / 4, -Math.PI / 4]) {
          const bar = new THREE.Mesh(box, material('yellow'));
          bar.scale.set(c.cross.thicknessM, c.cross.lengthM, c.cross.thicknessM);
          bar.rotation.z = angle;
          cross.add(bar);
        }
        group.add(cross);
        return { top: y + c.cross.lengthM, cross };
      }
      case 'light':
        return { top: y, cross: null };
    }
  };
  const bandColours = (kind: SeamarkKind): Colour[] => {
    switch (kind) {
      case 'north':
        return ['yellow', 'black'];
      case 'south':
        return ['black', 'yellow'];
      case 'east':
        return ['black', 'yellow', 'black'];
      case 'west':
        return ['yellow', 'black', 'yellow'];
      case 'danger':
        return ['black', 'red', 'black'];
      case 'port':
        return ['red'];
      case 'starboard':
        return ['green'];
      default:
        return ['yellow'];
    }
  };

  const build = (mark: RealSeamark): Built => {
    const root = new THREE.Group();
    root.name = `seamark_${mark.kind}`;
    const { kind, shape } = mark;
    const gap = 0.1;
    let bodyTop: number;
    if (shape === 'buoy') {
      const f = c.floatDepthM;
      if (kind === 'port' || kind === 'special') {
        root.add(
          part(cylinder, kind === 'port' ? 'red' : 'yellow', c.can.diameterM, c.can.heightM, -f),
        );
        bodyTop = c.can.heightM - f;
      } else if (kind === 'starboard') {
        root.add(part(cone, 'green', c.cone.baseM, c.cone.heightM, -f));
        bodyTop = c.cone.heightM - f;
      } else {
        const p = c.pillar;
        root.add(
          part(
            cylinder,
            kind === 'safe' ? 'red' : (bandColours(kind)[0] ?? 'yellow'),
            p.floatDiameterM,
            p.floatHeightM,
            -f,
          ),
        );
        const y0 = p.floatHeightM - f;
        if (kind === 'safe') {
          quarters.forEach((q, i) =>
            root.add(part(q, i % 2 === 0 ? 'red' : 'white', p.diameterM, p.heightM, y0)),
          );
        } else {
          bands(root, bandColours(kind), y0, y0 + p.heightM, p.diameterM);
        }
        bodyTop = y0 + p.heightM;
      }
    } else {
      // A beacon or tower: from its foot (the bottom in water, the ground on land) to its height
      // above the water or the ground (decided in the M128 PR).
      const depth = depthAt(mark.eastM, mark.northM, areaData);
      const foot = -depth;
      const base = Math.max(0, foot);
      const tower = shape === 'light';
      const h = tower ? c.tower.heightM : c.beacon.heightM;
      const d = tower ? c.tower.diameterM : c.beacon.diameterM;
      const colours: Colour[] = tower ? ['white'] : bandColours(kind);
      if (foot < base) root.add(part(cylinder, colours[0] ?? 'white', d, base - foot, foot));
      bands(root, colours, base, base + h, d);
      bodyTop = base + h;
      if (tower) {
        root.add(part(cylinder, 'black', c.tower.lanternM, c.tower.lanternM, bodyTop));
      }
    }
    const tm = topmark(root, kind, bodyTop + (kind === 'light' ? 0 : gap));
    let top = tm.top;
    let light: THREE.Object3D | null = null;
    let glow: THREE.Sprite | null = null;
    const colour = markLightColour(mark);
    if (mark.light && colour) {
      const lm = lightMaterial(colour);
      light = new THREE.Group();
      const y =
        kind === 'light' ? bodyTop + c.tower.lanternM + c.lightM / 2 : top + gap + c.lightM / 2;
      light.position.y = y;
      const core = new THREE.Mesh(sphere, lm.core);
      core.scale.setScalar(c.lightM);
      glow = new THREE.Sprite(lm.glow);
      glow.scale.setScalar(c.glowM);
      glow.userData = { noPick: true };
      light.add(core, glow);
      light.visible = false;
      root.add(light);
      top = Math.max(top, y);
    }
    root.userData = { partId: requirePartId(markPartId(kind)), hitPoints: [[0, top, 0]] };
    object.add(root);
    return { mark, root, floats: shape === 'buoy', cross: tm.cross, light, glow, distanceM: 0 };
  };

  return {
    object,
    update(state, heightAt, sunElevationDeg) {
      const { eastM, northM } = state.boat;
      if (!checkedAt || Math.hypot(eastM - checkedAt.e, northM - checkedAt.n) > c.recheckM) {
        checkedAt = { e: eastM, n: northM };
        for (const mark of marksNear(areaData, eastM, northM, c.buildM)) {
          if (!built.has(mark)) built.set(mark, build(mark));
        }
        for (const [mark, b] of built) {
          if (Math.hypot(mark.eastM - eastM, mark.northM - northM) > c.removeM) {
            object.remove(b.root);
            built.delete(mark);
          }
        }
      }
      const lit = lightsLit(sunElevationDeg);
      for (const b of built.values()) {
        const dE = b.mark.eastM - eastM;
        const dN = b.mark.northM - northM;
        b.distanceM = Math.hypot(dE, dN);
        b.root.position.set(dN, b.floats ? heightAt(dE, dN) : 0, dE);
        if (b.cross) b.cross.rotation.y = Math.atan2(dN, dE);
        // The glow grows with distance so a far light still shows (decided in the M128 PR).
        if (b.glow) b.glow.scale.setScalar(Math.max(c.glowM, c.glowPerM * b.distanceM));
        if (b.light && b.mark.light)
          b.light.visible = lit && lightOn(b.mark.light, state.rig.timeS);
      }
    },
    count: () => built.size,
    lightsShowing: () => [...built.values()].filter((b) => b.light?.visible).length,
    builtOfKind(kind) {
      return [...built.values()]
        .filter((b) => b.mark.kind === kind)
        .sort((a, b) => a.distanceM - b.distanceM)
        .map((b) => b.root);
    },
  };
}
