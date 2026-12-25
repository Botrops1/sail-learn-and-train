/**
 * What pushes her, for the picture of "Why?" (PHASE_DESKTOP_SPEC 11). The sails' pushes are the
 * simulator's own. The keel's is not worked out there (her keel simply holds her, `motion.ts`), so
 * it is the sideways push turned round, which is what a keel does once she sails steadily. Below
 * about two knots a keel does not grip (PT-47): there is none then. Pure.
 */
import { boat, isDinghy, type BoatData } from '../model/boat';
import type { SailForces } from '../model/sailForces';
import type { AppState } from './store';

export interface Pushes {
  /** Of the sails, along the boat, N, + = forwards. */
  forwardN: number;
  /** Of the sails, across the boat, N, + = to starboard. */
  sidewaysN: number;
  /** Of the keel, across the boat, N, + = to starboard; 0 while she is too slow for it. */
  keelN: number;
  /** Where the sails' pushes start: forward of the mast's foot and above the waterline, m. */
  sailsAt: { x: number; y: number };
  /** She moves fast enough for the keel to hold. */
  keelHolds: boolean;
}

/** A keel that holds lets go only at this share of the speed at which it took hold: no blinking in light wind. */
const LETS_GO = 0.8;

/**
 * Pure: the pushes from the sail forces, the side the wind comes over (apparent wind angle,
 * + starboard) and her speed; `held`: the keel held just before.
 */
export function pushesOf(
  forces: SailForces,
  awaDeg: number,
  speedMps: number,
  held = false,
  data: BoatData = boat,
): Pushes {
  const gripMps = data.physics.lowSpeed.windageFadeSpeedMps * (held ? LETS_GO : 1);
  const keelHolds = Math.abs(speedMps) >= gripMps;
  const sidewaysN = -Math.sign(awaDeg) * forces.sideN;
  const { boom, mast } = data.rig;
  const { tack, head, clewTrimmedRef } = data.sails.jib;
  const third = (points: (readonly number[])[]) =>
    points.reduce((sum, point) => sum + (point[0] ?? 0), 0) / 3;
  const parts = [
    { force: forces.main, x: mast.x - boom.length / 3 },
    { force: forces.jib, x: third([tack, head, clewTrimmedRef]) },
    { force: forces.gennaker, x: third([tack, head, clewTrimmedRef]) },
  ].map(({ force, x }) => ({
    x,
    y: force.ceHeightM,
    share: Math.hypot(force.driveN, force.sideN),
  }));
  const all = parts.reduce((sum, part) => sum + part.share, 0);
  const mean = (key: 'x' | 'y') =>
    all > 0
      ? parts.reduce((sum, part) => sum + part[key] * part.share, 0) / all
      : (parts[0]?.[key] ?? 0);
  return {
    forwardN: forces.driveN,
    sidewaysN,
    keelN: keelHolds ? 0 - sidewaysN : 0,
    keelHolds,
    sailsAt: { x: mean('x'), y: mean('y') },
  };
}

/** Pure: the pushes now, or null where there is no such picture (the dinghy slides sideways: a story of its own). */
export function pushesNow(state: AppState, held = false): Pushes | null {
  if (isDinghy() || state.motion === null) return null;
  return pushesOf(state.motion.forces, state.motion.awaDeg, state.boat.speedMps, held);
}

/** The pushes as shown: they follow the model's within about half a second, so that no gust makes them twitch. */
export function createSmoothPushes(timeConstantS = 0.5) {
  let shown: Pushes | null = null;
  let atS = 0;
  /** How much of the sideways push the keel's arrow takes: it grows and goes, it does not jump. */
  let grip = 0;
  return (now: Pushes | null, timeS: number): Pushes | null => {
    const dt = timeS - atS;
    atS = timeS;
    // A jump in time (a link, Reset) starts again.
    if (now === null || shown === null || dt < 0 || dt > 5) {
      shown = now;
      grip = now?.keelHolds ? 1 : 0;
      return shown;
    }
    const k = 1 - Math.exp(-dt / timeConstantS);
    const ease = (from: number, to: number) => from + (to - from) * k;
    const sidewaysN = ease(shown.sidewaysN, now.sidewaysN);
    const wanted = now.keelHolds ? 1 : 0;
    grip = Math.abs(wanted - grip) < 0.02 ? wanted : ease(grip, wanted);
    shown = {
      forwardN: ease(shown.forwardN, now.forwardN),
      sidewaysN,
      keelN: 0 - sidewaysN * grip,
      keelHolds: now.keelHolds,
      sailsAt: {
        x: ease(shown.sailsAt.x, now.sailsAt.x),
        y: ease(shown.sailsAt.y, now.sailsAt.y),
      },
    };
    return shown;
  };
}

