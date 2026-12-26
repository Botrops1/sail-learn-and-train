/**
 * The close-up window (PHASE_PRACTISE_SPEC 6), pure: what its picture shows now, and the line under
 * it. The picture is drawn by `render3d/closeUp.ts`, the window by `ui/closeUpWindow.ts`.
 */
import { chainLifted, type SeabedEnv } from '../model/anchor';
import { area, type AreaData } from '../model/area';
import { boat, hasFeature } from '../model/boat';
import { DEG, wrap180 } from '../model/angles';
import { SEABED_ENV } from '../model/harbourForces';
import { pointToMap } from '../model/lowSpeed';
import { marinaGeometry } from '../model/marina';
import type { BoatState } from '../model/motion';
import { placeKind } from '../model/places';
import { pointOfSail } from '../model/pointsOfSail';
import { realHarbour } from '../model/realHarbour';
import { stationWinch } from '../model/realistic';
import { isTorn, sailTrim, type SailName } from '../model/trim';
import type { SheetNow } from '../ui/trimAdvice';
import type { AppState } from './store';
import { teachingChoice } from './teaching';

/** Our berth on the map: the middle of the quay's edge there and the way out of it. */
export interface BerthFrame {
  eastM: number;
  northM: number;
  /** Where the bow of a boat lying in it points, compass degrees. */
  headingDeg: number;
  widthM: number;
}

/** What the window can show; each has a tab where there is more than one. */
export const CLOSE_UP_TOPICS = ['berth', 'anchor', 'winch', 'jib', 'main'] as const;
export type CloseUpTopic = (typeof CLOSE_UP_TOPICS)[number];

export type CloseUpSubject =
  | { kind: 'telltales'; sail: SailName }
  | { kind: 'berth'; berth: BerthFrame }
  | { kind: 'anchor' }
  | { kind: 'winch'; side: WinchSide; winchId: string; tail: string };

type WinchSide = 'port' | 'starboard';

/** The berth is watched from this many boat lengths off. */
const BERTH_NEAR_LENGTHS = 4;
/** The winch stays in the picture this long after the last work at it, milliseconds. */
const WINCH_STAYS_MS = 6000;
/** Which of the three heights the picture shows: the middle one. */
export const TELLTALE_ROW = 1;

/** Our berth in the marina she is in, or null elsewhere. */
export function berthFrame(state: AppState, areaData: AreaData = area): BerthFrame | null {
  const { harbour } = state;
  if (placeKind(harbour.place, areaData) !== 'marina') return null;
  const real = realHarbour(harbour.traffic, areaData);
  if (real) return real.ourBerth;
  const { ourBerth, ourRings } = marinaGeometry(harbour.layout, harbour.traffic, areaData);
  const { west, east } = ourRings;
  return {
    eastM: (west[0] + east[0]) / 2,
    northM: (west[1] + east[1]) / 2,
    headingDeg: ourBerth.headingDeg,
    widthM: ourBerth.widthM,
  };
}

/** A point of the boat (x forward, z starboard) in the berth's directions, metres. */
export function pointInBerth(
  state: BoatState,
  berth: BerthFrame,
  xM: number,
  zM: number,
): { outM: number; acrossM: number } {
  const [east, north] = pointToMap(state, xM, zM);
  const [e, n] = [east - berth.eastM, north - berth.northM];
  const h = berth.headingDeg * DEG;
  return {
    outM: e * Math.sin(h) + n * Math.cos(h),
    acrossM: e * Math.cos(h) - n * Math.sin(h),
  };
}

/** Where her stern is: out from the quay's edge, and across from the berth's middle. */
export function sternInBerth(
  state: AppState,
  berth: BerthFrame,
): { outM: number; acrossM: number } {
  return pointInBerth(state.boat, berth, boat.hull.transomX, 0);
}

const furled = (state: AppState, sail: SailName): boolean =>
  (sail === 'main' ? state.rig.solution : state.rig.jibSolution).furled;

/** The sails that are set, the jib first. */
export function sailsSet(state: AppState): SailName[] {
  const sails: SailName[] = hasFeature('jib') ? ['jib', 'main'] : ['main'];
  return sails.filter((sail) => !furled(state, sail));
}

