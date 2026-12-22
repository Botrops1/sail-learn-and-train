import { area, type AreaData } from './area';
import { DEG } from './angles';
import { boat as hanse508, type BoatData } from './boat';
import type { Obstacle } from './contact';
import { boatToMap } from './mapFrame';
import { yachtOutline, type MooredYacht, type TrafficId } from './marina';

/**
 * The real piers round Trogir and the yachts moored at them: the piers come from the map, the
 * yachts and our berth are laid along them by rule (`content/areas/trogir-harbour.json`). Every
 * point is in the map frame (metres east and north). Pure.
 */
export type PierKind = 'pontoon' | 'jetty' | 'breakwater';

export interface PierData {
  id: string;
  kind: PierKind;
  widthM: number;
  /** Yachts lie on both sides. */
  berths: boolean;
  /** The centre line, east and north, from the shore outwards. */
  points: [number, number][];
}

/** A building everyone knows, drawn in its own shape in place of the map's plain one. */
export interface Landmark {
  kind: 'castle' | 'belltower';
  name: string;
  eastM: number;
  northM: number;
  /** Of its long side, degrees from east towards north, as the map's buildings. */
  angleDeg: number;
  lengthM: number;
  widthM: number;
  /** The walls, and the highest point. */
  heightM: number;
  towerM: number;
  /** The map's buildings this near its middle are left out, metres. */
  clearM: number;
}

export interface RealHarbourData {
  source: string;
  piers: PierData[];
  pierHeightM: number;
  breakwaterHeightM: number;
  /** Stone quays along the coast, the land on the left of each line. */
  quays: { heightM: number; inlandM: number; lines: [number, number][][] };
  landmarks: Landmark[];
  berths: { widthM: number; fromRootM: number; fromEndM: number; sternGapM: number };
  yachts: { lengthM: number; beamM: number }[];
  taken: Record<TrafficId, number>;
  lazyLineLengthM: number;
  waterDepthM: number;
  /** Seen from the pier's root: which side, by the compass, and how far out its middle lies. */
  ourBerth: { pier: string; side: 'west' | 'east'; fromRootM: number };
}

/** A straight piece of a pier, turned to its own direction. */
export interface PierPart {
  id: string;
  kind: PierKind;
  /** Its middle, length and width, and the compass direction of its length. */
  eastM: number;
  northM: number;
  lengthM: number;
  widthM: number;
  headingDeg: number;
  heightM: number;
  /** Counter-clockwise. */
  polygon: [number, number][];
}

/** What a berth gives the lines: two rings at the stern and the lazy line's weight ahead of the bow. */
export interface Mooring {
  ourRings: { west: [number, number]; east: [number, number] };
  ourSinker: [number, number, number];
  /** The rings' height above the water, where it is not the made-up marina's quay. */
  ringHeightM?: number;
}

export interface RealHarbour extends Mooring {
  parts: PierPart[];
  yachts: MooredYacht[];
  /** Our berth: the middle of its stern end, on the pier's edge. */
  ourBerth: { eastM: number; northM: number; headingDeg: number; widthM: number };
  obstacles: Obstacle[];
}

const cache = new WeakMap<RealHarbourData, Map<TrafficId, RealHarbour>>();

/** The piers and yachts of the area for a traffic level, or null where the area has none. The result is shared: do not change it. */
export function realHarbour(traffic: TrafficId, areaData: AreaData = area): RealHarbour | null {
  const data = areaData.real?.harbour;
  if (!data) return null;
  let byTraffic = cache.get(data);
  if (!byTraffic) cache.set(data, (byTraffic = new Map()));
  const found = byTraffic.get(traffic);
  if (found) return found;
  const built = build(data, traffic);
  byTraffic.set(traffic, built);
  return built;
}

const direction = (headingDeg: number): [number, number] => [
  Math.sin(headingDeg * DEG),
  Math.cos(headingDeg * DEG),
];

function partsOf(data: RealHarbourData, pier: PierData): PierPart[] {
  const parts: PierPart[] = [];
  const heightM = pier.kind === 'breakwater' ? data.breakwaterHeightM : data.pierHeightM;
  for (let i = 0; i + 1 < pier.points.length; i += 1) {
    const [e0, n0] = pier.points[i] as [number, number];
    const [e1, n1] = pier.points[i + 1] as [number, number];
    const lengthM = Math.hypot(e1 - e0, n1 - n0);
    const headingDeg = Math.atan2(e1 - e0, n1 - n0) / DEG;
    const [ue, un] = direction(headingDeg);
    const w = pier.widthM / 2;
    // The right-hand side of the direction is (un, −ue).
    const corner = (e: number, n: number, side: number): [number, number] => [
      e + side * w * un,
      n - side * w * ue,
    ];
    parts.push({
      id: pier.points.length > 2 ? `${pier.id}-${i}` : pier.id,
      kind: pier.kind,
      eastM: (e0 + e1) / 2,
      northM: (n0 + n1) / 2,
      lengthM,
      widthM: pier.widthM,
      headingDeg,
      heightM,
      polygon: [corner(e0, n0, 1), corner(e1, n1, 1), corner(e1, n1, -1), corner(e0, n0, -1)],
    });
  }
  return parts;
}

