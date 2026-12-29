import { boat as boatData, hasFeature, isDinghy } from '../model/boat';
import { keepsRopesMode, type AppMode } from './appMode';
import {
  applyStepSpeed,
  continueRun,
  helpInStep,
  enterStepStart,
  newStepStart,
  restoreWaypoint,
  setDemo,
  setRunOptions,
  startRun,
  exercisePauseBlocked,
  logAction,
  stepExercise,
  type ExerciseCommand,
  type ExerciseRun,
} from './exerciseRun';
import { exerciseDef, type StepStart } from '../model/exercises';
import {
  gennakerCommand,
  stepGennaker,
  STOWED,
  type GennakerCommand,
  type GennakerSetup,
} from '../model/gennaker';
import type { PictureId } from '../model/pictures';
import { isRegisteredPartId } from '../model/registry';
import {
  clampControl,
  defaultControls,
  normalizeWindFrom,
  type ControlId,
  type Controls,
} from '../model/controls';
import {
  DEFAULT_CAMERA,
  DEFAULT_HELM_VIEW,
  withRopesMode,
  DEFAULT_SETTINGS,
  type CameraPreset,
  type CameraState,
  type Detail,
  type HelmLook,
  type HelmView,
  type HelmWheel,
  type RopesMode,
  type Settings,
  type StepSize,
} from '../model/settings';
import {
  initialRealistic,
  dropLeads,
  reduceRealistic,
  stepRealistic,
  type RealisticAction,
  type RealisticState,
} from '../model/realistic';
import { step, initialRig, type BoatMotion, type RigHistory, type RigState } from '../model/sim';
import {
  adjustAutopilot,
  engageAutopilot,
  stepAutopilot,
  tackAutopilot,
  type AutopilotState,
} from '../model/autopilot';
import { engineThrustN, initialEngine, stepEngine, type EngineState } from '../model/engine';
import { defaultClockUtcMs, isClockTime, type ClockState } from '../model/clock';
import { EMPTY_ALERTS, recordAlerts, type AlertLog } from '../model/alerts';
import { DEFAULT_HARBOUR, type HarbourState } from '../model/harbour';
import { area, isRealArea } from '../model/area';
import {
  ANCHOR_STOWED,
  stepAnchor,
  stepWindlass,
  type AnchorState,
  type WindlassMotion,
} from '../model/anchor';
import { harbourForces, SEABED_ENV } from '../model/harbourForces';
import {
  distanceInside,
  keepOnMap,
  MAP_EDGE_START,
  nextNearArmed,
  type MapEdgeState,
} from '../model/mapEdge';
import {
  NO_CONTACT,
  stepContact,
  stepFenders,
  withPropellerReport,
  type ContactState,
  type Obstacle,
} from '../model/contact';
import {
  bowLineHits,
  bowLines,
  bowLinesUnder,
  isMarinaLayout,
  isTraffic,
  marinaGeometry,
  marinaObstacles,
  NO_CATCHES,
  type MarinaLayoutId,
  type TrafficId,
} from '../model/marina';
import {
  clearPropeller,
  lineCommand,
  NO_LINES,
  stepLines,
  type LineCode,
  type LinesState,
  linesFromLink,
  mooredLines,
  mooringOf,
} from '../model/mooringLines';
import { realHarbour } from '../model/realHarbour';
import { isPlace, placeKind, placeStart, solidAround, type PlaceId } from '../model/places';
import { hasThruster, THRUSTERS_OFF, type ThrustDir, type ThrusterState } from '../model/thrusters';
import { appendTrack, type TrackPoint } from '../model/track';
import {
  isTimeLapseScale,
  isTimeScale,
  pauseAvailable,
  timeLapseAvailable,
  timeSpeedAvailable,
} from '../model/timeScale';
import {
  defaultSeaSetting,
  initialSea,
  setSeaSetting,
  stepSea,
  isSeaSetting,
  waveTrains,
  type SeaSetting,
  type SeaState,
  type WaveTrain,
} from '../model/waves';
import type { SkySetting } from '../model/weather';
import { areaGoals } from '../model/route';
import {
  goalAllowed,
  goalProblem,
  newGoal,
  parkingPlace,
  stepGoal,
  tiedGoal,
  type GoalState,
  type GoalTarget,
} from './goal';
import {
  slowed,
  speedByHand,
  startWait,
  stepTrip,
  tripOff,
  withLog,
  type TripCommand,
  type TripState,
} from './trip';
import { rigMotion } from '../model/waveMotion';
import {
  capsizeCommand,
  capsizeHeelDeg,
  initialDinghy,
  nextSailorSide,
  outhaulPower,
  stepDinghy,
  type DinghyCommand,
  type DinghyState,
} from '../model/dinghy';
import { trueWind, windMean, type WindKey } from '../model/localWinds';
import {
  initialWindMode,
  isClockWind,
  isSeed,
  sizeRange,
  type WindModeId,
  type WindModeState,
  type WindNow,
} from '../model/windModes';
import { floggingDamage, NO_DAMAGE, type SailDamage } from '../model/trim';
import {
  initialBoat,
  steadyState,
  stepBoat,
  type BoatState,
  type MotionReport,
} from '../model/motion';

/**
 * The single app store (PHASE1_SPEC 9.1): control targets, the solved rig, the selected part,
 * camera and settings. UI dispatches actions; renderers read the state.
 */
export interface AppState {
  /** What the user has set (targets). */
  controls: Controls;
  /** What the rig is doing (solved and smoothed, advanced every frame). */
  rig: RigState;
  camera: CameraState;
  settings: Settings;
  /** Registry id of the part shown in the info card, or null. */
  selection: string | null;
  /** The entry the Learn tab shows (a registry id), or null for the list (M21) or the empty page (M20). In the link as `learn`. */
  learn: string | null;
  /** The mode (PHASE5_SPEC 4.1): 'learn' or 'exercise', or the ropes mode. In the link as `m=learn` / `m=exercise`. */
  appMode: AppMode;
  /** Realistic mode (PHASE1_SPEC 7.2.2): stations, clutches, winches. Kept while in Easy mode. */
  realistic: RealisticState;
  /** Pause (both modes): time stands still; not stored in the URL. */
  paused: boolean;
  /** The boat's motion (PHASE2_SPEC 4.1): held still or sailing, heading, speed, position. */
  boat: BoatState;
  autopilot: AutopilotState;
  /** The latest report of `stepBoat` (forces, resistance, winds), for the strip and debug. */
  motion: MotionReport | null;
  /** Seconds left to show "Autopilot on Standby: you took the wheel". */
  autopilotNoticeS: number;
  /** Where the boat has been (M7, for the map). Sailing only; not in the link. */
  track: TrackPoint[];
  /** The wind pattern on top of the mean wind the dial and slider set (M10). */
  windMode: WindModeState;
  /**
   * The true wind now (M10): the mean with the pattern applied, at the rig's clock. The dial and
   * slider show the mean (`controls`); the sails, the boat, the autopilot and the map use this.
   */
  wind: WindNow;
  /** How worn each sail is from flogging (M9, 0 … 1; 1 = torn). Not in the link. */
  sailDamage: SailDamage;
  /** M105: how far the optional gennaker is rigged and on which side (stowed unless a link or Settings rigs it). */
  gennaker: GennakerSetup;
  /** M109: the picture of a sail this boat does not carry, shown on the boat (Learn's Show it working); null = none. In the link as `pic`. */
  picture: PictureId | null;
  /** M110: where the traveller picture's car stands, −100 (port end) … 100 (starboard end); 0 unless that picture shows. In the link as `tv`. */
  travellerCarPct: number;
  /** The engine (M12): stopped or running, the lever, rpm and gear. */
  engine: EngineState;
  /** The sea (M14): the Waves setting and the wind the waves are made by (lagged). */
  sea: SeaState;
  /** The time on board (M17): UTC ms; runs with the simulated time, so Pause stops it. */
  clock: ClockState;
  /** Harbour gear and place (M33, M42): the fenders, and the place with the marina's layout and traffic. In the link as `fd`, `pl`, `ml`, `tr`. */
  harbour: HarbourState;
  /** The bow and stern thrusters (M41): held by the learner, so never in the link. */
  thrusters: ThrusterState;
  /** What the hull touched (M43): the damage report. Not in the link. */
  contact: ContactState;
  /** The mooring lines, the crew task and a line round the propeller (M44). In the link as `ln` (the lines only). */
  lines: LinesState;
  /** The anchor, its chain and the windlass (M46). In the link as `an`, `ax`, `as` (the chain out, where it lies, set). */
  anchor: AnchorState;
  /** The alert history (M36, issue #80): what the short messages said, kept for the notification centre. Not in the link. */
  alerts: AlertLog;
  /** The exercise in progress (M66), or null. In the link as `ex`. */
  exercise: ExerciseRun | null;
  /** M129: the real map's edge: the boat held at it this step, and the near notice still to come. Not in the link. */
  mapEdge: MapEdgeState;
  /** M113: where the sailor sits, the centreboard and the outhaul of the Training dinghy; never read on the Hanse. */
  dinghy: DinghyState;
  /** M130: the place she sails to and the way there, or null. In the link as `go` (the goal only). */
  goal: GoalState | null;
  /** M149: the day out and the part she is in, or null. In the link as `day` (the part). */
  trip: TripState | null;
}

