import { describe, expect, it } from 'vitest';
import { drawnSurface, drawnWaves } from '../src/render3d/seaChop';
import { elevation, initialSea, waveTrains } from '../src/model/waves';

const at = { eastM: 120, northM: -40 };
const phases = [0.4, 2.1, 4.2];
const surface = (windKn: number, setting: 'coastal' | 'open', cellM = 8) => {
  const trains = waveTrains(initialSea(setting, { dirDeg: 45, twsKn: windKn }));
  return { trains, waves: drawnWaves(trains, phases, at, 12, cellM) };
};

describe('big waves in the picture', () => {
  it('a small sea is drawn as the model has it; a big one gets short waves on top', () => {
    const small = surface(8, 'coastal');
    expect(small.waves).toHaveLength(small.trains.length);
    const big = surface(28, 'open');
    expect(big.waves.filter((w) => w.chop)).toHaveLength(3);
    // Only waves the mesh can carry.
    expect(surface(28, 'open', 16).waves.filter((w) => w.chop)).toHaveLength(1);
  });

  it('round the hull the drawn water stays close to the water she rides', () => {
    const { trains, waves } = surface(28, 'open');
    const out: [number, number, number] = [0, 0, 0];
    for (let x = -8; x <= 8; x += 1) {
      drawnSurface(waves, x, x / 2, out);
      expect(Math.abs(out[0] - elevation(trains, phases, x, x / 2))).toBeLessThan(0.25);
    }
  });

  it('its slopes match its heights', () => {
    const { waves } = surface(28, 'open');
    const a: [number, number, number] = [0, 0, 0];
    const b: [number, number, number] = [0, 0, 0];
    for (const [e, n] of [
      [40, 10],
      [-55, 30],
      [33, -70],
    ] as const) {
      drawnSurface(waves, e, n, a);
      drawnSurface(waves, e + 0.01, n, b);
      expect((b[0] - a[0]) / 0.01).toBeCloseTo(a[1], 2);
      drawnSurface(waves, e, n + 0.01, b);
      expect((b[0] - a[0]) / 0.01).toBeCloseTo(a[2], 2);
    }
  });
});
