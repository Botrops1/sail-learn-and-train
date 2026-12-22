import * as THREE from 'three';
import { yachtOutline } from '../model/marina';
import { cylinderBetween, finishYacht, painted, ROLE_PAINT } from './mooredYacht';
import { SCENE } from './sceneConfig';

type Point = [number, number, number];

/** A smooth surface through rows of points; `colourOf` paints each face by its row and column. */
function loft(rows: readonly Point[][], colourOf: (row: number, column: number) => string) {
  const columns = (rows[0] as Point[]).length;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3));
  const index: number[] = [];
  const faces: string[] = [];
  for (let r = 0; r + 1 < rows.length; r += 1) {
    for (let c = 0; c + 1 < columns; c += 1) {
      const a = r * columns + c;
      index.push(a, a + columns, a + columns + 1, a, a + columns + 1, a + 1);
      faces.push(colourOf(r, c));
    }
  }
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const flat = painted(geometry, '#ffffff');
  const colours = flat.getAttribute('color');
  const colour = new THREE.Color();
  faces.forEach((hex, f) => {
    colour.set(hex);
    for (let v = 0; v < 6; v += 1) colours.setXYZ(f * 6 + v, colour.r, colour.g, colour.b);
  });
  return flat;
}

const vec = (p: Point) => new THREE.Vector3(...p);

/** A thin rod or wire through points. */
function tube(points: readonly Point[], radius: number, colour: string, sides = 3) {
  return points.slice(1).map((p, i) => {
    return painted(cylinderBetween(vec(points[i] as Point), vec(p), radius, sides), colour);
  });
}

function block(from: Point, to: Point, colour: string) {
  const size = to.map((v, i) => v - (from[i] as number)) as Point;
  const box = new THREE.BoxGeometry(...size);
  box.translate(from[0] + size[0] / 2, from[1] + size[1] / 2, from[2] + size[2] / 2);
  return painted(box, colour);
}

/** Half the beam at the deck: a smooth curve through the corners the model collides with. */
export function deckHalfWidth(lengthM: number, beamM: number): (xM: number) => number {
  const corners = yachtOutline(lengthM, beamM).slice(3);
  const table = corners.map(([x, z]) => new THREE.Vector2(x, z)).sort((a, b) => a.x - b.x);
  const slopes = table.map((p, i) => {
    const before = table[i - 1];
    const after = table[i + 1];
    if (!before || !after) return null;
    const left = (p.y - before.y) / (p.x - before.x);
    const right = (after.y - p.y) / (after.x - p.x);
    return left * right <= 0 ? 0 : (2 * left * right) / (left + right);
  });
  return (xM) => {
    const x = Math.min(lengthM, Math.max(0, xM));
    let i = 0;
    while (i < table.length - 2 && x > (table[i + 1] as THREE.Vector2).x) i += 1;
    const a = table[i] as THREE.Vector2;
    const b = table[i + 1] as THREE.Vector2;
    const w = b.x - a.x;
    const t = (x - a.x) / w;
    const straight = (b.y - a.y) / w;
    const ma = slopes[i] ?? 1.5 * straight - 0.5 * (slopes[i + 1] ?? straight);
    const mb = slopes[i + 1] ?? 1.5 * straight - 0.5 * (slopes[i] ?? straight);
    const [t2, t3] = [t * t, t * t * t];
    const y =
      (2 * t3 - 3 * t2 + 1) * a.y +
      (t3 - 2 * t2 + t) * w * ma +
      (3 * t2 - 2 * t3) * b.y +
      (t3 - t2) * w * mb;
    return Math.min(beamM / 2, Math.max(0, y));
  };
}

/**
 * A moored yacht as she looks from close by (High detail): a modern cruiser with a sunken cockpit,
 * benches, a table and two wheels, a rounded cabin with windows and hatches, a sprayhood, guard
 * rails, winches, fenders and a full rig. Same frame, length and beam as `mooredYachtGeometry`.
 */
