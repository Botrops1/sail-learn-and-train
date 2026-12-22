import { apparentWind } from './apparentWind';
import { boat, type BoatData } from './boat';
import { wrap180 } from './angles';
import { initialSide, solveBoom, type BoomInput, type BoomSolution } from './boomSolver';
import type { Controls } from './controls';
import { gybeArrived, gybeImpact, gybeStep, type GybeReport, type GybeSwing } from './gybe';
import { sailForces, type SailForces } from './sailForces';
import { solveGennaker, STOWED, type GennakerSetup, type GennakerSolution } from './gennaker';
import { jibSheetReleased, solveJib, type JibInput, type JibSolution } from './jib';
import { NO_DAMAGE, type SailDamage } from './trim';
import type { Vec3 } from './vec3';

/**
 * Per-frame rig state and `step` (PHASE1_SPEC 8, 9.1). Pure: no DOM, no three.js.
 *
 * - Rope controls do not jump: the rope length follows the target with a first-order lag
 *   (`visual.controlResponseTimeS`), so the user sees the boom move.
 * - Each frame the boom solver gives the pose the ropes allow; the drawn boom follows it with a
 *   critically damped spring (`visual.boomSmoothingTimeS`, faster while gybing).
 */

/**
 * Boat motion of the sails (PHASE2_SPEC 4.3, PHASE3_SPEC 7.3): `velocity[0]` is the speed of the
 * sails along the bow in m/s (the boat's speed plus the rig's pitching), `velocity[2]` their
 * sideways speed from rolling, + = to starboard; `velocity[1]` is 0. Zero in Phase 1 and while
 * the boat is held still.
 */
export interface BoatMotion {
  velocity: Vec3;
  headingDeg: number;
  /** Heel, degrees, + = starboard rail down (M8). Missing = upright. */
  heelDeg?: number;
}

export const AT_REST: Readonly<BoatMotion> = { velocity: [0, 0, 0], headingDeg: 0 };

/** Rope controls as currently applied (lagged towards the targets), % eased / % unfurled. */
export interface AppliedControls {
  mainsheet: number;
  vang: number;
  toppingLift: number;
  mainFurl: number;
  jibSheet: number;
  /** Jib out as asked for; the sheet may stop the furl earlier (jib.unfurled is what is reached). */
  jibFurl: number;
  /** The optional gennaker's sheet (% eased) and sock (% up), M106. */
  gennakerSheet: number;
  gennakerSock: number;
  /** Rudder angle, degrees (+ = back edge to starboard). Turns the drawn rudder and wheels. */
  rudder: number;
}

/** A value moved by a critically damped spring. */
export interface Spring {
  value: number;
  velocity: number;
}

export interface RigState {
  applied: AppliedControls;
  /** What the latest solve was for (a frame with the same input reuses it). */
  input?: BoomInput;
  /** The latest solve: where the ropes allow the boom to be, rope states, fill. */
  solution: BoomSolution;
  /** What is drawn: the boom swing and pitch and the main's fill, moving towards `solution`. */
  theta: Spring;
  psi: Spring;
  fill: number;
  /** True while the boom swings across after an accidental gybe. */
  gybing: boolean;
  /**
   * The boom's swing while it crosses (M11): the wind pushes it, `gybeStep` moves it in small
   * steps, and `theta` follows. Null when it is not swinging.
   */
  gybeSwing: GybeSwing | null;
  /** Seconds since the swing began (a swing that cannot finish is cut short). */
  gybeElapsedS: number;
  /** The latest gybe's energy and sheet load, from the moment the sheet stopped the boom. */
  lastGybe: GybeReport | null;
  /** Seconds the boom has been by the lee without crossing (the warning gets stronger, M11). */
  byTheLeeS: number;
  /** Seconds left to show the "GYBE" label (boom crossed with the wind from behind). */
  gybeLabelS: number;
  /** Seconds left to show the "Tack" label (boom crossed with the wind from ahead). */
  tackLabelS: number;
  /** What the latest jib solve was for, and its result (PHASE1_SPEC 8.5). */
  jibInput?: JibInput;
  jibSolution: JibSolution;
  /** What is drawn: the jib's rotation around the luff and its fill, moving towards the solve. */
  jibPhi: Spring;
  jibFill: number;
  /** The gennaker for the latest frame (M106); `set` false while it is stowed or snuffed. */
  gennaker: GennakerSolution;
  /** Simulation time, seconds (drives the flapping of a luffing sail). */
  timeS: number;
  /**
   * The wind the rig was solved for (PHASE2_SPEC 4.3): the apparent wind, quantised, and the true
   * wind it came from. Renderers read it; with the boat at rest it is the true wind.
   */
  wind: RigWind;
  /**
   * The sail forces of this frame (PHASE2_SPEC 8.3), from the apparent wind and the boat's heel:
   * the sheet loads of Realistic mode come from them.
   */
  forces: SailForces;
}

