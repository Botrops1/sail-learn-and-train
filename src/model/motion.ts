import { apparentWind } from './apparentWind';
import { DEG, interpTable, wrap180, wrap360 } from './angles';
import { boat as hanse508, type BoatData } from './boat';
import { controlSpec, type Controls } from './controls';
import {
  boardLift,
  capsizeHeelDeg,
  crewMomentNm,
  outhaulPower,
  type CapsizeState,
  type Sit,
} from './dinghy';
import { rightingMomentNm, rollDamping, rollInertia } from './heel';
import { boatMassKg, hullResistance, type Resistance } from './hullResistance';
import {
  NO_FORCES,
  hullLowSpeedForces,
  mergeHits,
  steerShare,
  swayMassKg,
  yawInertiaKgM2,
  yawQuadDragNm,
  type ContactHit,
  type ExternalForces,
} from './lowSpeed';
import { sailForces, type SailForces } from './sailForces';
import type { GennakerSetup } from './gennaker';
import { initialRig, type RigState } from './sim';
import type { SailDamage } from './trim';
import {
  addedResistanceN,
  initialWaveMotion,
  rigMotion,
  stepWaveMotion,
  surgeMps2,
  waveYawDeg,
  type WaveMotion,
} from './waveMotion';
import type { WaveTrain } from './waves';

/**
 * Boat motion on open water (PHASE2_SPEC 6.3): speed, heading and position from the sail forces
 * and the hull resistance. A teaching model, not a velocity prediction program. Pure.
 */
export interface BoatState {
  mode: 'sailing' | 'held';
  /** Compass heading, [0, 360). */
  headingDeg: number;
  /** Speed along the bow, m/s, + ahead. */
  speedMps: number;
  /** + = heading increasing (turning to starboard). */
  yawRateDegS: number;
  /** Sideways speed of the turning point (`lowSpeed.cgX`), m/s, + = to starboard. Not in the link (M40). */
  swayMps: number;
  /** + = heeled to starboard. */
  heelDeg: number;
  heelRateDegS: number;
  /** Seconds the "round-up" alert still shows (M8); set while she turns into the wind. */
  roundUpS: number;
  /** Seconds she has been heeled more than `heel.overpoweredHeelDeg` (M8). */
  overpoweredS: number;
  /** M114, dinghy only: seconds her heel has been towards the sailor by more than `dinghy.windwardHeelAlertDeg`. */
  windwardHeelS: number;
  /** Metres east and north of where the boat started. */
  eastM: number;
  northM: number;
  /** Heave, pitch and roll on the waves, and the wave phases at the boat (M14). */
  waves: WaveMotion;
}

export function initialBoat(overrides: Partial<BoatState> = {}): BoatState {
  return {
    mode: 'sailing',
    headingDeg: 0,
    speedMps: 0,
    yawRateDegS: 0,
    swayMps: 0,
    heelDeg: 0,
    heelRateDegS: 0,
    roundUpS: 0,
    overpoweredS: 0,
    windwardHeelS: 0,
    eastM: 0,
    northM: 0,
    waves: initialWaveMotion(),
    ...overrides,
  };
}

export interface MotionInputs {
  /** Compass direction the true wind comes from, and its speed. */
  windDirDeg: number;
  twsKn: number;
  /** The rudder as applied (the lagged wheel), degrees, + = to starboard. */
  rudderDeg: number;
  rig: RigState;
  controls: Controls;
  engineThrustN: number;
  /**
   * The most rudder the steering can give now (the autopilot's limit, or the wheel's), for the
   * round-up test. Missing: the wheel's.
   */
  rudderLimitDeg?: number;
  /** Flogging damage (M9): a torn sail gives less force. Missing = new sails. */
  damage?: SailDamage;
  /** The wave trains now (M14); missing = none (M15: they act on the sails, the steering and the speed). */
  trains?: readonly WaveTrain[];
  /**
   * Forces from outside the boat (thrusters, lines, chain, contact, ground), evaluated at the
   * start of every substep with the boat as it stands then (M40).
   */
  external?: (boat: BoatState) => ExternalForces;
  /**
   * M114, the Training dinghy only (absent on the Hanse: today's behaviour): the sailor's seat and
   * side, the centreboard, and the share of the mainsail's force the outhaul leaves.
   */
  dinghy?: {
    sit: Sit;
    side: 1 | -1;
    boardPct: number;
    mainPower: number;
    /** M116: while not upright she lies at the capsize heel, gives no force and drifts (10.3). */
    capsize: CapsizeState;
  };
}