/** She is handled as a boat in harbour near her berth: under engine, or with no sail set. */
function berthWatched(state: AppState): BerthFrame | null {
  const berth = berthFrame(state);
  if (!berth) return null;
  if (sailsSet(state).length > 0 && !state.engine.running) return null;
  const { outM, acrossM } = sternInBerth(state, berth);
  const nearM = BERTH_NEAR_LENGTHS * (boat.hull.stemX - boat.hull.transomX);
  return Math.hypot(outM, acrossM) <= nearM ? berth : null;
}

export type TelltaleLine =
  | 'good'
  | 'edge'
  | 'hangs'
  | 'lifting'
  | 'loose'
  | 'stalled'
  | 'tight'
  | 'heels'
  | 'noGo'
  | 'flutters'
  | 'drops'
  | 'partly'
  | 'pushed'
  | 'blanketed'
  | 'torn';

/**
 * What the telltales of a sail show at the height of the picture, and what to do about it. What to
 * do is `advice`, the sails strip's own word about the sheet (`sheetNow`), so the two never differ:
 * far off the wind the ribbon behind the sail hangs at the best setting too. Without it (in an
 * exercise, whose step says what to do) the line only says what the ribbons show.
 */
export function telltaleLine(
  state: AppState,
  sail: SailName,
  advice: SheetNow | null,
): TelltaleLine {
  if (isTorn(state.sailDamage, sail)) return 'torn';
  const { state: trim, telltales } = sailTrim(sail, state.rig, state.rig.wind.awaDeg);
  const shown = telltales[TELLTALE_ROW];
  if (!shown) return trim === 'blanketed' ? 'blanketed' : 'pushed';
  const lifts = shown.windward === 'lifting';
  const hangs = shown.leeward === 'stalled';
  switch (advice) {
    case 'noGo':
    case 'heels':
      return advice;
    case 'good':
      return lifts ? 'edge' : hangs ? 'hangs' : 'good';
    case 'flaps':
    case 'loose':
      return lifts ? 'lifting' : 'loose';
    case 'tight':
      return hangs ? 'stalled' : 'tight';
    case null:
  }
  if (trim === 'luffing') {
    const twaDeg = wrap180(state.wind.dirDeg - state.boat.headingDeg);
    return pointOfSail(twaDeg).id === 'no_go' ? 'noGo' : 'flutters';
  }
  if (trim === 'stalled') return hangs ? 'drops' : 'partly';
  return lifts ? 'edge' : 'good';
}

/** A sail that plainly is not well trimmed: it flaps, is stalled or torn. */
function badlyTrimmed(state: AppState, sail: SailName): boolean {
  const { state: trim } = sailTrim(sail, state.rig, state.rig.wind.awaDeg);
  return trim === 'luffing' || trim === 'stalled' || isTorn(state.sailDamage, sail);
}

/** The winch at the captain's station with a rope on it (Realistic ropes), or null. */
function winchAtHand(state: AppState): (CloseUpSubject & { kind: 'winch' }) | null {
  const { station, walk, winches } = state.realistic;
  if (state.settings.ropesMode !== 'realistic' || walk !== null) return null;
  if (station !== 'port' && station !== 'starboard') return null;
  const winchId = stationWinch(station);
  const tail = winchId === null ? null : (winches[winchId]?.tail ?? null);
  if (winchId === null || tail === null) return null;
  return { kind: 'winch', side: station, winchId, tail };
}

/** That winch is being worked, or its rope moves by itself. */
function winchBusy(state: AppState, { winchId, tail }: { winchId: string; tail: string }): boolean {
  const { winches, handleReport, ease, reports } = state.realistic;
  const report = reports[tail];
  return (
    winches[winchId]?.button === true ||
    handleReport?.at === 'winch' ||
    (ease[tail] ?? 0) > 0 ||
    report?.motion === 'running' ||
    report?.motion === 'easing' ||
    report?.motion === 'hauling'
  );
}

/** The rope, its turns and the self-tailer of the winch at hand, or null away from a winch. */
function winchHolds(state: AppState): { winchId: string; what: string } | null {
  const { station, walk, winches } = state.realistic;
  if (state.settings.ropesMode !== 'realistic' || walk !== null) return null;
  const winchId = stationWinch(station);
  const winch = winchId === null ? undefined : winches[winchId];
  if (winchId === null || !winch) return null;
  return { winchId, what: `${winch.tail} ${winch.turns} ${winch.selfTailer}` };
}