export function closeYachtGeometry(lengthM: number, beamM: number): THREE.BufferGeometry {
  const h = SCENE.harbour;
  const y = h.yacht;
  const c = h.closeYacht;
  const [L, B] = [lengthM, beamM];
  const deckY = h.hullAboveM;
  const half = deckHalfWidth(L, B);
  const role = ROLE_PAINT;
  const white = y.cabinColour;
  const parts: THREE.BufferGeometry[] = [];
  const sides = [1, -1] as const;

  // The hull: smooth from stern to bow, in bands of colour, with long dark windows in its side.
  const levels = [-h.hullBelowM, y.antifoulingTopM, y.stripeTopM, 0.62, 0.86, 1.06, 1.12, deckY];
  const bandColours = [role.bottom, role.stripe, role.hull, role.hull, role.hull, role.stripe];
  const stations = [...Array(c.stations + 1).keys()].map((i) => 1 - (1 - i / c.stations) ** 1.25);
  const hullPoint = (share: number, height: number, side: number, out = 0): Point => {
    const down = (deckY - height) / (deckY + h.hullBelowM);
    const x = share * L - c.bowRakeM * down * share ** 6;
    return [x, height, side * (half(share * L) * (1 - c.narrowing * down * down) + out)];
  };
  for (const side of sides) {
    parts.push(
      loft(
        levels.map((level) => stations.map((s) => hullPoint(s, level, side))),
        (row) => bandColours[row] ?? role.hull,
      ),
    );
    for (const [from, to] of c.portlights) {
      const at = [0, 0.5, 1].map((t) => from + (to - from) * t);
      parts.push(
        loft(
          [0.68, 0.84].map((level) => at.map((s) => hullPoint(s, level, side, 0.012))),
          () => y.windowColour,
        ),
      );
    }
  }
  parts.push(
    loft(
      levels.map((level) => [hullPoint(0, level, -1), hullPoint(0, level, 1)]),
      (row) => bandColours[row] ?? role.hull,
    ),
    // The bathing platform folded up in the stern, with its ladder.
    block([-0.02, 0.34, -B * 0.27], [0, 1.02, B * 0.27], white),
    ...tube(
      [
        [-0.05, 0.3, 0.16],
        [-0.05, 0.95, 0.16],
        [-0.05, 0.95, -0.16],
        [-0.05, 0.3, -0.16],
      ],
      0.016,
      y.rigColour,
      4,
    ),
  );

  // The deck round the cockpit's hole: a white edge, then the anti-slip or teak field.
  const well = { from: c.wellFrom * L, to: y.cabinFrom * L + 0.1, half: c.wellHalf * B };
  const xs = [...stations.map((s) => s * L), well.from, well.from + 1e-3, well.to, well.to + 1e-3];
  xs.sort((a, b) => a - b);
  const wellAt = (x: number) => (x > well.from && x <= well.to ? well.half : 0);
  for (const side of sides) {
    const row = (inset: number, lift: number) =>
      xs.map((x): Point => {
        const inner = Math.min(wellAt(x), half(x));
        return [x, deckY + lift, side * Math.max(inner, half(x) - inset)];
      });
    parts.push(
      loft([row(0, 0), row(0.13, 0.012), row(99, 0.03)], (r) => (r === 0 ? white : role.deck)),
      // The toe rail along the deck's edge.
      loft([row(0.01, 0), row(0.02, 0.07), row(0.055, 0.07), row(0.06, 0)], () => y.woodColour),
    );
  }

  // The cockpit: a planked floor, benches with cushions, a table, two wheels on their stands.
  const floorY = deckY - c.wellDeepM;
  const wall = (points: Point[]) => {
    parts.push(loft([points, points.map(([x, , z]): Point => [x, deckY + 0.03, z])], () => white));
  };
  wall([
    [well.from, floorY, -well.half],
    [well.from, floorY, well.half],
  ]);
  for (const side of sides) {
    wall([
      [well.from, floorY, side * well.half],
      [well.to, floorY, side * well.half],
    ]);
  }
  const planks = 9;
  parts.push(
    block([well.from, floorY - 0.02, -well.half], [well.to, floorY, well.half], c.seamColour),
  );
  for (let k = 0; k < planks; k += 1) {
    const w = (2 * well.half) / planks;
    const z = -well.half + k * w;
    parts.push(
      loft(
        [z + 0.012, z + w - 0.012].map((zz): Point[] => [
          [well.from, floorY + 0.004, zz],
          [well.to, floorY + 0.004, zz],
        ]),
        () => y.woodColour,
      ),
    );
  }
  const benchFrom = well.from + (well.to - well.from) * 0.36;
  for (const side of sides) {
    const span = (a: number, b: number): [number, number] =>
      side > 0 ? [a * well.half, b * well.half] : [-b * well.half, -a * well.half];
    const [z0, z1] = span(0.56, 1);
    const [q0, q1] = span(0.58, 0.96);
    parts.push(
      block([benchFrom, floorY, z0], [well.to, floorY + 0.4, z1], white),
      block([benchFrom + 0.05, floorY + 0.4, q0], [well.to - 0.1, floorY + 0.47, q1], role.canvas),
    );
    // The coaming the crew leans on, with its winches.
    const [k0, k1] = [well.half + 0.02, well.half + 0.3];
    const coaming = (x: number, rise: number): Point[] => [
      [x, deckY, side * k0],
      [x, deckY + rise, side * (k0 + 0.02)],
      [x, deckY + rise, side * (k1 - 0.08)],
      [x, deckY, side * k1],
    ];
    parts.push(
      loft(
        [
          coaming(well.from + 0.5, 0.02),
          coaming(well.from + 0.9, y.coamingM * 0.8),
          coaming(well.to, y.coamingM),
        ],
        () => white,
      ),
    );
    for (const x of [well.from + 1.35, well.to - 0.75]) {
      const drum = new THREE.CylinderGeometry(0.075, 0.1, 0.17, 10);
      drum.translate(x, deckY + y.coamingM * 0.9 + 0.08, side * (well.half + 0.14));
      parts.push(painted(drum, c.metalColour));
    }
    const wheelX = well.from + 0.75;
    const wheelZ = side * well.half * 0.56;
    const rim = new THREE.TorusGeometry(c.wheelM, 0.017, 4, 18).rotateY(Math.PI / 2);
    parts.push(
      block(
        [wheelX + 0.05, floorY, wheelZ - 0.1],
        [wheelX + 0.28, floorY + 0.86, wheelZ + 0.1],
        white,
      ),
      block(
        [wheelX + 0.02, floorY + 0.86, wheelZ - 0.16],
        [wheelX + 0.32, floorY + 0.98, wheelZ + 0.16],
        y.windowColour2,
      ),
      painted(rim.translate(wheelX, floorY + 0.82, wheelZ), c.metalColour),
    );
    for (let k = 0; k < 3; k += 1) {
      const a = (k * Math.PI) / 3 + 0.3;
      const [dy, dz] = [Math.sin(a) * c.wheelM, Math.cos(a) * c.wheelM];
      parts.push(
        ...tube(
          [
            [wheelX, floorY + 0.82 - dy, wheelZ - dz],
            [wheelX, floorY + 0.82 + dy, wheelZ + dz],
          ],
          0.009,
          c.metalColour,
        ),
      );
    }
  }
  const tableX = benchFrom + 0.35;
  parts.push(
    block([tableX, floorY + 0.6, -0.26], [well.to - 0.75, floorY + 0.65, 0.26], y.woodColour),
    block([tableX + 0.2, floorY, -0.06], [well.to - 0.95, floorY + 0.6, 0.06], white),
  );

  // The cabin: a low rounded roof that runs out on the foredeck, with a window band.
  const cabinX = (s: number) => y.cabinFrom * L + s * (c.cabinTo - y.cabinFrom) * L;
  const cabinHigh = (s: number) => y.cabinM * (1 - 0.94 * s ** 2.6);
  const cabinHalf = (s: number) => c.cabinHalf * B * (1 - 0.5 * s ** 2.2);
  const across = (q: number) => (1 - q ** 4) ** 0.25;
  const profile = [0, 0.35, 0.7, 0.88, 0.96, 0.992, 1];
  const section = (s: number): Point[] =>
    [
      ...profile.map((q) => [q, 1] as const),
      ...[...profile]
        .reverse()
        .slice(1)
        .map((q) => [q, -1] as const),
    ].map(([q, side]) => [
      cabinX(s) - 0.12 * q * (1 - s),
      deckY + cabinHigh(s) * q,
      side * cabinHalf(s) * across(q),
    ]);
  const cabinStations = [...Array(17).keys()].map((i) => i / 16);
  parts.push(loft(cabinStations.map(section), () => white));
  const back = section(0);
  parts.push(loft([back, back.map(([x, , z]): Point => [x, deckY, z])], () => white));
  for (const side of sides) {
    const pane = (s: number, q: number): Point => [
      cabinX(s) - 0.12 * q * (1 - s),
      deckY + cabinHigh(s) * q,
      side * (cabinHalf(s) * across(q) + 0.015),
    ];
    // The panes use the wall's own rows and stations, or they would cut into it.
    for (const [from, to] of c.cabinWindows) {
      const at = cabinStations.filter((s) => s >= from - 1e-6 && s <= to + 1e-6);
      parts.push(
        loft([at.map((s) => pane(s, 0.35)), at.map((s) => pane(s, 0.7))], () => y.windowColour),
      );
    }
    const rail = [0.2, 0.34, 0.48, 0.62].map((s): Point => {
      const [x, , z] = pane(s, 0.9);
      return [x, deckY + cabinHigh(s) * 0.93 + 0.07, z * 0.94];
    });
    parts.push(...tube(rail, 0.014, y.woodColour, 4));
  }
  const hatch = (x: number, top: number, size: number, z = 0) => {
    const [a, b] = [size / 2, size / 2 + 0.035];
    parts.push(
      block([x - b, top - 0.05, z - b], [x + b, top + 0.03, z + b], c.metalColour),
      block([x - a, top, z - a], [x + a, top + 0.045, z + a], y.windowColour),
    );
  };
  hatch(cabinX(0.36), deckY + cabinHigh(0.36), 0.42, 0.5);
  hatch(cabinX(0.36), deckY + cabinHigh(0.36), 0.42, -0.5);
  hatch(cabinX(0.72), deckY + cabinHigh(0.72), 0.5);
  hatch(0.87 * L, deckY + 0.03, 0.45);

  // The sprayhood: three hoops of canvas with clear windows in front.
  const hoop = (x: number, foot: number, top: number, wide: number): Point[] =>
    [...Array(11).keys()].map((k) => {
      const a = (Math.PI * k) / 10;
      const lift = Math.sin(a) ** 0.55;
      const z = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.7 * wide;
      return [x, foot + (top - foot) * lift, z];
    });
  const hoodX = y.cabinFrom * L;
  const roofY = deckY + y.cabinM;
  const wide = c.cabinHalf * B;
  parts.push(
    loft(
      [
        hoop(hoodX - 1.05, deckY + y.coamingM, roofY + 0.72, wide),
        hoop(hoodX - 0.45, deckY + y.coamingM, roofY + 0.78, wide),
        hoop(hoodX + 0.12, deckY + 0.35, roofY + 0.66, wide * 0.97),
        hoop(hoodX + 0.75, deckY + 0.4, roofY + 0.02, wide * 0.86),
      ],
      (row, k) => (row === 2 && k > 1 && k < 8 && k !== 4 ? y.windowColour2 : role.canvas),
    ),
  );
  if (L >= c.biminiFromM) {
    // A sun roof over the wheels on the longer ones.
    const roofTop = deckY + 1.75;
    const top = (x: number, dip: number): Point[] =>
      [-1, -0.6, 0, 0.6, 1].map((t) => [x, roofTop - 0.16 * t * t - dip, t * well.half * 1.05]);
    const [x0, x1] = [well.from + 0.25, well.from + 2.15];
    parts.push(loft([top(x0, 0.06), top((x0 + x1) / 2, 0), top(x1, 0.06)], () => role.canvas));
    for (const side of sides) {
      const z = side * well.half * 1.05;
      for (const x of [x0, x1]) {
        parts.push(
          ...tube(
            [
              [(x0 + x1) / 2, deckY + 0.05, z],
              [x, roofTop - 0.22, z],
            ],
            0.014,
            y.rigColour,
            4,
          ),
        );
      }
    }
  }

  // Guard rails: posts along the edge with two wires, and stainless frames at bow and stern.
  const posts = c.posts.map((s) => s * L);
  for (const side of sides) {
    const edge = (x: number, up: number): Point => [x, deckY + up, side * (half(x) - 0.07)];
    for (const x of posts) parts.push(...tube([edge(x, 0), edge(x, 0.62)], 0.013, y.rigColour, 4));
    for (const up of [0.33, 0.61]) {
      parts.push(
        ...tube(
          [0.05 * L, ...posts, 0.93 * L].map((x) => edge(x, up)),
          0.006,
          y.rigColour,
        ),
      );
    }
    const nose: Point = [L - 0.12, deckY + 0.7, side * 0.12];
    parts.push(
      ...tube(
        [edge(0.93 * L, 0), edge(0.93 * L, 0.66), edge(0.97 * L, 0.7), nose],
        0.016,
        y.rigColour,
        5,
      ),
      ...tube([nose, [L - 0.25, deckY, side * 0.06]], 0.016, y.rigColour, 5),
      ...tube(
        [
          edge(0.05 * L, 0),
          edge(0.05 * L, 0.64),
          edge(0.006 * L, 0.64),
          [0.08, deckY + 0.64, side * B * 0.24],
          [0.08, deckY, side * B * 0.24],
        ],
        0.016,
        y.rigColour,
        5,
      ),
    );
    for (const s of c.fenders) {
      const x = s * L;
      const fender = new THREE.CapsuleGeometry(0.11, 0.42, 3, 8);
      fender.translate(x, 0.72, side * (half(x) * 0.985 + 0.1));
      parts.push(
        painted(fender, s === c.fenders[1] ? role.stripe : c.fenderColour),
        ...tube([[x, 1.02, side * (half(x) + 0.08)], edge(x, 0.33)], 0.008, c.fenderColour),
      );
    }
    for (const x of [0.07 * L, 0.5 * L, 0.9 * L]) {
      const z = side * (half(x) - 0.17);
      parts.push(
        block(
          [x - 0.12, deckY + 0.03, z - 0.02],
          [x + 0.12, deckY + 0.09, z + 0.02],
          c.metalColour,
        ),
      );
    }
  }
  parts.push(
    // The anchor on its roller.
    block([L - 0.45, deckY + 0.03, -0.06], [L + 0.16, deckY + 0.1, 0.06], c.metalColour),
    block([L + 0.06, deckY - 0.22, -0.13], [L + 0.13, deckY + 0.05, 0.13], c.metalColour),
  );

  // The rig: a tapered mast with two pairs of spreaders, wires, the sail in its bag on the boom.
  const mastX = y.mastAt * L;
  const mastFoot = deckY + cabinHigh((y.mastAt - y.cabinFrom) / (c.cabinTo - y.cabinFrom)) - 0.05;
  const mastTop = deckY + y.mastShare * L;
  const mast = new THREE.CylinderGeometry(c.mastM[1], c.mastM[0], mastTop - mastFoot, 10, 1);
  mast.scale(1, 1, 0.72).translate(mastX, (mastTop + mastFoot) / 2, 0);
  const boomY = deckY + y.boomAboveM - 0.45;
  const boomEnd = mastX - y.boomShare * L - 0.3;
  const boom = new THREE.CylinderGeometry(0.075, 0.06, mastX - boomEnd, 8).rotateZ(-Math.PI / 2);
  boom.translate((mastX + boomEnd) / 2, boomY, 0);
  const bag = (t: number): Point[] => {
    const x = mastX - 0.12 - t * (mastX - boomEnd - 0.35);
    const high = 0.5 * (1 - t) ** 0.8 + 0.2;
    return [
      [x, boomY + 0.02, -0.1],
      [x, boomY + high * 0.5, -0.15 + 0.03 * t],
      [x, boomY + high, -0.05],
      [x, boomY + high, 0.05],
      [x, boomY + high * 0.5, 0.15 - 0.03 * t],
      [x, boomY + 0.02, 0.1],
    ];
  };
  const jibTop = deckY + 0.9 * y.mastShare * L;
  const stay = (t: number): Point => [
    L - 0.18 + (mastX + 0.12 - L + 0.18) * t,
    deckY + 0.28 + (jibTop - deckY - 0.28) * t,
    0,
  ];
  parts.push(
    painted(mast, y.rigColour),
    painted(boom, y.rigColour),
    loft([0, 0.12, 0.3, 0.55, 0.8, 1].map(bag), () => role.canvas),
    ...tube([stay(-0.012), stay(1)], y.wireRadiusM * 0.6, y.rigColour),
    ...tube(
      [
        [mastX - 0.12, mastTop - 0.05, 0],
        [0.18 * L, deckY + 3.2, 0],
      ],
      0.008,
      y.rigColour,
    ),
    ...tube(
      [
        [boomEnd + 1.2, boomY, 0],
        [hoodX - 0.2, roofY + 0.05, 0],
      ],
      0.014,
      c.fenderColour,
      4,
    ),
    ...tube(
      [
        [mastX - 1.3, boomY - 0.05, 0],
        [mastX - 0.12, mastFoot + 0.15, 0],
      ],
      0.022,
      y.rigColour,
      4,
    ),
    ...tube(
      [
        [mastX, mastTop, 0],
        [mastX, mastTop + 0.75, 0],
      ],
      0.006,
      y.rigColour,
    ),
  );
  // The jib rolled up on its stay: thickest a third of the way up; its drum below.
  const roll = [
    [0.004, 0.05],
    [0.05, 0.085],
    [0.3, 0.1],
    [0.7, 0.07],
    [0.97, 0.03],
  ] as const;
  roll.slice(1).forEach(([t, r], i) => {
    const [t0, r0] = roll[i] as readonly [number, number];
    const [a, b] = [vec(stay(t0)), vec(stay(t))];
    const piece = new THREE.CylinderGeometry(r, r0, a.distanceTo(b), 7, 1, true);
    piece.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        b.clone().sub(a).normalize(),
      ),
    );
    parts.push(painted(piece.translate(...a.add(b).multiplyScalar(0.5).toArray()), role.jib));
  });
  const drum = new THREE.CylinderGeometry(0.1, 0.1, 0.12, 10).translate(L - 0.18, deckY + 0.22, 0);
  parts.push(painted(drum, y.windowColour2));
  for (const side of sides) {
    parts.push(
      ...tube(
        [
          [0.18 * L, deckY + 3.2, 0],
          [0.12, deckY, side * B * 0.3],
        ],
        0.008,
        y.rigColour,
      ),
    );
    const chain: Point = [mastX - 0.35, deckY, side * (half(mastX) - 0.12)];
    const tips = c.spreaders.map((share, i): Point => {
      return [mastX - 0.42, deckY + y.mastShare * L * share, side * B * (0.27 - 0.06 * i)];
    });
    for (const tip of tips) {
      parts.push(...tube([[mastX, tip[1] - 0.06, 0], tip], 0.026, y.rigColour, 4));
    }
    const [low] = tips as [Point];
    parts.push(
      ...tube([chain, ...tips, [mastX, mastTop - 0.25, 0]], 0.008, y.rigColour),
      ...tube(
        [
          [chain[0] + 0.12, deckY, chain[2] * 0.97],
          [mastX, low[1] - 0.1, 0],
        ],
        0.008,
        y.rigColour,
      ),
      // Lazy jacks: the light lines that hold the sail's bag.
      ...tube(
        [
          [mastX - 1.2, boomY + 0.45, side * 0.1],
          [mastX - 0.1, low[1], side * 0.05],
        ],
        0.005,
        y.rigColour,
      ),
      ...tube(
        [
          [boomEnd + 1, boomY + 0.25, side * 0.08],
          [mastX - 0.1, low[1], side * 0.05],
        ],
        0.005,
        y.rigColour,
      ),
    );
  }
  if (L >= c.radarFromM) {
    const dome = new THREE.CylinderGeometry(0.26, 0.24, 0.2, 12);
    parts.push(painted(dome.translate(mastX + 0.36, deckY + 0.36 * y.mastShare * L, 0), white));
  }

  const geometry = finishYacht(parts);
  // Soft shade baked in where little sky is seen: deep in the cockpit and under the sprayhood.
  const position = geometry.getAttribute('position');
  const shade = geometry.getAttribute('shade');
  for (let i = 0; i < position.count; i += 1) {
    const [x, up, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    if (x < well.from - 0.01 || x > hoodX + 0.05 || Math.abs(z) > well.half + 0.01) continue;
    if (up > roofY) continue;
    const deep = Math.min(1, Math.max(0, (deckY + 0.05 - up) / c.wellDeepM));
    const under = Math.min(1, Math.max(0, (x - hoodX + 1.5) / 1.4));
    shade.setX(i, (1 - 0.32 * deep) * (1 - 0.45 * under));
  }
  return geometry;
}
