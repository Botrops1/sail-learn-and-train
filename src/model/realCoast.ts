import type { AreaData } from './area';
import { DEG } from './angles';
import { boat as hanse508, type BoatData } from './boat';
import {
  coveringFender,
  hullOf,
  MAX_DEPTH_M,
  nearestEdge,
  pushIn,
  pushOut,
  type ContactAcc,
  type FenderSet,
} from './contact';
import type { Side } from './deckVolumes';
import { NO_FORCES, type ExternalForces } from './lowSpeed';
import { mapToBoat } from './mapFrame';
import { insidePolygon } from './marina';
import type { BoatState } from './motion';
import { coastIndex } from './realArea';

/**
 * Contact with the real coast (PHASE_REAL_AREA_SPEC 8.2): every hull point on land is pushed out
 * along the nearest coast edge's normal, and every coast vertex inside the hull pushes the hull
 * away, with the same springs, fenders and reports as the marina's contact. Pure.
 */

/** How far inside land a hull point still finds its way out, m (deeper cannot happen at the boat's speeds). */
const LAND_SEARCH_M = 50;

/** The real coast's forces on the hull now, and its hits (`obstacleId 'land'`, `partId 'env_shore'`). */
export function coastContactForces(
  boat: BoatState,
  fenders: FenderSet,
  areaData: AreaData,
  data: BoatData = hanse508,
): ExternalForces {
  const real = areaData.real;
  if (!real) return NO_FORCES;
  const index = coastIndex(real);
  const hull = hullOf(data);
  if (index.nearestCoast(boat.eastM, boat.northM, hull.reachM) === null) return NO_FORCES;
  const fenderT = data.deckFittings.fenders.diameter;
  const h = boat.headingDeg * DEG;
  const sinH = Math.sin(h);
  const cosH = Math.cos(h);
  const acc: ContactAcc = { surgeN: 0, sideN: 0, momentNm: 0, contacts: [] };
  for (const p of hull.points) {
    const side: Side = p.z < 0 ? -1 : 1;
    const sideways = p.part === 'port' || p.part === 'starboard';
    const fendered =
      fenders.out && sideways && coveringFender(p.x, side, fenders, data) !== undefined;
    const z = fendered ? p.z + side * fenderT : p.z;
    const east = boat.eastM + p.x * sinH + z * cosH;
    const north = boat.northM + p.x * cosH - z * sinH;
    if (!index.isLand(east, north)) continue;
    const near = index.nearestCoast(east, north, LAND_SEARCH_M);
    if (near === null) continue;
    const edge = { d: Math.min(near.distanceM, MAX_DEPTH_M), nx: near.normalE, ny: near.normalN };
    pushOut(boat, p, east, north, edge, fendered, 'land', 'env_shore', acc, data);
  }
  // A point of the coast inside our hull (a rock's tip or a headland between two of our points).
  for (const [vertexEast, vertexNorth] of index.verticesNear(
    boat.eastM,
    boat.northM,
    hull.reachM,
  )) {
    const [xv, zv] = mapToBoat(vertexEast - boat.eastM, vertexNorth - boat.northM, boat.headingDeg);
    if (xv < hull.box.minX || xv > hull.box.maxX || Math.abs(zv) > hull.box.maxZ) continue;
    if (!insidePolygon(hull.polygon, xv, zv)) continue;
    pushIn(
      boat,
      xv,
      zv,
      nearestEdge(hull.polygon, xv, zv, hull.ccw),
      'land',
      'env_shore',
      acc,
      data,
    );
  }
  return acc.contacts.length === 0 ? NO_FORCES : acc;
}
