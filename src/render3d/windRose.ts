import * as THREE from 'three';
import type { AppState } from '../app/store';
import { roseNow, type RoseNow } from '../app/windRose';
import { boat, type BoatData } from '../model/boat';
import { pointOfSailArcs, type PointOfSail } from '../model/pointsOfSail';
import { requirePartId } from '../model/registry';
import { SCENE } from './sceneConfig';

const DEG = Math.PI / 180;

/** The words on the water: a course, or what blows. */
export type RoseWord = PointOfSail['id'] | 'wind';

export interface WindRoseView {
  /** In the boat's frame, level: it does not heel with her. */
  object: THREE.Group;
  /** `heightAt` is the water's: the ring lies on the drawn waves. `dim`: 1 by day, less at night. */
  update(
    state: AppState,
    shown: boolean,
    camera: THREE.Camera,
    heightAt: (dEastM: number, dNorthM: number) => number,
    dim: number,
  ): void;
  /** What is drawn now (for the browser checks). */
  shown(): RoseNow | null;
}

/** One corner of the drawing: how far out (shares of the radius), and at which angle from the wind. */
interface Corner {
  r: number;
  /** Clockwise from where the wind comes from, degrees; from the bow for the bow's mark. */
  angleDeg: number;
  fromBow?: true;
}

interface Name {
  word: RoseWord;
  /** Clockwise from where the wind comes from, degrees. */
  angleDeg: number;
  side: 'starboard' | 'port' | null;
}

/** Pure: the ring's radius, metres. */
export function roseRadiusM(data: BoatData = boat): number {
  return SCENE.windRose.radiusLengths * (data.hull.stemX - data.hull.transomX);
}

/** Pure: where each name lies. Run and the no-go zone, each in one piece round the wind's line, have one name. */
export function roseNames(): Name[] {
  const names: Name[] = [{ word: 'wind', angleDeg: 0, side: null }];
  for (const arc of pointOfSailArcs(0, 0)) {
    const { from, to } = span(arc);
    const single = arc.id === 'no_go' || arc.id === 'run';
    if (single && arc.side === 'port') continue;
    const angleDeg = arc.id === 'no_go' ? 0 : arc.id === 'run' ? 180 : (from + to) / 2;
    names.push({ word: arc.id, angleDeg, side: single ? null : arc.side });
  }
  return names;
}

/** Pure: the arc as a growing pair of angles. */
function span(arc: { fromBearingDeg: number; toBearingDeg: number }): { from: number; to: number } {
  const from = arc.fromBearingDeg;
  return { from, to: from + ((((arc.toBearingDeg - from) % 360) + 360) % 360) };
}

