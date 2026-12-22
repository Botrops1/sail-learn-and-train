import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Detail } from '../../model/settings';
import { SCENE } from '../sceneConfig';
import { dressCrew, type FigureLook } from './figureLooks';
import { clothShading, glossOf, softShade, type Ball } from './figureShading';

/**
 * The captain: the owner's mockup (docs/mockups/sailor-draft.html) ported to one skinned mesh
 * with vertex colours (PHASE_PEOPLE_SPEC 7.6). The mockup's group tree is built first, at rest
 * and with the figure's root at the origin; each joint group becomes a bone and every part is
 * baked into one geometry, weighted fully to the nearest joint above it. He is 1.75 m tall
 * without his cap, stands on y = 0 and faces +z (the mockup's frame; `figure.ts` turns him). The
 * crew share his body and joints and are dressed by `figureLooks.ts`.
 */

export const BONE_NAMES = [
  'root',
  'torso',
  'neck',
  'browHolder_l',
  'brow_l',
  'browHolder_r',
  'brow_r',
  'shoulder_l',
  'elbow_l',
  'shoulder_r',
  'elbow_r',
  'hip_l',
  'knee_l',
  'ankle_l',
  'hip_r',
  'knee_r',
  'ankle_r',
] as const;
export type BoneName = (typeof BONE_NAMES)[number];

export interface FigureMesh {
  mesh: THREE.SkinnedMesh;
  bones: Record<BoneName, THREE.Bone>;
}

export interface Section {
  y: number;
  rx: number;
  rz: number;
  x?: number;
  z?: number;
}
export type Vec3Tuple = [number, number, number];

const X_AXIS = new THREE.Vector3(1, 0, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const HANDS = SCENE.people.hands;

function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Linear value of a section field at height y. */
function secAt(secs: readonly Section[], y: number, key: 'rx' | 'rz' | 'z'): number {
  for (let i = 1; i < secs.length; i += 1) {
    const a = secs[i - 1];
    const b = secs[i];
    if (!a || !b) continue;
    if (y <= b.y || i === secs.length - 1) {
      const t = Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y || 1)));
      const av = a[key] ?? 0;
      return av + ((b[key] ?? 0) - av) * t;
    }
  }
  return 0;
}