export interface MotionReport {
  forces: SailForces;
  resistance: Resistance;
  awsKn: number;
  awaDeg: number;
  twaDeg: number;
  /** Heeling moment, righting moment (Nm), rudder grip and the rudder angle that turns her (M8). */
  heelMomentNm: number;
  rightingMomentNm: number;
  grip: number;
  effectiveRudderDeg: number;
  /** She is turning into the wind by herself (the alert stays set for 3 s). */
  roundUp: boolean;
  /**
   * The waves' action in the last substep (M15; 0 in Held still): extra resistance (N, raw), the
   * extra rudder they give (degrees) and the sails' sideways speed from rolling (m/s).
   */
  waveResistanceN: number;
  waveYawDeg: number;
  rigSideMps: number;
  /** Sideways speed of the turning point at the end of the step, m/s (M40). */
  swayMps: number;
  /** The hull's own low-speed forces (wind on the hull, prop walk, prop wash) in the last substep (M40). */
  lowSpeed: ExternalForces;
  /** What `inputs.external` returned in the last substep (M40; zero without one). */
  external: ExternalForces;
  /** M43: what our hull touched during the step, one entry per obstacle and hull part (see `mergeHits`). */
  contacts: ContactHit[];
}

const NO_TRAINS: readonly WaveTrain[] = [];

/** How long the round-up alert stays set after the last substep that met the test, seconds. */
export const ROUND_UP_HOLD_S = 3;

/** Mass including the water the hull drags along, kg. */
export function effectiveMassKg(data: BoatData = hanse508): number {
  return boatMassKg(data) * (1 + data.physics.mass.addedMassFraction);
}

/** How many substeps a step of `dt` seconds takes: none longer than `integration.maxStepS`. */
export function substepCount(dt: number, data: BoatData = hanse508): number {
  return Math.max(1, Math.ceil(dt / data.physics.integration.maxStepS));
}

