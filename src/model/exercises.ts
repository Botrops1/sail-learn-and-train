import data from '../../content/exercises/exercises.json';
import { mpsToKn, wrap180 } from './angles';
import type { AlertEntry, AlertKind } from './alerts';
import type { Controls, ControlId } from './controls';
import type { AnchorPhase, AnchorState } from './anchor';
import { scopeNeededM } from './anchor';
import { boat as hanse508, boatId, isDinghy, type BoatData } from './boat';
import type { CapsizePhase, DinghyState, Sit } from './dinghy';
import type { ClockState } from './clock';
import {
  gennakerTrimState,
  type GennakerCommand,
  type GennakerSetup,
  type GennakerTrimState,
} from './gennaker';
import type { WindKey } from './localWinds';
import type { EngineState } from './engine';
import type { HarbourState } from './harbour';
import { insideRect, marinaGeometry, type Rect } from './marina';
import { canTighten, type LineCode, type LinesState } from './mooringLines';
import { area, type AreaData, marinaOf } from './area';
import { localHourOf } from './localWinds';
import type { Severity } from './contact';
import { depthAt } from './seabed';
import type { BoatState, MotionReport } from './motion';
import type { RealisticAction } from './realistic';
import type { RopesMode } from './settings';
import type { RigState } from './sim';
import { baseIdOf, isOwnTry, ownTryDef } from './ownTry';
import { sailTrim, type TrimState } from './trim';
import type { WindNow } from './windModes';

/**
 * The exercises (PHASE10_SPEC 4.1, 4.4): the language-neutral data of
 * content/exercises/exercises.json, the checks that read the app's state, and the texts. Pure.
 */
export type Range = readonly [number, number];
export type ExerciseGroup = 'sailing' | 'wind' | 'sails' | 'harbour' | 'dinghy';
/** The section "Show the controls" opens (a subset of the panel's section ids). */
export type ExerciseOpens =
  'ropes' | 'dinghy' | 'autopilot' | 'engine' | 'sails' | 'harbour' | 'anchor';
export type ExerciseLevel = 'easy' | 'normal' | 'hard';
export type BoatPoint = 'bow' | 'stern' | 'centre';
export type ObstacleKind = 'yacht' | 'harbour' | 'ground' | 'propeller' | 'fender' | 'lazy-line';
export type ExerciseTarget =
  | {
      id: string;
      shape: 'circle';
      eastM: number;
      northM: number;
      radiusM: number;
      /** M161: an arrow floats over its middle, to be seen from far away. */
      arrow?: boolean;
    }
  | { id: string; shape: 'fairway' }
  | { id: string; shape: 'berth' };
export type ExerciseEvent = 'tack' | 'tackByHand' | 'controlledGybe' | 'accidentalGybe';

