import { chainForces, type AnchorState, type SeabedEnv } from './anchor';
import { area, isRealArea, type AreaData } from './area';
import { boat as hanse508, type BoatData } from './boat';
import { contactForces, hullOf, type FenderSet, type Obstacle } from './contact';
import { addForces, type ExternalForces } from './lowSpeed';
import { lineForces, type MooringLine } from './mooringLines';
import type { BoatState } from './motion';
import { placeKind, type PlaceId } from './places';
import { coastIndex, REAL, rocksNear } from './realArea';
import { coastContactForces } from './realCoast';
import { depthAt, groundForces, landObstacles, seabedAt } from './seabed';
import { thrusterForces, type ThrusterState } from './thrusters';

const NO_LINES: readonly MooringLine[] = [];

/** What pushes the boat from outside this frame (PHASE7_SPEC 4.3 step 4). Grows with each milestone. */
export interface HarbourInputs {
  thrusters: ThrusterState;
  /** M43: what the hull can bump into (the marina's quay, wall, pontoon and yachts; none in open water). */
  obstacles: readonly Obstacle[];
  /** M43: the fenders between the hull and an obstacle. */
  fenders: FenderSet;
  /** M44: the mooring lines that are on (none when left out). */
  lines?: readonly MooringLine[];
  /** M45: the place; the bay adds the bottom and the land (the marina's obstacles come in `obstacles`). Open water when left out. */
  place?: PlaceId;
  /** PHASE10_SPEC 15.3: the bay's land and bottom act (from any place, when the boat is near them). Falls back to a bay-kind place in the made-up area. */
  bay?: boolean;
  /** M127: the real area's coast and bottom act while the boat is near the shore or a rock. */
  real?: boolean;
  /** M46: the anchor; its chain pulls once the anchor is on the bottom. Stowed when left out. */
  anchor?: AnchorState;
  /** M46: the depth and bottom the chain works in. The bay's seabed when left out. */
  env?: SeabedEnv;
}

/** The depth and the bottom of the Adriatic area (M45), as the chain needs them. */
export const SEABED_ENV: SeabedEnv = {
  depthAt: (eastM, northM) => depthAt(eastM, northM),
  seabedAt: (eastM, northM) => seabedAt(eastM, northM),
};

/**
 * The external force function for one frame, called every substep by `stepBoat`
 * (`MotionInputs.external`): the thrusters, contact, mooring lines, in the bay the bottom
 * and the land, and the anchor chain once the anchor lies on the bottom (M46).
 */
export function harbourForces(
  inputs: HarbourInputs,
  data: BoatData = hanse508,
  areaData: AreaData = area,
): (boat: BoatState) => ExternalForces {
  // The bay's land and bottom model is the Adriatic's; the real area has its own (`real`).
  const bay =
    inputs.bay ??
    (inputs.place !== undefined &&
      placeKind(inputs.place, areaData) === 'bay' &&
      !isRealArea(areaData));
  const obstacles = bay ? [...inputs.obstacles, ...landObstacles(areaData)] : inputs.obstacles;
  const anchor = inputs.anchor;
  const env = inputs.env ?? SEABED_ENV;
  const real = inputs.real === true ? areaData.real : undefined;
  // Near the shore: within the hull's reach plus the distance at which the shore slope is
  // shallower than the draft and 1 m (PHASE_REAL_AREA_SPEC 8.2).
  const shoreM = hullOf(data).reachM + (data.dimensions.draft + 1) / REAL.shoreSlope;
  const rockM = hullOf(data).reachM + REAL.rockRadiusM;
  const groundsAnywhere = data.dimensions.draft + 1 > REAL.minDepthM;
  const nearShore = (boat: BoatState): boolean =>
    real !== undefined &&
    (groundsAnywhere ||
      coastIndex(real).nearestCoast(boat.eastM, boat.northM, shoreM) !== null ||
      rocksNear(real, boat.eastM, boat.northM, rockM).length > 0);
  return (boat) => {
    const shore = nearShore(boat);
    return addForces(
      ...(anchor && (anchor.phase === 'bottom' || anchor.phase === 'set')
        ? [chainForces(anchor, boat, env, data)]
        : []),
      thrusterForces(inputs.thrusters, boat, data),
      contactForces(boat, obstacles, inputs.fenders, data),
      lineForces(inputs.lines ?? NO_LINES, boat, data),
      ...(bay ? [groundForces(boat, areaData, data)] : []),
      ...(shore
        ? [
            coastContactForces(boat, inputs.fenders, areaData, data),
            groundForces(boat, areaData, data),
          ]
        : []),
    );
  };
}
