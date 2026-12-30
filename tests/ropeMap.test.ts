import { describe, expect, it } from 'vitest';
import en from '../content/lang/en/ui.json';
import dinghy from '../content/boat/dinghy.json';
import { boat, type BoatData } from '../src/model/boat';
import { defaultControls } from '../src/model/controls';
import { ropeDrawings, type RopeStrand } from '../src/model/ropePaths';
import {
  hasRopeMap,
  isParked,
  quizDeeds,
  ROPE_PLACES,
  ropeMapRopes,
  type MapRope,
  type RopePlace,
} from '../src/model/ropeMap';
import { initialRig } from '../src/model/sim';
import { crossings, linePath, type Ends } from '../src/ui/ropeMapLines';

const ropes = ropeMapRopes();
const drawings = ropeDrawings(initialRig(defaultControls()));
const strandsOf = (rope: MapRope): RopeStrand[] =>
  drawings.find((drawing) => drawing.id === rope.ropeId)?.strands ?? [];

describe('M158 the rope map says what the boat file says', () => {
  it('the gennaker halyard is in use while that sail is up, the main halyard never', () => {
    const rope = (deed: string) => ropes.find((r) => r.deed === deed) as MapRope;
    for (const stage of [0, 3]) expect(isParked(rope('gennakerUp'), stage)).toBe(true);
    for (const stage of [4, 5]) expect(isParked(rope('gennakerUp'), stage)).toBe(false);
    expect(isParked(rope('mainUp'), 5)).toBe(true);
    expect(ropes.filter((r) => r.deed !== 'mainUp' && isParked(r, 5))).toEqual([]);
  });

  it('has every clutch once, from left to right as they lie on the boat', () => {
    const { clutchBanks, jibRollClutch } = boat.cockpitHardware;
    const count = clutchBanks.reduce((sum, bank) => sum + bank.clutches.length, 1);
    expect(ropes).toHaveLength(count);
    expect(new Set(ropes.map((rope) => rope.key)).size).toBe(count);
    expect(ropes.map((rope) => rope.label)).toEqual([
      'JIB ROLL',
      'SPI HALYARD',
      'Boom lift',
      'Main outhaul',
      'MAIN SHEET',
      'Vang',
      'Main sheet',
      'Main furling',
      'Main furling',
      'Main halyard',
      'Genoa sheet',
    ]);
    expect(jibRollClutch.z).toBeLessThan(0);
  });

  it('puts each rope on its own side, at that side’s winch', () => {
    for (const rope of ropes) {
      expect(rope.station, rope.key).toBe(rope.side);
      expect(rope.winchId, rope.key).toBe(`winch_primary_${rope.side}`);
    }
  });

  it('keeps the drawn order of the clutches: the tails lie from port to starboard', () => {
    // The strands that end in the cockpit, by where they pass the clutch banks.
    const x = boat.cockpitHardware.clutchBanks[0]?.x ?? 0;
    const zAtBank = (strand: RopeStrand): number => {
      const near = [...strand.points].sort((a, b) => Math.abs(a[0] - x) - Math.abs(b[0] - x))[0];
      return near?.[2] ?? 0;
    };
    const banked = ropes.filter((rope) => rope.mastFoot);
    const seen = new Map<string, number>();
    const z = banked.map((rope) => {
      const tails = strandsOf(rope)
        .filter((strand) => strand.tailEnd)
        .map(zAtBank)
        .sort((a, b) => a - b);
      const k = seen.get(rope.ropeId) ?? 0;
      seen.set(rope.ropeId, k + 1);
      return tails[k] as number;
    });
    expect(z.every(Number.isFinite)).toBe(true);
    expect([...z].sort((a, b) => a - b)).toEqual(z);
  });

  it('turns every rope at the foot of the mast but the jib furling line', () => {
    const footX = boat.rig.mast.x;
    for (const rope of ropes) {
      const low = strandsOf(rope)
        .flatMap((strand) => strand.points)
        .filter((p) => Math.abs(p[0] - footX) < 0.6 && Math.abs(p[2]) < 0.6 && p[1] < 3);
      expect(low.length > 0, rope.ropeId).toBe(rope.mastFoot);
    }
    expect(ropes.filter((rope) => !rope.mastFoot).map((rope) => rope.ropeId)).toEqual([
      'rope_jib_furling_line',
    ]);
  });

  it('gives every clutch the job and the place of its rope', () => {
    // BOAT_REFERENCE sections 3 and 4; the owner confirmed that the left furling clutch rolls in.
    expect(Object.fromEntries(ropes.map((rope) => [rope.key, [rope.place, rope.deed]]))).toEqual({
      r1: ['bow', 'jibRoll'],
      b1: ['masthead', 'gennakerUp'],
      b2: ['boomEnd', 'boomUp'],
      b3: ['boomEnd', 'mainOut'],
      b4: ['boom', 'mainIn'],
      b5: ['boom', 'boomDown'],
      a1: ['boom', 'mainIn'],
      a2: ['mast', 'mainRollIn'],
      a3: ['mast', 'mainRollOut'],
      a4: ['mainHead', 'mainUp'],
      a5: ['jibClew', 'jibIn'],
    });
    const over = ropes.filter((rope) => rope.via === 'masthead').map((rope) => rope.key);
    expect(over).toEqual(['b2', 'a4']);
  });

  it('says that the jib roll clutch lies further forward than the others', () => {
    const { clutchBanks, jibRollClutch } = boat.cockpitHardware;
    expect(jibRollClutch.x).toBeGreaterThan(Math.max(...clutchBanks.map((bank) => bank.x)) + 2);
  });

  it('names the place where each rope is drawn to pull', () => {
    const { mast, boom } = boat.rig;
    const points = (rope: MapRope) => strandsOf(rope).flatMap((strand) => strand.points);
    const top = Math.max(
      ...drawings.flatMap((d) => d.strands.flatMap((s) => s.points)).map((p) => p[1]),
    );
    const gooseneckY = boom.gooseneck[1] as number;
    const boomLength = -boat.rig.toppingLift.boomDistance;
    const near = (rope: MapRope, test: (p: readonly number[]) => boolean) =>
      points(rope).some((p) => test(p));
    const tests: Record<RopePlace, (p: readonly number[]) => boolean> = {
      bow: (p) => (p[0] ?? 0) > mast.x + 4 && (p[1] ?? 9) < 3,
      masthead: (p) => (p[1] ?? 0) > top * 0.9,
      boomEnd: (p) =>
        (p[0] ?? 0) < mast.x + boomLength * 0.8 && Math.abs((p[1] ?? 0) - gooseneckY) < 1.5,
      boom: (p) =>
        (p[0] ?? 0) < mast.x - 0.5 &&
        (p[0] ?? 0) > mast.x + boomLength &&
        Math.abs((p[1] ?? 0) - gooseneckY) < 1,
      mast: (p) => Math.abs((p[0] ?? 0) - mast.x) < 0.5 && (p[1] ?? 0) > mast.footY,
      // Up inside the mast to the sail's head: only its tail is drawn, out of the mast's foot.
      mainHead: (p) => Math.abs((p[0] ?? 0) - mast.x) < 0.2 && (p[1] ?? 0) > mast.footY,
      jibClew: (p) => (p[0] ?? 0) > mast.x + 0.2 && (p[0] ?? 0) < mast.x + 4,
    };
    const lead = boat.rig.lineLead.lines.find((line) => line.rope === 'rope_main_halyard');
    expect(lead?.from).toContain('head swivel');
    for (const rope of ropes) {
      expect(near(rope, tests[rope.place]), `${rope.ropeId} at ${rope.place}`).toBe(true);
    }
  });

  it('knows which ropes nobody works while sailing, and asks for all the others', () => {
    expect(ropes.filter((rope) => rope.parked).map((rope) => rope.ropeId)).toEqual([
      'rope_spi_halyard',
      'rope_main_halyard',
    ]);
    expect(quizDeeds(ropes)).toHaveLength(8);
  });

  it('is not there on the dinghy, which has no clutches', () => {
    expect(hasRopeMap(dinghy as unknown as BoatData)).toBe(false);
    expect(ropeMapRopes(dinghy as unknown as BoatData)).toEqual([]);
  });

  it('has words for every place, job and question', () => {
    const words = en as Record<string, string>;
    for (const place of ROPE_PLACES) expect(words[`ropemap.place.${place}`]).toBeTruthy();
    for (const rope of ropes) {
      expect(words[`ropemap.does.${rope.deed}`], rope.key).toBeTruthy();
      expect(
        words[`ropemap.${rope.parked ? 'parked' : 'ask'}.${rope.deed}`],
        rope.key,
      ).toBeTruthy();
    }
  });
});

