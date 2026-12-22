import { DEG, smoothstep } from '../model/angles';
import { significantHeightM, type WaveTrain } from '../model/waves';
import { SCENE } from './sceneConfig';

/**
 * How the waves are drawn (the picture only; the boat rides the model's own smooth waves): crests
 * a little sharper than troughs, and short waves riding on the long ones once the sea is big, or
 * big waves would look like gentle hills.
 */
export interface DrawnWave {
  a: number;
  k: number;
  dE: number;
  dN: number;
  /** The phase at the boat. */
  phase: number;
  /** A short wave of the picture's own: it fades out round the hull. */
  chop: boolean;
}

export function drawnWaves(
  trains: readonly WaveTrain[],
  phases: readonly number[],
  boat: { eastM: number; northM: number },
  timeS: number,
  shortestM: number,
): DrawnWave[] {
  const waves: DrawnWave[] = trains.map((t, i) => ({
    a: t.amplitudeM,
    k: t.k,
    dE: t.dirEast,
    dN: t.dirNorth,
    phase: phases[i] ?? 0,
    chop: false,
  }));
  const main = trains[0];
  const c = SCENE.seaChop;
  const heightM = significantHeightM(trains);
  const much = smoothstep(c.fromM, c.fullM, heightM);
  if (!main || much === 0) return waves;
  for (const row of c.trains) {
    if (row.lengthM < shortestM) continue;
    const k = (2 * Math.PI) / row.lengthM;
    const to = (main.fromDeg + 180 + row.offsetDeg) * DEG;
    const [dE, dN] = [Math.sin(to), Math.cos(to)];
    const omega = Math.sqrt(9.81 * k);
    waves.push({
      // Never steeper than a real wave stands before it breaks.
      a: Math.min(row.share * heightM, c.maxSteepness / k) * much,
      k,
      dE,
      dN,
      phase: (k * (dE * boat.eastM + dN * boat.northM) - omega * timeS) % (2 * Math.PI),
      chop: true,
    });
  }
  return waves;
}

/** Height and slopes at a map offset from the boat; `out` is refilled: [height, ∂/∂east, ∂/∂north]. */
export function drawnSurface(
  waves: readonly DrawnWave[],
  eastM: number,
  northM: number,
  out: [number, number, number],
): void {
  const c = SCENE.seaChop;
  const away = smoothstep(c.clearM[0], c.clearM[1], Math.hypot(eastM, northM));
  out[0] = 0;
  out[1] = 0;
  out[2] = 0;
  for (const w of waves) {
    const a = w.chop ? w.a * away : w.a;
    if (a === 0) continue;
    const arg = w.phase + w.k * (w.dE * eastM + w.dN * northM);
    const sharp = 0.5 * c.sharpness * w.k * a * a;
    out[0] += a * Math.cos(arg) + sharp * Math.cos(2 * arg);
    const slope = -w.k * (a * Math.sin(arg) + 2 * sharp * Math.sin(2 * arg));
    out[1] += slope * w.dE;
    out[2] += slope * w.dN;
  }
}