export interface ExerciseCheck {
  twaDeg?: Range;
  tack?: 'port' | 'starboard';
  mainTrim?: readonly TrimState[];
  jibTrim?: readonly TrimState[];
  controls?: Partial<Record<ControlId, Range>>;
  speedKn?: Range;
  heelDeg?: Range;
  boomDeg?: Range;
  event?: ExerciseEvent;
  gusts?: number;
  mainOutPct?: Range;
  jibOutPct?: Range;
  engine?: { running?: boolean; gear?: 'ahead' | 'neutral' | 'astern' };
  target?: { id: string; point: BoatPoint; inside?: boolean };
  /** M161: the angle between the bow and the middle of a circle target, 0 (straight ahead) to 180. */
  bowToDeg?: { id: string; range: Range };
  /** M161: metres from the boat's middle to the middle of a circle target. */
  distanceM?: { id: string; range: Range };
  headingDeg?: { to: number; within: number };
  quayGapM?: Range;
  berthOffsetM?: Range;
  linesOn?: readonly LineCode[];
  linesOff?: readonly LineCode[];
  linesTight?: readonly LineCode[];
  fendersOut?: boolean;
  anchor?: { phase?: readonly AnchorPhase[]; chainOutM?: Range; scopeOk?: boolean };
  /** M96: the mean wind (`controls.ctl_wind_speed`, knots). */
  meanWindKn?: Range;
  /** M96: the local hour on board (23.3); false without a clock in the source. */
  localHour?: Range;
  /** M108: the gennaker's rigging step, 0 (stowed) to 4 (hoisted in its sock); false without `gennaker` in the source. */
  gennakerStage?: Range;
  /** M108: what the gennaker is doing (`gennakerTrimState`); false without `gennaker` in the source. */
  gennakerTrim?: readonly GennakerTrimState[];
  /** M118: where the sailor sits, the centreboard and the capsize phase; false without `dinghy` in the source. */
  dinghy?: { sit?: readonly Sit[]; boardPct?: Range; capsize?: readonly CapsizePhase[] };
}
/** M161: a step that begins afresh: the boat back where the exercise started, at rest, sails settled. */
export interface StepStart {
  headingDeg: number;
  /** The controls that differ from the exercise's current ones (the wind from the other side). */
  controls: Partial<Controls>;
}
export interface ExerciseStep {
  id: string;
  opens: ExerciseOpens;
  holdS: number;
  show?: string;
  /** M161: "what to reach" also names the speed of `speedKn` (the other exercises say it in words). */
  showSpeed?: boolean;
  start?: StepStart;
  check: ExerciseCheck;
  /** M79 (PHASE10_PHONE_SPEC 4.4): the rows of the step bar (row ids as strings; `isBarRowId` checks them). */
  bar: readonly string[];
  /** M82 (PHASE10_PHONE_SPEC 4.4): the rows in Realistic ropes (set-sails and furl-sails only); an empty list is a step that needs nothing. */
  barRealistic?: readonly string[];
  /** M164: false where the step asks to give speed away: the run's picture does not judge it. */
  speedCounts?: false;
  /** M96: the time scale the coach sets while this step runs (a value of timeScales or timeLapseScales, > 1). */
  speedUp?: number;
}
export type MistakeTrigger =
  | {
      alert: AlertKind;
      accidental?: boolean;
      severity?: readonly Severity[];
      obstacle?: readonly ObstacleKind[];
    }
  | { condition: ExerciseCheck; forS: number };
export interface ExerciseMistake {
  id: string;
  serious: boolean;
  steps?: readonly string[];
  on: MistakeTrigger;
}
/** The panel sections an exercise may keep (the Mode, Exercises and Settings sections always stay). */
export type ExerciseSection =
  | 'ropes'
  | 'dinghy'
  | 'helm'
  | 'sails'
  | 'autopilot'
  | 'engine'
  | 'conditions'
  | 'learn'
  | 'place'
  | 'anchor'
  | 'harbour'
  | 'status';
