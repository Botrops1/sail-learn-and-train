import * as THREE from 'three';
import { SCENE } from '../sceneConfig';
import type { Section, Vec3Tuple } from './figureMesh';

/**
 * Who wears what. The captain is the owner's mockup (`figureMesh.ts` dresses him); the crew have
 * the same body in light clothes with a lifejacket, sunglasses and a hat of their own.
 */

type Colours = { -readonly [K in keyof typeof SCENE.people.colours]: number };

export interface FigureLook {
  /** The captain's cap, beard, epaulettes and gold stripes. */
  captain: boolean;
  colours: Partial<Colours>;
  shorts?: boolean;
  shortSleeves?: boolean;
  hat?: 'cap' | 'sunhat';
  ponytail?: boolean;
}

export const CAPTAIN_LOOK: FigureLook = { captain: true, colours: {} };

export const CREW_LOOKS: readonly FigureLook[] = SCENE.people.crew.looks.map((look) => ({
  captain: false,
  ...look,
}));

/** What the dresser needs of the figure being built. */
export interface Dresser {
  head: THREE.Object3D;
  torso: THREE.Object3D;
  add: (
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    colour: number,
    pos?: Vec3Tuple,
    rot?: Vec3Tuple,
    scale?: Vec3Tuple,
  ) => THREE.Mesh;
  sphere: (r: number, w: number, h: number) => THREE.BufferGeometry;
  loft: (
    sections: readonly Section[],
    radial: number,
    caps?: { top?: boolean; bottom?: boolean },
  ) => THREE.BufferGeometry;
  seg: (n: number, min: number) => number;
  headPoint: (direction: THREE.Vector3) => THREE.Vector3;
  surfZ: (x: number, y: number) => number;
  colours: Colours;
  wear: FigureLook;
}

export function dressCrew(d: Dresser): void {
  hair(d);
  glasses(d);
  hat(d);
  lifejacket(d);
}

/** Smooth hair: a shell round the head that dips under the skin over the face and the neck. */
function hair({ head, add, sphere, headPoint, colours, wear }: Dresser): void {
  const shell = sphere(1, 26, 18);
  const p = shell.getAttribute('position');
  const dir = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 1) {
    dir.fromBufferAttribute(p, i).normalize();
    const round = Math.abs(Math.atan2(dir.x, dir.z));
    // The hairline: high over the forehead, down past the ears to the neck at the back.
    const line = 0.52 - 1.15 * THREE.MathUtils.smoothstep(round, 0.95, 1.9);
    const out = THREE.MathUtils.smoothstep(dir.y, line - 0.06, line + 0.1);
    const q = headPoint(dir).multiplyScalar(0.94 + 0.17 * out);
    p.setXYZ(i, q.x, q.y, q.z);
  }
  shell.computeVertexNormals();
  add(head, shell, colours.hair);
  if (!wear.ponytail) return;
  add(head, sphere(1, 8, 6), colours.capBand, [0, 0.012, -0.112], [0, 0, 0], [0.017, 0.019, 0.014]);
  const tail: [number, number, number, number][] = [
    [0.0, -0.128, 0.024, 0.036],
    [-0.045, -0.142, 0.027, 0.045],
    [-0.1, -0.142, 0.023, 0.045],
    [-0.148, -0.132, 0.014, 0.034],
  ];
  for (const [y, z, r, half] of tail) {
    add(head, sphere(1, 10, 8), colours.hair, [0, y, z], [0.12, 0, 0], [r, half, r]);
  }
}

function glasses({ head, add, sphere, headPoint, colours }: Dresser): void {
  for (const s of [1, -1]) {
    const at = headPoint(new THREE.Vector3(s * 0.36, 0.12, 0.92).normalize());
    add(
      head,
      sphere(1, 12, 8),
      colours.visor,
      [at.x, at.y, at.z],
      [0, s * 0.34, 0],
      [0.026, 0.0185, 0.0085],
    );
    add(
      head,
      new THREE.BoxGeometry(0.003, 0.006, 0.085),
      colours.visor,
      [s * 0.069, 0.016, 0.034],
      [0, -s * 0.3, 0],
    );
  }
  const front = headPoint(new THREE.Vector3(0, 0.15, 1).normalize());
  add(head, new THREE.BoxGeometry(0.022, 0.005, 0.005), colours.visor, [
    0,
    front.y,
    front.z + 0.003,
  ]);
}