/** Advances the boat by `dt` seconds, in substeps of at most `integration.maxStepS`. */
export function stepBoat(
  boatState: BoatState,
  inputs: MotionInputs,
  dt: number,
  data: BoatData = hanse508,
): { boat: BoatState; report: MotionReport } {
  const { turnLengthM, yawLagS } = data.physics.steering;
  const ls = data.physics.lowSpeed;
  const mEff = effectiveMassKg(data);
  const swayMass = swayMassKg(data);
  const yawInertia = yawInertiaKgM2(data);
  const yawQuad = yawQuadDragNm(data);
  const held = boatState.mode === 'held';
  const count = held ? 1 : substepCount(dt, data);
  const h = held ? 0 : dt / count;

  const heelData = data.physics.heel;
  const inertia = rollInertia(data);
  const damping = rollDamping(data);
  const rudderLimit = inputs.rudderLimitDeg ?? controlSpec('ctl_rudder').max;
  let {
    headingDeg,
    speedMps,
    yawRateDegS,
    swayMps,
    heelDeg,
    heelRateDegS,
    roundUpS,
    overpoweredS,
    windwardHeelS,
  } = boatState;
  let { eastM, northM, waves } = boatState;
  const trains = inputs.trains ?? NO_TRAINS;
  if (held) {
    // Held still: the boat bobs on the waves, nothing else moves (PHASE3_SPEC 6.3).
    const waveSteps = substepCount(dt, data);
    for (let i = 0; i < waveSteps; i += 1) {
      waves = stepWaveMotion(waves, trains, 0, headingDeg, dt / waveSteps, data);
    }
  }
  if (held) {
    speedMps = 0;
    swayMps = 0;
    heelDeg = 0;
    windwardHeelS = 0;
  }
  const dinghy = inputs.dinghy;
  const windwardAlertDeg = data.dinghy?.windwardHeelAlertDeg ?? Infinity;
  // M116: a capsized dinghy lies at the phase's heel (Held still and Pause too), sails and steering do nothing.
  const capsizeHeel = dinghy ? capsizeHeelDeg(dinghy.capsize, data) : null;
  const capsizeData = capsizeHeel === null ? undefined : data.dinghy?.capsize;
  if (capsizeHeel !== null) {
    heelDeg = capsizeHeel;
    heelRateDegS = 0;
    swayMps = 0;
    yawRateDegS = 0;
    roundUpS = 0;
    overpoweredS = 0;
    windwardHeelS = 0;
  }
  let report: MotionReport | undefined;
  const hits = new Map<string, ContactHit>();
  for (let i = 0; i < count; i += 1) {
    const twaDeg = wrap180(inputs.windDirDeg - headingDeg);
    if (!held) {
      waves = stepWaveMotion(waves, trains, speedMps, headingDeg, h, data);
      if (waves.slam.agoS === 0) {
        speedMps *= 1 - data.physics.waveResponse.slam.speedLoss * waves.slam.strength;
      }
    }
    // Forces from outside, with the boat as it stands now (M40).
    const ext =
      !held && inputs.external
        ? inputs.external({
            ...boatState,
            headingDeg,
            speedMps,
            yawRateDegS,
            swayMps,
            eastM,
            northM,
          })
        : NO_FORCES;
    if (ext.contacts) mergeHits(hits, ext.contacts);
    // The rocking moves the sails through the air (M15): they feel it as a swing in the wind.
    const rocking = held ? { forwardMps: 0, sideMps: 0 } : rigMotion(waves, data);
    const wind = apparentWind(
      inputs.twsKn,
      twaDeg,
      speedMps + rocking.forwardMps,
      data,
      rocking.sideMps + swayMps,
    );
    const sailed = sailForces(
      inputs.rig,
      inputs.controls,
      wind.awsKn,
      wind.awaDeg,
      heelDeg,
      data,
      inputs.damage,
      dinghy?.mainPower,
    );
    const forces = capsizeData
      ? { ...sailed, driveN: 0, sideN: 0, heelMomentNm: 0, windageN: 0 }
      : sailed;
    const resistance = hullResistance(
      speedMps,
      forces.sideN,
      heelDeg,
      inputs.rudderDeg,
      data,
      dinghy?.boardPct,
    );
    const makeReport = (
      grip: number,
      effectiveRudderDeg: number,
      roundUp: boolean,
      waveResistance = 0,
      waveYaw = 0,
      low: ExternalForces = NO_FORCES,
    ): MotionReport => ({
      forces,
      resistance,
      awsKn: wind.awsKn,
      awaDeg: wind.awaDeg,
      twaDeg,
      heelMomentNm: forces.heelMomentNm,
      rightingMomentNm: rightingMomentNm(heelDeg, data),
      grip,
      effectiveRudderDeg,
      roundUp,
      waveResistanceN: waveResistance,
      waveYawDeg: waveYaw,
      rigSideMps: held ? 0 : rocking.sideMps,
      swayMps,
      lowSpeed: low,
      external: ext,
      contacts: [],
    });
    if (held) {
      report = makeReport(1, inputs.rudderDeg, false);
      break;
    }
    if (capsizeData) {
      // Over: no sail, steering or engine force; her way dies away and she drifts downwind (10.3).
      speedMps *= Math.exp(-h / capsizeData.stopTimeS);
      const psiNow = headingDeg * DEG;
      const away = (inputs.windDirDeg + 180) * DEG;
      const drift = inputs.twsKn > 0 ? capsizeData.driftMps : 0;
      eastM += (speedMps * Math.sin(psiNow) + drift * Math.sin(away)) * h;
      northM += (speedMps * Math.cos(psiNow) + drift * Math.cos(away)) * h;
      report = makeReport(1, 0, false);
      continue;
    }

    const push = forces.driveN + forces.windageN + inputs.engineThrustN + ext.surgeN;
    const waveResistance = addedResistanceN(speedMps, headingDeg, trains, data);
    const acceleration = (push - Math.sign(speedMps) * resistance.totalN - waveResistance) / mEff;
    const before = speedMps;
    speedMps += (acceleration + (trains.length > 0 ? surgeMps2(waves, data) : 0)) * h;
    if (before !== 0 && Math.sign(speedMps) !== Math.sign(before)) {
      // Crossed zero: she stops if the push cannot beat the resistance at the new speed.
      const after = hullResistance(
        speedMps,
        forces.sideN,
        heelDeg,
        inputs.rudderDeg,
        data,
        dinghy?.boardPct,
      );
      if (Math.abs(push) < after.totalN) speedMps = 0;
    }

    // Roll: the sails heel her, the hull's shape rights her, the water damps it.
    let rollRate = heelRateDegS * DEG;
    // The dinghy's sailor adds his weight to the moments (M114, PT-76, PT-77).
    const crewNm = dinghy ? crewMomentNm(heelDeg, dinghy.sit, dinghy.side, data, wind.awaDeg) : 0;
    rollRate +=
      ((forces.heelMomentNm + crewNm - rightingMomentNm(heelDeg, data) - damping * rollRate) /
        inertia) *
      h;
    heelDeg += (rollRate * h) / DEG;
    if (Math.abs(heelDeg) >= heelData.maxHeelDeg) {
      heelDeg = Math.sign(heelDeg) * heelData.maxHeelDeg;
      rollRate = 0;
    }
    heelRateDegS = rollRate / DEG;
    if (dinghy) {
      // On the dinghy "overpowered" is a heel away from the sailor; towards him is the other warning.
      overpoweredS = heelDeg * dinghy.side < -heelData.overpoweredHeelDeg ? overpoweredS + h : 0;
      windwardHeelS = heelDeg * dinghy.side > windwardAlertDeg ? windwardHeelS + h : 0;
    } else {
      overpoweredS = Math.abs(heelDeg) > heelData.overpoweredHeelDeg ? overpoweredS + h : 0;
    }

    // Steering: the rudder loses grip as she heels, and the heel itself turns her to windward.
    const gripNow = interpTable(heelData.rudderGripByHeelDeg, Math.abs(heelDeg));
    const effectiveRudderDeg =
      gripNow * inputs.rudderDeg - heelData.weatherHelmDegPerDegHeel * heelDeg;
    // The waves push on the bow like extra rudder (M15).
    const waveYaw = waveYawDeg(waves, trains, headingDeg, data);
    const rTarget = (speedMps * Math.tan((effectiveRudderDeg + waveYaw) * DEG)) / turnLengthM;

    // Slow speed (M40): the hull's own wind, prop walk and prop wash, then sway and yaw. Above
    // the fade speeds these are all 0 and the yaw is exactly the steering above.
    const low = hullLowSpeedForces(
      speedMps,
      swayMps,
      inputs.twsKn,
      twaDeg,
      inputs.engineThrustN,
      inputs.rudderDeg,
      data,
    );
    const keelLift = dinghy ? boardLift(dinghy.boardPct, data) : ls.keelLiftNPerMps2;
    const swayDrag =
      (keelLift * Math.abs(speedMps) + ls.swayLinearDragNPerMps) * swayMps +
      0.5 *
        data.physics.constants.waterDensityKgM3 *
        ls.lateralDragCoefficient *
        ls.lateralAreaM2 *
        Math.abs(swayMps) *
        swayMps;
    // The dinghy's sails push her sideways (wind over starboard: to port); the Hanse's keel holds her.
    const sailSideN = dinghy ? -Math.sign(wind.awaDeg) * forces.sideN : 0;
    swayMps += ((low.sideN + ext.sideN + sailSideN - swayDrag) / swayMass) * h;

    const grip = steerShare(speedMps, data);
    const loose = 1 - grip;
    let r = yawRateDegS * DEG;
    r += grip * (rTarget - r) * (1 - Math.exp(-h / yawLagS));
    r +=
      ((low.momentNm +
        ext.momentNm -
        loose * (ls.yawLinearDampingNmPerRadS * r + yawQuad * Math.abs(r) * r)) /
        yawInertia) *
      h;
    yawRateDegS = r / DEG;
    headingDeg = wrap360(headingDeg + yawRateDegS * h);
    // The mast's own sideways speed: the turning point's sway plus the spin about it.
    const mastSideMps = swayMps + r * -ls.cgX;
    const psi = headingDeg * DEG;
    eastM += (speedMps * Math.sin(psi) + mastSideMps * Math.cos(psi)) * h;
    northM += (speedMps * Math.cos(psi) - mastSideMps * Math.sin(psi)) * h;

    // Round-up: heeled, turning into the wind, with the rudder (almost) hard over against it.
    const intoWind = yawRateDegS * Math.sign(twaDeg) > heelData.roundUpMinYawRateDegS;
    const rudderAgainst = -Math.sign(yawRateDegS) * inputs.rudderDeg >= 0.9 * rudderLimit;
    roundUpS =
      Math.abs(heelDeg) >= heelData.roundUpMinHeelDeg && intoWind && rudderAgainst
        ? ROUND_UP_HOLD_S
        : Math.max(0, roundUpS - h);
    report = makeReport(gripNow, effectiveRudderDeg, roundUpS > 0, waveResistance, waveYaw, low);
  }
  if (!report) throw new Error('stepBoat: no substep ran');
  if (hits.size > 0) report = { ...report, contacts: [...hits.values()] };
  // Held still: the boat is returned as it is (the store has already zeroed its speed), with
  // the wave motion.
  const next: BoatState = held
    ? capsizeHeel === null
      ? waves === boatState.waves
        ? boatState
        : { ...boatState, waves }
      : { ...boatState, heelDeg, heelRateDegS, waves }
    : {
        ...boatState,
        headingDeg,
        speedMps,
        yawRateDegS,
        swayMps,
        heelDeg,
        heelRateDegS,
        roundUpS,
        overpoweredS,
        windwardHeelS,
        eastM,
        northM,
        waves,
      };
  return { boat: next, report };
}