/** The words in white with a dark edge, one below the other, on one picture. */
function wordSheet(words: ReadonlyMap<RoseWord, string>) {
  const rowPx = 112;
  const fontPx = 76;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = rowPx * words.size;
  const ctx = canvas.getContext('2d');
  const boxes = new Map<RoseWord, { aspect: number; u: number; v0: number; v1: number }>();
  let row = 0;
  for (const [word, text] of words) {
    let widthPx = 1;
    if (ctx) {
      ctx.font = `700 ${fontPx}px system-ui, sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      widthPx = Math.min(canvas.width, Math.ceil(ctx.measureText(text).width) + 28);
      const y = (row + 0.5) * rowPx;
      ctx.lineWidth = 16;
      ctx.strokeStyle = 'rgba(6, 28, 46, 0.85)';
      ctx.strokeText(text, 14, y, canvas.width - 28);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, 14, y, canvas.width - 28);
    }
    boxes.set(word, {
      aspect: widthPx / rowPx,
      u: widthPx / canvas.width,
      v0: 1 - (row + 1) / words.size,
      v1: 1 - row / words.size,
    });
    row += 1;
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, boxes };
}

/** The red sector reaches this far to either side of the wind, degrees. */
export function noGoHalfDeg(): number {
  return boat.physics.display.pointsOfSail.find(({ id }) => id === 'no_go')?.toDeg ?? 0;
}

/**
 * The courses as a ring on the sea round the boat (PHASE_DESKTOP_SPEC 9): it stays with the wind while
 * she turns inside it. Two draw calls: the shapes and the words. The angles are the small map's
 * (`pointOfSailArcs`). A picture, not a tap target.
 */
export function buildWindRose(words: ReadonlyMap<RoseWord, string>): WindRoseView {
  const c = SCENE.windRose;
  const radius = roseRadiusM();
  /** Round the middle of the hull, not the mast. */
  const middleX = (boat.hull.stemX + boat.hull.transomX) / 2;

  // The shapes: every corner by its place from the wind, so that a turn only moves them.
  const corners: Corner[] = [];
  const index: number[] = [];
  /** Which arc a corner belongs to: its width and colour change when the arc lights up. */
  const arcs = pointOfSailArcs(0, 0).map((arc) => {
    const { from, to } = span(arc);
    const joined = arc.id === 'no_go' || arc.id === 'run';
    // Run and the no-go zone go on across the wind's line: no gap there.
    const a = from + (joined && (from === 0 || from === 180) ? 0 : c.gapDeg);
    const b = to - (joined && (to === 360 || to === 180) ? 0 : c.gapDeg);
    const steps = Math.max(1, Math.ceil((b - a) / c.segmentDeg));
    const first = corners.length;
    for (let i = 0; i <= steps; i += 1) {
      const angleDeg = a + ((b - a) * i) / steps;
      corners.push({ r: c.ring[0], angleDeg }, { r: c.ring[1], angleDeg });
      if (i < steps) {
        const k = first + i * 2;
        index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    return { id: arc.id, side: arc.side, first, end: corners.length };
  });
  const noGoDeg = noGoHalfDeg();
  const sectorFirst = corners.length;
  const across = Math.ceil((2 * noGoDeg) / c.segmentDeg);
  for (let row = 0; row <= c.noGo.rows; row += 1) {
    for (let i = 0; i <= across; i += 1) {
      const r = c.noGo.from + ((c.ring[0] - c.noGo.from) * row) / c.noGo.rows;
      corners.push({ r, angleDeg: -noGoDeg + (2 * noGoDeg * i) / across });
      if (row < c.noGo.rows && i < across) {
        const k = sectorFirst + row * (across + 1) + i;
        index.push(k, k + 1, k + across + 1, k + 1, k + across + 2, k + across + 1);
      }
    }
  }
  const sectorEnd = corners.length;
  /** A corner given along and across the wind's line. */
  const flat = (along: number, side: number, fromBow?: true): Corner => ({
    r: Math.hypot(along, side),
    angleDeg: Math.atan2(side, along) / DEG,
    ...(fromBow ? { fromBow } : {}),
  });
  const { tip, neck, tail, headHalf, shaftHalf, edge } = c.arrow;
  const arrowFirst = corners.length;
  // Twice: a light edge, and the arrow on it, or blue on blue water would not show.
  for (const e of [edge, 0]) {
    const first = corners.length;
    corners.push(flat(tip - e * 1.5, 0), flat(neck + e, headHalf + e * 2));
    corners.push(flat(neck + e, -headHalf - e * 2), flat(neck, shaftHalf + e));
    corners.push(flat(neck, -shaftHalf - e), flat(tail + e, shaftHalf + e));
    corners.push(flat(tail + e, -shaftHalf - e));
    index.push(...[0, 1, 2, 3, 5, 4, 4, 5, 6].map((k) => first + k));
  }
  const bowFirst = corners.length;
  corners.push(flat(c.bow.tip, 0, true));
  corners.push(flat(c.bow.base, c.bow.half, true), flat(c.bow.base, -c.bow.half, true));
  index.push(bowFirst, bowFirst + 1, bowFirst + 2);

  const material = (map: THREE.Texture | null) =>
    new THREE.MeshBasicMaterial({
      map,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    });
  const layer = (count: number, triangles: number[], map: THREE.Texture | null) => {
    const geometry = new THREE.BufferGeometry();
    const place = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    const colour = new THREE.BufferAttribute(new Float32Array(count * 4), 4);
    geometry.setAttribute('position', place);
    geometry.setAttribute('color', colour);
    geometry.setIndex(triangles);
    const mesh = new THREE.Mesh(geometry, material(map));
    mesh.userData.partId = requirePartId('env_wind');
    mesh.frustumCulled = false;
    mesh.raycast = () => undefined;
    return { mesh, place, colour };
  };
  const shapes = layer(corners.length, index, null);
  // After the see-through water and before the sails, which are see-through too.
  shapes.mesh.renderOrder = 0.5;

  const sheet = wordSheet(words);
  const names = roseNames();
  const letters = layer(
    names.length * 4,
    names.flatMap((_, i) => [0, 1, 2, 1, 3, 2].map((k) => i * 4 + k)),
    sheet.texture,
  );
  letters.mesh.renderOrder = 0.6;
  const uv = new Float32Array(names.length * 8);
  names.forEach(({ word }, i) => {
    const box = sheet.boxes.get(word) ?? { u: 1, v0: 0, v1: 1 };
    uv.set([0, box.v0, box.u, box.v0, 0, box.v1, box.u, box.v1], i * 8);
  });
  letters.mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));

  const object = new THREE.Group();
  object.name = 'windRose';
  object.add(shapes.mesh, letters.mesh);
  object.visible = false;

  const tint = new THREE.Color();
  const paint = (
    target: THREE.BufferAttribute,
    from: number,
    end: number,
    hex: string,
    alpha: number,
  ) => {
    tint.set(hex);
    for (let k = from; k < end; k += 1) target.setXYZW(k, tint.r, tint.g, tint.b, alpha);
  };

  let now: RoseNow | null = null;
  const isLit = (name: Name, { lit, side }: RoseNow) =>
    name.word === lit && (name.side === null || name.side === side);

  /** Colours and widths, only when another course lights up. */
  function light(rose: RoseNow): void {
    const { lit, side } = rose;
    const { colours, opacity } = c;
    for (const arc of arcs) {
      const on = arc.id === lit && (arc.side === side || arc.id === 'no_go' || arc.id === 'run');
      const [inner, outer] = on ? c.ringLit : c.ring;
      for (let k = arc.first; k < arc.end; k += 1) {
        const corner = corners[k];
        if (corner) corner.r = (k - arc.first) % 2 === 0 ? inner : outer;
      }
      if (arc.id === 'no_go') {
        paint(shapes.colour, arc.first, arc.end, colours.noGo, opacity.noGoRing);
      } else {
        paint(
          shapes.colour,
          arc.first,
          arc.end,
          on ? colours.lit : colours.ring,
          on ? opacity.lit : opacity.ring,
        );
      }
    }
    const stuck = lit === 'no_go';
    paint(
      shapes.colour,
      sectorFirst,
      sectorEnd,
      colours.noGo,
      stuck ? opacity.noGoLit : opacity.noGo,
    );
    const blue = (arrowFirst + bowFirst) / 2;
    paint(shapes.colour, arrowFirst, blue, colours.windEdge, opacity.lit);
    paint(shapes.colour, blue, bowFirst, colours.wind, opacity.lit);
    paint(shapes.colour, bowFirst, corners.length, colours.bow, opacity.lit);
    shapes.colour.needsUpdate = true;
    names.forEach((name, i) => {
      const on = isLit(name, rose);
      // The close reach is named only while she sails it: there is no room between its neighbours.
      const hidden = name.word === 'close_reach' && !on;
      const hex = on && name.word !== 'no_go' ? colours.lit : '#ffffff';
      paint(letters.colour, i * 4, i * 4 + 4, hex, hidden ? 0 : on ? 1 : opacity.name);
    });
    letters.colour.needsUpdate = true;
  }

  return {
    object,
    update(state, shown, camera, heightAt, dim) {
      object.visible = shown;
      if (!shown) return;
      const headingDeg = state.boat.headingDeg;
      const rose = roseNow(state);
      const turnDeg = rose.windFromBowDeg;
      if (rose.lit !== now?.lit || rose.side !== now.side) light(rose);
      now = rose;
      const north = Math.cos(headingDeg * DEG);
      const east = Math.sin(headingDeg * DEG);
      const height = (x: number, z: number) =>
        heightAt(x * east + z * north, x * north - z * east) + c.aboveM;
      corners.forEach((corner, k) => {
        const angle = (corner.angleDeg + (corner.fromBow ? 0 : turnDeg)) * DEG;
        const x = middleX + corner.r * radius * Math.cos(angle);
        const z = corner.r * radius * Math.sin(angle);
        shapes.place.setXYZ(k, x, height(x, z), z);
      });
      shapes.place.needsUpdate = true;

      // The words lie flat and face whoever looks: their line runs along the picture's width.
      const m = camera.matrixWorld.elements;
      const across2 = Math.hypot(m[0], m[2]) || 1;
      const rx = m[0] / across2;
      const rz = m[2] / across2;
      const eyeY = Math.max(0.1, camera.position.y);
      names.forEach((name, i) => {
        const angle = (name.angleDeg + turnDeg) * DEG;
        const dx = Math.cos(angle);
        const dz = Math.sin(angle);
        const on = isLit(name, rose);
        const h = (on ? c.lettersLit : c.letters) * radius;
        const w = h * (sheet.boxes.get(name.word)?.aspect ?? 1);
        const far = Math.hypot(
          camera.position.x - middleX - dx * radius,
          camera.position.z - dz * radius,
        );
        const stretch = Math.min(c.maxStretch, Math.hypot(far, eyeY) / eyeY);
        const half = (h * stretch) / 2;
        // Clear of the ring whichever way the word lies to it.
        const out =
          name.word === 'no_go'
            ? c.noGoNameAt * radius
            : name.word === 'wind'
              ? ((neck + tail) / 2) * radius
              : (c.ringLit[1] + c.clear) * radius +
                (Math.abs(dx * rx + dz * rz) * w) / 2 +
                Math.abs(dx * rz - dz * rx) * half;
        const x = middleX + dx * out;
        const y = height(x, dz * out);
        for (let corner = 0; corner < 4; corner += 1) {
          const a = (corner % 2 === 0 ? -w : w) / 2;
          const b = corner < 2 ? -half : half;
          letters.place.setXYZ(i * 4 + corner, x + rx * a + rz * b, y, dz * out + rz * a - rx * b);
        }
      });
      letters.place.needsUpdate = true;
      const strength = state.camera.preset === 'helm' ? c.onDeck : 1;
      for (const { mesh } of [shapes, letters]) {
        mesh.material.opacity = strength;
        mesh.material.color.setScalar(dim);
      }
    },
    shown: () => (object.visible ? now : null),
  };
}