describe('M158 the lines never meet', () => {
  /** The pieces of a line between its corners. */
  const pieces = ({ lower, upper }: Ends, share: number) =>
    [
      [lower, 0, lower, share],
      [lower, share, upper, share],
      [upper, share, upper, 1],
    ] as const;
  const meet = (a: readonly number[], b: readonly number[]) => {
    const [ax0, ay0, ax1, ay1] = a as [number, number, number, number];
    const [bx0, by0, bx1, by1] = b as [number, number, number, number];
    return (
      Math.min(ax0, ax1) <= Math.max(bx0, bx1) &&
      Math.min(bx0, bx1) <= Math.max(ax0, ax1) &&
      Math.min(ay0, ay1) <= Math.max(by0, by1) &&
      Math.min(by0, by1) <= Math.max(ay0, ay1)
    );
  };
  const banked = ropes.filter((rope) => rope.mastFoot);
  const footOf = (width: number) => banked.map((_, i) => width / 2 + (i - 4.5) * 24);

  it.each([760, 800, 832, 1100])('on a map %i px wide', (width) => {
    const plates = ropes.map((_, i) => ((i + 0.5) / ropes.length) * width).slice(1);
    const upper = banked.map((rope) => {
      const same = ropes.filter((other) => other.place === rope.place);
      const centre = ((ROPE_PLACES.indexOf(rope.place) + 0.5) / ROPE_PLACES.length) * width;
      return centre + (same.indexOf(rope) - (same.length - 1) / 2) * 20;
    });
    const foot = footOf(width);
    for (const ends of [
      banked.map((_, i) => ({ lower: plates[i] as number, upper: foot[i] as number })),
      banked.map((_, i) => ({ lower: foot[i] as number, upper: upper[i] as number })),
    ]) {
      const at = crossings(ends);
      for (let i = 0; i < ends.length; i += 1) {
        for (let j = i + 1; j < ends.length; j += 1) {
          for (const a of pieces(ends[i] as Ends, at[i] as number)) {
            for (const b of pieces(ends[j] as Ends, at[j] as number)) {
              expect(meet(a, b), `${banked[i]?.key} and ${banked[j]?.key}`).toBe(false);
            }
          }
        }
      }
    }
  });

  it('draws a straight line between two ends over each other', () => {
    expect(linePath({ lower: 50, upper: 51 }, 0.5, 100, 0)).toBe('M50 100L51 0');
    expect(linePath({ lower: 50, upper: 90 }, 0.5, 100, 0)).toBe(
      'M50 100V60Q50 50 60 50H80Q90 50 90 40V0',
    );
  });
});