export interface RigWind {
  /** Apparent wind angle to the bow, + = from starboard; apparent wind speed, knots. */
  awaDeg: number;
  awsKn: number;
  /** True wind angle to the bow (compass wind direction minus heading) and speed, knots. */
  twaDeg: number;
  twsKn: number;
}

/** The true wind a rig is solved for when it is not the controls' (M10 gusts). */
export interface TrueWind {
  dirDeg: number;
  twsKn: number;
}

/**
 * The apparent wind for the boat's motion, quantised so that the solver's cache works
 * (PHASE2_SPEC 4.3). A boat at rest feels exactly the true wind: no rounding, so Phase 1 is
 * unchanged.
 */
export function rigWind(
  controls: Controls,
  motion: BoatMotion,
  data: BoatData,
  wind?: TrueWind,
): RigWind {
  const dirDeg = wind?.dirDeg ?? controls.ctl_wind_dir;
  const twsKn = wind?.twsKn ?? controls.ctl_wind_speed;
  const twaDeg = wrap180(dirDeg - motion.headingDeg);
  const speed = motion.velocity[0];
  const side = motion.velocity[2];
  if (speed === 0 && side === 0 && !wind) {
    return { awaDeg: twaDeg, awsKn: twsKn, twaDeg, twsKn };
  }
  const apparent = apparentWind(twsKn, twaDeg, speed, data, side);
  const { solverAwaStepDeg, solverAwsStepKn } = data.physics.integration;
  const awaPerStep = Math.round(1 / solverAwaStepDeg);
  const awsPerStep = Math.round(1 / solverAwsStepKn);
  return {
    awaDeg: Math.round(apparent.awaDeg * awaPerStep) / awaPerStep,
    awsKn: Math.round(apparent.awsKn * awsPerStep) / awsPerStep,
    twaDeg,
    twsKn,
  };
}

function applied(controls: Controls): AppliedControls {
  return {
    mainsheet: controls.ctl_mainsheet,
    vang: controls.ctl_vang,
    toppingLift: controls.ctl_topping_lift,
    mainFurl: controls.ctl_main_furl,
    jibSheet: controls.ctl_jib_sheet,
    jibFurl: controls.ctl_jib_furl,
    gennakerSheet: controls.ctl_gennaker_sheet,
    gennakerSock: controls.ctl_gennaker_sock,
    rudder: controls.ctl_rudder,
  };
}

function boomInput(wind: RigWind, rope: AppliedControls): BoomInput {
  return {
    windFromDeg: wind.awaDeg,
    windSpeedKn: wind.awsKn,
    mainsheetPct: rope.mainsheet,
    vangPct: rope.vang,
    toppingLiftPct: rope.toppingLift,
    unfurledPct: rope.mainFurl,
  };
}

function jibInput(
  controls: Controls,
  wind: RigWind,
  rope: AppliedControls,
  boom: BoomSolution,
): JibInput {
  return {
    windFromDeg: wind.awaDeg,
    windSpeedKn: wind.awsKn,
    sheetPct: rope.jibSheet,
    unfurledPct: rope.jibFurl,
    sheetReleased: jibSheetReleased(controls.ctl_jib_sheet),
    boomSide: boom.side,
  };
}

/** The sail forces for a rig that is solved for `wind` and sits at the motion's heel. */
function forcesOf(
  rig: Omit<RigState, 'forces'>,
  controls: Controls,
  motion: BoatMotion,
  data: BoatData,
  damage: SailDamage = NO_DAMAGE,
): SailForces {
  const { awsKn, awaDeg } = rig.wind;
  return sailForces(rig, controls, awsKn, awaDeg, motion.heelDeg ?? 0, data, damage);
}