export interface ExerciseDef {
  id: string;
  /** The built-in boat the exercise is for (M113); missing = the Hanse 508. */
  boat?: string;
  group: ExerciseGroup;
  /** M161: time always stops after a step, and the card then shows what to do next, to read in peace. */
  stopsBetween?: boolean;
  /** M161: opens with the free camera behind the boat, so left and right on the screen are hers. */
  fromBehind?: boolean;
  /** M169: on an upright phone the exercise is only watched: its steps need several controls at once. */
  phone?: 'watch';
  ropes: RopesMode;
  crew: boolean;
  /** Owner, PR 144: the sections the exercise shows; every other section is hidden while it runs. */
  sections: readonly ExerciseSection[];
  start: string;
  /** Query keys that replace the start's for that level; the start is Easy. */
  levels?: Partial<Record<'normal' | 'hard', string>>;
  targets?: readonly ExerciseTarget[];
  /** M97: a wind timetable, read from its first point (the start's `clk`) onwards. */
  wind?: { points: readonly WindKey[] };
  /** M103: registry ids of the Learn entries whose "Feel it" button plays this exercise in Watch mode. */
  feelIt?: readonly string[];
  /**
   * M163: the exercise can be done once more, by yourself: in a mirror about `axisDeg` (missing: the
   * start's wind) and with the wind times each of these (`ownTry.ts`).
   */
  own?: { wind: readonly number[]; axisDeg?: number };
  /** M164: false where speed is not what the exercise is about: its runs have no picture. */
  speedCounts?: false;
  /** M163: only on an own try: what differs from the exercise it is made from. */
  ownTry?: { otherSide: boolean; strength: 'lighter' | 'same' | 'stronger' };
  steps: readonly ExerciseStep[];
  mistakes: readonly ExerciseMistake[];
}
export interface ExerciseSettings {
  settleS: number;
  mistakeRepeatGapS: number;
  mistakeShowS: number;
  causeWindowS: number;
  causeMax: number;
  controlMergeS: number;
  logMax: number;
  gust: { risePct: number; rearmPct: number };
  /** M164: the run as a picture (`runPicture.ts`). */
  picture: {
    /** One sample of the run every so many seconds of app time. */
    sampleS: number;
    /** Below this best speed no trim is worth judging, kn. */
    compareFromKn: number;
    /** Turning faster than this, a trim that is not right is no fault yet, degrees a second. */
    turnDegS: number;
    /** The other sheet shares the blame from this part of the first one's cost on. */
    sharedBlame: number;
    /** Shares of the possible speed: green from the first on, red below the second. */
    goodFrom: number;
    someFrom: number;
    /** No picture when less than this share of the run can be judged. */
    countedFrom: number;
    /** A loss is named when it lasted so long, cost so many metres and so many knots; at most `findMax`. */
    findS: number;
    findLostM: number;
    findKn: number;
    findMax: number;
  };
}
/** What the checks read; `AppState` has all of it. */
export interface CheckSource {
  wind: WindNow;
  boat: BoatState;
  motion: MotionReport | null;
  rig: RigState;
  controls: Controls;
  engine: EngineState;
  /** Optional so older hand-built sources compile; AppState has all three. */
  harbour?: HarbourState;
  lines?: LinesState;
  anchor?: AnchorState;
  /** M96: for the `localHour` check; AppState has it. */
  clock?: ClockState;
  /** M108: for the gennaker checks (its trim comes from `rig.gennaker`); AppState has it. */
  gennaker?: GennakerSetup;
  /** M118: for the `dinghy` check; AppState has it, but only the dinghy in use reads it (`checkPasses`). */
  dinghy?: DinghyState;
}
export interface CheckContext {
  events: readonly ExerciseEvent[];
  gusts: number;
  targets?: readonly ExerciseTarget[];
}
export interface ExerciseText {
  title: string;
  summary: string;
  see: string;
  happening: string;
  action: string;
  mistake: string;
  done: string;
  /**
   * `ownGoal` (M163): the goal of an own try, where the goal itself names a side. `watch` (M173):
   * what happens in the step, for the phone's watching card; its first sentence is the heading.
   */
  steps: Readonly<Record<string, { goal: string; how: string; watch: string; ownGoal?: string }>>;
  mistakes: Readonly<Record<string, { name: string; what: string; why: string; fix: string }>>;
}

export type LoggedAction =
  | { type: 'control'; id: ControlId; from: number; to: number }
  | { type: 'autopilot'; command: 'off' | 'heading' | 'wind' | 'tack'; turnDeg?: undefined }
  | { type: 'autopilot'; command: 'turn'; turnDeg: number }
  | { type: 'engine'; command: 'start' | 'stop' }
  | { type: 'engine'; command: 'lever'; leverPct: number }
  | { type: 'realistic'; gesture: RealisticAction['type']; target: string | null; on?: boolean }
  | { type: 'line'; code: LineCode; command: 'take' | 'tighten' | 'ease' | 'letGo'; times?: number }
  | { type: 'thruster'; which: 'bow' | 'stern'; dir: -1 | 1 }
  | { type: 'windlass'; motion: 'down' | 'up' }
  | { type: 'fenders'; out: boolean }
  | { type: 'gennaker'; command: GennakerCommand; times?: number };

/** The log the debrief is made from (M66 writes start, step, finish; M67 mistake, back; M68 action, event). */
export type ExerciseLogEntry =
  | { kind: 'start'; atS: number; step: number }
  | { kind: 'step'; atS: number; step: number; stepId: string }
  | { kind: 'finish'; atS: number }
  | { kind: 'mistake'; atS: number; step: number; mistakeId: string; serious: boolean }
  | { kind: 'back'; atS: number; step: number }
  /** M145: went `backS` seconds back in time, to the run's clock at `toS`. */
  | { kind: 'rewind'; atS: number; backS: number; toS: number }
  | { kind: 'event'; atS: number; entry: AlertEntry }
  | { kind: 'action'; atS: number; action: LoggedAction };

const file = data as unknown as {
  settings: ExerciseSettings;
  exercises: ExerciseDef[];
};

export const EXERCISES: readonly ExerciseDef[] = file.exercises;
export const EXERCISE_SETTINGS: ExerciseSettings = file.settings;

