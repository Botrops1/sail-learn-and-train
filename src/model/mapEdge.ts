import type { BoatState } from './motion';
import { REAL, type RealAreaData } from './realArea';

/**
 * The edge of the real area's map (M129, PHASE_REAL_AREA_SPEC 10.2): how far the boat is inside
 * the sail box, the stop at its edge and the notice before it. Pure.
 */
export type SailBox = RealAreaData['sailBox'];

/** Metres from the point to the nearest edge of the box (negative outside). */
export function distanceInside(box: SailBox, e: number, n: number): number {
  return Math.min(e - box.west, box.east - e, n - box.south, box.north - n);
}

/**
 * The boat held at least `REAL.edgeInsetM` inside the box. A boat clamped at an edge while moving
 * out through it loses her speed and sway; heading and turn rate stay.
 */
export function keepOnMap(boat: BoatState, box: SailBox): { boat: BoatState; clamped: boolean } {
  const inset = REAL.edgeInsetM;
  if (distanceInside(box, boat.eastM, boat.northM) >= inset) return { boat, clamped: false };
  const eastM = Math.min(box.east - inset, Math.max(box.west + inset, boat.eastM));
  const northM = Math.min(box.north - inset, Math.max(box.south + inset, boat.northM));
  const h = (boat.headingDeg * Math.PI) / 180;
  const ve = boat.speedMps * Math.sin(h) + boat.swayMps * Math.cos(h);
  const vn = boat.speedMps * Math.cos(h) - boat.swayMps * Math.sin(h);
  // Each edge the boat was clamped at, with its outward normal.
  const edges: [boolean, number][] = [
    [boat.eastM > box.east - inset, ve],
    [boat.eastM < box.west + inset, -ve],
    [boat.northM > box.north - inset, vn],
    [boat.northM < box.south + inset, -vn],
  ];
  const out = edges.some(([at, v]) => at && v > 0);
  return {
    boat: { ...boat, eastM, northM, ...(out ? { speedMps: 0, swayMps: 0 } : {}) },
    clamped: true,
  };
}

/** What the store keeps of the edge (not in the link). */
export interface MapEdgeState {
  clamped: boolean;
  nearArmed: boolean;
}

export const MAP_EDGE_START: MapEdgeState = { clamped: false, nearArmed: true };

/** The near notice is spent below `edgeWarnM` and armed again above `edgeRearmM`. */
export function nextNearArmed(armed: boolean, insideM: number): boolean {
  if (insideM < REAL.edgeWarnM) return false;
  if (insideM > REAL.edgeRearmM) return true;
  return armed;
}