function hat({ head, add, sphere, loft, seg, colours, wear }: Dresser): void {
  if (wear.hat === 'cap') {
    // A cloth cap with a curved peak and a button on top.
    add(
      head,
      loft(
        [
          { y: 0.045, rx: 0.09, rz: 0.112 },
          { y: 0.075, rx: 0.09, rz: 0.112 },
          { y: 0.105, rx: 0.08, rz: 0.1 },
          { y: 0.128, rx: 0.056, rz: 0.071 },
          { y: 0.138, rx: 0.026, rz: 0.034 },
        ],
        22,
        { top: true },
      ),
      colours.capWhite,
    );
    add(head, sphere(0.007, 6, 4), colours.capBand, [0, 0.139, 0]);
    const peak = new THREE.CylinderGeometry(
      1,
      1,
      0.006,
      seg(20, 8),
      1,
      false,
      -Math.PI / 2,
      Math.PI,
    );
    const p = peak.getAttribute('position');
    for (let i = 0; i < p.count; i += 1) p.setY(i, p.getY(i) - 0.022 * p.getX(i) ** 2);
    peak.computeVertexNormals();
    add(head, peak, colours.capBand, [0, 0.058, 0.088], [0.2, 0, 0], [0.076, 1, 0.082]);
    return;
  }
  // A straw sunhat: a round crown, a ribbon and a wide brim that droops a little.
  add(
    head,
    loft(
      [
        { y: 0.05, rx: 0.092, rz: 0.113 },
        { y: 0.115, rx: 0.084, rz: 0.104 },
        { y: 0.138, rx: 0.066, rz: 0.082 },
        { y: 0.146, rx: 0.034, rz: 0.042 },
      ],
      22,
      { top: true },
    ),
    colours.capWhite,
  );
  add(
    head,
    loft(
      [
        { y: 0.054, rx: 0.0955, rz: 0.1165 },
        { y: 0.08, rx: 0.0925, rz: 0.1135 },
      ],
      22,
    ),
    colours.capBand,
  );
  add(
    head,
    loft(
      [
        { y: 0.036, rx: 0.182, rz: 0.2 },
        { y: 0.04, rx: 0.184, rz: 0.202 },
        { y: 0.052, rx: 0.14, rz: 0.158 },
        { y: 0.056, rx: 0.09, rz: 0.11 },
      ],
      26,
    ),
    colours.capWhite,
  );
}

/** An inflatable lifejacket, folded: a collar round the neck, down the chest, and its belt. */
function lifejacket({ torso, add, loft, seg, surfZ, colours }: Dresser): void {
  const out = 0.014;
  const down = [0.43, 0.34, 0.25, 0.185];
  const front = (side: number) =>
    down.map((y) => new THREE.Vector3(side * 0.078, y, surfZ(0.078, y) + out));
  const path = new THREE.CatmullRomCurve3([
    ...front(1).reverse(),
    new THREE.Vector3(0.082, 0.505, 0.052),
    new THREE.Vector3(0.076, 0.545, -0.02),
    new THREE.Vector3(0, 0.525, -0.086),
    new THREE.Vector3(-0.076, 0.545, -0.02),
    new THREE.Vector3(-0.082, 0.505, 0.052),
    ...front(-1),
  ]);
  const tube = new THREE.TubeGeometry(path, seg(34, 12), 0.03, seg(8, 5), false);
  add(torso, tube, colours.vest);
  for (const side of [1, -1]) {
    const y = down[down.length - 1] ?? 0;
    add(torso, new THREE.SphereGeometry(0.03, seg(8, 6), seg(6, 3)), colours.vest, [
      side * 0.078,
      y,
      surfZ(0.078, y) + out,
    ]);
    // A strip that shines in a searchlight, and the edge of the cover.
    add(
      torso,
      new THREE.BoxGeometry(0.045, 0.02, 0.006),
      colours.sole,
      [side * 0.078, 0.36, surfZ(0.078, 0.36) + out + 0.028],
      [0, side * 0.4, 0],
    );
  }
  add(
    torso,
    loft(
      [
        { y: 0.196, rx: 0.166, rz: 0.12, z: 0.002 },
        { y: 0.2, rx: 0.17, rz: 0.124, z: 0.002 },
        { y: 0.228, rx: 0.174, rz: 0.127, z: 0.003 },
        { y: 0.232, rx: 0.17, rz: 0.122, z: 0.003 },
      ],
      22,
    ),
    colours.visor,
  );
  add(torso, new THREE.BoxGeometry(0.036, 0.028, 0.012), colours.zip, [
    0,
    0.214,
    surfZ(0, 0.214) + 0.012,
  ]);
}
