import type { AnchorPhase } from './anchor';
import { SUNRISE_ZENITH_DEG } from './sun';

/**
 * The boat's navigation lights (scenery at night, no controls): which ones she shows and from
 * where each is seen. After https://en.wikipedia.org/wiki/Navigation_light (Marine navigation):
 * a sailing vessel carries green to starboard and red to port, each from dead ahead to two points
 * (22.5°) abaft the beam, and a white light over the rest astern; one driven by her engine adds a
 * white masthead light that shines from ahead to two points abaft the beam; at anchor a boat shows
 * a white light seen from all round.
 */
export type NavLight = 'port' | 'starboard' | 'stern' | 'masthead' | 'anchor';

/** Two points abaft the beam, degrees from dead ahead. */
export const ABAFT_BEAM_DEG = 112.5;

export interface NavLightInput {
  sunElevationDeg: number;
  engineRunning: boolean;
  anchorPhase: AnchorPhase;
  /** How many mooring lines are ashore: a boat tied up shows none of these lights. */
  linesOn: number;
}

/** From sunset to sunrise. */
export function lightsNeeded(sunElevationDeg: number): boolean {
  return sunElevationDeg < 90 - SUNRISE_ZENITH_DEG;
}

export function navLightsShown(input: NavLightInput): NavLight[] {
  if (!lightsNeeded(input.sunElevationDeg) || input.linesOn > 0) return [];
  if (input.anchorPhase === 'bottom' || input.anchorPhase === 'set') return ['anchor'];
  const underWay: NavLight[] = ['port', 'starboard', 'stern'];
  return input.engineRunning ? [...underWay, 'masthead'] : underWay;
}

/** Whether `light` is seen by someone at `bearingDeg` from her bow (−180 … 180, + = to starboard). */
export function seenFrom(light: NavLight, bearingDeg: number): boolean {
  switch (light) {
    case 'anchor':
      return true;
    case 'starboard':
      return bearingDeg >= 0 && bearingDeg <= ABAFT_BEAM_DEG;
    case 'port':
      return bearingDeg <= 0 && bearingDeg >= -ABAFT_BEAM_DEG;
    case 'masthead':
      return Math.abs(bearingDeg) <= ABAFT_BEAM_DEG;
    case 'stern':
      return Math.abs(bearingDeg) >= ABAFT_BEAM_DEG;
  }
}