/** What a shared link adds to its controls: the part of the rig's history that shows. */
export interface RigHistory {
  /**
   * The jib out (0..1) its sheet was taken up on, when that is not fully out: the jib was furled
   * with the sheet released, then the sheet was hauled on the smaller sail.
   */
  jibUnfurled?: number;
}

/**
 * The settled rig for a set of controls: the first frame, a shared link, a test. With a moving
 * boat it is settled for the apparent wind.
 */
export function initialRig(
  controls: Controls,
  data: BoatData = boat,
  history: RigHistory = {},
  motion: BoatMotion = AT_REST,
  trueWind?: TrueWind,
  gennaker: GennakerSetup = STOWED,
): RigState {
  const rope = applied(controls);
  const wind = rigWind(controls, motion, data, trueWind);
  const solution = solveBoom(
    boomInput(wind, rope),
    { side: initialSide(wind.awaDeg), thetaDeg: 0 },
    data,
  );
  const input = jibInput(controls, wind, rope, solution);
  // A link has no history: start from the angle the jib has fully out, so a released sheet on a
  // partly furled jib keeps that angle (as it would have while being furled).
  const fullyOut = solveJib(
    { ...input, unfurledPct: 100 },
    { side: solution.side, phiDeg: 0, unfurled: 1 },
    data,
  );
  const jib = solveJib(
    input,
    {
      side: fullyOut.side,
      phiDeg: fullyOut.phiDeg,
      unfurled: history.jibUnfurled ?? 1,
      sheetedFor: history.jibUnfurled ?? 1,
    },
    data,
  );
  const settled = {
    applied: rope,
    solution: { ...solution, gybe: false, tack: false },
    theta: { value: solution.thetaDeg, velocity: 0 },
    psi: { value: solution.psiDeg, velocity: 0 },
    fill: solution.fill,
    gybing: false,
    gybeSwing: null,
    gybeElapsedS: 0,
    lastGybe: null,
    byTheLeeS: 0,
    gybeLabelS: 0,
    tackLabelS: 0,
    jibSolution: { ...jib, tack: false },
    jibPhi: { value: jib.phiDeg, velocity: 0 },
    jibFill: jib.fill,
    gennaker: solveGennaker(gennaker, rope.gennakerSheet, rope.gennakerSock, wind.awaDeg, data, {
      thetaDeg: solution.thetaDeg,
      unfurled: rope.mainFurl / 100,
    }),
    timeS: 0,
    wind,
  };
  return { ...settled, forces: forcesOf(settled, controls, motion, data) };
}

/** Closer than this (in % or degrees) a lagged or smoothed value has arrived. */
const ARRIVED = 1e-4;

/** First-order lag: moves `value` towards `target` with time constant `tau`. */
export function lag(value: number, target: number, dt: number, tau: number): number {
  if (tau <= 0) return target;
  const next = target + (value - target) * Math.exp(-dt / tau);
  return Math.abs(next - target) < ARRIVED ? target : next;
}

function sameJibInput(a: JibInput, b: JibInput): boolean {
  return (
    a.windFromDeg === b.windFromDeg &&
    a.windSpeedKn === b.windSpeedKn &&
    a.sheetPct === b.sheetPct &&
    a.unfurledPct === b.unfurledPct &&
    a.sheetReleased === b.sheetReleased &&
    a.boomSide === b.boomSide
  );
}

function sameInput(a: BoomInput, b: BoomInput): boolean {
  return (
    a.windFromDeg === b.windFromDeg &&
    a.windSpeedKn === b.windSpeedKn &&
    a.mainsheetPct === b.mainsheetPct &&
    a.vangPct === b.vangPct &&
    a.toppingLiftPct === b.toppingLiftPct &&
    a.unfurledPct === b.unfurledPct
  );
}

/**
 * Critically damped spring towards `target` with time constant `tau`, solved exactly for a
 * constant target, so it is stable for any frame time.
 */
export function springTo(spring: Spring, target: number, dt: number, tau: number): Spring {
  if (tau <= 0) return { value: target, velocity: 0 };
  const omega = 1 / tau;
  const y0 = spring.value - target;
  const c = spring.velocity + omega * y0;
  const decay = Math.exp(-omega * dt);
  return {
    value: target + (y0 + c * dt) * decay,
    velocity: (spring.velocity - omega * c * dt) * decay,
  };
}