export function buildFigureMesh(detail: Detail, wear: FigureLook): FigureMesh {
  const low = detail === 'low';
  const C = { ...SCENE.people.colours, ...wear.colours };
  const { captain } = wear;
  const D = SCENE.people.body;
  const HD = SCENE.people.head;
  const hipY = D.ankleY + D.shin + D.thigh;

  /** At Low half the segments, rounded up, but not below `min` (7.6 rule 7); the crew have fewer than the captain. */
  const share = low ? 0.5 : captain ? 1 : SCENE.people.crew.segments;
  const seg = (n: number, min: number) => (share < 1 ? Math.max(min, Math.ceil(n * share)) : n);
  const sphere = (r: number, w: number, h: number) =>
    new THREE.SphereGeometry(r, seg(w, 6), seg(h, 3));
  const cylinder = (
    rt: number,
    rb: number,
    h: number,
    radial: number,
    open: boolean,
    thetaStart: number,
    thetaLength: number,
  ) => new THREE.CylinderGeometry(rt, rb, h, seg(radial, 6), 1, open, thetaStart, thetaLength);
  const torus = (r: number, tube: number, tubeSeg: number, round: number) =>
    new THREE.TorusGeometry(r, tube, seg(tubeSeg, 3), seg(round, 6));

  /** A joint or plain group; a joint carries the name of its bone. */
  const pivot = (parent: THREE.Object3D, pos: Vec3Tuple = [0, 0, 0], bone?: BoneName) => {
    const g = new THREE.Group();
    g.position.set(...pos);
    if (bone) g.userData.bone = bone;
    parent.add(g);
    return g;
  };
  const add = (
    parent: THREE.Object3D,
    geom: THREE.BufferGeometry,
    colour: number,
    pos: Vec3Tuple = [0, 0, 0],
    rot: Vec3Tuple = [0, 0, 0],
    scl: Vec3Tuple = [1, 1, 1],
  ) => {
    const m = new THREE.Mesh(geom);
    m.position.set(...pos);
    m.rotation.set(...rot);
    m.scale.set(...scl);
    m.userData.colour = colour;
    parent.add(m);
    return m;
  };

  /**
   * A smooth body part lofted through oval cross-sections, bottom first. Each section is
   * { y, rx, rz, x?, z? } (half width, half depth, centre offset).
   */
  const loft = (
    secs: readonly Section[],
    radialWanted: number,
    caps: { top?: boolean; bottom?: boolean } = {},
  ) => {
    const radial = seg(radialWanted, 6);
    const pos: number[] = [];
    const idx: number[] = [];
    for (const s of secs) {
      for (let j = 0; j < radial; j += 1) {
        const a = (j / radial) * Math.PI * 2;
        pos.push((s.x ?? 0) + Math.sin(a) * s.rx, s.y, (s.z ?? 0) + Math.cos(a) * s.rz);
      }
    }
    for (let i = 0; i < secs.length - 1; i += 1) {
      for (let j = 0; j < radial; j += 1) {
        const a = i * radial + j;
        const b = i * radial + ((j + 1) % radial);
        const c = a + radial;
        const d = b + radial;
        idx.push(a, b, c, b, d, c);
      }
    }
    const addCap = (s: Section, top: boolean) => {
      const base = pos.length / 3;
      pos.push(s.x ?? 0, s.y, s.z ?? 0);
      for (let j = 0; j < radial; j += 1) {
        const a = (j / radial) * Math.PI * 2;
        pos.push((s.x ?? 0) + Math.sin(a) * s.rx, s.y, (s.z ?? 0) + Math.cos(a) * s.rz);
      }
      for (let j = 0; j < radial; j += 1) {
        const p = base + 1 + j;
        const q = base + 1 + ((j + 1) % radial);
        if (top) idx.push(base, p, q);
        else idx.push(base, q, p);
      }
    };
    const first = secs[0];
    const last = secs[secs.length - 1];
    if (caps.top && last) addCap(last, true);
    if (caps.bottom && first) addCap(first, false);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };

  /* ---------- the head: an egg with a narrower jaw ---------- */
  const headPoint = (d: THREE.Vector3) => {
    const k = d.y < 0 ? Math.pow(-d.y, 1.3) : 0;
    return new THREE.Vector3(
      HD.a * d.x * (1 - 0.22 * k),
      HD.b * d.y,
      HD.c * d.z * (1 - 0.16 * k) + 0.012 * k * Math.max(d.z, 0),
    );
  };
  const headNormal = (d: THREE.Vector3) => {
    const k = d.y < 0 ? Math.pow(-d.y, 1.3) : 0;
    return new THREE.Vector3(
      d.x / (HD.a * (1 - 0.22 * k)),
      d.y / HD.b,
      d.z / (HD.c * (1 - 0.16 * k)),
    ).normalize();
  };
  /** Direction on the head from an angle round it (0 = front, + = his left) and a height e. */
  const dirOf = (alpha: number, e: number) => {
    const rho = Math.sqrt(Math.max(0, 1 - e * e));
    return new THREE.Vector3(Math.sin(alpha) * rho, e, Math.cos(alpha) * rho);
  };
  const headGeometry = () => {
    const g = sphere(1, 26, 18);
    const p = g.attributes.position;
    const n = g.attributes.normal;
    if (!p || !n) throw new Error('figureMesh: sphere without attributes');
    const d = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 1) {
      d.set(p.getX(i), p.getY(i), p.getZ(i)).normalize();
      const q = headPoint(d);
      const m = headNormal(d);
      p.setXYZ(i, q.x, q.y, q.z);
      n.setXYZ(i, m.x, m.y, m.z);
    }
    return g;
  };

  const figure = new THREE.Group();
  figure.userData.bone = 'root';
  const rnd = rng(11);

  /* ---------- torso: the jacket body, one smooth shape ---------- */
  const TS: Section[] = [
    { y: -0.105, rx: 0.176, rz: 0.12 },
    { y: -0.1, rx: 0.184, rz: 0.127 },
    { y: 0.02, rx: 0.176, rz: 0.12 },
    { y: 0.14, rx: 0.152, rz: 0.108 },
    { y: 0.28, rx: 0.172, rz: 0.122, z: 0.004 },
    { y: 0.4, rx: 0.186, rz: 0.12 },
    { y: 0.45, rx: 0.188, rz: 0.108 },
    { y: 0.487, rx: 0.168, rz: 0.094 },
    { y: 0.515, rx: 0.125, rz: 0.082 },
    { y: 0.55, rx: 0.07, rz: 0.062 },
  ];
  /** Front surface of the torso at sideways x and height y. */
  const surfZ = (x: number, y: number) => {
    const rx = secAt(TS, y, 'rx');
    const rz = secAt(TS, y, 'rz');
    const z0 = secAt(TS, y, 'z');
    return z0 + rz * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2));
  };

  /* ---------- legs: hip, knee, ankle on each side (+x is his left) ---------- */
  const shin = wear.shorts ? C.skin : C.trousers;
  for (const side of [1, -1] as const) {
    const s = side === 1 ? 'l' : 'r';
    const hip = pivot(figure, [side * 0.09, hipY, 0], `hip_${s}`);
    add(hip, sphere(0.076, 12, 8), C.trousers);
    add(
      hip,
      loft(
        [
          { y: -0.45, rx: 0.062, rz: 0.066 },
          { y: -0.3, rx: 0.072, rz: 0.078 },
          { y: -0.12, rx: 0.082, rz: 0.088 },
          { y: 0, rx: 0.074, rz: 0.08 },
        ],
        14,
      ),
      C.trousers,
    );
    const knee = pivot(hip, [0, -D.thigh, 0], `knee_${s}`);
    add(knee, sphere(0.062, 12, 8), shin);
    add(
      knee,
      loft(
        [
          { y: -0.4, rx: 0.05, rz: 0.054 },
          { y: -0.28, rx: 0.056, rz: 0.06 },
          { y: -0.12, rx: 0.064, rz: 0.068 },
          { y: 0, rx: 0.062, rz: 0.064 },
        ],
        14,
        { bottom: true },
      ),
      shin,
    );
    const ankle = pivot(knee, [0, -D.shin, 0], `ankle_${s}`);
    add(ankle, sphere(1, 12, 8), C.shoe, [0, -0.04, 0.05], [0, 0, 0], [0.05, 0.045, 0.13]); // leather deck shoe
    add(ankle, sphere(1, 12, 6), C.sole, [0, -0.07, 0.052], [0, 0, 0], [0.053, 0.012, 0.136]); // pale sole
  }

  const torso = pivot(figure, [0, hipY, 0], 'torso');
  add(
    torso,
    loft(
      [
        { y: -0.14, rx: 0.15, rz: 0.105 },
        { y: -0.04, rx: 0.16, rz: 0.112 },
      ],
      18,
    ),
    C.trousers,
  ); // pelvis under the jacket
  add(torso, loft(TS, 22, { top: true, bottom: true }), C.jacket);

  // epaulettes with four gold bars: a captain
  for (const side of captain ? ([1, -1] as const) : []) {
    const ep = pivot(torso, [side * 0.143, 0.523, 0]);
    ep.rotation.z = -side * 0.2;
    add(ep, new THREE.BoxGeometry(0.1, 0.01, 0.056), C.capBand);
    for (let i = 0; i < 4; i += 1) {
      add(ep, new THREE.BoxGeometry(0.009, 0.014, 0.058), C.gold, [
        side * (-0.022 + i * 0.018),
        0.001,
        0,
      ]);
    }
  }

  // neck
  const neck = pivot(torso, [0, D.neckUp, 0], 'neck');
  add(
    neck,
    loft(
      [
        { y: -0.05, rx: 0.052, rz: 0.054 },
        { y: 0.07, rx: 0.05, rz: 0.052 },
      ],
      14,
    ),
    C.skin,
  );

  // jacket details: a zip on its strip of cloth, pockets, a ribbed hem and a stand-up collar
  const strip = (width: number, thick: number, colour: number, rows: number) => {
    const y0 = -0.095;
    const y1 = 0.5;
    const step = (y1 - y0) / rows;
    for (let i = 0; i < rows; i += 1) {
      const from = y0 + i * step;
      const za = surfZ(0, from);
      const zb = surfZ(0, from + step);
      add(
        torso,
        new THREE.BoxGeometry(width, Math.hypot(step, zb - za) + 0.002, thick),
        colour,
        [0, from + step / 2, (za + zb) / 2 + thick / 2 - 0.001],
        [Math.atan2(zb - za, step), 0, 0],
      );
    }
  };
  strip(0.034, 0.005, C.jacketLight, low ? 6 : 12);
  strip(0.008, 0.009, C.zip, low ? 6 : 12);
  add(torso, new THREE.BoxGeometry(0.009, 0.03, 0.006), C.zip, [0, 0.462, surfZ(0, 0.47) + 0.012]);
  const patch = (x: number, y: number, w: number, h: number, colour: number, out: number) =>
    add(
      torso,
      new THREE.BoxGeometry(w, h, 0.008),
      colour,
      [x, y, surfZ(x, y) + out],
      [0, Math.atan2(surfZ(x - 0.02, y) - surfZ(x + 0.02, y), 0.04), 0],
    );
  for (const side of [1, -1] as const) {
    patch(side * 0.088, 0.045, 0.078, 0.028, C.jacketLight, 0.002);
    patch(side * 0.088, 0.034, 0.012, 0.012, C.gold, 0.005); // the flap's button
  }
  patch(0.085, 0.33, 0.066, 0.02, C.jacketLight, 0.001); // chest pocket
  if (captain) patch(-0.085, 0.345, 0.05, 0.014, C.gold, 0.001); // the name bar
  add(
    torso,
    loft(
      [
        { y: -0.112, rx: 0.18, rz: 0.124 },
        { y: -0.108, rx: 0.187, rz: 0.13 },
        { y: -0.078, rx: 0.184, rz: 0.128 },
        { y: -0.074, rx: 0.176, rz: 0.12 },
      ],
      22,
    ),
    C.trim,
  );
  add(
    torso,
    loft(
      [
        { y: 0.5, rx: 0.066, rz: 0.068 },
        { y: 0.575, rx: 0.062, rz: 0.062 },
      ],
      16,
    ),
    C.jacket,
    [0, 0, 0.004],
  ); // stand-up collar

  /* ---------- arms: shoulder and elbow on each side, sleeves with gold cuff stripes ---------- */
  const UP: Section[] = [
    { y: -0.3, rx: 0.043, rz: 0.045 },
    { y: -0.15, rx: 0.049, rz: 0.051 },
    { y: -0.04, rx: 0.056, rz: 0.057 },
    { y: 0.0, rx: 0.056, rz: 0.057 },
  ];
  const SLEEVE: Section[] = [
    { y: -0.2, rx: 0.05, rz: 0.052 },
    { y: -0.204, rx: 0.058, rz: 0.06 },
    { y: -0.12, rx: 0.056, rz: 0.058 },
    { y: 0.0, rx: 0.056, rz: 0.057 },
  ];
  const BARE_UP: Section[] = [
    { y: -0.3, rx: 0.038, rz: 0.04 },
    { y: -0.12, rx: 0.046, rz: 0.048 },
  ];
  const BARE_FORE: Section[] = [
    { y: -0.29, rx: 0.024, rz: 0.02 },
    { y: -0.24, rx: 0.026, rz: 0.024 },
    { y: -0.09, rx: 0.039, rz: 0.042 },
    { y: 0.0, rx: 0.038, rz: 0.04 },
  ];
  const FORE: Section[] = [
    { y: -0.27, rx: 0.037, rz: 0.039 },
    { y: -0.2, rx: 0.038, rz: 0.041 },
    { y: -0.08, rx: 0.042, rz: 0.046 },
    { y: 0.0, rx: 0.044, rz: 0.046 },
  ];
  for (const side of [1, -1] as const) {
    const s = side === 1 ? 'l' : 'r';
    const sleeve = wear.shortSleeves ? C.skin : C.jacket;
    const sh = pivot(torso, [side * 0.188, 0.462, 0], `shoulder_${s}`);
    add(sh, sphere(1, 14, 10), C.jacket, [-side * 0.006, 0, 0], [0, 0, 0], [0.06, 0.056, 0.06]);
    if (wear.shortSleeves) {
      add(sh, loft(BARE_UP, 14), C.skin);
      add(sh, loft(SLEEVE, 14), C.jacket);
    } else add(sh, loft(UP, 14), C.jacket);
    const el = pivot(sh, [0, -0.3, 0], `elbow_${s}`);
    add(el, sphere(wear.shortSleeves ? 0.039 : 0.046, 12, 8), sleeve);
    add(el, loft(wear.shortSleeves ? BARE_FORE : FORE, 14, { bottom: true }), sleeve);
    for (const y of captain ? [-0.215, -0.235] : []) {
      const r = secAt(FORE, y, 'rx') + 0.001;
      add(
        el,
        torus(r, 0.0028, 4, 18),
        C.gold,
        [0, y, 0],
        [Math.PI / 2, 0, 0],
        [1, secAt(FORE, y, 'rz') / secAt(FORE, y, 'rx'), 1],
      );
    }
    // the hand: half closed, so it holds a rope or the wheel's rim and hangs loose at rest. The
    // fingers curl about the hand's own x axis, turned to the slope of the rim where it holds it.
    const hand = pivot(el, [0, HANDS.gripY, HANDS.gripZ]);
    hand.rotation.y = side * HANDS.slope;
    add(el, sphere(1, 10, 8), C.skin, [0, -0.282, 0.004], [0, 0, 0], [0.026, 0.034, 0.02]); // wrist
    add(hand, sphere(1, 10, 8), C.skin, [0, 0.024, 0.026], [-0.28, 0, 0], [0.037, 0.043, 0.0155]); // back
    const curl = new THREE.Matrix4().makeBasis(Z_AXIS, new THREE.Vector3(0, -1, 0), X_AXIS);
    [1, 1.06, 1.02, 0.88].forEach((size, i) => {
      const finger = new THREE.TorusGeometry(
        0.033 * size,
        0.0098,
        seg(6, 3),
        seg(7, 3),
        3.5,
      ).applyMatrix4(curl);
      add(hand, finger, C.skin, [-side * (0.0285 - i * 0.019), 0, 0]);
    });
    add(
      hand,
      sphere(1, 8, 6),
      C.skin,
      [-side * 0.034, 0.012, -0.014],
      [0.75, 0, side * 0.35],
      [0.0125, 0.034, 0.0125],
    ); // thumb
  }

  /* ---------- head ---------- */
  const head = pivot(neck, [0, D.headUp, 0.008]);
  add(head, headGeometry(), C.skin);
  for (const s of [1, -1]) {
    add(
      head,
      sphere(1, 8, 6),
      C.skin,
      [s * (HD.a - 0.002), -0.006, -0.006],
      [0, 0, 0],
      [0.011, 0.03, 0.02],
    ); // ears
  }
  const place = (obj: THREE.Object3D, d: THREE.Vector3, push = 0) => {
    const n = headNormal(d);
    obj.position.copy(headPoint(d)).addScaledVector(n, push);
    obj.quaternion.setFromUnitVectors(Z_AXIS, n);
  };

  // eyes and nose are left out on purpose; big black eyebrows: a row of overlapping balls
  for (const s of [1, -1] as const) {
    const side = s === 1 ? 'l' : 'r';
    const holder = new THREE.Group();
    holder.userData.bone = `browHolder_${side}`;
    place(holder, dirOf(s * 0.5, 0.25), 0.004);
    holder.rotateZ(s * 0.1);
    const brow = pivot(holder, [0, 0, 0], `brow_${side}`);
    for (let i = 0; i < 7; i += 1) {
      const u = i / 6 - 0.5; // -0.5 .. 0.5
      const r = 0.0115 + 0.0025 * (1 - Math.abs(u) * 2);
      const rx = rnd() * 6;
      const ry = rnd() * 6;
      add(
        brow,
        sphere(1, 6, 4),
        C.hair,
        [u * 0.068, 0.006 * (1 - (u * 2) ** 2), 0],
        [rx, ry, 0],
        [r * 1.35, r, r * 1.1],
      );
    }
    head.add(holder);
  }

  if (captain) {
    // hair and beard: black curls made of many small round balls
    const balls: Ball[] = [];
    const ball = (alpha: number, e: number, r: number, out = 0.4) => {
      const d = dirOf(alpha, e);
      balls.push({ pos: headPoint(d).addScaledVector(headNormal(d), r * out), r });
    };
    const mouthDir = new THREE.Vector3(0.12, -0.42, 0.9).normalize();
    const mouth = headPoint(mouthDir);
    let rowNo = 0;
    /** Balls along a ring at height e from angle a0 to a1: equal gaps, one size, the next ring shifted half a gap. */
    const ring = (e: number, a0: number, a1: number, step: number, r: number, out: number) => {
      const rho = Math.max(Math.sqrt(1 - e * e), 0.25);
      const n = Math.max(1, Math.round((a1 - a0) / (step / (0.09 * rho))));
      const da = (a1 - a0) / n;
      const shift = 0.25 + 0.5 * (rowNo % 2);
      for (let k = 0; k < n; k += 1) {
        const a = a0 + (k + shift) * da;
        if (headPoint(dirOf(a, e)).distanceTo(mouth) < 0.026) continue; // the beard leaves a gap at the mouth
        ball(a, e, r, out);
      }
    };
    const row = (e: number, amin: number, amax: number, step: number, r: number, out: number) => {
      ring(e, amin, amax, step, r, out);
      ring(e, -amax, -amin, step, r, out);
      rowNo += 1;
    };
    // beard: jaw, chin, moustache, sideburns
    for (const e of [-0.96, -0.8, -0.64, -0.48, -0.34]) row(e, 0, 1.95, 0.031, 0.02, 0.4);
    row(-0.2, 0.12, 1.6, 0.031, 0.02, 0.4);
    row(-0.06, 1.1, 1.6, 0.031, 0.02, 0.4);
    for (let k = 0; k < 3; k += 1) {
      // the beard hangs below the chin
      const n = [5, 3, 1][k] ?? 1;
      for (let i = 0; i < n; i += 1) {
        const x = n === 1 ? 0 : (i / (n - 1) - 0.5) * 0.07 * (1 - k * 0.35);
        balls.push({
          pos: new THREE.Vector3(x, -HD.b - 0.004 - k * 0.02, 0.03 + k * 0.006),
          r: 0.02 - k * 0.003,
        });
      }
    }
    // hair: sides and back (the cap hides the crown, which is left out)
    for (const e of [0.46, 0.28, 0.1, -0.08]) row(e, 1.0, Math.PI + 0.01, 0.031, 0.02, 0.45);

    const ballGeo = low ? new THREE.OctahedronGeometry(1, 0) : new THREE.SphereGeometry(1, 6, 4);
    const hairBalls = new THREE.InstancedMesh(ballGeo, new THREE.MeshBasicMaterial(), balls.length);
    {
      const o = new THREE.Object3D();
      balls.forEach((b, i) => {
        o.position.copy(b.pos);
        o.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
        o.scale.setScalar(b.r);
        o.updateMatrix();
        hairBalls.setMatrixAt(i, o.matrix);
      });
    }
    hairBalls.userData.colour = C.hair;
    head.add(hairBalls);

    // captain's cap: white crown, dark blue band with a thin gold line, black peak
    const cap = pivot(head, [0, 0.016, -0.004]);
    cap.rotation.set(-0.05, 0, 0.04);
    add(
      cap,
      loft(
        [
          { y: 0.055, rx: 0.085, rz: 0.104 },
          { y: 0.095, rx: 0.088, rz: 0.107 },
        ],
        24,
      ),
      C.capBand,
    );
    add(
      cap,
      loft(
        [
          { y: 0.095, rx: 0.088, rz: 0.107 },
          { y: 0.116, rx: 0.114, rz: 0.134 },
          { y: 0.136, rx: 0.12, rz: 0.14 },
          { y: 0.15, rx: 0.114, rz: 0.134 },
          { y: 0.158, rx: 0.1, rz: 0.118 },
        ],
        24,
        { top: true },
      ),
      C.capWhite,
    );
    add(
      cap,
      torus(1, 0.04, 4, 24),
      C.gold,
      [0, 0.093, 0],
      [Math.PI / 2, 0, 0],
      [0.0885, 0.1075, 0.09],
    ); // thin gold line on the band
    add(
      cap,
      torus(1, 0.03, 4, 24),
      C.capBand,
      [0, 0.137, 0],
      [Math.PI / 2, 0, 0],
      [0.119, 0.139, 0.12],
    ); // piping round the crown
    // the badge: a gold wreath round a dark shield, and the gold cord with its two buttons
    add(cap, sphere(1, 10, 6), C.gold, [0, 0.098, 0.108], [-0.35, 0, 0], [0.022, 0.017, 0.006]);
    add(cap, sphere(1, 8, 6), C.capBand, [0, 0.099, 0.112], [-0.35, 0, 0], [0.012, 0.01, 0.005]);
    add(cap, sphere(1, 6, 4), C.gold, [0, 0.12, 0.126], [0, 0, 0], [0.007, 0.007, 0.005]);
    for (const s of [1, -1]) add(cap, sphere(0.006, 6, 4), C.gold, [s * 0.083, 0.064, 0.032]);
    add(
      cap,
      new THREE.TorusGeometry(1, 0.036, seg(4, 3), seg(16, 6), 2.4).rotateZ((Math.PI - 2.4) / 2),
      C.gold,
      [0, 0.067, 0],
      [Math.PI / 2, 0, 0],
      [0.0885, 0.1085, 0.1],
    );
    const visor = pivot(cap, [0, 0.062, 0.085]);
    visor.rotation.x = 0.14;
    add(
      visor,
      cylinder(1, 1, 0.007, 24, false, -Math.PI / 2, Math.PI),
      C.visor,
      [0, 0, 0],
      [0, 0, 0],
      [0.09, 1, 0.09],
    );
  } else dressCrew({ head, torso, add, sphere, loft, seg, headPoint, surfZ, colours: C, wear });

  /* ---------- bones: one per joint group, at its rest transform ---------- */
  figure.updateMatrixWorld(true);
  const groups = {} as Record<BoneName, THREE.Object3D>;
  figure.traverse((o) => {
    const name = o.userData.bone as BoneName | undefined;
    if (name) groups[name] = o;
  });
  const bones = {} as Record<BoneName, THREE.Bone>;
  for (const name of BONE_NAMES) {
    const bone = new THREE.Bone();
    bone.name = name;
    bones[name] = bone;
  }
  const jointAbove = (o: THREE.Object3D): BoneName | null => {
    let p = o.parent;
    while (p) {
      const name = p.userData.bone as BoneName | undefined;
      if (name) return name;
      p = p.parent;
    }
    return null;
  };
  for (const name of BONE_NAMES) {
    const group = groups[name];
    const parentName = jointAbove(group);
    const m = new THREE.Matrix4().copy(group.matrixWorld);
    if (parentName) {
      m.premultiply(new THREE.Matrix4().copy(groups[parentName].matrixWorld).invert());
      bones[parentName].add(bones[name]);
    }
    m.decompose(bones[name].position, bones[name].quaternion, bones[name].scale);
  }

  /* ---------- one geometry: every part, in figure space, weighted to its bone ---------- */
  const shadeBalls = SCENE.people.shade.balls.map(([bone, x, y, z, r]) => ({
    bone: BONE_NAMES.indexOf(bone),
    pos: new THREE.Vector3(x, y, z),
    r,
  }));
  const parts: THREE.BufferGeometry[] = [];
  const colour = new THREE.Color();
  const boneIndex = new Map<string, number>(BONE_NAMES.map((n, i) => [n, i]));
  const bake = (mesh: THREE.Mesh, g: THREE.BufferGeometry) => {
    const plain = g.index ? g.toNonIndexed() : g;
    for (const name of Object.keys(plain.attributes)) {
      if (name !== 'position' && name !== 'normal') plain.deleteAttribute(name);
    }
    const n = plain.attributes.position?.count ?? 0;
    colour.set(mesh.userData.colour as number);
    const bone = boneIndex.get(jointAbove(mesh) ?? 'root') ?? 0;
    const rgb = new Float32Array(n * 3);
    const gloss = new Float32Array(n * 3);
    const look = glossOf(mesh.userData.colour as number, C);
    const skinIndex = new Uint16Array(n * 4);
    const skinWeight = new Float32Array(n * 4);
    for (let i = 0; i < n; i += 1) {
      const lit = softShade(plain, i, bone, shadeBalls);
      rgb.set([colour.r * lit, colour.g * lit, colour.b * lit], i * 3);
      gloss.set(look, i * 3);
      skinIndex[i * 4] = bone;
      skinWeight[i * 4] = 1;
    }
    plain.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    if (!low) plain.setAttribute('gloss', new THREE.BufferAttribute(gloss, 3));
    plain.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
    plain.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
    parts.push(plain);
  };
  figure.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o instanceof THREE.InstancedMesh) {
      const m = new THREE.Matrix4();
      for (let i = 0; i < o.count; i += 1) {
        o.getMatrixAt(i, m);
        const g = o.geometry.clone().applyMatrix4(m).applyMatrix4(o.matrixWorld);
        bake(o, g);
      }
      return;
    }
    bake(o, o.geometry.clone().applyMatrix4(o.matrixWorld));
  });
  const geometry = mergeGeometries(parts, false);
  if (!geometry) throw new Error('figureMesh: the parts did not merge');

  const material = low
    ? new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.8,
        metalness: 0,
        side: THREE.DoubleSide,
      });
  if (!low) clothShading(material);
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.add(bones.root);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(BONE_NAMES.map((n) => bones[n])));
  mesh.frustumCulled = false;
  return { mesh, bones };
}