const listed = (id: string) => EXERCISES.find((exercise) => exercise.id === id);
const ownTries = new Map<string, ExerciseDef | undefined>();

/** An exercise of the list, or an own try made from one (`tacking.own1`, `ownTry.ts`). */
export function exerciseDef(id: string): ExerciseDef | undefined {
  if (!isOwnTry(id)) return listed(id);
  if (!ownTries.has(id)) ownTries.set(id, ownTryDef(id, listed));
  return ownTries.get(id);
}

/** M113: the exercises written for a boat (an exercise with no `boat` is the Hanse 508's). */
export function exercisesForBoat(id: string): ExerciseDef[] {
  return EXERCISES.filter((exercise) => (exercise.boat ?? 'hanse508') === id);
}

/** M103: the exercise a Learn entry's "Feel it" plays: the first (of the boat in use) whose `feelIt` lists the id. */
export function feelItFor(entryId: string): ExerciseDef | undefined {
  return exercisesForBoat(boatId).find((exercise) => exercise.feelIt?.includes(entryId));
}

/**
 * M171: the exercise a part's card offers: the one whose `feelIt` lists the part, or the first one
 * done on a phone that works the part's control.
 */
export function exerciseWith(
  entryId: string,
  controlId: ControlId | null,
): ExerciseDef | undefined {
  const row = `control:${controlId}`;
  return (
    feelItFor(entryId) ??
    exercisesForBoat(boatId).find(
      ({ phone, steps }) => phone !== 'watch' && steps.some(({ bar }) => bar.includes(row)),
    )
  );
}

/** M172: the exercise at the top of the phone's list: the first one not done yet that is done there. */
export function nextOnPhone(
  done: Readonly<Record<string, unknown>>,
  boat: string,
): ExerciseDef | undefined {
  return exercisesForBoat(boat).find(({ id, phone }) => phone !== 'watch' && !(id in done));
}

/** Wind direction minus heading, (−180, 180]; + = wind from starboard (PHASE10_SPEC 3.1). */
export function twaSignedDeg(source: Pick<CheckSource, 'wind' | 'boat'>): number {
  return wrap180(source.wind.dirDeg - source.boat.headingDeg);
}

function inRange(value: number, range: Range): boolean {
  return value >= range[0] && value <= range[1];
}

/** A point of the boat on the map (PHASE10_SPEC 16.3): bow = the stem end, stern = the transom's middle, centre = the origin. */
export function boatPoint(
  boat: BoatState,
  point: BoatPoint,
  data: BoatData = hanse508,
): [number, number] {
  const x =
    point === 'centre'
      ? 0
      : point === 'stern'
        ? data.hull.transomX
        : data.hull.transomX + data.dimensions.loa;
  const h = (boat.headingDeg * Math.PI) / 180;
  return [boat.eastM + x * Math.sin(h), boat.northM + x * Math.cos(h)];
}

/** The kind of thing a damage report's obstacle is. */
export function obstacleKind(obstacleId: string): ObstacleKind {
  if (obstacleId.startsWith('yacht-')) return 'yacht';
  if (obstacleId === 'bottom' || obstacleId === 'land') return 'ground';
  if (obstacleId === 'propeller') return 'propeller';
  if (obstacleId === 'fender') return 'fender';
  if (obstacleId.startsWith('lazy-line')) return 'lazy-line';
  return 'harbour';
}

export type ResolvedTarget =
  | { shape: 'circle'; eastM: number; northM: number; radiusM: number; arrow?: boolean }
  | { shape: 'rect'; rect: Rect };

export function resolveTarget(
  target: ExerciseTarget,
  harbour: HarbourState,
  areaData: AreaData = area,
): ResolvedTarget {
  if (target.shape === 'circle') {
    const { eastM, northM, radiusM, arrow } = target;
    return { shape: 'circle', eastM, northM, radiusM, ...(arrow ? { arrow } : {}) };
  }
  const geometry = marinaGeometry(harbour.layout, harbour.traffic, areaData);
  if (target.shape === 'fairway') return { shape: 'rect', rect: geometry.fairway };
  const m = marinaOf(areaData);
  const c = geometry.ourBerth.centreEastM;
  const w = geometry.ourBerth.widthM;
  const f = m.quayFaceNorthM;
  return {
    shape: 'rect',
    rect: {
      west: c - w / 2,
      east: c + w / 2,
      south: f - m.sternGapM - m.berthZoneM,
      north: f - m.sternGapM,
    },
  };
}