/** Engine commands (PHASE2_SPEC 12.3): start, stop, or the lever (−100 … 100, whole numbers). */
export type EngineCommand = 'start' | 'stop' | { leverPct: number };

/** Autopilot commands (PHASE2_SPEC 6.4). `turnDeg` + = turn the boat to starboard. */
export type AutopilotCommand = 'off' | 'heading' | 'wind' | 'tack' | { turnDeg: number };

export type Action =
  | { type: 'setStep'; step: StepSize }
  | { type: 'setDebug'; debug: boolean }
  | { type: 'setDetail'; detail: Detail }
  | { type: 'setRopesMode'; mode: RopesMode }
  /** Changes the mode; 'easy' and 'realistic' also set `settings.ropesMode` (PHASE5_SPEC 8.3). */
  | { type: 'setAppMode'; mode: AppMode }
  | { type: 'setLabels'; labels: boolean }
  /** Reset all (Settings): controls, camera, selection and settings back to the defaults. */
  | { type: 'reset' }
  | { type: 'setCameraPreset'; preset: CameraPreset }
  /** M64: the Helm camera's wheel and/or direction; the camera goes to Helm. */
  | { type: 'setHelmView'; wheel?: HelmWheel; look?: HelmLook }
  | { type: 'select'; partId: string | null }
  /** Open an entry in the Learn tab, or go back to the list with null. Unknown ids are refused (PHASE4_SPEC 4.1). */
  | { type: 'openLearn'; id: string | null }
  | { type: 'setControls'; values: Partial<Controls> }
  /** A clutch, winch or station action of Realistic mode. */
  | { type: 'realistic'; action: RealisticAction }
  | { type: 'setPaused'; paused: boolean }
  /** Held still (Phase 1) or Sailing (PHASE2_SPEC 6.4). */
  | { type: 'setBoatMode'; mode: 'sailing' | 'held' }
  | { type: 'autopilot'; command: AutopilotCommand }
  /** The engine (M12). */
  | { type: 'engine'; command: EngineCommand }
  /** Wind modes (M10): the pattern restarts now; its size goes to the mode's default. */
  | { type: 'setWindMode'; mode: WindModeId }
  /** The Waves setting of the Wind tab (M14): Flat, Sheltered, Coastal, Open sea. */
  | { type: 'setSeaSetting'; setting: SeaSetting }
  /** Size of the pattern: % (gusty), ° (shifty), kn (building, dying). Restarts the pattern. */
  | { type: 'setWindSize'; size: number }
  /** A new random pattern (the caller draws the seed, so the reducer stays pure). */
  | { type: 'newWindPattern'; seed: number }
  /** The time bar (M10, issue #25): a scale from `windModes.timeScales`; refused where the bar has no speed part. */
  | { type: 'setTimeScale'; scale: number }
  /** The Settings switch for the time bar's speed part. Off puts the time scale back to ×1. */
  | { type: 'setTimeBar'; timeBar: boolean }
  /** The fenders out or in the locker (M33), in every mode. */
  | { type: 'setFenders'; out: boolean }
  /**
   * M42: puts the boat in a place, ready for harbour work (sails away, engine in neutral, autopilot
   * off, Sailing at rest at the place's start), in a fresh state; the wind, the sea setting, the
   * clock, the settings, the mode, the camera and Realistic mode's station and clutches stay.
   * Choosing the place she is in puts her back at the start.
   */
  | { type: 'goToPlace'; place: PlaceId }
  /** M42: the marina's layout; in the marina she goes back to the start. */
  | { type: 'setMarinaLayout'; layout: MarinaLayoutId }
  /** M42: how many other yachts lie in the marina; in the marina she goes back to the start. */
  | { type: 'setTraffic'; traffic: TrafficId }
  /** M42: the arrow over our berth in the marina on or off. */
  | { type: 'setBerthArrow'; on: boolean }
  /**
   * M130: a goal to sail to, by its id in the area's list or as a point; null clears it. Ignored
   * with an exercise, on the dinghy, outside Sail freely, too close to land and where she is
   * already. In Held still she sails first.
   */
  | { type: 'setGoal'; target: { id: string } | { eastM: number; northM: number } | null }
  /** M149: the day out: on with the part whose plan shows, stop the day, or run fast while there is nothing to do. */
  | { type: 'trip'; command: TripCommand }
  /** M130: the dotted way to the goal on or off, for the ropes mode in use. */
  | { type: 'setShowWay'; on: boolean }
  /** M131: the captain's advice on the way to the goal on or off. */
  | { type: 'setCaptain'; on: boolean }
  /** M43: empties the damage report. */
  | { type: 'clearDamageReport' }
  /** M44: a command on one mooring line (take it, tighten, ease, let go). */
  | { type: 'line'; code: LineCode; command: 'take' | 'tighten' | 'ease' | 'letGo' }
  /** M44: a diver cuts the propeller free; the lines stay as they were. */
  | { type: 'clearPropeller' }
  /** M46: the windlass button held down or up (hold-to-act: `off` on release). */
  | { type: 'windlass'; motion: WindlassMotion }
  /** M46: the anchor alarm is silenced (it comes back if the anchor starts dragging again). */
  | { type: 'silenceAnchorAlarm' }
  /** M41: a thruster joystick held to a side (-1 port, +1 starboard) or let go (0). */
  | { type: 'thruster'; which: 'bow' | 'stern'; dir: ThrustDir }
  /** Set the time on board (M17); "Now" is read from the device by the UI. */
  | { type: 'setClock'; utcMs: number }
  /** The Settings switch for the clock chip. */
  | { type: 'setClockShown'; shown: boolean }
  /** The Settings switch for the mini-map over the 3D view (M28). */
  | { type: 'setMiniMap'; miniMap: boolean }
  /** Conditions, Sky: the picture only. */
  | { type: 'setSky'; sky: SkySetting }
  /** New sails: the flogging damage goes back to 0 (M9). */
  | { type: 'repairSails' }
  /** M105: one rigging step of the gennaker, rig it fully, or stow it. */
  | { type: 'gennaker'; command: GennakerCommand }
  /** M109: show a picture of a sail this boat does not carry, or close it (null). Nothing in the model changes. */
  | { type: 'setPicture'; picture: PictureId | null }
  /** M110: slide the traveller picture's car (rounded, −100…100); the boom in the picture follows. */
  | { type: 'setTravellerCar'; pct: number }
  /** Replace the whole state (a practice scenario opened from its link, M4c). */
  | { type: 'load'; state: AppState }
  /** M114: where the dinghy's sailor sits, the centreboard and the outhaul (ignored on the Hanse). */
  | { type: 'dinghy'; command: DinghyCommand }
  /** M66: start or stop the exercise, or choose its ropes mode (in setup). */
  | { type: 'exercise'; command: ExerciseCommand }
  /**
   * M81: actions the app plays for the learner (Watch, Show me). Applied like the learner's own
   * but never written to the exercise log (PHASE10_PHONE_SPEC 4.2).
   */
  | { type: 'demo'; actions: Action[] }
  | { type: 'step'; dt: number };

