import { boat, hasFeature, type BoatData } from './boat';
import { tailSpecs, type StationId } from './realistic';

/**
 * The rope map (PHASE_DESKTOP2_SPEC 7): every rope end that comes back to the cockpit, from the
 * place on the boat where it pulls to its clutch and winch. Clutches, words, sides and winches come
 * from the boat file through `tailSpecs`; only the place where a rope pulls is written here, and
 * `tests/ropeMap.test.ts` holds each against the rope as drawn on the boat.
 */

/** Where a rope pulls, in the map's order from left to right. */
export const ROPE_PLACES = [
  'bow',
  'masthead',
  'boomEnd',
  'boom',
  'mast',
  'mainHead',
  'jibClew',
] as const;
export type RopePlace = (typeof ROPE_PLACES)[number];

/** What pulling a rope end does; the words are `ropemap.does.<id>`. */
export type RopeDeed =
  | 'jibRoll'
  | 'gennakerUp'
  | 'boomUp'
  | 'mainOut'
  | 'mainIn'
  | 'boomDown'
  | 'mainRollIn'
  | 'mainRollOut'
  | 'mainUp'
  | 'jibIn';

/** The halyards stay as they are while sailing, so the quiz does not ask for them. */
export type QuizDeed = Exclude<RopeDeed, 'gennakerUp' | 'mainUp'>;

/** The rigging step at which the gennaker is hoisted on its halyard. */
const GENNAKER_UP_STAGE = 4;

/** Per rope, or per end where the two ends do different things. */
const PULLS: Readonly<
  Record<string, { place: RopePlace; deed: RopeDeed; via?: 'masthead'; three?: true }>
> = {
  rope_jib_furling_line: { place: 'bow', deed: 'jibRoll' },
  rope_spi_halyard: { place: 'masthead', deed: 'gennakerUp' },
  rope_topping_lift: { place: 'boomEnd', deed: 'boomUp', via: 'masthead' },
  rope_outhaul: { place: 'boomEnd', deed: 'mainOut', three: true },
  rope_mainsheet: { place: 'boom', deed: 'mainIn' },
  rope_vang: { place: 'boom', deed: 'boomDown' },
  'rope_main_furling_line/furl': { place: 'mast', deed: 'mainRollIn', three: true },
  'rope_main_furling_line/unfurl': { place: 'mast', deed: 'mainRollOut', three: true },
  rope_main_halyard: { place: 'mainHead', deed: 'mainUp', via: 'masthead' },
  rope_jib_sheet: { place: 'jibClew', deed: 'jibIn' },
};

export interface MapRope {
  /** The clutch's key, e.g. "a5"; also the key of the rope end. */
  key: string;
  ropeId: string;
  /** The words on the boat, as written. */
  label: string;
  side: 'port' | 'starboard';
  station: StationId;
  winchId: string;
  place: RopePlace;
  deed: RopeDeed;
  /** It runs over the top of the mast before it comes down to its foot. */
  via?: 'masthead';
  /** The outhaul and the furling line's two ends: they move together, and light together on the boat. */
  three?: true;
  /** False for the one rope that runs along the side deck. */
  mastFoot: boolean;
  /** A halyard that stays as it is while sailing (no control of its own); in use now: `isParked`. */
  parked: boolean;
}

/** Whether a rope is out of use now: the gennaker's halyard works once that sail is up. */
export function isParked(rope: MapRope, gennakerStage: number): boolean {
  return rope.parked && !(rope.deed === 'gennakerUp' && gennakerStage >= GENNAKER_UP_STAGE);
}

/** True on a boat with clutches: the dinghy has none, so no map. */
export function hasRopeMap(data: BoatData = boat): boolean {
  return hasFeature('winches', data);
}

/** The rope ends as they lie from left to right, seen from the wheel looking forward. */
export function ropeMapRopes(data: BoatData = boat): MapRope[] {
  if (!hasRopeMap(data)) return [];
  const hardware = data.cockpitHardware;
  const roll = hardware.jibRollClutch.id;
  const zOf = (bankId: string): number =>
    bankId === roll
      ? hardware.jibRollClutch.z
      : (hardware.clutchBanks.find((bank) => bank.id === bankId)?.z ?? 0);
  return tailSpecs(data)
    .filter((spec) => spec.clutch)
    .sort((a, b) => zOf(a.bankId) - zOf(b.bankId) || a.slot - b.slot)
    .map((spec) => {
      const pull = PULLS[`${spec.ropeId}/${spec.tail}`] ?? PULLS[spec.ropeId];
      if (!pull) throw new Error(`The rope map does not know where ${spec.ropeId} pulls.`);
      return {
        key: spec.key,
        ropeId: spec.ropeId,
        label: spec.label,
        side: zOf(spec.bankId) < 0 ? 'port' : 'starboard',
        station: spec.station,
        winchId: spec.winchId,
        ...pull,
        mastFoot: spec.bankId !== roll,
        parked: spec.controlId === null,
      };
    });
}

/** The jobs the quiz asks for: every deed of a rope that is worked while sailing. */
export function quizDeeds(ropes: readonly MapRope[] = ropeMapRopes()): QuizDeed[] {
  const asked = ropes.filter((rope) => !rope.parked).map((rope) => rope.deed as QuizDeed);
  return [...new Set(asked)];
}