export interface StepOptions {
  /**
   * Rope lengths follow the controls at once (Realistic mode, PHASE1_SPEC 7.2.2: the winch,
   * a running rope or a hand already move them at their own speed). Easy mode: false, the
   * first-order lag of 7.1.
   */
  instantRopes?: boolean;
  /** The true wind (direction from, speed) when it is not the controls' (M10 gusts). */
  wind?: TrueWind;
  /** Flogging damage (M9): a torn sail gives less force, so the loads drop. */
  damage?: SailDamage;
  /** The gennaker's rigging (M106); stowed when missing. */
  gennaker?: GennakerSetup;
}

interface GybeProgress {
  swing: GybeSwing | null;
  elapsedS: number;
  last: GybeReport | null;
  /** The boom's drawn angle when the swing drives it, null when the spring does. */
  theta: Spring | null;
}

/**
 * The gybe (PHASE2_SPEC 11.2). Phase 1's trigger (`solution.gybe`) starts a swing; while it runs
 * the wind's push moves the boom in substeps; when the boom reaches the new side the sheet stops
 * it and the impact is worked out. A tack swings nothing: it crosses at the normal speed.
 */
function stepGybe(
  rig: RigState,
  solution: BoomSolution,
  rope: AppliedControls,
  wind: RigWind,
  heelDeg: number,
  dt: number,
  data: BoatData,
): GybeProgress {
  const mainOut = rope.mainFurl / 100;
  let swing = rig.gybeSwing;
  let elapsedS = rig.gybeElapsedS;
  let last = rig.lastGybe;
  if (solution.tack) swing = null;
  else if (solution.gybe && mainOut > data.physics.gybe.minMainOut) {
    const from = rig.theta.value;
    swing = { thetaDeg: from, omegaDegS: 0, startDeg: from, stopDeg: solution.thetaDeg };
    elapsedS = 0;
  } else if (swing) swing = { ...swing, stopDeg: solution.thetaDeg };
  if (!swing) return { swing: null, elapsedS: 0, last, theta: null };

  const substep = data.physics.gybe.substepS;
  const noWind = wind.awsKn < data.visual.solver.minWindKn;
  let remaining = dt;
  let timeS = rig.timeS;
  while (swing && remaining > 1e-12) {
    const h = Math.min(remaining, substep);
    swing = gybeStep(swing, wind.awaDeg, wind.awsKn, mainOut, heelDeg, h, data);
    remaining -= h;
    timeS += h;
    elapsedS += h;
    if (gybeArrived(swing)) {
      // The sheet stops the boom. A bump too small to matter is not reported.
      const impact = gybeImpact(swing, timeS, data);
      if (impact.energyJ >= data.physics.gybe.minReportJ) last = impact;
      return { swing: null, elapsedS: 0, last, theta: { value: swing.stopDeg, velocity: 0 } };
    }
    if (noWind || elapsedS >= data.physics.gybe.maxSwingS) {
      // Almost no wind: the push is too weak to finish the swing. The boom carries on at the
      // normal speed (the spring) to the new side, with no bump and no report.
      return {
        swing: null,
        elapsedS: 0,
        last,
        theta: { value: swing.thetaDeg, velocity: swing.omegaDegS },
      };
    }
  }
  const theta = swing ? { value: swing.thetaDeg, velocity: swing.omegaDegS } : null;
  return { swing, elapsedS, last, theta };
}

/**
 * Advances the rig by `dt` seconds towards the control targets. `motion` is the boat's
 * velocity and heading (zero in Phase 1): the rig is solved for the apparent wind it makes.
 */