export interface InitialOverrides {
  controls?: Partial<Controls>;
  camera?: Partial<CameraState>;
  settings?: Partial<Settings>;
  selection?: string | null;
  learn?: string | null;
  /** From a shared link: Learn or Exercises mode (`m=learn`, `m=exercise`); otherwise the mode follows the ropes mode. */
  appMode?: AppMode;
  /** From a shared link: rig history the controls alone do not give (see RigHistory). */
  history?: RigHistory;
  /** From a shared link: clutches, winch setup and station (Realistic mode). */
  realistic?: RealisticState;
  /** From a shared link: heading, speed, position, mode. Sailing without a speed: steady speed. */
  boat?: Partial<BoatState>;
  /** From a shared link; without it the autopilot holds the boat's heading. */
  autopilot?: AutopilotState;
  /** From a shared link: the wind mode, its seed and size. The pattern starts at time 0. */
  windMode?: Partial<WindModeState>;
  /** From a shared link: engine running and lever. */
  engine?: { running?: boolean; leverPct?: number };
  /**
   * The Waves setting (M14). Without it the water is flat, so every Phase 1 and 2 state is as it
   * was; the app passes `waves.defaultSetting` (links and Reset).
   */
  sea?: SeaSetting;
  /** The time on board (M17), UTC ms. Without it: the area's default (noon, 1 June). */
  clockUtcMs?: number;
  /** From a shared link (M33, M42): the fenders and the place. Without it: fenders in the locker, open water. */
  harbour?: HarbourState;
  /** From a shared link, on the Training dinghy (M113). */
  dinghy?: DinghyState;
  /** From an exercise link (M66): the run, in setup. */
  exercise?: ExerciseRun | null;
  /** From a shared link (M130): the goal; the way is planned from where she opens. */
  goal?: GoalTarget;
  /** From a shared link (M105): the gennaker's rigging step and side. Without it: stowed. */
  gennaker?: GennakerSetup;
  /** From a shared link (M109): the picture shown on the boat. Without it: none. */
  picture?: PictureId | null;
  /** From a shared link (M110): the traveller picture's car. Without it: 0. */
  travellerCarPct?: number;
}

/** The boat a link describes (PHASE2_SPEC 6.4): without a speed she starts at her steady speed. */
function boatFor(
  controls: Controls,
  overrides: Partial<BoatState> = {},
  wind?: WindNow,
  engine: EngineState = initialEngine(),
  trains: readonly WaveTrain[] = [],
  gennaker: GennakerSetup = STOWED,
  dinghy?: DinghyState,
): BoatState {
  const mode = overrides.mode ?? 'sailing';
  const headingDeg = overrides.headingDeg ?? 0;
  // M116: a link that opens capsized lies at that heel with no way on.
  const lying = dinghy ? capsizeHeelDeg(dinghy.capsize) : null;
  if (mode === 'held') {
    return initialBoat({
      ...overrides,
      mode,
      headingDeg,
      speedMps: 0,
      yawRateDegS: 0,
      swayMps: 0,
      heelDeg: lying ?? 0,
    });
  }
  if (lying !== null) {
    return initialBoat({ ...overrides, mode, headingDeg, speedMps: 0, heelDeg: lying });
  }
  // She opens settled: at her steady speed and heel (a link may give the speed).
  const steady = steadyState(controls, headingDeg, undefined, {
    heel: true,
    engineThrustN: engineThrustN(engine),
    trains,
    gennaker,
    ...(wind ? { windDirDeg: wind.dirDeg, twsKn: wind.twsKn } : {}),
    // M114: the dinghy opens at the heel her seat, board and outhaul give (the sailor on the windward side).
    ...(dinghy
      ? { dinghy: { sit: dinghy.sit, boardPct: dinghy.boardPct, outhaulPct: dinghy.outhaulPct } }
      : {}),
  });
  const speedMps = overrides.speedMps ?? steady.speedMps;
  const heelDeg = overrides.heelDeg ?? steady.heelDeg;
  return initialBoat({ ...overrides, mode, headingDeg, speedMps, heelDeg });
}

/**
 * The sails' motion through the air (PHASE3_SPEC 7.3): the boat's speed plus the rig's pitching
 * along the bow, and its rolling sideways. Held still: none, exactly Phase 1.
 */
function motionOf(boat: BoatState): BoatMotion {
  if (boat.mode === 'held') {
    return { velocity: [0, 0, 0], headingDeg: boat.headingDeg, heelDeg: boat.heelDeg };
  }
  const m = rigMotion(boat.waves);
  return {
    velocity: [boat.speedMps + m.forwardMps, 0, m.sideMps],
    headingDeg: boat.headingDeg,
    heelDeg: boat.heelDeg,
  };
}

/** The true wind now for the controls' mean and a wind mode, at the clock `utcMs` and rig clock `timeS`. */
function windNow(
  controls: Controls,
  windMode: WindModeState,
  utcMs: number,
  timeS: number,
  script: readonly WindKey[] | null,
): WindNow {
  return trueWind(windMode, controls, utcMs, timeS, script);
}

/** The controls with the wind in whole steps: a hand-set wind starting from what was blowing. */
function roundedWind(controls: Controls): Controls {
  return {
    ...controls,
    ctl_wind_dir: normalizeWindFrom(Math.round(controls.ctl_wind_dir)),
    ctl_wind_speed: Math.min(30, Math.max(0, Math.round(controls.ctl_wind_speed))),
  };
}

/**
 * The controls' mean wind and the true wind for the clock and the rig clock of this state
 * (M97, PHASE10_SPEC 27.3): what a link sets after it has put the scripted wind in.
 */
export function refreshWind(state: AppState): AppState {
  const script = scriptOf(state);
  const controls = withWindMean(
    state.controls,
    state.windMode,
    state.clock.utcMs,
    state.rig.timeS,
    script,
  );
  return {
    ...state,
    controls,
    wind: windNow(controls, state.windMode, state.clock.utcMs, state.rig.timeS, script),
  };
}

/**
 * The end of a scripted run (M97): the exercise is gone, so the wind becomes Steady at what was
 * blowing, in whole steps.
 */
function endScriptedWind(next: AppState): AppState {
  const windMode = initialWindMode({
    mode: 'steady',
    seed: next.windMode.seed,
    startS: next.rig.timeS,
  });
  const controls = roundedWind(next.controls);
  return {
    ...next,
    controls,
    windMode,
    wind: windNow(controls, windMode, next.clock.utcMs, next.rig.timeS, null),
  };
}

/**
 * The wind timetable of the exercise in this state while the wind is `scripted` (M97,
 * PHASE10_SPEC 27.3), else null.
 */
export function scriptOf(state: AppState): readonly WindKey[] | null {
  return state.windMode.mode === 'scripted' && state.exercise !== null
    ? (exerciseDef(state.exercise.id)?.wind?.points ?? null)
    : null;
}

/**
 * A clock wind writes its mean into the controls (PHASE10_SPEC 24.4), exact numbers, so everything
 * that reads "the mean" (the gust counter, the GUST badge, the anchor scope, the map) keeps
 * working. Other modes: the controls are returned unchanged. Not rounded, not snapped.
 */
function withWindMean(
  controls: Controls,
  windMode: WindModeState,
  utcMs: number,
  timeS: number,
  script: readonly WindKey[] | null,
): Controls {
  if (!isClockWind(windMode.mode)) return controls;
  const m = windMean(windMode, controls, utcMs, timeS, script);
  if (controls.ctl_wind_dir === m.dirDeg && controls.ctl_wind_speed === m.twsKn) return controls;
  return { ...controls, ctl_wind_dir: m.dirDeg, ctl_wind_speed: m.twsKn };
}

/**
 * Where the time bar has no speed part the time runs at ×1 (PHASE2_SPEC 10.3): Held still with a
 * steady wind, or the bar switched off.
 */
function withTimeRule(state: AppState): AppState {
  const { settings } = state;
  // Where Pause is replaced by the "Held still" chip (issue #34) time must not stay frozen.
  let next = state;
  if (
    state.paused &&
    !pauseAvailable(state.boat.mode, state.windMode.mode, settings.ropesMode, state.sea.setting)
  ) {
    next = { ...next, paused: false };
  }
  if (settings.timeScale === 1) return next;
  const allowed = isTimeLapseScale(settings.timeScale)
    ? lapseOk(state)
    : timeSpeedAvailable(state.boat.mode, state.windMode.mode, settings.timeBar);
  return allowed ? next : { ...next, settings: { ...settings, timeScale: 1 } };
}

/** Whether ×60 and ×240 may run in this state (M95): held still, anchored or tied up. */
function lapseOk(state: AppState): boolean {
  return timeLapseAvailable(
    state.boat.mode,
    state.windMode.mode,
    state.settings.timeBar,
    state.anchor.phase,
    state.lines.lines.length,
  );
}