export type AnchorLine = 'hanging' | 'rock' | 'lies' | 'digging' | 'drags' | 'lifts' | 'holds';

/** What the picture of the anchor shows, in one word. What to do about it stays with the harbour card. */
export function anchorLine(state: AppState, env: SeabedEnv = SEABED_ENV): AnchorLine {
  const { anchor } = state;
  if (anchor.phase === 'stowed' || anchor.phase === 'hanging') return 'hanging';
  // It counts as set once it has slid a metre, and may slide a little on before it stops.
  const digsM = 2 * boat.physics.anchor.setDistanceM;
  if (anchor.dragging && (anchor.alarm || (anchor.phase === 'set' && anchor.draggedM > digsM)))
    return 'drags';
  if (anchor.dragging && anchor.phase === 'set') return 'digging';
  if (anchor.phase === 'bottom') {
    if (env.seabedAt(anchor.eastM, anchor.northM) === 'rock') return 'rock';
    return anchor.dragging ? 'digging' : 'lies';
  }
  return chainLifted(anchor, state.boat, env) ? 'lifts' : 'holds';
}

export interface CloseUpChooser {
  /** What to show now, or null when nothing near her is worth a closer look; `nowMs` real time. */
  now(state: AppState, nowMs: number): CloseUpSubject | null;
  /** What could be shown now, for the tabs. */
  topics(): readonly CloseUpTopic[];
  /** The learner asks for another picture; it stays until something new happens. */
  pick(topic: CloseUpTopic): void;
}

/**
 * Chooses the picture: her berth while she is handled near it, else the anchor while it is out,
 * else the winch while it is worked (Realistic), otherwise the telltales of the sail whose sheet
 * moved last. It starts with a sail that is not well trimmed, the jib before the main.
 */
export function createCloseUpChooser(): CloseUpChooser {
  let sail: SailName | null = null;
  let sheets: { main: number; jib: number } | null = null;
  let picked: CloseUpTopic | null = null;
  let auto: CloseUpTopic | null = null;
  let workedAt = -Infinity;
  let held: ReturnType<typeof winchHolds> = null;
  let topics: CloseUpTopic[] = [];
  return {
    now(state, nowMs) {
      const { ctl_mainsheet: main, ctl_jib_sheet: jib } = state.controls;
      let moved = false;
      if (sheets && (main !== sheets.main || jib !== sheets.jib)) {
        sail = main !== sheets.main ? 'main' : 'jib';
        moved = true;
      }
      sheets = { main, jib };
      const berth = berthWatched(state);
      const anchor = state.anchor.phase !== 'stowed';
      const winch = winchAtHand(state);
      const holds = winchHolds(state);
      const changed = held?.winchId === holds?.winchId && held?.what !== holds?.what;
      held = holds;
      if (winch && (changed || winchBusy(state, winch))) workedAt = nowMs;
      const set = berth || anchor ? [] : sailsSet(state);
      topics = [
        ...(berth ? (['berth'] as const) : []),
        ...(anchor ? (['anchor'] as const) : []),
        ...(winch ? (['winch'] as const) : []),
        ...set,
      ];
      if (sail === null || !set.includes(sail)) {
        sail = set.find((one) => badlyTrimmed(state, one)) ?? set[0] ?? null;
      }
      const worked = winch !== null && nowMs - workedAt < WINCH_STAYS_MS;
      const next: CloseUpTopic | null =
        berth || anchor ? (topics[0] ?? null) : worked ? 'winch' : (sail ?? topics[0] ?? null);
      if (next !== auto || (moved && (next === 'jib' || next === 'main'))) picked = null;
      auto = next;
      const topic = picked !== null && topics.includes(picked) ? picked : auto;
      if (topic === null) return null;
      if (topic === 'berth') return berth ? { kind: 'berth', berth } : null;
      if (topic === 'anchor') return { kind: 'anchor' };
      if (topic === 'winch') return winch;
      return { kind: 'telltales', sail: topic };
    },
    topics: () => topics,
    pick(topic) {
      picked = topic;
    },
  };
}

/**
 * Whether the window is open: what the learner chose for these ropes; before any choice it is open
 * in Easy and in every exercise.
 */
export function closeUpWanted(state: AppState): boolean {
  const { ropesMode } = state.settings;
  return teachingChoice('closeUp', ropesMode) ?? (ropesMode === 'easy' || state.exercise !== null);
}
