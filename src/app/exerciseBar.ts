import { isControlId } from '../model/controls';
import { exerciseDef, type ExerciseDef } from '../model/exercises';
import { isLineCode } from '../model/mooringLines';
import { stationWinch, tailSpec, type StationId } from '../model/realistic';
import type { RopesMode } from '../model/settings';
import type { RealisticAction } from '../model/realistic';
import type { Action, AppState } from './store';

/**
 * The step bar's rows (PHASE10_PHONE_SPEC 3.1, 3.2, 6.3): which controls a step shows over the 3D
 * view. Pure (no DOM): the DOM part is `src/ui/exerciseBar.ts`.
 *
 * A row id is one of `control:<ControlId>`, `autopilot:turn`, `autopilot:mode`, `autopilot:tack`,
 * `engine`, `thrusters`, `line:<LineCode>`, `fenders`, `windlass`, `gennaker:steps`, `gennaker:gybe`; the Training
 * dinghy's `dinghy:sit`, `dinghy:board` and `capsize:steps` (M118). M82 adds, for the rope stations of
 * Realistic ropes, `clutch:<StationId>:<clutch key>` and `winch:<StationId>:<winch id>:<rope key>`
 * (a step's `barRealistic` data). The placeholder `ropes` is made by `barRowsFor` for Realistic
 * ropes and never stored in the data; the station switch's `stations` only names a flash.
 */
export type BarRowId = string;

/** Engine lever step of the bar's Astern / Ahead buttons, % (the neutral band is ±10 %). */
export const BAR_LEVER_STEP_PCT = 5;
/** At most this many rows in one step. */
export const BAR_MAX_ROWS = 4;

const PLAIN_ROWS: readonly string[] = [
  'autopilot:turn',
  'autopilot:mode',
  'autopilot:tack',
  'engine',
  'thrusters',
  'fenders',
  'windlass',
  'gennaker:steps',
  'gennaker:gybe',
  'dinghy:sit',
  'dinghy:board',
  'capsize:steps',
];

/** M82: the two stations that have clutches and a winch. */
const ROPE_STATIONS: readonly string[] = ['port', 'starboard'];
/** M82: how many turns on the drum before the bar offers the self-tailer (PHASE1_SPEC 7.2.2). */
export const BAR_TURNS_BEFORE_TAILER = 3;

export type RealisticRow =
  | { kind: 'clutch'; station: StationId; key: string }
  | { kind: 'winch'; station: StationId; winch: string; key: string };

/**
 * M82: `clutch:<station>:<key>` and `winch:<station>:<winch>:<key>` read apart, or null when the
 * station, the clutch key or the winch does not exist in the boat data (a clutch must be at that
 * station; the winch must be that station's and must be able to take that rope).
 */
export function parseRealisticRow(id: string): RealisticRow | null {
  const parts = id.split(':');
  const [kind, station] = parts;
  if (!station || !ROPE_STATIONS.includes(station)) return null;
  if (kind === 'clutch' && parts.length === 3) {
    const spec = tailSpec(parts[2] ?? '');
    return spec && spec.station === station
      ? { kind, station: station as StationId, key: spec.key }
      : null;
  }
  if (kind === 'winch' && parts.length === 4) {
    const spec = tailSpec(parts[3] ?? '');
    const winch = parts[2] ?? '';
    if (!spec || stationWinch(station as StationId) !== winch || spec.winchId !== winch)
      return null;
    return { kind, station: station as StationId, winch, key: spec.key };
  }
  return null;
}

/** M82: the rows the helm works (in the Realistic bar's stations they stand under Helm). */
const HELM_ROWS: readonly string[] = [
  'autopilot:turn',
  'autopilot:mode',
  'autopilot:tack',
  'engine',
];

/**
 * M82: the station a row of a stations step belongs to: a clutch or winch row's own station, the
 * autopilot and engine rows' `helm`; null for any other row (always shown).
 */
export function barRowStation(id: BarRowId): StationId | null {
  const parsed = parseRealisticRow(id);
  if (parsed) return parsed.station;
  return HELM_ROWS.includes(id) ? 'helm' : null;
}

/**
 * M82: the stations that have a row in this step, in the order of the rows; empty unless the step
 * has a `barRealistic` list in Realistic ropes (the other steps have no station switch).
 */
export function barStationsFor(def: ExerciseDef, step: number, ropes: RopesMode): StationId[] {
  const rows = ropes === 'realistic' ? def.steps[step]?.barRealistic : undefined;
  const out: StationId[] = [];
  for (const row of rows ?? []) {
    const station = barRowStation(row);
    if (station !== null && !out.includes(station)) out.push(station);
  }
  return out;
}

/**
 * M82: the rows the learner sees at `here`. A step with stations shows the rows of that station
 * (and the rows without one); any other step shows all its rows.
 */
export function barRowsAt(
  def: ExerciseDef,
  step: number,
  ropes: RopesMode,
  here: StationId,
): BarRowId[] {
  const rows = barRowsFor(def, step, ropes);
  if (barStationsFor(def, step, ropes).length === 0) return rows;
  return rows.filter((id) => {
    const station = barRowStation(id);
    return station === null || station === here;
  });
}

/**
 * True for every row form of the data with a known control id, line code, station, clutch key and
 * winch id.
 */