export function initialState(overrides: InitialOverrides = {}): AppState {
  const clockUtcMs = overrides.clockUtcMs ?? defaultClockUtcMs();
  let controls = { ...defaultControls(), ...overrides.controls };
  const windMode = initialWindMode(overrides.windMode);
  // `scripted` needs the exercise's timetable: a link sets it afterwards (`parseExercise`), so
  // here it is the controls' own wind (M97, PHASE10_SPEC 27.3).
  const script =
    windMode.mode === 'scripted' && overrides.exercise
      ? (exerciseDef(overrides.exercise.id)?.wind?.points ?? null)
      : null;
  controls = withWindMean(controls, windMode, clockUtcMs, 0, script);
  const wind = windNow(controls, windMode, clockUtcMs, 0, script);
  // Steady wind: the controls are the wind (Phase 1 and the sailing of M6-M9 exactly).
  const patterned = windMode.mode !== 'steady';
  const engine = initialEngine(overrides.engine);
  // The sea first: a Sailing boat opens at the speed she settles at in these waves.
  const sea = initialSea(overrides.sea ?? 'flat', wind, {
    eastM: overrides.boat?.eastM ?? 0,
    northM: overrides.boat?.northM ?? 0,
  });
  const boat = boatFor(
    controls,
    overrides.boat,
    patterned ? wind : undefined,
    engine,
    waveTrains(sea),
    overrides.gennaker,
    isDinghy() ? (overrides.dinghy ?? initialDinghy()) : undefined,
  );
  const settings = { ...DEFAULT_SETTINGS, ...overrides.settings };
  const rig = initialRig(
    controls,
    undefined,
    overrides.history,
    motionOf(boat),
    patterned ? wind : undefined,
    overrides.gennaker,
  );
  const state = withTimeRule({
    controls,
    // A link opens with the rig already settled for the apparent wind: no swing on load.
    rig,
    camera: {
      ...DEFAULT_CAMERA,
      ...overrides.camera,
      helm: { ...DEFAULT_HELM_VIEW, ...overrides.camera?.helm },
    },
    settings,
    selection: overrides.selection ?? null,
    learn: overrides.learn ?? null,
    appMode:
      overrides.appMode !== undefined && keepsRopesMode(overrides.appMode)
        ? overrides.appMode
        : settings.ropesMode,
    realistic: overrides.realistic ?? initialRealistic(),
    paused: false,
    boat,
    autopilot:
      overrides.autopilot ??
      (hasFeature('autopilot')
        ? engageAutopilot('heading', boat, controls.ctl_wind_dir)
        : { mode: 'off', targetDeg: boat.headingDeg, integralDeg: 0 }),
    motion: null,
    autopilotNoticeS: 0,
    track: [],
    windMode,
    wind,
    sailDamage: NO_DAMAGE,
    gennaker: overrides.gennaker ?? STOWED,
    picture: overrides.picture ?? null,
    travellerCarPct: overrides.travellerCarPct ?? 0,
    engine,
    sea,
    clock: { utcMs: clockUtcMs },
    harbour: overrides.harbour ?? DEFAULT_HARBOUR,
    thrusters: THRUSTERS_OFF,
    contact: NO_CONTACT,
    lines: NO_LINES,
    anchor: ANCHOR_STOWED,
    alerts: EMPTY_ALERTS,
    mapEdge: MAP_EDGE_START,
    exercise: overrides.exercise ?? null,
    // M114: the sailor sits opposite the boom of the opening rig (only the dinghy reads it).
    dinghy: isDinghy()
      ? {
          ...(overrides.dinghy ?? initialDinghy(boatData, rig)),
          sailorSide: nextSailorSide(rig.solution.side),
        }
      : (overrides.dinghy ?? initialDinghy()),
    goal: null,
    trip: null,
  });
  return overrides.goal && goalAllowed(state)
    ? whereSheParks({ ...state, goal: newGoal(state, overrides.goal) })
    : state;
}

/** M161: the boat at rest at a step's own start, in steady wind and the same sea, steered by hand. */
function stateAtStepStart(now: AppState, start: StepStart): AppState {
  return initialState({
    controls: { ...now.controls, ctl_rudder: 0, ...start.controls },
    boat: { headingDeg: start.headingDeg, speedMps: 0 },
    autopilot: { mode: 'off', targetDeg: start.headingDeg, integralDeg: 0 },
    settings: now.settings,
    clockUtcMs: now.clock.utcMs,
    sea: now.sea.setting,
    harbour: now.harbour,
  });
}

/** M116: the controls that do nothing while the dinghy is over. */
const CAPSIZE_LOCKED: readonly ControlId[] = ['ctl_mainsheet', 'ctl_vang', 'ctl_rudder'];

/** M116: the dinghy is going over, over, swimming or righting. */
export function capsized(state: Pick<AppState, 'dinghy'>): boolean {
  return isDinghy() && state.dinghy.capsize.phase !== 'upright';
}

function withControls(controls: Controls, values: Partial<Controls>): Controls {
  const next = { ...controls };
  let changed = false;
  for (const [id, value] of Object.entries(values) as [ControlId, number | undefined][]) {
    if (value === undefined || !Number.isFinite(value)) continue;
    const clamped = clampControl(id, value);
    if (next[id] !== clamped) {
      next[id] = clamped;
      changed = true;
    }
  }
  return changed ? next : controls;
}

/**
 * Puts the boat in `harbour.place` (M42, PHASE7_SPEC 8.4) in a fresh state: what the learner set
 * up (settings, mode, camera, wind, clock, Realistic mode) goes on unchanged; the selection, the
 * track, the thrusters and the alert history start again.
 */
/**
 * In the real marina she starts tied up in our berth: the two stern lines and the lazy line on,
 * the fenders over the side. Everywhere else the state comes back as it is.
 */
export function tiedUp(state: AppState): AppState {
  if (placeKind(state.harbour.place) !== 'marina' || !realHarbour(state.harbour.traffic)) {
    return state;
  }
  const lines = linesFromLink(mooredLines(state.boat, state.harbour), state.boat, state.harbour);
  const tied: AppState = {
    ...state,
    // The view from the pier: from the side the neighbours would hide her.
    camera: { ...state.camera, preset: 'free' },
    harbour: { ...state.harbour, fendersOut: true },
    lines: { ...NO_LINES, lines },
  };
  return { ...tied, goal: tiedGoal(tied) };
}

/**
 * Parking at a goal of the list, the place's rules apply (PHASE_GOAL_SPEC 9.2): the harbour gear
 * shows and the buoy's line can be taken. Nothing else changes: she has sailed there.
 */
function whereSheParks(state: AppState): AppState {
  const place = parkingPlace(state);
  return place === null ? state : { ...state, harbour: { ...state.harbour, place } };
}

function inPlace(state: AppState, placed: HarbourState): AppState {
  // The fenders keep their place (out or in the locker); the ones torn off come back (M43).
  const harbour: HarbourState = {
    ...placed,
    fendersLost: DEFAULT_HARBOUR.fendersLost,
    fenderOverSpeedS: 0,
    fendersLostSinceSlow: 0,
  };
  const start = placeStart(harbour);
  // The marina and the bay both start ready for harbour work (M42, M45).
  const marina = placeKind(harbour.place) !== 'open';
  const controls = marina
    ? { ...state.controls, ctl_main_furl: 0, ctl_jib_furl: 0, ctl_jib_sheet: 100, ctl_rudder: 0 }
    : state.controls;
  const placedState = initialState({
    controls,
    camera: state.camera,
    settings: state.settings,
    learn: state.learn,
    appMode: state.appMode,
    realistic: state.realistic,
    // The fresh rig's clock starts at 0, so the wind pattern starts again too.
    windMode: { ...state.windMode, startS: 0 },
    engine: marina ? { running: true, leverPct: 0 } : state.engine,
    sea: start.sea ?? state.sea.setting,
    clockUtcMs: state.clock.utcMs,
    harbour,
    boat: {
      mode: 'sailing',
      eastM: start.eastM,
      northM: start.northM,
      headingDeg: start.headingDeg,
      speedMps: 0,
    },
    autopilot: { mode: 'off', targetDeg: start.headingDeg, integralDeg: 0 },
  });
  // The goal stays; the way starts at the new place (PHASE_GOAL_SPEC 4.2).
  const goal = state.goal === null ? null : newGoal(placedState, state.goal.target);
  return tiedUp(whereSheParks({ ...placedState, goal }));
}

/** What the line commands and the crew task need (M44). The marina is the only place with lines. */
function linesInputs(state: AppState) {
  return {
    lines: state.lines,
    boat: state.boat,
    harbour: state.harbour,
    geometry: mooringOf(state.harbour),
    engine: state.engine,
    area,
  };
}

/** Longest frame step, seconds: a background tab must not make the rig jump. */
export const MAX_STEP_S = 0.1;

/** Nothing to bump into (open water). */
const NO_OBSTACLES: readonly Obstacle[] = [];

/** How long "Autopilot on Standby: you took the wheel" shows, seconds. */
const AUTOPILOT_NOTICE_S = 3;

/** Another goal, place or exercise ends the day out; `load` brings its own. */
const ENDS_TRIP: ReadonlySet<Action['type']> = new Set<Action['type']>([
  'setGoal',
  'goToPlace',
  'setMarinaLayout',
  'setTraffic',
]);

/**
 * One action on the state. Whatever it does, a message that starts because of it (a step, the
 * wheel turned, Sailing chosen with the fenders out) is written to the alert history (M36).
 */
