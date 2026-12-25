/**
 * The last try beside the new one (PHASE_PRACTISE_SPEC 9), pure: where the see-through boat is now,
 * and how far from her. What it sailed comes from `rewind.ts`; it is drawn by `render3d/ghostBoat.ts`.
 */
import { DEG, wrap180 } from '../model/angles';
import type { AppState } from './store';

/** Tunable. */
export const GHOST = {
  /** Where both sail the same water one covers the other: it comes in between these distances, metres. */
  fadeInM: [3, 12],
  /** After its last moment the last try holds its course and speed so long, seconds, and fades in as many again. */
  goesOnS: 4,
  /** Its speed at the end is measured over so long, seconds. */
  speedOverS: 1,
  /** Less than this ahead or behind it counts as beside her. */
  levelM: 3,
  /** Out of sight, metres. */
  farM: 400,
} as const;

export type GhostGap = 'behind' | 'ahead' | 'beside';

export interface GhostNow {
  /** The moment of the last try that it shows: its sails and its rig. */
  state: AppState;
  eastM: number;
  northM: number;
  headingDeg: number;
  /** With the roll of the waves. */
  heelDeg: number;
  pitchDeg: number;
  heaveM: number;
  /** How plainly it shows, 0 … 1. */
  shown: number;
  gap: GhostGap;
  gapM: number;
}

/** Where the last try was at this moment of the app's time; null: there is none, or it is over. */
export function ghostNow(lastTry: readonly AppState[], state: AppState): GhostNow | null {
  const { timeS } = state.rig;
  const last = lastTry[lastTry.length - 1];
  const first = lastTry[0];
  if (!first || !last || timeS < first.rig.timeS) return null;
  const overS = timeS - last.rig.timeS;
  if (overS > 2 * GHOST.goesOnS) return null;
  let i = 0;
  while (i < lastTry.length - 1 && (lastTry[i + 1] as AppState).rig.timeS <= timeS) i += 1;
  const a = lastTry[i] as AppState;
  const b = lastTry[i + 1] ?? a;
  const lengthS = b.rig.timeS - a.rig.timeS;
  const u = lengthS > 0 ? Math.min(1, (timeS - a.rig.timeS) / lengthS) : 0;
  // It never stops dead at its end: the metres between them would then say how she sails on, not how
  // the two tries compare.
  const earlier = lastTry
    .filter((one) => last.rig.timeS - one.rig.timeS >= GHOST.speedOverS)
    .at(-1);
  const past = overS > 0 && earlier ? overS / (last.rig.timeS - earlier.rig.timeS) : 0;
  const onEastM = earlier ? (last.boat.eastM - earlier.boat.eastM) * past : 0;
  const onNorthM = earlier ? (last.boat.northM - earlier.boat.northM) * past : 0;
  const between = (from: number, to: number) => from + (to - from) * u;
  const eastM = between(a.boat.eastM, b.boat.eastM) + onEastM;
  const northM = between(a.boat.northM, b.boat.northM) + onNorthM;

  const [east, north] = [state.boat.eastM - eastM, state.boat.northM - northM];
  const h = state.boat.headingDeg * DEG;
  const aheadM = east * Math.sin(h) + north * Math.cos(h);
  const asideM = Math.abs(east * Math.cos(h) - north * Math.sin(h));
  const awayM = Math.hypot(east, north);
  if (awayM > GHOST.farM) return null;
  const [nearM, clearM] = GHOST.fadeInM;
  const apart = Math.min(1, Math.max(0, (awayM - nearM) / (clearM - nearM)));
  const along = Math.abs(aheadM) >= GHOST.levelM && Math.abs(aheadM) >= asideM / 2;
  return {
    state: a,
    eastM,
    northM,
    headingDeg: a.boat.headingDeg + wrap180(b.boat.headingDeg - a.boat.headingDeg) * u,
    heelDeg: between(a.boat.heelDeg + a.boat.waves.rollDeg, b.boat.heelDeg + b.boat.waves.rollDeg),
    pitchDeg: between(a.boat.waves.pitchDeg, b.boat.waves.pitchDeg),
    heaveM: between(a.boat.waves.heaveM, b.boat.waves.heaveM),
    shown: apart * Math.min(1, Math.max(0, 2 - overS / GHOST.goesOnS)),
    // How the last try lies seen from her: behind, when she is the one ahead.
    gap: !along ? 'beside' : aheadM > 0 ? 'behind' : 'ahead',
    gapM: along ? Math.abs(aheadM) : awayM,
  };
}