export function insideTarget(target: ResolvedTarget, eastM: number, northM: number): boolean {
  if (target.shape === 'circle') {
    return Math.hypot(eastM - target.eastM, northM - target.northM) <= target.radiusM;
  }
  return insideRect(target.rect, eastM, northM);
}

function quayGap(source: CheckSource): number | null {
  const { harbour } = source;
  if (!harbour || harbour.place !== 'marina') return null;
  return marinaOf(area).quayFaceNorthM - boatPoint(source.boat, 'stern')[1];
}

function berthOffset(source: CheckSource): number | null {
  const { harbour } = source;
  if (!harbour || harbour.place !== 'marina') return null;
  const geometry = marinaGeometry(harbour.layout, harbour.traffic);
  return Math.abs(boatPoint(source.boat, 'stern')[0] - geometry.ourBerth.centreEastM);
}

/** M161: a circle target seen from the boat: degrees off the bow and metres away; null for another shape. */
export function circleFromBoat(
  target: ExerciseTarget | undefined,
  boat: Pick<BoatState, 'eastM' | 'northM' | 'headingDeg'>,
): { offBowDeg: number; starboardDeg: number; distanceM: number } | null {
  if (target?.shape !== 'circle') return null;
  const east = target.eastM - boat.eastM;
  const north = target.northM - boat.northM;
  const bearing = (Math.atan2(east, north) * 180) / Math.PI;
  const starboardDeg = wrap180(bearing - boat.headingDeg);
  return {
    offBowDeg: Math.abs(starboardDeg),
    /** The same with its side: positive to starboard, negative to port. */
    starboardDeg,
    distanceM: Math.hypot(east, north),
  };
}

function harbourFieldsPass(
  check: ExerciseCheck,
  source: CheckSource,
  context: CheckContext,
): boolean {
  const { harbour, lines, anchor } = source;
  if (check.target) {
    const entry = context.targets?.find((t) => t.id === check.target?.id);
    if (!entry || !harbour) return false;
    const [e, n] = boatPoint(source.boat, check.target.point);
    if (insideTarget(resolveTarget(entry, harbour), e, n) !== (check.target.inside ?? true)) {
      return false;
    }
  }
  for (const [want, key] of [
    [check.bowToDeg, 'offBowDeg'],
    [check.distanceM, 'distanceM'],
  ] as const) {
    if (!want) continue;
    const seen = circleFromBoat(
      context.targets?.find((t) => t.id === want.id),
      source.boat,
    );
    if (seen === null || !inRange(seen[key], want.range)) return false;
  }
  if (check.headingDeg) {
    if (Math.abs(wrap180(source.boat.headingDeg - check.headingDeg.to)) > check.headingDeg.within) {
      return false;
    }
  }
  if (check.quayGapM) {
    const gap = quayGap(source);
    if (gap === null || !inRange(gap, check.quayGapM)) return false;
  }
  if (check.berthOffsetM) {
    const off = berthOffset(source);
    if (off === null || !inRange(off, check.berthOffsetM)) return false;
  }
  if (check.linesOn) {
    if (!lines) return false;
    const have = lines.lines.map((l) => l.code);
    if (!check.linesOn.every((c) => have.includes(c))) return false;
  }
  if (check.linesOff) {
    if (!lines) return false;
    const have = lines.lines.map((l) => l.code);
    if (check.linesOff.some((c) => have.includes(c) || lines.crew?.code === c)) return false;
  }
  if (check.linesTight) {
    if (!lines || !harbour) return false;
    const have = lines.lines.map((l) => l.code);
    const inputs = {
      lines,
      boat: source.boat,
      harbour,
      geometry: marinaGeometry(harbour.layout, harbour.traffic),
      engine: source.engine,
      area,
    };
    if (!check.linesTight.every((c) => have.includes(c) && !canTighten(c, inputs))) return false;
  }
  if (check.fendersOut !== undefined) {
    if (!harbour || harbour.fendersOut !== check.fendersOut) return false;
  }
  if (check.anchor) {
    if (!anchor) return false;
    if (check.anchor.phase && !check.anchor.phase.includes(anchor.phase)) return false;
    if (check.anchor.chainOutM && !inRange(anchor.chainOutM, check.anchor.chainOutM)) return false;
    if (check.anchor.scopeOk !== undefined) {
      const held = anchor.phase === 'bottom' || anchor.phase === 'set';
      const ok =
        held &&
        anchor.chainOutM >= scopeNeededM(depthAt(anchor.eastM, anchor.northM), source.wind.twsKn);
      if (ok !== check.anchor.scopeOk) return false;
    }
  }
  return true;
}