function reduceUnlogged(state: AppState, action: Action): AppState {
  let next = reduceAction(state, action);
  // A link or Reset brings its own (empty) history; an exercise command may restore another rig.
  if (
    next === state ||
    action.type === 'load' ||
    action.type === 'reset' ||
    action.type === 'exercise'
  ) {
    return next;
  }
  const alerts = recordAlerts(next.alerts, state, next);
  if (alerts !== next.alerts) next = { ...next, alerts };
  // The coach reads the state of this frame (PHASE10_SPEC 4.2).
  if (action.type === 'step' && next.exercise?.status === 'running') {
    next = stepExercise(state, next);
    // M161: a step with its own start puts the boat back there.
    const start = newStepStart(state, next);
    if (start !== null) next = enterStepStart(next, stateAtStepStart(next, start));
  }
  if (
    action.type === 'step' &&
    next.goal !== null &&
    next.exercise === null &&
    next.boat.mode === 'sailing'
  ) {
    const goal = stepGoal(state, next);
    if (goal !== next.goal) next = whereSheParks({ ...next, goal });
  }
  if (next.trip !== null) {
    if (action.type === 'step') next = stepTrip(state, next);
    else if (action.type === 'setTimeScale') next = speedByHand(next);
    else if (ENDS_TRIP.has(action.type) || !goalAllowed(next)) next = tripOff(next);
  }
  return next;
}

/**
 * One action on the state. The learner's own actions go into the log the debrief is made from
 * (PHASE10_SPEC 8.3); the app's own (`demo`, M81) do not.
 */
export function reduce(state: AppState, action: Action): AppState {
  // Time-lapse (M95): a frame at ×60 or ×240 is run as equal slices no longer than
  // `timeLapseSliceS`, each a whole `reduce` call (the alerts, the coach and the log see each).
  if (action.type === 'step' && !state.paused) {
    const frame = Math.min(MAX_STEP_S, Math.max(0, action.dt));
    const slices = Math.ceil(
      (frame * state.settings.timeScale) / boatData.windModes.timeLapseSliceS - 1e-9,
    );
    if (slices > 1) {
      let sliced = state;
      for (let i = 0; i < slices; i += 1) {
        sliced = reduce(sliced, { type: 'step', dt: frame / slices });
      }
      return sliced;
    }
  }
  if (action.type === 'demo') {
    return action.actions.reduce(
      (s, a) => (a.type === 'step' || a.type === 'demo' ? s : reduceUnlogged(s, a)),
      state,
    );
  }
  let next = reduceUnlogged(state, action);
  // Leaving Exercises mode, or stopping, ends a run: a scripted wind stays as a Steady one (M97).
  if (
    action.type !== 'load' &&
    state.exercise !== null &&
    next.exercise === null &&
    next.windMode.mode === 'scripted'
  ) {
    next = endScriptedWind(next);
  }
  const logged =
    next === state ||
    action.type === 'load' ||
    action.type === 'reset' ||
    action.type === 'exercise' ||
    action.type === 'step' ||
    next.exercise === null
      ? next
      : logAction(state, next, action);
  // The coach sets the time scale of a step with a speed-up (M96); a load keeps what it carries.
  return action.type === 'load' ? logged : applyStepSpeed(state, logged);
}

/** The actions that change the conditions: ignored while an exercise is set up or running (PHASE10_SPEC 4.2). */
const LOCKED_DURING_EXERCISE: ReadonlySet<Action['type']> = new Set([
  'setWindMode',
  'setWindSize',
  'newWindPattern',
  'setSeaSetting',
  'setClock',
  'goToPlace',
  'setMarinaLayout',
  'setTraffic',
  'setBoatMode',
  'setRopesMode',
]);

function reduceExercise(state: AppState, command: ExerciseCommand): AppState {
  if (command === 'start') return startRun(state);
  if (command === 'continue') return continueRun(state);
  if (command === 'help') return helpInStep(state);
  if (command === 'stop') {
    return state.exercise === null ? state : { ...state, exercise: null, paused: false };
  }
  if ('ropes' in command) {
    if (state.exercise?.status !== 'setup') return state;
    if (command.ropes === state.settings.ropesMode) return state;
    return withTimeRule({
      ...state,
      settings: withRopesMode(state.settings, command.ropes),
    });
  }
  if ('back' in command) {
    // Going back always ends a demo (M81).
    const back = restoreWaypoint(state, command.back);
    return back.exercise !== null && back !== state
      ? { ...back, exercise: { ...back.exercise, demo: null, demoStep: -1 } }
      : back;
  }
  if ('demo' in command) return setDemo(state, command.demo);
  if ('options' in command) return setRunOptions(state, command.options);
  return state;
}

/** Sets, changes or clears the goal (PHASE_GOAL_SPEC 4.2). */
function reduceGoal(
  state: AppState,
  wanted: Extract<Action, { type: 'setGoal' }>['target'],
): AppState {
  if (wanted === null) return state.goal === null ? state : { ...state, goal: null };
  if (!goalAllowed(state)) return state;
  let target: GoalTarget;
  if ('id' in wanted) {
    const found = areaGoals().find((goal) => goal.id === wanted.id);
    if (!found) return state;
    target = { id: found.id, kind: found.kind, eastM: found.eastM, northM: found.northM };
  } else {
    if (!Number.isFinite(wanted.eastM) || !Number.isFinite(wanted.northM)) return state;
    target = { id: null, kind: 'point', eastM: wanted.eastM, northM: wanted.northM };
  }
  if (goalProblem(state, target.eastM, target.northM, target.kind) !== null) return state;
  const sailing = reduceAction(state, { type: 'setBoatMode', mode: 'sailing' });
  return whereSheParks({ ...sailing, goal: newGoal(sailing, target) });
}

function reduceTrip(state: AppState, command: TripCommand): AppState {
  const { trip } = state;
  if (trip === null) return state;
  if (command === 'stop') return tripOff(state);
  if (command !== 'go') {
    const slow = command.quick ? state : slowed(state);
    return { ...slow, trip: { ...(slow.trip as TripState), quick: command.quick, quietS: 0 } };
  }
  const part = trip.def.parts[trip.part];
  if (trip.phase !== 'plan' || !part) return state;
  if (part.goal === undefined) {
    // Nobody leaves the engine running for hours at anchor.
    const off = state.engine.running
      ? reduceAction(state, { type: 'engine', command: 'stop' })
      : state;
    return startWait(off, (s, utcMs) => reduceAction(s, { type: 'setClock', utcMs }));
  }
  const set = reduceGoal(state, { id: part.goal });
  return set === state
    ? state
    : { ...set, trip: { ...withLog(trip, set), phase: 'sail', quietS: 0 } };
}

