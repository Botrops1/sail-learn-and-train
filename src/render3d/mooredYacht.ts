import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { yachtOutline } from '../model/marina';
import { SCENE } from './sceneConfig';

/** A copy of `geometry` (position and normal only, not indexed) with every vertex painted `colour`: parts of one mesh get their colours from the vertices. */
export function painted(geometry: THREE.BufferGeometry, colour: string): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  for (const name of Object.keys(flat.attributes)) {
    if (name !== 'position' && name !== 'normal') flat.deleteAttribute(name);
  }
  flat.clearGroups();
  const c = new THREE.Color(colour);
  const count = flat.getAttribute('position').count;
  const colours = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) c.toArray(colours, i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return flat;
}

/** A cylinder from point `a` to point `b` (any frame). */
export function cylinderBetween(
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  sides = 8,
): THREE.BufferGeometry {
  const length = a.distanceTo(b);
  const geometry = new THREE.CylinderGeometry(radius, radius, length, sides);
  const direction = b.clone().sub(a).normalize();
  geometry.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction),
  );
  geometry.translate(...a.clone().add(b).multiplyScalar(0.5).toArray());
  return geometry;
}

type Point = [number, number, number];

/** Flat-shaded triangles from quads (corners in order), painted. */
function quads(list: readonly (readonly [Point, Point, Point, Point])[]): THREE.BufferGeometry {
  const positions = list.flatMap(([a, b, c, d]) => [a, b, c, a, c, d].flat());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** A box whose top is narrower and shorter than its foot (a cabin): x from … to, half-widths, heights. */
function tapered(
  foot: { from: number; to: number; half: number; y: number },
  top: { from: number; to: number; half: number; y: number },
): THREE.BufferGeometry {
  const ring = (r: typeof foot): [Point, Point, Point, Point] => [
    [r.from, r.y, -r.half],
    [r.from, r.y, r.half],
    [r.to, r.y, r.half],
    [r.to, r.y, -r.half],
  ];
  const a = ring(foot);
  const b = ring(top);
  const sides = [0, 1, 2, 3].map((i): [Point, Point, Point, Point] => {
    const j = (i + 1) % 4;
    return [a[i] as Point, a[j] as Point, b[j] as Point, b[i] as Point];
  });
  return quads([...sides, b]);
}

/** Colours of one moored yacht. */
export type YachtPaint = Record<keyof (typeof SCENE.harbour.yacht.paints)[number], string>;

/** Stand-in colours for the parts each yacht paints her own way: the shader puts the yacht's in. */
export const ROLE_PAINT = {
  hull: '#400000',
  stripe: '#004000',
  bottom: '#000040',
  canvas: '#404000',
  jib: '#004040',
  deck: '#400040',
} satisfies YachtPaint;

/**
 * One moored yacht in her own frame (x from the stern to the bow, y up, z to starboard), one
 * merged geometry with vertex colours. The hull is widest at the deck, where it is exactly the
 * outline the model collides with, and narrows below; the rest is a cabin with windows, a
 * cockpit, a sprayhood, a mast with its wires, a covered mainsail and a rolled-up jib.
 */
export function mooredYachtGeometry(
  lengthM: number,
  beamM: number,
  paint: YachtPaint,
): THREE.BufferGeometry {
  const h = SCENE.harbour;
  const y = h.yacht;
  const L = lengthM;
  const B = beamM;
  const deckY = h.hullAboveM;
  const parts: THREE.BufferGeometry[] = [];

  // The outline, with points added along a smooth curve between the model's corners. The curve
  // runs through every corner, so the length and the beam stay the model's.
  const corners = yachtOutline(L, B).map(([x, z]) => new THREE.Vector2(x, z));
  const half = Math.floor(corners.length / 2);
  const outline: THREE.Vector2[] = [];
  for (const side of [corners.slice(0, half + 1), corners.slice(half)]) {
    const curve = side.flatMap((p, i) => {
      const next = side[i + 1];
      if (!next) return [];
      const steps = [...Array(y.curveSteps).keys()].map((k) => k / y.curveSteps);
      return steps.map((t) => {
        // A straight run bulged outwards a little: fuller bows than three straight planks.
        const q = p.clone().lerp(next, t);
        const bulge = Math.sin(Math.PI * t) * y.bulge * B * (Math.min(p.x, next.x) > 0 ? 1 : 0.4);
        q.y += Math.sign(p.y + next.y) * bulge;
        q.y = Math.max(-B / 2, Math.min(B / 2, q.y));
        return q;
      });
    });
    outline.push(...curve);
  }
  outline.push(corners[corners.length - 1] as THREE.Vector2);

  /** The hull's section shrinks from the deck down. */
  const ring = (height: number): Point[] => {
    const down = (deckY - height) / (deckY + h.hullBelowM);
    const narrow = 1 - y.narrowing * down * down;
    const rake = y.bowRakeM * down;
    return outline.map((p) => [p.x - rake * Math.max(0, p.x / L) ** 3, height, p.y * narrow]);
  };
  const bands: [number, number, string][] = [
    [-h.hullBelowM, y.antifoulingTopM, paint.bottom],
    [y.antifoulingTopM, y.stripeTopM, paint.stripe],
    [y.stripeTopM, deckY - y.coveM - y.coveWidthM, paint.hull],
    [deckY - y.coveM - y.coveWidthM, deckY - y.coveM, paint.stripe],
    [deckY - y.coveM, deckY, paint.hull],
  ];
  for (const [from, to, colour] of bands) {
    const low = ring(from);
    const high = ring(to);
    const faces = low.map((_, i): [Point, Point, Point, Point] => {
      const j = (i + 1) % low.length;
      return [low[i] as Point, high[i] as Point, high[j] as Point, low[j] as Point];
    });
    parts.push(painted(toCreasedNormals(quads(faces), 0.7), colour));
  }
  const deckShape = new THREE.Shape(outline.map((p) => new THREE.Vector2(p.x, -p.y)));
  const deck = new THREE.ShapeGeometry(deckShape);
  deck.rotateX(-Math.PI / 2).translate(0, deckY, 0);
  parts.push(painted(deck, paint.deck));

  // The cabin with a long dark window on each side and one in front.
  const foot = { from: y.cabinFrom * L, to: y.cabinTo * L, half: (y.cabinWidth * B) / 2, y: deckY };
  const roof = {
    from: foot.from,
    to: foot.to - y.cabinSlopeM * 2,
    half: foot.half - y.cabinSlopeM / 2,
    y: deckY + y.cabinM,
  };
  parts.push(painted(tapered(foot, roof), y.cabinColour));
  const pane = (share: number, x: number, side: number): Point => [
    x,
    deckY + y.cabinM * share,
    side * (foot.half + (roof.half - foot.half) * share + 0.01),
  ];
  const [paneLow, paneHigh] = y.windowShare;
  const paneFrom = foot.from + 0.35;
  const paneTo = foot.to - 0.9;
  parts.push(
    painted(
      quads([
        [
          pane(paneLow, paneFrom, 1),
          pane(paneLow, paneTo + 0.35, 1),
          pane(paneHigh, paneTo, 1),
          pane(paneHigh, paneFrom + 0.1, 1),
        ],
        [
          pane(paneHigh, paneFrom + 0.1, -1),
          pane(paneHigh, paneTo, -1),
          pane(paneLow, paneTo + 0.35, -1),
          pane(paneLow, paneFrom, -1),
        ],
      ]),
      y.windowColour,
    ),
  );

  // The cockpit: a wooden floor between two low sides, and the sprayhood over its front.
  const cockpitFrom = y.cockpitFrom * L;
  const cockpitHalf = (y.cockpitWidth * B) / 2;
  parts.push(
    painted(
      quads([
        [
          [cockpitFrom, deckY + 0.01, -cockpitHalf],
          [cockpitFrom, deckY + 0.01, cockpitHalf],
          [foot.from, deckY + 0.01, cockpitHalf],
          [foot.from, deckY + 0.01, -cockpitHalf],
        ],
      ]),
      y.woodColour,
    ),
  );
  for (const side of [1, -1]) {
    const z = side * (cockpitHalf + 0.12);
    const coaming = tapered(
      { from: cockpitFrom + 0.4, to: foot.from, half: 0.14, y: deckY },
      { from: cockpitFrom + 0.6, to: foot.from, half: 0.09, y: deckY + y.coamingM },
    );
    parts.push(painted(coaming.translate(0, 0, z), y.cabinColour));
  }
  const hood: [Point, Point, Point, Point][] = [];
  const steps = 5;
  const hoodPoint = (k: number, aft: boolean): Point => {
    const angle = (Math.PI * k) / steps;
    const size = aft ? 1 : 0.72;
    return [
      aft ? foot.from - y.hoodM * 0.55 : foot.from + y.hoodM * 0.45,
      deckY + (aft ? 0.15 : y.cabinM) + Math.sin(angle) ** 0.6 * (aft ? y.hoodTopM : 0.12) * size,
      Math.cos(angle) * foot.half * (aft ? 1 : 0.94),
    ];
  };
  for (let k = 0; k < steps; k += 1) {
    hood.push([
      hoodPoint(k, true),
      hoodPoint(k, false),
      hoodPoint(k + 1, false),
      hoodPoint(k + 1, true),
    ]);
  }
  parts.push(painted(toCreasedNormals(quads(hood), 1.2), paint.canvas));

  // The mast, its spreaders and wires, the boom under its sail cover, the rolled-up jib.
  const mastX = y.mastAt * L;
  const mastTop = deckY + y.mastShare * L;
  const v = (x: number, yy: number, z: number) => new THREE.Vector3(x, yy, z);
  const boomY = deckY + y.boomAboveM;
  const spreaderY = deckY + y.mastShare * L * 0.52;
  const cover = new THREE.CylinderGeometry(y.coverM[0], y.coverM[1], y.boomShare * L, 6);
  cover
    .scale(1.5, 1, 0.8)
    .rotateZ(Math.PI / 2)
    .translate(mastX - (y.boomShare * L) / 2, boomY + y.coverM[1] * 0.8, 0);
  parts.push(
    painted(
      cylinderBetween(v(mastX, deckY, 0), v(mastX, mastTop, 0), h.mastRadiusM, 6),
      y.rigColour,
    ),
    painted(
      cylinderBetween(
        v(mastX, boomY, 0),
        v(mastX - y.boomShare * L - 0.15, boomY, 0),
        h.mastRadiusM,
        5,
      ),
      y.rigColour,
    ),
    painted(cover, paint.canvas),
    painted(
      cylinderBetween(
        v(L - 0.1, deckY, 0),
        v(mastX, deckY + 0.9 * y.mastShare * L, 0),
        y.jibRadiusM,
        5,
      ),
      paint.jib,
    ),
    painted(cylinderBetween(v(mastX, mastTop, 0), v(0.1, deckY, 0), y.wireRadiusM, 3), y.rigColour),
  );
  for (const side of [1, -1]) {
    const tip = v(mastX - 0.25, spreaderY, side * B * 0.3);
    parts.push(
      painted(cylinderBetween(v(mastX, spreaderY, 0), tip, y.wireRadiusM * 1.6, 3), y.rigColour),
      painted(
        cylinderBetween(v(mastX - 0.3, deckY, side * B * 0.46), tip, y.wireRadiusM, 3),
        y.rigColour,
      ),
      painted(cylinderBetween(tip, v(mastX, mastTop - 0.3, 0), y.wireRadiusM, 3), y.rigColour),
    );
  }
  return finishYacht(parts);
}

/** The parts as one mesh, with what the shader needs: windows, painted parts and baked shade. */
export function finishYacht(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const y = SCENE.harbour.yacht;
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('the yacht parts do not merge');
  // 1 on the cabin's windows: some of them are lit at night (`marina.ts`).
  const colours = merged.getAttribute('color');
  const window = new THREE.Color(y.windowColour).toArray().map(Math.fround);
  const panes = Array.from({ length: colours.count }, (_, i) =>
    window.every((value, k) => colours.getComponent(i, k) === value) ? 1 : 0,
  );
  merged.setAttribute('pane', new THREE.Float32BufferAttribute(panes, 1));
  // 1 … 6 on what differs from yacht to yacht (`ROLE_PAINT`); 0 on the rest.
  const roles = Object.values(ROLE_PAINT).map((hex) =>
    new THREE.Color(hex).toArray().map(Math.fround),
  );
  const role = Array.from(
    { length: colours.count },
    (_, i) =>
      1 + roles.findIndex((rgb) => rgb.every((value, k) => colours.getComponent(i, k) === value)),
  );
  merged.setAttribute('role', new THREE.Float32BufferAttribute(role, 1));
  merged.setAttribute(
    'shade',
    new THREE.Float32BufferAttribute(
      role.map(() => 1),
      1,
    ),
  );
  return merged;
}