/** A push in the weight that pushes as hard, rounded to 10 kg. */
export function pushKg(forceN: number, data: BoatData = boat): number {
  return Math.round(Math.abs(forceN) / data.physics.constants.gravityMps2 / 10) * 10;
}

/**
 * What is said under the picture: that the keel holds (`holds`), with what to try (`try`) or what the
 * learner has just done to it (`eased`); or why the picture is another one now.
 */
export type WhyLine = 'holds' | 'try' | 'eased' | 'slow' | 'behind' | 'back' | 'astern' | 'none';

/** What the lines depend on besides the pushes. */
export interface WhyInput {
  sheetPct: number;
  heelDeg: number;
  speedMps: number;
  /** The mainsail is set and full of wind. */
  mainPulls: boolean;
  timeS: number;
}

/** The main sheet let out by this much, and the sideways push and the heel less by this much. */
const EASED = { sheetPct: 3, sideShare: 0.06, heelDeg: 1 };
/** Easing does something to see with this much sideways push, and this much sheet left to let out. */
const TRY = { sideKg: 100, sheetPct: 80, mainFurlPct: 20, fill: 0.9 };
/** Less than this and the sails do not pull. */
const NO_PUSH_KG = 20;
/** Another line only when it has been true this long: no flicker in the gusts. */
const LINE_REST_S = 1;

/** Pure: what `createWhyLine` needs from the state. */
export function whyInput(state: AppState): WhyInput {
  return {
    sheetPct: state.controls.ctl_mainsheet,
    heelDeg: state.boat.heelDeg,
    speedMps: state.boat.speedMps,
    mainPulls: state.controls.ctl_main_furl >= TRY.mainFurlPct && state.rig.fill >= TRY.fill,
    timeS: state.rig.timeS,
  };
}

/** Compares with the hardest push since "Why?" was pressed or the sheet was last pulled in. */
export function createWhyLine() {
  let hardest: { sheet: number; sideN: number; heelDeg: number } | null = null;
  let said: WhyLine | null = null;
  let other: { line: WhyLine; sinceS: number } | null = null;

  const lineFor = (pushes: Pushes, input: WhyInput): WhyLine => {
    const { sheetPct } = input;
    const sideN = Math.abs(pushes.sidewaysN);
    const heel = Math.abs(input.heelDeg);
    const forwardKg = Math.sign(pushes.forwardN) * pushKg(pushes.forwardN);
    if (Math.abs(forwardKg) < NO_PUSH_KG && pushKg(sideN) < NO_PUSH_KG) return 'none';
    if (input.speedMps < 0 && pushes.keelHolds) return 'astern';
    if (forwardKg < NO_PUSH_KG) return 'back';
    if (!pushes.keelHolds) return 'slow';
    if (!hardest || sheetPct < hardest.sheet) hardest = { sheet: sheetPct, sideN, heelDeg: heel };
    if (sheetPct === hardest.sheet) {
      hardest.sideN = Math.max(hardest.sideN, sideN);
      hardest.heelDeg = Math.max(hardest.heelDeg, heel);
    }
    const eased =
      sheetPct >= hardest.sheet + EASED.sheetPct &&
      sideN <= hardest.sideN * (1 - EASED.sideShare) &&
      heel <= hardest.heelDeg - EASED.heelDeg;
    if (eased) return 'eased';
    if (pushKg(sideN) < TRY.sideKg) return sideN < pushes.forwardN ? 'behind' : 'holds';
    return input.mainPulls && sheetPct <= TRY.sheetPct ? 'try' : 'holds';
  };

  return (pushes: Pushes, input: WhyInput): WhyLine => {
    const now = lineFor(pushes, input);
    if (said === null || now === said) {
      other = null;
      said = now;
    } else if (other?.line !== now) other = { line: now, sinceS: input.timeS };
    else if (input.timeS - other.sinceS >= LINE_REST_S) {
      said = now;
      other = null;
    }
    return said;
  };
}