function reduceAction(state: AppState, action: Action): AppState {
  if (state.exercise !== null && LOCKED_DURING_EXERCISE.has(action.type)) return state;
  switch (action.type) {
    case 'exercise':
      return reduceExercise(state, action.command);
    case 'demo':
      return state; // handled by `reduce` (M81)
    case 'setStep':
      return { ...state, settings: { ...state.settings, step: action.step } };
    case 'setDebug':
      return { ...state, settings: { ...state.settings, debug: action.debug } };
    case 'setDetail':
      return { ...state, settings: { ...state.settings, detail: action.detail } };
    case 'setRopesMode':
      return withTimeRule({
        ...state,
        settings: withRopesMode(state.settings, action.mode),
        // Out of Learn and Exercises mode, the mode is the ropes mode (PHASE5_SPEC 3.1, PHASE7_SPEC 4.4).
        appMode: keepsRopesMode(state.appMode) ? state.appMode : action.mode,
      });
    case 'setAppMode': {
      if (action.mode === state.appMode) return state;
      // M80 (owner): entering Exercises hides the labels in 3D.
      const labelsFollow = (next: AppState): AppState =>
        action.mode === 'exercise'
          ? {
              ...next,
              settings: {
                ...next.settings,
                labels: DEFAULT_SETTINGS.labels,
              },
            }
          : next;
      // Learn and Exercises keep the ropes mode as it is; any other mode ends a run.
      if (keepsRopesMode(action.mode)) {
        return labelsFollow({ ...state, appMode: action.mode, exercise: null, goal: null });
      }
      return labelsFollow(
        withTimeRule({
          ...state,
          appMode: action.mode,
          exercise: null,
          settings: withRopesMode(state.settings, action.mode),
        }),
      );
    }
    case 'setLabels':
      return { ...state, settings: { ...state.settings, labels: action.labels } };
    case 'reset': {
      // The rig keeps moving from where it is, so the boom and sails swing back visibly. The
      // debug overlay and what this device remembers (`remembered.ts`) are not about the boat:
      // they stay.
      const { debug, detail, language, step, labels, miniMap, clock, timeBar } = state.settings;
      const defaults = initialState({
        settings: { debug, detail, language, step, labels, miniMap, clock, timeBar },
        sea: defaultSeaSetting(),
      });
      return {
        ...defaults,
        rig: state.rig,
        windMode: { ...defaults.windMode, startS: state.rig.timeS },
      };
    }
    case 'setCameraPreset': {
      // Helm opens the last-used wheel looking Ahead; coming back from the map changes nothing.
      const helm =
        action.preset === 'helm' && state.camera.preset !== 'map'
          ? { ...state.camera.helm, look: 'ahead' as const }
          : state.camera.helm;
      return { ...state, camera: { ...state.camera, preset: action.preset, helm } };
    }
    case 'setHelmView': {
      const helm: HelmView = {
        ...state.camera.helm,
        ...(action.wheel ? { wheel: action.wheel } : {}),
        ...(action.look ? { look: action.look } : {}),
      };
      return { ...state, camera: { ...state.camera, preset: 'helm', helm } };
    }
    case 'select':
      return { ...state, selection: action.partId };
    case 'openLearn':
      if (action.id === state.learn) return state;
      if (action.id !== null && !isRegisteredPartId(action.id)) return state;
      return { ...state, learn: action.id };
    case 'setControls': {
      // The exercise sets the wind (PHASE10_SPEC 4.2), and so does a clock wind (24.4).
      let values = action.values;
      if (capsized(state)) {
        // M116: while she is over the sheet, kicker and tiller do nothing (the wind keys pass).
        values = Object.fromEntries(
          Object.entries(values).filter(([id]) => !CAPSIZE_LOCKED.includes(id as ControlId)),
        );
        if (Object.keys(values).length === 0) return state;
      }
      if (
        state.gennaker.stage < 4 &&
        ('ctl_gennaker_sheet' in values || 'ctl_gennaker_sock' in values)
      ) {
        // The gennaker's two controls work only on a hoisted gennaker.
        values = { ...values };
        delete values.ctl_gennaker_sheet;
        delete values.ctl_gennaker_sock;
        if (Object.keys(values).length === 0) return state;
      }
      if (state.exercise !== null || isClockWind(state.windMode.mode)) {
        values = { ...values };
        delete values.ctl_wind_dir;
        delete values.ctl_wind_speed;
        if (Object.keys(values).length === 0) return state;
      }
      const controls = withControls(state.controls, values);
      if (controls === state.controls) return state;
      // Taking the wheel switches the autopilot to Standby.
      if (controls.ctl_rudder !== state.controls.ctl_rudder && state.autopilot.mode !== 'off') {
        const autopilot: AutopilotState = { ...state.autopilot, mode: 'off', integralDeg: 0 };
        return { ...state, controls, autopilot, autopilotNoticeS: AUTOPILOT_NOTICE_S };
      }
      return { ...state, controls };
    }
    case 'setBoatMode': {
      if (state.boat.mode === action.mode) return state;
      const boat: BoatState =
        action.mode === 'held'
          ? {
              ...state.boat,
              mode: 'held',
              speedMps: 0,
              yawRateDegS: 0,
              swayMps: 0,
              heelDeg: (isDinghy() ? capsizeHeelDeg(state.dinghy.capsize) : null) ?? 0,
              heelRateDegS: 0,
              roundUpS: 0,
              overpoweredS: 0,
              windwardHeelS: 0,
            }
          : { ...state.boat, mode: 'sailing' };
      // A new run starts a new track; held still keeps the one drawn so far.
      return withTimeRule({
        ...state,
        boat,
        track: action.mode === 'sailing' ? [] : state.track,
      });
    }
    case 'autopilot': {
      const command = action.command;
      const windDirDeg = state.wind.dirDeg;
      let autopilot = state.autopilot;
      if (command === 'off') {
        if (autopilot.mode === 'off') return state;
        autopilot = { ...autopilot, mode: 'off', integralDeg: 0 };
      } else if (command === 'heading' || command === 'wind') {
        if (autopilot.mode === command) return state;
        autopilot = engageAutopilot(command, state.boat, windDirDeg);
      } else if (command === 'tack') {
        autopilot = tackAutopilot(autopilot, state.boat, windDirDeg);
      } else {
        autopilot = adjustAutopilot(autopilot, command.turnDeg);
      }
      return autopilot === state.autopilot ? state : { ...state, autopilot };
    }
    case 'engine': {
      const command = action.command;
      const engine = state.engine;
      if (command === 'start' || command === 'stop') {
        const running = command === 'start';
        // A line round the propeller: the engine will not start until a diver has cleared it (M44).
        if (running && state.lines.fouled) return state;
        return engine.running === running ? state : { ...state, engine: { ...engine, running } };
      }
      if (!Number.isFinite(command.leverPct)) return state;
      const leverPct = Math.max(-100, Math.min(100, Math.round(command.leverPct)));
      return leverPct === engine.leverPct ? state : { ...state, engine: { ...engine, leverPct } };
    }
    case 'setWindMode': {
      // Only an exercise link sets the scripted wind (M97).
      if (state.windMode.mode === action.mode || action.mode === 'scripted') return state;
      const windMode = initialWindMode({
        mode: action.mode,
        seed: state.windMode.seed,
        startS: state.rig.timeS,
      });
      let controls = state.controls;
      if (isClockWind(windMode.mode)) {
        controls = withWindMean(
          controls,
          windMode,
          state.clock.utcMs,
          state.rig.timeS,
          scriptOf(state),
        );
      } else if (isClockWind(state.windMode.mode)) {
        // Out of a clock wind: the hand-set wind starts from what was blowing, in whole steps.
        controls = roundedWind(controls);
      }
      return withTimeRule({
        ...state,
        controls,
        windMode,
        wind: windNow(controls, windMode, state.clock.utcMs, state.rig.timeS, scriptOf(state)),
      });
    }
    case 'setWindSize': {
      const range = sizeRange(state.windMode.mode);
      if (!range || !Number.isFinite(action.size)) return state;
      const size = Math.min(range.max, Math.max(range.min, Math.round(action.size)));
      const windMode = { ...state.windMode, size, startS: state.rig.timeS };
      const script = scriptOf(state);
      const controls = withWindMean(
        state.controls,
        windMode,
        state.clock.utcMs,
        state.rig.timeS,
        script,
      );
      return {
        ...state,
        controls,
        windMode,
        wind: windNow(controls, windMode, state.clock.utcMs, state.rig.timeS, script),
      };
    }
    case 'setSeaSetting': {
      if (!isSeaSetting(action.setting) || action.setting === state.sea.setting) return state;
      return withTimeRule({ ...state, sea: setSeaSetting(state.sea, action.setting, state.boat) });
    }
    case 'setClock': {
      if (!isClockTime(action.utcMs) || action.utcMs === state.clock.utcMs) return state;
      // A clock wind jumps to that hour's wind; other modes do not change.
      const script = scriptOf(state);
      const controls = withWindMean(
        state.controls,
        state.windMode,
        action.utcMs,
        state.rig.timeS,
        script,
      );
      return {
        ...state,
        controls,
        clock: { utcMs: action.utcMs },
        wind: isClockWind(state.windMode.mode)
          ? windNow(controls, state.windMode, action.utcMs, state.rig.timeS, script)
          : state.wind,
      };
    }
    case 'setClockShown':
      return state.settings.clock === action.shown
        ? state
        : { ...state, settings: { ...state.settings, clock: action.shown } };
    case 'setMiniMap':
      return state.settings.miniMap === action.miniMap
        ? state
        : { ...state, settings: { ...state.settings, miniMap: action.miniMap } };
    case 'setSky':
      return state.settings.sky === action.sky
        ? state
        : { ...state, settings: { ...state.settings, sky: action.sky } };
    case 'newWindPattern': {
      if (state.windMode.mode === 'steady') return state;
      const seed = isSeed(action.seed) ? action.seed : state.windMode.seed;
      const windMode = { ...state.windMode, seed, startS: state.rig.timeS };
      const script = scriptOf(state);
      const controls = withWindMean(
        state.controls,
        windMode,
        state.clock.utcMs,
        state.rig.timeS,
        script,
      );
      return {
        ...state,
        controls,
        windMode,
        wind: windNow(controls, windMode, state.clock.utcMs, state.rig.timeS, script),
      };
    }
    case 'setTimeScale':
      if (
        !isTimeScale(action.scale) ||
        state.settings.timeScale === action.scale ||
        !timeSpeedAvailable(state.boat.mode, state.windMode.mode, state.settings.timeBar) ||
        (isTimeLapseScale(action.scale) && !lapseOk(state))
      ) {
        return state;
      }
      return { ...state, settings: { ...state.settings, timeScale: action.scale } };
    case 'setTimeBar':
      if (state.settings.timeBar === action.timeBar) return state;
      return withTimeRule({ ...state, settings: { ...state.settings, timeBar: action.timeBar } });
    case 'setPicture':
      // A new picture, or none, puts the traveller's car back in the middle (M110).
      return action.picture === state.picture && state.travellerCarPct === 0
        ? state
        : { ...state, picture: action.picture, travellerCarPct: 0 };
    case 'setTravellerCar': {
      const pct = Math.min(100, Math.max(-100, Math.round(action.pct))) || 0;
      return pct === state.travellerCarPct ? state : { ...state, travellerCarPct: pct };
    }
    case 'gennaker': {
      const gennaker = gennakerCommand(
        state.gennaker,
        action.command,
        state.rig.wind.awaDeg,
        state.controls.ctl_gennaker_sock,
        state.rig.gennaker.phiDeg,
      );
      if (gennaker === state.gennaker) return state;
      let next: AppState = { ...state, gennaker };
      // Taking the sheets back out of the winches' reach lets go of them (M107).
      if (gennaker.stage < boatData.cockpitHardware.winchLeads.minStage) {
        const realistic = dropLeads(state.realistic);
        if (realistic !== state.realistic) next = { ...next, realistic };
      }
      // Stowing puts the sock down too.
      if (action.command === 'stow' && state.controls.ctl_gennaker_sock !== 0) {
        next = { ...next, controls: { ...state.controls, ctl_gennaker_sock: 0 } };
      }
      // A gybe that sends the sail round the front: the old sheet lets go and the new one starts
      // fully eased (the lag brings it to the target). The only place the store writes `rig.applied`.
      if (action.command === 'gybe' && gennaker.crossS > 0) {
        next = {
          ...next,
          rig: { ...next.rig, applied: { ...next.rig.applied, gennakerSheet: 100 } },
        };
      }
      return next;
    }
    case 'repairSails':
      return state.sailDamage.main === 0 && state.sailDamage.jib === 0
        ? state
        : { ...state, sailDamage: NO_DAMAGE };
    case 'realistic': {
      let realistic = reduceRealistic(
        state.realistic,
        action.action,
        undefined,
        state.gennaker.stage,
        // A station change walks only in Realistic ropes (M112): nothing else steps a walk.
        state.settings.ropesMode === 'realistic'
          ? {
              awaDeg: state.rig.wind.awaDeg,
              helmSide: state.camera.helm.wheel === 'starboard' ? 1 : -1,
            }
          : undefined,
      );
      // While paused nothing runs yet: shutting the clutch then is just preparing.
      if (state.paused && realistic.notice?.key === 'closedOnRunning') {
        realistic = { ...realistic, notice: null };
      }
      return realistic === state.realistic ? state : { ...state, realistic };
    }
    case 'setFenders':
      return action.out === state.harbour.fendersOut
        ? state
        : { ...state, harbour: { ...state.harbour, fendersOut: action.out } };
    case 'goToPlace':
      return isPlace(action.place)
        ? inPlace(state, { ...state.harbour, place: action.place })
        : state;
    case 'setMarinaLayout': {
      if (!isMarinaLayout(action.layout) || action.layout === state.harbour.layout) return state;
      const harbour = { ...state.harbour, layout: action.layout };
      return placeKind(state.harbour.place) === 'marina'
        ? inPlace(state, harbour)
        : { ...state, harbour };
    }
    case 'setTraffic': {
      if (!isTraffic(action.traffic) || action.traffic === state.harbour.traffic) return state;
      const harbour = { ...state.harbour, traffic: action.traffic };
      return placeKind(state.harbour.place) === 'marina'
        ? inPlace(state, harbour)
        : { ...state, harbour };
    }
    case 'setBerthArrow':
      return action.on === state.harbour.berthArrow
        ? state
        : { ...state, harbour: { ...state.harbour, berthArrow: action.on } };
    case 'setGoal':
      return reduceGoal(state, action.target);
    case 'trip':
      return reduceTrip(state, action.command);
    case 'setShowWay': {
      const { ropesMode, showWay } = state.settings;
      return action.on === showWay[ropesMode]
        ? state
        : {
            ...state,
            settings: { ...state.settings, showWay: { ...showWay, [ropesMode]: action.on } },
          };
    }
    case 'setCaptain':
      return action.on === state.settings.captain
        ? state
        : { ...state, settings: { ...state.settings, captain: action.on } };
    case 'clearDamageReport':
      return state.contact.reports.length === 0
        ? state
        : { ...state, contact: { ...state.contact, reports: [], notice: null } };
    case 'line': {
      if (state.harbour.place === 'open') return state;
      const lines = lineCommand(action.code, action.command, linesInputs(state));
      return lines === state.lines ? state : { ...state, lines };
    }
    case 'clearPropeller': {
      const lines = clearPropeller(state.lines);
      return lines === state.lines ? state : { ...state, lines };
    }
    case 'windlass': {
      if (action.motion !== 'off' && action.motion !== 'down' && action.motion !== 'up') {
        return state;
      }
      const anchor = state.anchor;
      // A press clears the "stopped under load" notice and the alarm; a release changes neither.
      const pressed = action.motion !== 'off';
      if (anchor.windlass === action.motion && (!pressed || (!anchor.cutOut && !anchor.alarm))) {
        return state;
      }
      return {
        ...state,
        anchor: {
          ...anchor,
          windlass: action.motion,
          ...(pressed ? { cutOut: false, alarm: false, dragS: 0 } : {}),
        },
      };
    }
    case 'silenceAnchorAlarm':
      // The drag timer starts again, so the alarm comes back only after another stretch of dragging.
      return state.anchor.alarm
        ? { ...state, anchor: { ...state.anchor, alarm: false, dragS: 0 } }
        : state;
    case 'thruster': {
      // A boat without that thruster ignores the joystick (M57).
      if (!hasThruster(action.which)) return state;
      if (state.thrusters[action.which] === action.dir) return state;
      return { ...state, thrusters: { ...state.thrusters, [action.which]: action.dir } };
    }
    case 'setPaused':
      // A mistake or failed card decides when time goes on, and Start does in setup (PHASE10_SPEC 7.3).
      if (
        state.exercise?.status === 'mistake' ||
        state.exercise?.status === 'failed' ||
        (state.exercise?.status === 'setup' && !action.paused) ||
        // Alone: no Pause while the exercise runs (M71); Resume is always allowed.
        (action.paused && exercisePauseBlocked(state))
      ) {
        return state;
      }
      return state.paused === action.paused ? state : { ...state, paused: action.paused };
    case 'dinghy': {
      if (!isDinghy()) return state;
      const c = action.command;
      const d = state.dinghy;
      const pct = (value: number) => Math.min(100, Math.max(0, Math.round(value)));
      // M116: while she is over the seat and the outhaul cannot be changed; the board can.
      const over = d.capsize.phase !== 'upright';
      let next: DinghyState;
      if (c.kind === 'capsize') {
        const done = capsizeCommand(d.capsize, c.command, d.boardPct);
        next = { ...d, capsize: done.capsize, boardPct: done.boardPct };
      } else if (c.kind === 'sit') {
        next = over ? d : { ...d, sit: c.sit };
      } else if (c.kind === 'board') {
        next = { ...d, boardPct: pct(c.pct) };
      } else {
        next = over ? d : { ...d, outhaulPct: pct(c.pct) };
      }
      return next.sit === d.sit &&
        next.boardPct === d.boardPct &&
        next.outhaulPct === d.outhaulPct &&
        next.capsize === d.capsize
        ? state
        : { ...state, dinghy: next };
    }
    case 'load':
      // A link never changes the language of the page that is open (M23: changing it reloads).
      return {
        ...action.state,
        // An exercise, or Learn mode a scene opens in, has no goal (PHASE_GOAL_SPEC 4.2).
        goal: goalAllowed(action.state) ? action.state.goal : null,
        settings: { ...action.state.settings, language: state.settings.language },
      };
    case 'step': {
      // Paused: time stands still (dt = 0), but what was prepared is shown. The time speed-up
      // (M10) multiplies the step; the boat still substeps by `integration.maxStepS`.
      const frame = Math.min(MAX_STEP_S, Math.max(0, action.dt));
      const dt = state.paused ? 0 : frame * state.settings.timeScale;
      const sailing = state.boat.mode === 'sailing';
      // The true wind at the end of this step: the mean with the wind mode's pattern.
      // A clock wind first writes its mean (at the clock's end of this step) into the controls.
      const utcMs = state.clock.utcMs + dt * 1000;
      const script = scriptOf(state);
      const stepControls = withWindMean(
        state.controls,
        state.windMode,
        utcMs,
        state.rig.timeS + dt,
        script,
      );
      const wind = windNow(stepControls, state.windMode, utcMs, state.rig.timeS + dt, script);
      const patterned = state.windMode.mode !== 'steady';
      // The waves follow the wind slowly (M14); paused (dt = 0) they stay the same object.
      const sea = stepSea(state.sea, wind, dt, boatData, state.boat);
      const trains = waveTrains(sea);
      // The clock runs with the simulated time: ×16 is 16 times faster, paused it stands still.
      const clock = dt === 0 ? state.clock : { utcMs };
      let controls = stepControls;
      let autopilot = state.autopilot;
      // The autopilot moves the wheel's target (not through setControls: it must not switch
      // itself off).
      // Going astern the rudder turns her the other way, so a heading hold would turn her away:
      // it does not steer then (decided in the M12 PR).
      if (sailing && autopilot.mode !== 'off' && state.boat.speedMps >= 0) {
        const steered = stepAutopilot(autopilot, state.boat, wind.dirDeg, controls.ctl_rudder, dt);
        autopilot = steered.autopilot;
        controls = withControls(controls, { ctl_rudder: steered.rudderTargetDeg });
      }
      // Realistic mode: the clutches, winches and hands move the ropes, then the rig follows.
      const realistic = state.settings.ropesMode === 'realistic';
      let realisticState = state.realistic;
      if (realistic) {
        const moved = stepRealistic(state.realistic, controls, state.rig, dt);
        controls = withControls(controls, moved.values);
        realisticState = moved.state;
      }
      // The engine runs in Held still too (the boat just does not move).
      let engine = stepEngine(state.engine, dt);
      // The crew's walk, and a slack line near the propeller with the engine in gear (M44).
      const solidGeometry = marinaGeometry(state.harbour.layout, state.harbour.traffic);
      const solid = solidAround(
        state.harbour.place,
        state.boat.eastM,
        state.boat.northM,
        solidGeometry,
      );
      // On Hard, the neighbours' bow lines (PHASE10_SPEC 17.4): the propeller over one in gear
      // fouls like a slack line; the keel or rudder over one is a contact report.
      const hardLines = solid.marina && state.exercise?.options.level === 'hard';
      const catches = hardLines ? bowLinesUnder(state.boat, bowLines(solidGeometry)) : NO_CATCHES;
      const overBowLine = catches.some((c) => c.part === 'saildrive');
      let lines = state.lines;
      if (lines.lines.length > 0 || lines.crew !== null || lines.foulS !== 0 || overBowLine) {
        lines = stepLines({ ...linesInputs(state), engine, overBowLine }, dt);
      }
      const justFouled = lines.fouled && !state.lines.fouled;
      if (justFouled) engine = { ...engine, running: false };
      // The windlass lets the chain out or brings it in (Held still too); a hanging anchor lands (M46).
      const anchored = state.anchor.phase !== 'stowed' || state.anchor.windlass !== 'off';
      const windlassed = anchored
        ? stepWindlass(state.anchor, state.boat, SEABED_ENV, dt)
        : state.anchor;
      const gennaker = stepGennaker(state.gennaker, dt);
      const rig = step({ controls, rig: state.rig }, dt, motionOf(state.boat), undefined, {
        instantRopes: realistic,
        wind: patterned ? wind : undefined,
        damage: state.sailDamage,
        gennaker,
      });
      // M114: the sailor takes the side opposite the boom the rig just settled on (Held still too).
      // M116: and goes over at the heel of the last step; Held still and Pause stop the capsize timers.
      let dinghy = isDinghy()
        ? stepDinghy(state.dinghy, rig, state.boat, sailing ? dt : 0)
        : state.dinghy;
      // The end of righting: the sheet is let go (so she does not sail off) and the sailor sits in.
      const comingUp =
        state.dinghy.capsize.phase === 'righting' && dinghy.capsize.phase === 'upright';
      if (comingUp) {
        dinghy = { ...dinghy, sit: 'in' };
        controls = withControls(controls, { ctl_mainsheet: 100 });
      }
      let moving = stepBoat(
        state.boat,
        {
          windDirDeg: wind.dirDeg,
          twsKn: wind.twsKn,
          rudderDeg: rig.applied.rudder,
          rig,
          controls,
          engineThrustN: engineThrustN(engine),
          damage: state.sailDamage,
          trains,
          dinghy: isDinghy()
            ? {
                sit: dinghy.sit,
                side: dinghy.sailorSide,
                boardPct: dinghy.boardPct,
                mainPower: outhaulPower(dinghy.outhaulPct),
                capsize: dinghy.capsize,
              }
            : undefined,
          rudderLimitDeg:
            autopilot.mode === 'off' ? undefined : boatData.physics.autopilot.maxRudderDeg,
          // Open-water sailing does no extra work: the hook is built only while a thruster runs,
          // the boat is near the marina or the bay (from any place, PHASE10_SPEC 15.3) or the
          // anchor is on the bottom; in the real area its coast and bottom (M127).
          external:
            state.thrusters.bow !== 0 ||
            state.thrusters.stern !== 0 ||
            solid.marina ||
            solid.bay ||
            isRealArea() ||
            windlassed.phase === 'bottom' ||
            windlassed.phase === 'set'
              ? harbourForces({
                  thrusters: state.thrusters,
                  anchor: windlassed,
                  place: state.harbour.place,
                  bay: solid.bay,
                  real: isRealArea(),
                  obstacles: solid.marina
                    ? marinaObstacles(solidGeometry)
                    : (realHarbour(state.harbour.traffic)?.obstacles ?? NO_OBSTACLES),
                  fenders: { out: state.harbour.fendersOut, lost: state.harbour.fendersLost },
                  lines: lines.lines,
                })
              : undefined,
        },
        dt,
      );
      // M129: in the real area the boat stops at the map's edge (section 10.2), before the alerts.
      let mapEdge = state.mapEdge;
      const real = sailing ? area.real : undefined;
      if (real) {
        const kept = keepOnMap(moving.boat, real.sailBox);
        moving = { ...moving, boat: kept.boat };
        mapEdge = {
          clamped: kept.clamped,
          nearArmed: nextNearArmed(
            mapEdge.nearArmed,
            distanceInside(real.sailBox, kept.boat.eastM, kept.boat.northM),
          ),
        };
      }
      const boatAfter = comingUp ? { ...moving.boat, heelDeg: 0, heelRateDegS: 0 } : moving.boat;
      // After the boat moved: the damage report, then the fenders torn off at speed (4.3 step 6).
      // Held still: nothing touches anything and the fender timer stands still.
      let contact = state.contact;
      let harbour = state.harbour;
      if (sailing) {
        contact = stepContact(
          contact,
          catches.length === 0
            ? moving.report.contacts
            : [...moving.report.contacts, ...bowLineHits(catches)],
          rig.timeS,
          dt,
        );
        const fenders = stepFenders(harbour, contact, moving.boat.speedMps, rig.timeS, dt);
        harbour = fenders.harbour;
        contact = fenders.contact;
      }
      if (justFouled) contact = withPropellerReport(contact, rig.timeS);
      // The anchor drags, sets or sounds the alarm from the pull at the end of the frame (not in Held still).
      const anchor = sailing ? stepAnchor(windlassed, moving.boat, SEABED_ENV, dt) : windlassed;
      const result: AppState = {
        ...state,
        controls,
        rig,
        gennaker,
        realistic: realisticState,
        boat: boatAfter,
        autopilot,
        motion: moving.report,
        wind,
        autopilotNoticeS: Math.max(0, state.autopilotNoticeS - frame),
        track: sailing ? appendTrack(state.track, moving.boat, rig.timeS) : state.track,
        sailDamage: floggingDamage(state.sailDamage, rig, dt),
        engine,
        sea,
        clock,
        contact,
        harbour,
        lines,
        anchor,
        mapEdge,
        dinghy,
      };
      // The windlass lifted the anchor off the bottom, the last line was let go or Sailing was
      // chosen with nothing holding her: the time-lapse ends (M95).
      return isTimeLapseScale(result.settings.timeScale) && !lapseOk(result)
        ? { ...result, settings: { ...result.settings, timeScale: 1 } }
        : result;
    }
  }
}

export type Listener = (state: AppState, previous: AppState) => void;

export interface Store {
  getState(): AppState;
  dispatch(action: Action): void;
  subscribe(listener: Listener): () => void;
}

export function createStore(initial: AppState): Store {
  let state = initial;
  const listeners = new Set<Listener>();
  return {
    getState: () => state,
    dispatch(action) {
      const previous = state;
      state = reduce(state, action);
      if (state !== previous) listeners.forEach((listener) => listener(state, previous));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