export function isBarRowId(id: string): boolean {
  if (PLAIN_ROWS.includes(id)) return true;
  if (id.startsWith('clutch:') || id.startsWith('winch:')) return parseRealisticRow(id) !== null;
  if (id.startsWith('control:')) return isControlId(id.slice('control:'.length));
  if (id.startsWith('line:')) return isLineCode(id.slice('line:'.length));
  return false;
}

/**
 * The rows of a step. Realistic ropes: the rope controls (every control but the wheel) are
 * replaced by one `ropes` row, placed where the first of them was (the rope stations are not in
 * the bar, 6.5). Harbour bars hold no rope rows, so nothing changes there.
 * M82: a step with a `barRealistic` list (an empty one included) shows that list as it is.
 */
export function barRowsFor(def: ExerciseDef, step: number, ropes: RopesMode): BarRowId[] {
  const stepDef = def.steps[step];
  if (ropes === 'realistic' && stepDef?.barRealistic) return [...stepDef.barRealistic];
  const rows = [...(stepDef?.bar ?? [])];
  if (ropes !== 'realistic') return rows;
  const out: BarRowId[] = [];
  let placed = false;
  for (const row of rows) {
    if (row.startsWith('control:') && row !== 'control:ctl_rudder') {
      if (!placed) out.push('ropes');
      placed = true;
    } else out.push(row);
  }
  return out;
}

/** The rows an action works (the bar lights them up and keeps its own state in step). */
export function barRowOf(action: Action): BarRowId[] {
  switch (action.type) {
    case 'setControls':
      return Object.keys(action.values).map((id) => `control:${id}`);
    case 'autopilot': {
      const c = action.command;
      if (c === 'tack') return ['autopilot:tack'];
      if (typeof c === 'object') return ['autopilot:turn'];
      return ['autopilot:mode'];
    }
    case 'engine':
      return ['engine'];
    case 'thruster':
      return ['thrusters'];
    case 'line':
      return [`line:${action.code}`];
    case 'setFenders':
      return ['fenders'];
    case 'windlass':
      return ['windlass'];
    case 'gennaker':
      return [action.command === 'gybe' ? 'gennaker:gybe' : 'gennaker:steps'];
    case 'dinghy': {
      const c = action.command;
      if (c.kind === 'sit') return ['dinghy:sit'];
      if (c.kind === 'board') return ['dinghy:board'];
      return c.kind === 'capsize' ? ['capsize:steps'] : [];
    }
    case 'realistic':
      return realisticRowOf(action.action);
    default:
      return [];
  }
}

/** M82: the row a Realistic gesture works; a winch gesture names the winch, any rope (`:*`). */
function realisticRowOf(gesture: RealisticAction): BarRowId[] {
  switch (gesture.type) {
    case 'station':
      return ['stations'];
    case 'clutch': {
      const spec = tailSpec(gesture.key);
      return spec ? [`clutch:${spec.station}:${spec.key}`] : [];
    }
    case 'onWinch': {
      const spec = tailSpec(gesture.key);
      return spec ? [`winch:${spec.station}:${spec.winchId}:${spec.key}`] : [];
    }
    case 'turn':
    case 'selfTailer':
    case 'button':
    case 'offWinch': {
      const station = ROPE_STATIONS.find((s) => stationWinch(s as StationId) === gesture.winch);
      return station ? [`winch:${station}:${gesture.winch}:*`] : [];
    }
    default:
      return [];
  }
}

/** M82: a row id (from `barRowOf`, which may end in `:*` for any rope) names this shown row. */
export function rowMatches(shownRow: BarRowId, workedRow: BarRowId): boolean {
  if (shownRow === workedRow) return true;
  return workedRow.endsWith(':*') && shownRow.startsWith(workedRow.slice(0, -1));
}

/** A run is active: it is running or waiting on a mistake (3.1). */
/**
 * M81: which demo card the stack shows, from the state alone. 'stepDone': Watch has finished a step
 * and time stands still. 'nowYou': Show me has played its step (or the last one, status done).
 */
export function demoCardKind(state: AppState): 'stepDone' | 'nowYou' | null {
  const run = state.exercise;
  if (run === null) return null;
  if (run.demo === 'watch' && run.status === 'running' && run.stepPause) return 'stepDone';
  if (run.demo === 'showMe' && (run.step > run.demoStep || run.status === 'done')) return 'nowYou';
  return null;
}

export function barShown(state: AppState): boolean {
  const run = state.exercise;
  return run !== null && (run.status === 'running' || run.status === 'mistake');
}

/**
 * M169: the controls of a step as the phone's bar offers them, one at a time (PHASE_PHONE_SPEC 5.1).
 * The rows of the autopilot are one control: they stand together.
 */
export function barGroups(rows: readonly BarRowId[]): BarRowId[][] {
  const groups: BarRowId[][] = [];
  for (const row of rows) {
    const mates = row.startsWith('autopilot:')
      ? groups.find((group) => group[0]?.startsWith('autopilot:'))
      : undefined;
    if (mates) mates.push(row);
    else groups.push([row]);
  }
  return groups;
}

/**
 * M169: the learner is in the middle of an exercise that an upright phone only shows (the window was
 * made narrow, a foldable was folded, or watching was stopped).
 */
export function needsMoreRoom(state: AppState, onPhone: boolean): boolean {
  const run = state.exercise;
  if (!onPhone || run === null || run.demo !== null) return false;
  // M174: Realistic lines are worked on the larger screens (a phone folded in the middle of a run).
  const watched = exerciseDef(run.id)?.phone === 'watch';
  return barShown(state) && (watched || state.settings.ropesMode === 'realistic');
}