/** A fixed number from 0 to 1 for a berth, so the same yachts lie there every time. */
function chance(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function build(data: RealHarbourData, traffic: TrafficId): RealHarbour {
  const b = data.berths;
  const parts = data.piers.flatMap((pier) => partsOf(data, pier));
  const yachts: MooredYacht[] = [];
  let ours: RealHarbour['ourBerth'] | null = null;
  let rings: Mooring['ourRings'] | null = null;
  let sinker: Mooring['ourSinker'] | null = null;

  data.piers.forEach((pier, pierIndex) => {
    if (!pier.berths) return;
    const part = partsOf(data, pier)[0] as PierPart;
    const own = data.ourBerth.pier === pier.id ? data.ourBerth : null;
    const root = pier.points[0] as [number, number];
    const tip = pier.points[1] as [number, number];
    const [ue, un] = [(tip[0] - root[0]) / part.lengthM, (tip[1] - root[1]) / part.lengthM];
    for (const side of [-1, 1] as const) {
      // Outward from the pier, to the right (+1) or left (−1) of the way out.
      const oe = side * un;
      const on = -side * ue;
      const headingDeg = (Math.atan2(oe, on) / DEG + 360) % 360;
      const oursHere = own !== null && (own.side === 'east') === oe > 0;
      const count = Math.floor((part.lengthM - b.fromRootM - b.fromEndM) / b.widthM);
      const ourIndex = oursHere ? Math.round((own.fromRootM - b.fromRootM) / b.widthM - 0.5) : -1;
      for (let i = 0; i < count; i += 1) {
        const along = b.fromRootM + (i + 0.5) * b.widthM;
        const edge = pier.widthM / 2;
        const eastM = root[0] + ue * along + oe * edge;
        const northM = root[1] + un * along + on * edge;
        if (i === ourIndex) {
          const w = b.widthM / 2;
          ours = { eastM, northM, headingDeg, widthM: b.widthM };
          const ends: [number, number][] = [
            [eastM - ue * w, northM - un * w],
            [eastM + ue * w, northM + un * w],
          ];
          ends.sort((p, q) => p[0] - q[0]);
          rings = { west: ends[0] as [number, number], east: ends[1] as [number, number] };
          sinker = [
            eastM + oe * data.lazyLineLengthM,
            northM + on * data.lazyLineLengthM,
            -data.waterDepthM,
          ];
          continue;
        }
        const seed = pierIndex * 101 + (side + 1) * 37 + i + 1;
        // Our neighbours are always there (unless the marina is empty): the berth reads as a gap.
        const neighbour = Math.abs(i - ourIndex) === 1 && ourIndex >= 0 && data.taken[traffic] > 0;
        if (!neighbour && chance(seed) >= data.taken[traffic]) continue;
        const type = data.yachts[
          Math.floor(chance(seed + 0.5) * data.yachts.length)
        ] as RealHarbourData['yachts'][number];
        const sternE = eastM + oe * b.sternGapM;
        const sternN = northM + on * b.sternGapM;
        yachts.push({
          id: `yacht-${pier.id}-${side === 1 ? 'r' : 'l'}${i}`,
          berth: {
            row: 'north',
            index: i,
            centreEastM: sternE,
            sternNorthM: sternN,
            headingDeg,
            widthM: b.widthM,
          },
          lengthM: type.lengthM,
          beamM: type.beamM,
          outline: yachtOutline(type.lengthM, type.beamM).map(([x, z]): [number, number] => {
            const [de, dn] = boatToMap(x, z, headingDeg);
            return [sternE + de, sternN + dn];
          }),
        });
      }
    }
  });
  if (!ours || !rings || !sinker) throw new Error('The real harbour has no berth for us.');
  return {
    parts,
    yachts,
    ourBerth: ours,
    ourRings: rings,
    ourSinker: sinker,
    ringHeightM: data.pierHeightM,
    obstacles: [
      ...parts.map((p): Obstacle => ({
        id: p.id,
        partId: p.kind === 'breakwater' ? 'env_breakwater' : 'env_quay',
        polygon: counterClockwise(p.polygon),
      })),
      ...yachts.map((y): Obstacle => ({
        id: y.id,
        partId: 'env_moored_yacht',
        polygon: counterClockwise(y.outline),
      })),
    ],
  };
}

/** Distance from a map point to the nearest quay's edge, metres. */
export function quayDistance(data: RealHarbourData, eastM: number, northM: number): number {
  let nearest = Infinity;
  for (const line of data.quays.lines) {
    for (let i = 0; i + 1 < line.length; i += 1) {
      const [ae, an] = line[i] as [number, number];
      const [be, bn] = line[i + 1] as [number, number];
      const l2 = (be - ae) ** 2 + (bn - an) ** 2;
      const t = Math.max(
        0,
        Math.min(1, ((eastM - ae) * (be - ae) + (northM - an) * (bn - an)) / l2),
      );
      nearest = Math.min(
        nearest,
        Math.hypot(eastM - ae - t * (be - ae), northM - an - t * (bn - an)),
      );
    }
  }
  return nearest;
}

function counterClockwise(polygon: [number, number][]): [number, number][] {
  let area2 = 0;
  polygon.forEach(([x, y], i) => {
    const [px, py] = polygon[(i + polygon.length - 1) % polygon.length] as [number, number];
    area2 += px * y - x * py;
  });
  return area2 < 0 ? [...polygon].reverse() : polygon;
}

/** Where the boat lies in our berth: her stern a gap off the pier, bow out. */
export function berthStart(
  harbour: RealHarbour,
  sternGapM: number,
  data: BoatData = hanse508,
): { eastM: number; northM: number; headingDeg: number } {
  const { eastM, northM, headingDeg } = harbour.ourBerth;
  const [oe, on] = direction(headingDeg);
  const out = sternGapM - data.hull.transomX;
  return { eastM: eastM + oe * out, northM: northM + on * out, headingDeg };
}