/** M108: the gennaker's trim state in a source that has a gennaker. */
function gennakerTrimOf(setup: GennakerSetup, rig: RigState): GennakerTrimState {
  return gennakerTrimState(setup, rig.gennaker);
}

/** True when every field of the check holds (PHASE10_SPEC 4.4); false while there is no motion yet. */
export function checkPasses(
  check: ExerciseCheck,
  source: CheckSource,
  context: CheckContext,
): boolean {
  const { motion } = source;
  if (motion === null) return false;
  const twa = twaSignedDeg(source);
  if (check.twaDeg && !inRange(Math.abs(twa), check.twaDeg)) return false;
  if (check.tack === 'starboard' && !(twa > 0)) return false;
  if (check.tack === 'port' && !(twa < 0)) return false;
  if (
    check.mainTrim &&
    !check.mainTrim.includes(sailTrim('main', source.rig, motion.awaDeg).state)
  ) {
    return false;
  }
  if (check.jibTrim && !check.jibTrim.includes(sailTrim('jib', source.rig, motion.awaDeg).state)) {
    return false;
  }
  if (check.controls) {
    for (const [id, range] of Object.entries(check.controls) as [ControlId, Range][]) {
      if (!inRange(source.controls[id], range)) return false;
    }
  }
  if (check.speedKn && !inRange(mpsToKn(source.boat.speedMps), check.speedKn)) return false;
  if (check.heelDeg && !inRange(Math.abs(source.boat.heelDeg), check.heelDeg)) return false;
  if (check.boomDeg && !inRange(Math.abs(source.rig.solution.thetaDeg), check.boomDeg)) {
    return false;
  }
  if (check.event && !context.events.includes(check.event)) return false;
  if (check.gusts !== undefined && !(context.gusts >= check.gusts)) return false;
  if (check.mainOutPct && !inRange(source.rig.applied.mainFurl, check.mainOutPct)) return false;
  if (check.jibOutPct && !inRange(100 * source.rig.jibSolution.unfurled, check.jibOutPct)) {
    return false;
  }
  if (check.meanWindKn && !inRange(source.controls.ctl_wind_speed, check.meanWindKn)) return false;
  if (check.gennakerStage) {
    if (!source.gennaker || !inRange(source.gennaker.stage, check.gennakerStage)) return false;
  }
  if (check.gennakerTrim) {
    if (!source.gennaker) return false;
    if (!check.gennakerTrim.includes(gennakerTrimOf(source.gennaker, source.rig))) return false;
  }
  if (check.dinghy) {
    const d = source.dinghy;
    if (!d || !isDinghy()) return false;
    if (check.dinghy.sit && !check.dinghy.sit.includes(d.sit)) return false;
    if (check.dinghy.boardPct && !inRange(d.boardPct, check.dinghy.boardPct)) return false;
    if (check.dinghy.capsize && !check.dinghy.capsize.includes(d.capsize.phase)) return false;
  }
  if (check.localHour) {
    if (!source.clock || !inRange(localHourOf(source.clock.utcMs), check.localHour)) return false;
  }
  if (check.engine) {
    if (check.engine.running !== undefined && source.engine.running !== check.engine.running) {
      return false;
    }
    // An engine that is stopped drives nothing, so it counts as neutral (owner, PR 163).
    const gear = source.engine.running ? source.engine.gear : 'neutral';
    if (check.engine.gear !== undefined && gear !== check.engine.gear) return false;
  }
  return harbourFieldsPass(check, source, context);
}

