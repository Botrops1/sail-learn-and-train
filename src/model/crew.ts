import { boat, type BoatData } from './boat';
import { deckPoints, deckRoute, walkPosition, type CaptainPlacement } from './people';
import type { RopesMode } from './settings';

/**
 * The crew: who is on board, and where each of them is. In Easy ropes they sit in the cockpit; in
 * Realistic ropes you work alone, unless an exercise runs With crew. The one who takes the lazy line
 * to the bow is drawn walking it in every mode. Pure: no three.js.
 */

export type CrewPlacement = CaptainPlacement;

export function crewAboard(ropesMode: RopesMode, exerciseCrew: 'alone' | 'crew' | null): boolean {
  return ropesMode === 'easy' || exerciseCrew === 'crew';
}

/** A seat in the cockpit, facing inboard. */
export function crewSeat(index: number, data: BoatData = boat): CrewPlacement {
  const hip = data.people.crewSeats.hips[index];
  const [x = 0, y = 0, z = 0] = hip ?? [];
  if (!hip) throw new Error(`crewSeat: no seat ${index}`);
  return {
    feet: [x, y, z],
    faceDeg: z > 0 ? -90 : 90,
    pose: 'sitEasy',
    walkedM: 0,
    hip: [x, y, z],
    leanDeg: 0,
  };
}

/** The walk with the lazy line along the side deck: `share` 0 at the stern … 1 at the bow. */
export function crewWalk(
  side: 1 | -1,
  share: number,
  back: boolean,
  data: BoatData = boat,
): CrewPlacement & { lengthM: number } {
  const from = `${data.people.crewSeats.walkFrom}${side === 1 ? '_s' : '_p'}`;
  const start = back ? 'bow' : from;
  const end = back ? from : 'bow';
  const route = deckRoute(start, end, side, data);
  const lengthM = route.lengthM;
  const doneM = lengthM * Math.min(1, Math.max(0, back ? 1 - share : share));
  const [, ...nodes] = route.nodes;
  const at = deckPoints(data)[start]?.at;
  if (!at) throw new Error(`crewWalk: no deck point ${start}`);
  const walk = { to: 'bow', start: at, from: start, nodes, lengthM, doneM } as const;
  return { ...walkPosition(walk, data), pose: 'walk', walkedM: doneM, lengthM };
}