export interface SteadyState {
  speedMps: number;
  heelDeg: number;
  awsKn: number;
  awaDeg: number;
  /** M114: a heel that reached `maxHeelDeg` with no balance: over on the leeward or the windward side; 'none' otherwise and on the Hanse. */
  capsize: 'none' | 'leeward' | 'windward';
  /** M114: the angle between her heading and her track through the water, degrees (0 on the Hanse). */
  leewayDeg: number;
}

/** Rounds of `steadyState`: each halves what is left of the way to the settled speed and heel. */
const STEADY_ROUNDS = 40;

/** Settled for a search (`opts.quick`): the last round changed the speed and the heel by less than this. */
const QUICK = { speedMps: 0.002, heelDeg: 0.02 } as const;

/** M114: the step of the dinghy's heel walk, degrees. */
const HEEL_WALK_STEP_DEG = 0.25;

/**
 * The speed the boat settles at with the controls as they are and her heading held
 * (PHASE2_SPEC 6.3): for links without `bs`, Reset and the calibration tests. With `opts.heel`
 * she also heels until the righting moment balances the sails' heeling moment (M8), and the
 * heel takes drive away. `opts.engineThrustN` (M12) adds the engine's push, ahead only: a link
 * with the engine running opens at the speed it gives. `opts.trains` (M15) adds the waves' extra
 * resistance; the rocking is left out (it averages out).
 */