/** One line of "what to reach" for a step (owner, PR 144), made from the step's check. */
export type TargetRow =
  | { kind: 'twa'; range: Range }
  | { kind: 'tack'; side: 'port' | 'starboard' }
  | { kind: 'trim'; sail: 'main' | 'jib'; states: readonly TrimState[] }
  | { kind: 'control'; id: ControlId; range: Range }
  | { kind: 'heading'; to: number; within: number }
  | { kind: 'speed'; range: Range }
  | { kind: 'bowTo'; target: ExerciseTarget | undefined; range: Range }
  | { kind: 'distance'; target: ExerciseTarget | undefined; range: Range }
  | { kind: 'quayGap'; range: Range }
  | { kind: 'meanWind'; range: Range }
  | { kind: 'localHour'; range: Range }
  | { kind: 'gennakerStage'; range: Range }
  | { kind: 'gennakerTrim'; states: readonly GennakerTrimState[] };

/** The rows of a check, in the order a learner reads them (the fields of M66). */
export function checkTargets(check: ExerciseCheck): TargetRow[] {
  const rows: TargetRow[] = [];
  if (check.twaDeg) rows.push({ kind: 'twa', range: check.twaDeg });
  if (check.tack) rows.push({ kind: 'tack', side: check.tack });
  if (check.mainTrim) rows.push({ kind: 'trim', sail: 'main', states: check.mainTrim });
  if (check.jibTrim) rows.push({ kind: 'trim', sail: 'jib', states: check.jibTrim });
  for (const [id, range] of Object.entries(check.controls ?? {}) as [ControlId, Range][]) {
    rows.push({ kind: 'control', id, range });
  }
  if (check.headingDeg) rows.push({ kind: 'heading', ...check.headingDeg });
  if (check.quayGapM) rows.push({ kind: 'quayGap', range: check.quayGapM });
  if (check.meanWindKn) rows.push({ kind: 'meanWind', range: check.meanWindKn });
  if (check.localHour) rows.push({ kind: 'localHour', range: check.localHour });
  if (check.gennakerStage) rows.push({ kind: 'gennakerStage', range: check.gennakerStage });
  if (check.gennakerTrim) rows.push({ kind: 'gennakerTrim', states: check.gennakerTrim });
  return rows;
}

/** M161: the rows of a step: its check's, then the buoy to steer at or stop beside, then the speed. */
export function stepTargets(def: ExerciseDef, step: ExerciseStep): TargetRow[] {
  const { check } = step;
  const rows = checkTargets(check);
  const targetOf = (id: string) => def.targets?.find((t) => t.id === id);
  if (check.bowToDeg) {
    rows.push({ kind: 'bowTo', target: targetOf(check.bowToDeg.id), range: check.bowToDeg.range });
  }
  if (check.distanceM) {
    const { id, range } = check.distanceM;
    rows.push({ kind: 'distance', target: targetOf(id), range });
  }
  if (step.showSpeed && check.speedKn) rows.push({ kind: 'speed', range: check.speedKn });
  return rows;
}

/** What a target row reads now: whether it holds, and the number or word to show beside it. */
export interface TargetReading {
  ok: boolean;
  /** The wind angle or control value, rounded; or the trim state or the tack side. */
  value: number | string;
}

export function targetReading(row: TargetRow, source: CheckSource): TargetReading | null {
  const { motion } = source;
  if (motion === null) return null;
  const twa = twaSignedDeg(source);
  switch (row.kind) {
    case 'twa':
      return { ok: inRange(Math.abs(twa), row.range), value: Math.round(Math.abs(twa)) };
    case 'tack': {
      const side = twa > 0 ? 'starboard' : 'port';
      return { ok: side === row.side, value: side };
    }
    case 'trim': {
      const state = sailTrim(row.sail, source.rig, motion.awaDeg).state;
      return { ok: row.states.includes(state), value: state };
    }
    case 'control': {
      const value = source.controls[row.id];
      return { ok: inRange(value, row.range), value: Math.round(value) };
    }
    case 'heading': {
      const heading = source.boat.headingDeg;
      return {
        ok: Math.abs(wrap180(heading - row.to)) <= row.within,
        value: Math.round(((heading % 360) + 360) % 360),
      };
    }
    case 'speed': {
      const kn = mpsToKn(source.boat.speedMps);
      return { ok: inRange(kn, row.range), value: Math.max(0, Math.round(kn * 10) / 10) };
    }
    case 'bowTo':
    case 'distance': {
      const seen = circleFromBoat(row.target, source.boat);
      if (seen === null) return null;
      const value = row.kind === 'bowTo' ? seen.offBowDeg : seen.distanceM;
      return { ok: inRange(value, row.range), value: Math.round(value) };
    }
    case 'quayGap': {
      const gap = quayGap(source);
      if (gap === null) return null;
      return { ok: inRange(gap, row.range), value: Math.round(gap * 10) / 10 };
    }
    case 'meanWind': {
      const kn = source.controls.ctl_wind_speed;
      return { ok: inRange(kn, row.range), value: Math.round(kn) };
    }
    case 'localHour': {
      if (!source.clock) return null;
      const hour = localHourOf(source.clock.utcMs);
      return { ok: inRange(hour, row.range), value: hourText(hour) };
    }
    case 'gennakerStage': {
      if (!source.gennaker) return null;
      const stage = source.gennaker.stage;
      return { ok: inRange(stage, row.range), value: stage };
    }
    case 'gennakerTrim': {
      if (!source.gennaker) return null;
      const state = gennakerTrimOf(source.gennaker, source.rig);
      return { ok: row.states.includes(state), value: state };
    }
  }
}