export function step(
  sim: { controls: Controls; rig: RigState },
  dt: number,
  motion: BoatMotion = AT_REST,
  data: BoatData = boat,
  options: StepOptions = {},
): RigState {
  const { controls, rig } = sim;
  const wind = rigWind(controls, motion, data, options.wind);
  const v = data.visual;
  const target = applied(controls);
  // Realistic mode moves the ropes at their own speed (winch, running, hand): no extra lag.
  const tau = options.instantRopes ? 0 : v.controlResponseTimeS;
  const rope: AppliedControls = {
    mainsheet: lag(rig.applied.mainsheet, target.mainsheet, dt, tau),
    vang: lag(rig.applied.vang, target.vang, dt, tau),
    toppingLift: lag(rig.applied.toppingLift, target.toppingLift, dt, tau),
    mainFurl: lag(rig.applied.mainFurl, target.mainFurl, dt, tau),
    jibSheet: lag(rig.applied.jibSheet, target.jibSheet, dt, tau),
    // The furling line cannot run ahead of the jib: while the sheet stops the furl, the request
    // waits at the furl reached, so a released sheet lets the jib roll in smoothly, not jump.
    jibFurl: lag(rig.jibSolution.unfurled * 100, target.jibFurl, dt, tau),
    // While the gennaker crosses the boat after a gybe the new sheet stays fully eased (the store
    // set it); the lag towards the target starts when the crossing ends, so the clew does not jump.
    gennakerSheet:
      (options.gennaker?.crossS ?? 0) > 0
        ? rig.applied.gennakerSheet
        : lag(rig.applied.gennakerSheet, target.gennakerSheet, dt, tau),
    gennakerSock: lag(rig.applied.gennakerSock, target.gennakerSock, dt, tau),
    rudder: lag(rig.applied.rudder, target.rudder, dt, tau),
  };

  // Once the ropes have arrived, the controls usually stay put for many frames: reuse the solve.
  const input = boomInput(wind, rope);
  const solution =
    rig.input && sameInput(rig.input, input)
      ? { ...rig.solution, gybe: false, tack: false }
      : solveBoom(input, { side: rig.solution.side, thetaDeg: rig.solution.thetaDeg }, data);

  // Only a gybe swings across with the wind's push; a tack crosses at the normal speed.
  const gybe = stepGybe(rig, solution, rope, wind, motion.heelDeg ?? 0, dt, data);

  // The jib: solved like the boom; it crosses at the normal speed (the car slides across).
  const nextJibInput = jibInput(controls, wind, rope, solution);
  const jib =
    rig.jibInput && sameJibInput(rig.jibInput, nextJibInput)
      ? { ...rig.jibSolution, tack: false }
      : solveJib(
          nextJibInput,
          {
            side: rig.jibSolution.side,
            phiDeg: rig.jibSolution.phiDeg,
            unfurled: rig.jibSolution.unfurled,
            sheetedFor: rig.jibSolution.sheetedFor,
          },
          data,
        );
  // The boom as drawn: the gennaker is stopped by where the main is, not where it is going.
  const theta = gybe.theta ?? springTo(rig.theta, solution.thetaDeg, dt, v.boomSmoothingTimeS);
  const next: Omit<RigState, 'forces'> = {
    applied: rope,
    input,
    solution,
    theta,
    psi: springTo(rig.psi, solution.psiDeg, dt, v.boomSmoothingTimeS),
    fill: lag(rig.fill, solution.fill, dt, v.boomSmoothingTimeS),
    gybing: gybe.swing !== null,
    gybeSwing: gybe.swing,
    gybeElapsedS: gybe.elapsedS,
    lastGybe: gybe.last,
    byTheLeeS: solution.byTheLee ? rig.byTheLeeS + dt : 0,
    gybeLabelS: solution.gybe ? v.gybeLabelS : solution.tack ? 0 : Math.max(0, rig.gybeLabelS - dt),
    tackLabelS: solution.tack ? v.gybeLabelS : solution.gybe ? 0 : Math.max(0, rig.tackLabelS - dt),
    jibInput: nextJibInput,
    jibSolution: jib,
    jibPhi: springTo(rig.jibPhi, jib.phiDeg, dt, v.boomSmoothingTimeS),
    jibFill: lag(rig.jibFill, jib.fill, dt, v.boomSmoothingTimeS),
    gennaker: solveGennaker(
      options.gennaker ?? STOWED,
      rope.gennakerSheet,
      rope.gennakerSock,
      wind.awaDeg,
      data,
      { thetaDeg: theta.value, unfurled: rope.mainFurl / 100 },
    ),
    timeS: rig.timeS + dt,
    wind,
  };
  return { ...next, forces: forcesOf(next, controls, motion, data, options.damage) };
}