export function steadyState(
  controls: Controls,
  headingDeg: number,
  data: BoatData = hanse508,
  opts: SteadyOptions = {},
): SteadyState {
  const rounds = settling(controls, headingDeg, data, opts);
  for (;;) {
    const round = rounds.next();
    if (round.done) return round.value;
  }
}

export interface SteadyOptions {
  heel?: boolean;
  windDirDeg?: number;
  twsKn?: number;
  engineThrustN?: number;
  trains?: readonly WaveTrain[];
  /** M106: the gennaker's rigging; stowed when missing. */
  gennaker?: GennakerSetup;
  /** M114: the Training dinghy's seat, centreboard and outhaul (`side` defaults to the windward side). */
  dinghy?: { sit: Sit; side?: 1 | -1; boardPct: number; outhaulPct: number };
  /** M139: a torn sail gives less. */
  damage?: SailDamage;
  /** M138: a settled state nearby to start from. */
  from?: { speedMps: number; heelDeg: number };
  /** M138: stop as soon as she has settled closely enough for a search over many settings. */
  quick?: boolean;
}

/** `steadyState` one round at a time, so that a search can be spread over frames (M138). */
export function* settling(
  controls: Controls,
  headingDeg: number,
  data: BoatData = hanse508,
  opts: SteadyOptions = {},
): Generator<undefined, SteadyState, undefined> {
  const dirDeg = opts.windDirDeg ?? controls.ctl_wind_dir;
  const twsKn = opts.twsKn ?? controls.ctl_wind_speed;
  const override =
    opts.windDirDeg === undefined && opts.twsKn === undefined ? undefined : { dirDeg, twsKn };
  const twaDeg = wrap180(dirDeg - headingDeg);
  const thrustN = opts.engineThrustN ?? 0;
  const dinghy = opts.dinghy;
  const mainPower = dinghy ? outhaulPower(dinghy.outhaulPct, data) : 1;
  const boardPct = dinghy?.boardPct;
  let heelDeg = opts.from?.heelDeg ?? 0;
  let speed = opts.from?.speedMps ?? 0;
  let capsize: SteadyState['capsize'] = 'none';
  let lastSideN = 0;
  let wind = apparentWind(twsKn, twaDeg, speed, data);
  for (let i = 0; i < STEADY_ROUNDS; i += 1) {
    if (i > 0) yield;
    const before = { speed, heelDeg };
    wind = apparentWind(twsKn, twaDeg, speed, data);
    const rig = initialRig(
      controls,
      data,
      {},
      { velocity: [speed, 0, 0], headingDeg },
      override,
      opts.gennaker,
    );
    const at = (heel: number) =>
      sailForces(rig, controls, wind.awsKn, wind.awaDeg, heel, data, opts.damage, mainPower);
    capsize = 'none';
    if (opts.heel && dinghy) {
      // The dinghy: walk out from upright until the moments balance (M114, 8.3).
      const side = dinghy.side ?? (wind.awaDeg >= 0 ? 1 : -1);
      const maxHeel = data.physics.heel.maxHeelDeg;
      const f = (heel: number) =>
        at(heel).heelMomentNm +
        crewMomentNm(heel, dinghy.sit, side, data, wind.awaDeg) -
        rightingMomentNm(heel, data);
      const f0 = f(0);
      let found = 0;
      if (f0 !== 0) {
        const dir = Math.sign(f0);
        let inside = 0;
        let outside = 0;
        let balanced = false;
        for (let phi = 0; Math.abs(phi) < maxHeel;) {
          const next = phi + dir * HEEL_WALK_STEP_DEG;
          if (Math.sign(f(next)) !== dir) {
            inside = phi;
            outside = next;
            balanced = true;
            break;
          }
          phi = next;
        }
        if (balanced) {
          for (let k = 0; k < 30; k += 1) {
            const mid = (inside + outside) / 2;
            if (Math.sign(f(mid)) === dir) inside = mid;
            else outside = mid;
          }
          found = (inside + outside) / 2;
        } else {
          found = dir * maxHeel;
          const leewardSign = wind.awaDeg >= 0 ? -1 : 1;
          capsize = dir === leewardSign ? 'leeward' : 'windward';
        }
      }
      heelDeg = capsize === 'none' ? 0.5 * heelDeg + 0.5 * found : found;
    } else if (opts.heel) {
      // The heel where the sails' heeling moment equals the righting moment (30 bisections).
      let lowHeel = 0;
      let highHeel = data.physics.heel.maxHeelDeg;
      for (let k = 0; k < 30; k += 1) {
        const mid = (lowHeel + highHeel) / 2;
        const surplus = Math.abs(at(mid).heelMomentNm) - Math.abs(rightingMomentNm(mid, data));
        if (surplus > 0) lowHeel = mid;
        else highHeel = mid;
      }
      const found = -Math.sign(wind.awaDeg) * ((lowHeel + highHeel) / 2);
      heelDeg = 0.5 * heelDeg + 0.5 * found;
    }
    const forces = at(heelDeg);
    lastSideN = forces.sideN;
    let low = 0;
    let high = 10;
    for (let k = 0; k < 30; k += 1) {
      const mid = (low + high) / 2;
      const net =
        forces.driveN +
        forces.windageN +
        thrustN -
        hullResistance(mid, forces.sideN, heelDeg, 0, data, boardPct).totalN -
        addedResistanceN(mid, headingDeg, opts.trains ?? NO_TRAINS, data);
      if (net > 0) low = mid;
      else high = mid;
    }
    speed = 0.5 * speed + 0.5 * ((low + high) / 2);
    if (
      opts.quick &&
      Math.abs(speed - before.speed) < QUICK.speedMps &&
      Math.abs(heelDeg - before.heelDeg) < QUICK.heelDeg
    )
      break;
  }
  // M114: how far she slides sideways; the sails' side force against the board's grip and the hull's drag.
  let leewayDeg = 0;
  if (dinghy && speed >= 0.05) {
    const ls = data.physics.lowSpeed;
    const a =
      0.5 * data.physics.constants.waterDensityKgM3 * ls.lateralDragCoefficient * ls.lateralAreaM2;
    const b = boardLift(dinghy.boardPct, data) * speed + ls.swayLinearDragNPerMps;
    const sway = (-b + Math.sqrt(b * b + 4 * a * lastSideN)) / (2 * a);
    leewayDeg = Math.atan2(sway, speed) / DEG;
  }
  return { speedMps: speed, heelDeg, awsKn: wind.awsKn, awaDeg: wind.awaDeg, capsize, leewayDeg };
}