/** "13:30" for 13.5 (hours as local time; minutes rounded down so a range's edge reads as written). */
export function hourText(hours: number): string {
  const total = Math.floor(hours * 60 + 1e-6);
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

const textFiles = import.meta.glob<Record<string, unknown>>('../../content/lang/*/exercises.json', {
  eager: true,
  import: 'default',
});

/** Every content/lang/<code>/exercises.json, by code (the folder name). */
export const EXERCISE_TEXTS: Readonly<Record<string, Record<string, unknown>>> = Object.fromEntries(
  Object.entries(textFiles).flatMap(([path, file]) => {
    const code = /lang\/([^/]+)\/exercises\.json$/.exec(path)?.[1];
    return code ? [[code, file]] : [];
  }),
);

/**
 * The texts of one exercise in a language; English where the language has none. An own try (M163)
 * has its exercise's, without `how` and `fix`: they are the recipe, written for the first wind.
 */
export function exerciseText(id: string, language: string): ExerciseText {
  const base = baseIdOf(id);
  const text = (EXERCISE_TEXTS[language]?.[base] ?? EXERCISE_TEXTS['en']?.[base]) as ExerciseText;
  if (!isOwnTry(id) || text === undefined) return text;
  const each = <T>(all: Readonly<Record<string, T>>, change: (one: T) => T) =>
    Object.fromEntries(Object.entries(all).map(([key, one]) => [key, change(one)]));
  return {
    ...text,
    steps: each(text.steps, ({ goal, ownGoal }) => ({ goal: ownGoal ?? goal, how: '', watch: '' })),
    mistakes: each(text.mistakes, (mistake) => ({ ...mistake, fix: '' })),
  };
}

/**
 * The places a step text names that differ between the phone and the console (issue #314):
 * `{lines}`, `{steering}`, `{engine}`, `{sails}`, `{gennaker}` in `content/lang/<code>/exercises.json`.
 * The UI (`ui/exercisePlaces.ts`) gives their names, built from the titles the screen shows.
 */
export const PLACE_IDS = ['lines', 'steering', 'engine', 'sails', 'gennaker'] as const;
export type PlaceId = (typeof PLACE_IDS)[number];

const PLACE_PATTERN = new RegExp(`\\{(${PLACE_IDS.join('|')})\\}`, 'g');

/** One text with its `{place}` marks replaced; a mark at the start of a sentence gets a capital. */
export function fillPlaceText(text: string, names: Readonly<Record<PlaceId, string>>): string {
  return text.replace(PLACE_PATTERN, (_mark, id: PlaceId, offset: number) => {
    const name = names[id];
    const before = text.slice(0, offset).trimEnd();
    const starts = before === '' || /[.!?]$/.test(before);
    return starts ? name.charAt(0).toUpperCase() + name.slice(1) : name;
  });
}

/** An exercise's texts with every `{place}` mark replaced by the names of this screen. */
export function fillPlaces(
  text: ExerciseText,
  names: Readonly<Record<PlaceId, string>>,
): ExerciseText {
  const fill = (node: unknown): unknown =>
    typeof node === 'string'
      ? fillPlaceText(node, names)
      : node !== null && typeof node === 'object'
        ? Object.fromEntries(Object.entries(node).map(([key, child]) => [key, fill(child)]))
        : node;
  return fill(text) as ExerciseText;
}
