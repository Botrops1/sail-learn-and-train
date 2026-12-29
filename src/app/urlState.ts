import { slowed, tripFor } from './trip';
import { tripPart, type TripDef, type TripPart } from '../model/trips';
import { keepsRopesMode, type AppMode } from './appMode';
import { exerciseDef, type ExerciseDef } from '../model/exercises';
import {
  DEFAULT_OPTIONS,
  newRun,
  type ExerciseOptions,
  type ExerciseWaypoint,
} from './exerciseRun';
import { isPictureId, type PictureId } from '../model/pictures';
import { leewardSide, STOWED, type GennakerSetup, type GennakerStage } from '../model/gennaker';
import { compassDeg, knToMps, mpsToKn, wrap180, wrap360 } from '../model/angles';
import type { AutopilotState } from '../model/autopilot';
import { controlSpec, normalizeWindFrom, type ControlId, type Controls } from '../model/controls';
import { clockParam, defaultClockUtcMs, parseClockParam } from '../model/clock';
import {
  HANSE_508,
  boat as boatInUse,
  boatHasControl,
  boatId,
  hasFeature,
  isDinghy,
} from '../model/boat';
import { modesForBoat } from './appMode';
import { isLanguage } from '../model/languages';
import { isRegisteredPartId } from '../model/registry';
import {
  DEFAULT_SETTINGS,
  isCameraPreset,
  isDetail,
  isRopesMode,
  isStepSize,
  type CameraPreset,
  type Detail,
  type HelmView,
  type RopesMode,
  type StepSize,
} from '../model/settings';
import {
  initialGearbox,
  initialHandle,
  initialRealistic,
  isStationId,
  socketAt,
  stationWinch,
  tailSpec,
  type HandleState,
  type RealisticState,
  type StationId,
} from '../model/realistic';
import type { RigHistory } from '../model/sim';
import { ANCHOR_STOWED, rollerPoint, type AnchorState } from '../model/anchor';
import { boat } from '../model/boat';
import { DEFAULT_HARBOUR, type HarbourState } from '../model/harbour';
import { isMarinaLayout, isTraffic } from '../model/marina';
import {
  isLineCode,
  linesFromLink,
  NO_LINES,
  type LineCode,
  type MooringLine,
} from '../model/mooringLines';
import { initialDinghy, UPRIGHT, type DinghyState } from '../model/dinghy';
import { pointToMap } from '../model/lowSpeed';
import type { BoatState } from '../model/motion';
import { defaultPlace, isPlace, placeKind, placeStart, type PlaceStart } from '../model/places';
import { area, DEFAULT_AREA_ID, isRealArea } from '../model/area';
import { depthAt } from '../model/seabed';
import { areaGoals, waterOk } from '../model/route';
import { isTimeLapseScale, isTimeScale, timeLapseAvailable } from '../model/timeScale';
import { defaultSeaSetting, isSeaSetting } from '../model/waves';
import { isSkySetting } from '../model/weather';
import {
  initialWindMode,
  isSeed,
  SEED_MAX,
  SEED_MIN,
  isClockWind,
  sizeRange,
  type WindModeId,
  type WindModeState,
} from '../model/windModes';
import { tiedGoal, type GoalState, type GoalTarget } from './goal';
import { initialState, refreshWind, tiedUp, type AppState } from './store';

const withTiedGoal = (s: AppState): AppState => ({ ...s, goal: tiedGoal(s) });

/** URL schema version (PHASE1_SPEC 9.2). Bump when a parameter changes meaning. */
export const URL_STATE_VERSION = 1;

/**
 * Every control in the URL, with its short name (PHASE1_SPEC 9.2, WORKFLOW 5). M2 added the
 * boom and wind controls, M3 the jib (`js`, `jf`), M4a the wheel (`rd`).
 */
export const URL_CONTROLS: readonly (readonly [string, ControlId])[] = [
  ['ms', 'ctl_mainsheet'],
  ['js', 'ctl_jib_sheet'],
  ['vg', 'ctl_vang'],
  ['tl', 'ctl_topping_lift'],
  ['mf', 'ctl_main_furl'],
  ['jf', 'ctl_jib_furl'],
  ['gs', 'ctl_gennaker_sheet'],
  ['gu', 'ctl_gennaker_sock'],
  ['rd', 'ctl_rudder'],
  ['wd', 'ctl_wind_dir'],
  ['ws', 'ctl_wind_speed'],
];

/**
 * M113 (PHASE_DINGHY_SPEC 7.4): link keys for things the Training dinghy does not have: the
 * autopilot, engine, place and harbour, lines, anchor, Realistic mode, gennaker and pictures,
 * and the Helm view. A dinghy link ignores them and never writes them.
 */
const DINGHY_IGNORED_KEYS: readonly string[] = [
  'ap',
  'apt',
  'eng',
  'lv',
  'pl',
  'ml',
  'tr',
  'fd',
  'ba',
  'pe',
  'pn',
  'ln',
  'an',
  'ax',
  'as',
  'st',
  'co',
  'wp',
  'wsb',
  'hd',
  'gb',
  'gn',
  'gx',
  'pic',
  'tv',
  'hw',
  'hl',
  'jr',
  'go',
  'day',
  'wy',
  'ca',
];

/**
 * A link's keys as the boat in use reads them: on the dinghy the keys above and the controls it
 * does not show are removed, a mode the boat does not offer (Realistic) is dropped so
 * the link opens in Easy (`cam=helm` is the Sailor view, M115). The Hanse's keys pass unchanged.
 */
function paramsForBoat(source: URLSearchParams): URLSearchParams {
  const real = isRealArea();
  if (!isDinghy() && !real) return source;
  const params = new URLSearchParams(source);
  if (isDinghy()) {
    for (const key of DINGHY_IGNORED_KEYS) params.delete(key);
    for (const [key, id] of URL_CONTROLS) if (!boatHasControl(id)) params.delete(key);
  }
  const modes = modesForBoat(boatInUse, boatId);
  const m = params.get('m');
  if (m !== null && !(modes as readonly string[]).includes(m)) params.delete('m');
  const mode = params.get('mode');
  if (mode !== null && !(modes as readonly string[]).includes(mode)) params.delete('mode');
  // The real area offers no exercises (PHASE_REAL_AREA_SPEC 6.3): an exercise link opens as a plain link.
  if (real) params.delete('ex');
  return params;
}

const INTEGER = /^-?\d+$/;
/** A decimal such as `0.25` (the time scale `tx`). */
const DECIMAL = /^\d+(\.\d+)?$/;

/**
 * Reads the app state from a query string such as `?ms=35&wd=60&cam=top&step=1&debug=1`.
 * Unknown or out-of-range values fall back to the defaults silently (PHASE1_SPEC 9.2).
 * Control values are whole numbers. `cam=free` opens the default view: the position of a
 * hand-moved camera is not stored. `detail=high|low` (M3b); without it, `fallbackDetail` (the
 * app passes the default for the screen size: low on phones).
 */
export function parseUrlState(
  search: string,
  fallbackDetail: Detail = DEFAULT_SETTINGS.detail,
): AppState {
  const params = paramsForBoat(new URLSearchParams(search));

  // An exercise link (M66): the exercise's own start, plus the viewer's keys. An exercise written
  // for another boat opens without it (M113).
  const exerciseId = params.get('ex');
  const found = exerciseId === null ? undefined : exerciseDef(exerciseId);
  const exercise = found && (found.boat ?? HANSE_508.meta.id) === boatId ? found : undefined;
  if (exercise) return parseExercise(params, exercise, fallbackDetail);
  // A day out (M149): the part's own start where the link says nothing of where she is.
  const day = tripPart(params.get('day'));
  if (day) return parseTrip(params, day.trip, day.part, fallbackDetail);

  const controls: Partial<Controls> = {};
  for (const [key, id] of URL_CONTROLS) {
    const raw = params.get(key);
    if (raw === null || !INTEGER.test(raw)) continue;
    const value = Number(raw);
    const spec = controlSpec(id);
    if (value < spec.min || value > spec.max) continue;
    controls[id] = id === 'ctl_wind_dir' ? normalizeWindFrom(value) : value;
  }

  // A link with `pl=` opens in that place's ready state for every key it does not give (M42).
  const harbour = parseHarbour(params);
  // Every place has a start; an open-water place has no ready state (PHASE_REAL_AREA_SPEC 4.2).
  const placed = placeStart(harbour);
  const start = placeKind(harbour.place) === 'open' ? null : placed;
  if (start) {
    controls.ctl_main_furl ??= 0;
    controls.ctl_jib_furl ??= 0;
    controls.ctl_jib_sheet ??= 100;
  }

  let preset: CameraPreset | undefined;
  const cam = params.get('cam');
  if (cam !== null && isCameraPreset(cam)) preset = cam;
  // M64: the Helm camera's wheel and direction are read whatever `cam` is; unknown values give the defaults.
  const hw = params.get('hw');
  const hl = params.get('hl');
  const helm: HelmView = {
    wheel: hw === 's' ? 'starboard' : 'port',
    look: hl === 'p' ? 'panel' : hl === 'r' ? 'ropes' : 'ahead',
  };

  let selection: string | null = null;
  const sel = params.get('sel');
  if (sel !== null && isRegisteredPartId(sel)) selection = sel;
  let learn: string | null = null;
  const learnParam = params.get('learn');
  if (learnParam !== null && isRegisteredPartId(learnParam)) learn = learnParam;

  let stepSize: StepSize | undefined;
  const step = params.get('step');
  if (step !== null && /^\d+$/.test(step)) {
    const value = Number(step);
    if (isStepSize(value)) stepSize = value;
  }

  const detailParam = params.get('detail');
  const detail = detailParam !== null && isDetail(detailParam) ? detailParam : fallbackDetail;

  let debug: boolean | undefined;
  const debugParam = params.get('debug');
  if (debugParam === '1') debug = true;
  else if (debugParam === '0') debug = false;

  const langParam = params.get('lang');
  const language = langParam !== null && isLanguage(langParam) ? langParam : undefined;

  // `lg` (the rope colour legend, until M38) is read by nobody now: an old link opens the same picture.

  let labels: boolean | undefined;
  const labelsParam = params.get('lb');
  if (labelsParam === '1') labels = true;
  else if (labelsParam === '0') labels = false;

  // `mm=0` hides the mini-map; `mm=1` is the default and is accepted.
  let miniMap: boolean | undefined;
  const miniMapParam = params.get('mm');
  if (miniMapParam === '1') miniMap = true;
  else if (miniMapParam === '0') miniMap = false;

  // `sky=clear|cloudy|rain`; without it the sky follows the wind.
  const skyParam = params.get('sky');
  const sky = skyParam !== null && isSkySetting(skyParam) ? skyParam : undefined;

  let ropesMode: RopesMode | undefined;
  const mode = params.get('mode');
  if (mode !== null && isRopesMode(mode)) ropesMode = mode;
  // An old Harbour-mode link (`m=harbour`, M41; gone in M124) reads as no `m`: the mode follows
  // `mode=` (PHASE_CONSOLE_SPEC 12.4). It still drops a `learn=` key, as it did. Learn mode:
  // `m=learn`, or an old link with an open entry (Phase 4 opened the Learn tab).
  const harbourMode = params.get('m') === 'harbour';
  if (harbourMode) learn = null;
  // Exercises mode (`m=exercise`, M66) opens the list; it drops `learn=` too.
  const exerciseMode = params.get('m') === 'exercise';
  if (exerciseMode) learn = null;
  const appMode: AppMode | undefined = exerciseMode
    ? 'exercise'
    : params.get('m') === 'learn' || learn !== null
      ? 'learn'
      : undefined;

  // `wy=0|1` (M130): the dotted way off or on in the link's ropes mode.
  const wy = params.get('wy');
  const showWay =
    wy === '0' || wy === '1'
      ? { ...DEFAULT_SETTINGS.showWay, [ropesMode ?? DEFAULT_SETTINGS.ropesMode]: wy === '1' }
      : undefined;
  // `ca=0` (M131): the captain's advice is off.
  const captain = params.get('ca') === '0' ? false : undefined;
  const goal = parseGoal(params);

  const realistic = parseRealistic(params);
  const windMode = parseWindMode(params);
  const txParam = params.get('tx');
  const timeScale = txParam !== null && DECIMAL.test(txParam) ? Number(txParam) : undefined;
  // `tb=0`: the time bar's speed part is off (then the time scale is 1: initialState).
  const timeBar = params.get('tb') === '0' ? false : undefined;
  // `clock=0`: the clock chip is hidden.
  const clockShown = params.get('clock') === '0' ? false : undefined;
  const { boat: boatState, autopilot } = parseBoat(params, controls.ctl_wind_dir ?? 60, start);
  if (start) Object.assign(boatState, parsePosition(params, start));
  else Object.assign(boatState, { eastM: placed.eastM, northM: placed.northM });

  // `jr`: how far the jib is out when that is less than the controls alone give (the sheet was
  // hauled against a jib furled with the sheet released). Never less than "Jib out" asked for.
  const history: RigHistory = {};
  const jr = params.get('jr');
  if (jr !== null && /^\d+$/.test(jr)) {
    const value = Number(jr);
    const asked = controls.ctl_jib_furl ?? controlSpec('ctl_jib_furl').default;
    if (value >= asked && value <= 100) history.jibUnfurled = value / 100;
  }

  const state = initialState({
    controls,
    camera: preset ? { preset, helm } : { helm },
    settings: {
      ...(stepSize !== undefined ? { step: stepSize } : {}),
      ...(debug !== undefined ? { debug } : {}),
      detail,
      ...(language !== undefined ? { language } : {}),
      ...(labels !== undefined ? { labels } : {}),
      ...(miniMap !== undefined ? { miniMap } : {}),
      ...(sky !== undefined ? { sky } : {}),
      ...(showWay !== undefined ? { showWay } : {}),
      ...(captain !== undefined ? { captain } : {}),
      ...(ropesMode !== undefined ? { ropesMode } : {}),
      ...(timeScale !== undefined && isTimeScale(timeScale) ? { timeScale } : {}),
      ...(timeBar !== undefined ? { timeBar } : {}),
      ...(clockShown !== undefined ? { clock: clockShown } : {}),
    },
    selection,
    learn,
    ...(appMode !== undefined ? { appMode } : {}),
    history,
    realistic,
    boat: boatState,
    autopilot,
    windMode,
    engine: parseEngine(params, start !== null),
    sea: parseSea(params, placed),
    ...parseClock(params),
    harbour,
    gennaker: parseGennaker(params, controls.ctl_wind_dir ?? 60, boatState.headingDeg ?? 0),
    picture: parsePicture(params),
    travellerCarPct: parseTravellerCar(params),
    dinghy: parseDinghy(params),
    ...(goal ? { goal } : {}),
  });
  // The lines need the boat as she lies (the far ends are our berth's), so they come last (M44),
  // and so does the anchor, whose chain must reach from her bow (M46).
  const lines = linesFromLink(parseLines(params), state.boat, state.harbour);
  const anchor = start ? parseAnchor(params, state.boat) : ANCHOR_STOWED;
  // A link to the real marina without a position: tied up in our berth.
  const tied = params.get('pe') === null && params.get('pn') === null ? tiedUp(state) : state;
  const berthed = tied === state || !preset ? tied : { ...tied, camera: state.camera };
  const attached =
    berthed !== state
      ? berthed
      : lines.length === 0 && anchor === ANCHOR_STOWED
        ? state
        : withTiedGoal({
            ...state,
            anchor,
            lines: lines.length === 0 ? state.lines : { ...NO_LINES, lines },
          });
  // A time-lapse `tx` opened at ×1 above (nothing held her yet): now that the anchor and the lines
  // are attached it applies where `timeLapseAvailable` holds (M95).
  return timeScale !== undefined &&
    isTimeLapseScale(timeScale) &&
    timeLapseAvailable(
      attached.boat.mode,
      attached.windMode.mode,
      attached.settings.timeBar,
      attached.anchor.phase,
      attached.lines.lines.length,
    )
    ? { ...attached, settings: { ...attached.settings, timeScale } }
    : attached;
}

/**
 * `gn` (0-4) and `gx` (`p` / `s`), M105. Anything but 0-4 is stowed; `gx` counts from stage 2 and
 * is then the leeward side (the wind's angle off the bow) when it is missing or invalid.
 */
function parseGennaker(
  params: URLSearchParams,
  windDirDeg: number,
  headingDeg: number,
): GennakerSetup {
  const gn = params.get('gn');
  if (gn === null || !/^[1-4]$/.test(gn)) return STOWED;
  const stage = Number(gn) as GennakerStage;
  if (stage < 2) return { ...STOWED, stage };
  const gx = params.get('gx');
  const side = gx === 'p' ? -1 : gx === 's' ? 1 : leewardSide(wrap180(windDirDeg - headingDeg));
  return { ...STOWED, stage, side };
}

/**
 * `sp` (`in` / `side` / `out`), `cb` (0-100) and `oh` (0-100), M114: the dinghy's seat, centreboard
 * and outhaul; `cap` (`p` / `s`), M116: opens capsized, over, on that side. Read only on the
 * dinghy; anything else in them is the default.
 */
function parseDinghy(params: URLSearchParams): DinghyState | undefined {
  if (!isDinghy()) return undefined;
  const defaults = initialDinghy();
  const sp = params.get('sp');
  const cap = params.get('cap');
  const percent = (key: string, fallback: number): number => {
    const raw = params.get(key);
    if (raw === null || !/^\d+$/.test(raw)) return fallback;
    const value = Number(raw);
    return value <= 100 ? value : fallback;
  };
  return {
    ...defaults,
    sit: sp === 'in' || sp === 'side' || sp === 'out' ? sp : defaults.sit,
    boardPct: percent('cb', defaults.boardPct),
    outhaulPct: percent('oh', defaults.outhaulPct),
    capsize:
      cap === 'p' || cap === 's' ? { phase: 'over', side: cap === 's' ? 1 : -1, t: 0 } : UPRIGHT,
  };
}

/** The dinghy's link keys, only when they differ from the boat's defaults (`sp`, `cb`, `oh`). */
function dinghyParams(state: AppState): [string, string][] {
  if (!isDinghy()) return [];
  const defaults = initialDinghy();
  const result: [string, string][] = [];
  if (state.dinghy.sit !== defaults.sit) result.push(['sp', state.dinghy.sit]);
  if (state.dinghy.boardPct !== defaults.boardPct)
    result.push(['cb', String(state.dinghy.boardPct)]);
  if (state.dinghy.outhaulPct !== defaults.outhaulPct)
    result.push(['oh', String(state.dinghy.outhaulPct)]);
  // In every phase but upright (a link reopens over).
  if (state.dinghy.capsize.phase !== 'upright') {
    result.push(['cap', state.dinghy.capsize.side === 1 ? 's' : 'p']);
  }
  return result;
}

/** `pic` (M109): `spinnaker` or `code0`; anything else shows no picture. */
function parsePicture(params: URLSearchParams): PictureId | null {
  const pic = params.get('pic');
  return isPictureId(pic) ? pic : null;
}

/** `tv` (M110): the traveller picture's car, an integer −100…100; read only with `pic=traveller`, else 0. */
function parseTravellerCar(params: URLSearchParams): number {
  if (params.get('pic') !== 'traveller') return 0;
  const tv = params.get('tv');
  if (tv === null || !/^-?\d+$/.test(tv)) return 0;
  const value = Number(tv);
  return value >= -100 && value <= 100 ? value || 0 : 0;
}

/** The gennaker's link keys: nothing while it is stowed, `gx` only from stage 2. */
function gennakerParams(setup: GennakerSetup): [string, string][] {
  if (setup.stage === 0) return [];
  const result: [string, string][] = [['gn', String(setup.stage)]];
  if (setup.stage >= 2) result.push(['gx', setup.side === -1 ? 'p' : 's']);
  return result;
}

/** The keys of an exercise link that belong to the viewer, not to the exercise (PHASE10_SPEC 4.3). */
const VIEWER_KEYS = [
  'cam',
  'hw',
  'hl',
  'step',
  'detail',
  'lang',
  'lb',
  'mm',
  'clock',
  'sky',
  'debug',
  'mode',
] as const;

/** `exl` (PHASE10_SPEC 16.4): only a level the exercise has; anything else stays Easy. */
function levelOf(value: string | null, def: ExerciseDef): ExerciseOptions['level'] {
  if ((value === 'normal' || value === 'hard') && def.levels?.[value] !== undefined) return value;
  return 'easy';
}

/** `day=<part>` (PHASE_DAYOUT_SPEC 4.4): the part's start keys under the link's own, then the trip. */
function parseTrip(
  params: URLSearchParams,
  trip: TripDef,
  part: number,
  fallbackDetail: Detail,
): AppState {
  const { id, start } = trip.parts[part] as TripPart;
  const own = ['pl', 'pe', 'pn'].some((key) => params.has(key));
  const merged = new URLSearchParams(own ? '' : `${start}&${trip.wind}`);
  for (const [key, value] of params) merged.set(key, value);
  merged.delete('day');
  const state = parseUrlState(`?${merged.toString()}`, fallbackDetail);
  return { ...state, trip: tripFor(state, id) };
}

/**
 * `ex=<id>` (PHASE10_SPEC 4.3): the exercise's start keys, overridden by the viewer's own keys; the
 * ropes mode is the exercise's unless the link says one. Opens in `setup`, paused.
 */
function parseExercise(
  params: URLSearchParams,
  def: ExerciseDef,
  fallbackDetail: Detail,
): AppState {
  const options: ExerciseOptions = {
    ...DEFAULT_OPTIONS,
    pauseOnMistake: params.get('exp') !== '0',
    pauseOnStep: params.get('exs') === '1',
    crew: params.get('exc') === '1' && def.crew ? 'crew' : 'alone',
    level: levelOf(params.get('exl'), def),
  };
  // A waypoint link (M67): the link's own keys are the whole state; `def.start` is not used.
  const exw = params.get('exw');
  if (exw !== null && /^\d{1,3}$/.test(exw) && Number(exw) < def.steps.length) {
    const rest = new URLSearchParams(params);
    for (const key of ['ex', 'exw', 'exp', 'exs', 'exc', 'exl']) rest.delete(key);
    const wpState = parseUrlState(`?${rest.toString()}`, fallbackDetail);
    return withScriptedWind(
      {
        ...wpState,
        goal: null,
        appMode: 'exercise',
        paused: true,
        exercise: newRun(def.id, Number(exw), options),
      },
      def,
      rest,
    );
  }
  const merged = new URLSearchParams(def.start);
  const levelKeys = options.level === 'easy' ? undefined : def.levels?.[options.level];
  if (levelKeys !== undefined) {
    for (const [key, value] of new URLSearchParams(levelKeys)) merged.set(key, value);
  }
  for (const key of VIEWER_KEYS) {
    const value = params.get(key);
    if (value !== null) merged.set(key, value);
  }
  if (!merged.has('mode')) merged.set('mode', def.ropes);
  const state = parseUrlState(`?${merged.toString()}`, fallbackDetail);
  return withScriptedWind(
    {
      ...state,
      goal: null,
      appMode: 'exercise',
      paused: true,
      exercise: newRun(def.id, 0, options),
    },
    def,
    merged,
  );
}

/**
 * An exercise with a wind timetable (M97, PHASE10_SPEC 27.3) opens with the scripted wind: the
 * link's seed (or 1) gives the gusts, and the mean is the timetable's at the clock.
 */
function withScriptedWind(state: AppState, def: ExerciseDef, params: URLSearchParams): AppState {
  if (def.wind === undefined) return state;
  const seed = wholeNumber(params.get('seed'), SEED_MIN, SEED_MAX) ?? SEED_MIN;
  return refreshWind({ ...state, windMode: { mode: 'scripted', seed, size: 0, startS: 0 } });
}

/**
 * The short link of an exercise's start (PHASE10_SPEC 4.3): built key by key, with the viewer's own
 * keys from `state` and the given ropes mode.
 */
export function exerciseStartLink(
  id: string,
  state: AppState,
  ropes: RopesMode,
  over?: Partial<ExerciseOptions>,
): string {
  const options: ExerciseOptions = { ...DEFAULT_OPTIONS, ...state.exercise?.options, ...over };
  const params = new URLSearchParams();
  params.set('v', String(URL_STATE_VERSION));
  if (boatId !== HANSE_508.meta.id) params.set('boat', boatId);
  params.set('m', 'exercise');
  params.set('ex', id);
  params.set('mode', ropes);
  params.set('cam', state.camera.preset);
  if (state.camera.preset === 'helm') {
    if (state.camera.helm.wheel === 'starboard') params.set('hw', 's');
    if (state.camera.helm.look === 'panel') params.set('hl', 'p');
    else if (state.camera.helm.look === 'ropes') params.set('hl', 'r');
  }
  params.set('step', String(state.settings.step));
  params.set('detail', state.settings.detail);
  if (state.settings.language !== DEFAULT_SETTINGS.language) {
    params.set('lang', state.settings.language);
  }
  if (state.settings.labels !== DEFAULT_SETTINGS.labels) {
    params.set('lb', state.settings.labels ? '1' : '0');
  }
  if (state.settings.miniMap !== DEFAULT_SETTINGS.miniMap) params.set('mm', '0');
  if (state.settings.clock !== DEFAULT_SETTINGS.clock) params.set('clock', '0');
  if (state.settings.sky !== DEFAULT_SETTINGS.sky) params.set('sky', state.settings.sky);
  if (state.settings.debug) params.set('debug', '1');
  if (options.pauseOnMistake === false) params.set('exp', '0');
  if (options.pauseOnStep) params.set('exs', '1');
  if (options.crew === 'crew') params.set('exc', '1');
  if (options.level !== 'easy') params.set('exl', options.level);
  return `?${params.toString()}`;
}

/**
 * The link of a waypoint (PHASE10_SPEC 7.4): the waypoint's state as a link carries it, with the
 * viewer's own settings and camera, plus `ex`, `exw`, `mode` and (when off) `exp=0`.
 */
export function waypointLink(state: AppState, wp: ExerciseWaypoint): string {
  const run = state.exercise;
  const link = serializeUrlState({
    ...wp.state,
    settings: state.settings,
    camera: state.camera,
    appMode: 'exercise',
    exercise: null,
    selection: null,
    learn: null,
  });
  const params = new URLSearchParams(link.slice(1));
  // The coach sets the speed on Start and Back (M96): a step's speed-up is not part of the link.
  params.delete('tx');
  params.set('ex', run?.id ?? '');
  params.set('exw', String(wp.step));
  params.set('mode', state.settings.ropesMode);
  if (run?.options.pauseOnMistake === false) params.set('exp', '0');
  if (run?.options.pauseOnStep) params.set('exs', '1');
  if (run?.options.crew === 'crew') params.set('exc', '1');
  if (run && run.options.level !== 'easy') params.set('exl', run.options.level);
  return `?${params.toString().replace(/%2C/g, ',').replace(/%3A/g, ':')}`;
}

/**
 * `go` (M130, PHASE_GOAL_SPEC 4.3): a goal of the area by id, or a point `east,north` in open water.
 * An unknown id, land and a point off the map are ignored.
 */
function parseGoal(params: URLSearchParams): GoalTarget | undefined {
  const go = params.get('go');
  if (go === null) return undefined;
  const listed = areaGoals().find((goal) => goal.id === go);
  if (listed) {
    return { id: listed.id, kind: listed.kind, eastM: listed.eastM, northM: listed.northM };
  }
  const [east, north, ...rest] = go.split(',');
  if (east === undefined || north === undefined || rest.length > 0) return undefined;
  if (!POSITION_M.test(east) || !POSITION_M.test(north)) return undefined;
  const eastM = Number(east);
  const northM = Number(north);
  return waterOk(eastM, northM, boat.captain.tightClearM)
    ? { id: null, kind: 'point', eastM, northM }
    : undefined;
}

/** `go` while a goal is set, `wy` when the way is not at this ropes mode's default, `ca=0` without the captain's advice. */
function goalParams(goal: GoalState | null, settings: AppState['settings']): [string, string][] {
  const result: [string, string][] = [];
  if (goal !== null) {
    const { id, eastM, northM } = goal.target;
    result.push(['go', id ?? `${metresWritten(eastM)},${metresWritten(northM)}`]);
  }
  const { ropesMode, showWay } = settings;
  if (showWay[ropesMode] !== DEFAULT_SETTINGS.showWay[ropesMode]) {
    result.push(['wy', showWay[ropesMode] ? '1' : '0']);
  }
  if (!settings.captain) result.push(['ca', '0']);
  return result;
}

/**
 * The harbour keys (PHASE7_SPEC 8.4): `fd=1` the fenders are out (M33; any other value leaves them
 * in the locker); `pl` the place, `ml` and `tr` the marina's layout and traffic (only with
 * `pl=marina`). Wrong values give the defaults.
 */
function parseHarbour(params: URLSearchParams): HarbourState {
  const pl = params.get('pl');
  // An unknown place, or none, is the area's first (`ar=trogir` alone opens at Trogir).
  const place = pl !== null && isPlace(pl) ? pl : defaultPlace();
  const ml = params.get('ml');
  const tr = params.get('tr');
  const marina = placeKind(place) === 'marina';
  return {
    fendersOut: params.get('fd') === '1',
    place,
    layout: marina && ml !== null && isMarinaLayout(ml) ? ml : DEFAULT_HARBOUR.layout,
    traffic: marina && tr !== null && isTraffic(tr) ? tr : DEFAULT_HARBOUR.traffic,
    // `ba=0`: no arrow over our berth (M42; only written in a place).
    berthArrow: params.get('ba') !== '0',
    // The fenders torn off are not in the link (M43): a link opens with all of them on board.
    fendersLost: DEFAULT_HARBOUR.fendersLost,
    fenderOverSpeedS: 0,
    fendersLostSinceSlow: 0,
  };
}

/** A position in the link: up to five digits and one decimal, e.g. `-95.0` (the real area is 29 km wide). */
const POSITION_M = /^-?\d{1,5}(\.\d)?$/;

/** `pe` and `pn` (metres east and north): both valid, or both from the place's start. */
function parsePosition(params: URLSearchParams, start: PlaceStart): Partial<BoatState> {
  const pe = params.get('pe');
  const pn = params.get('pn');
  if (pe !== null && pn !== null && POSITION_M.test(pe) && POSITION_M.test(pn)) {
    const eastM = Number(pe);
    const northM = Number(pn);
    // In the real area a position off the map falls back to the place's start.
    const box = area.real?.sailBox;
    const onMap =
      !box ||
      (eastM >= box.west && eastM <= box.east && northM >= box.south && northM <= box.north);
    if (onMap) return { eastM, northM };
  }
  return { eastM: start.eastM, northM: start.northM };
}

/** A line in the link: its code, then the buoy's or ring's index in the bay (`bl1`, `sl2`), e.g. `sp`, `bl1`. */
const LINE_HEAD = /^([a-z]{2})(\d+)?$/;

/**
 * `ln=sp:2.55,ss:2.55,ll:12.33` (M44) or `ln=bl1:3.20,sl2:31.50` (M45): each entry a line code
 * (in the bay followed by the index of its buoy or ring) and its length in metres; wrong entries
 * are left out.
 */
function parseLines(
  params: URLSearchParams,
): { code: LineCode; index: number | null; lengthM: number }[] {
  const ln = params.get('ln');
  if (ln === null) return [];
  const found: { code: LineCode; index: number | null; lengthM: number }[] = [];
  for (const entry of ln.split(',')) {
    const [head, length, ...rest] = entry.split(':');
    if (head === undefined || length === undefined || rest.length > 0) continue;
    const match = LINE_HEAD.exec(head);
    const code = match?.[1];
    if (code === undefined || !isLineCode(code) || !DECIMAL.test(length)) continue;
    if (found.some((f) => f.code === code)) continue;
    found.push({
      code,
      index: match?.[2] === undefined ? null : Number(match[2]),
      lengthM: Number(length),
    });
  }
  return found;
}

/**
 * `an` (chain out, metres), `ax` (where the anchor lies, `east,north`) and `as=1` (set), M46. An
 * `an` alone is an anchor hanging under the bow; the anchor lies on the bottom only where the
 * water is deep enough for the chain and the chain can reach it from her bow, otherwise it
 * hangs. Wrong values leave the anchor stowed.
 */
function parseAnchor(params: URLSearchParams, boatState: BoatState): AnchorState {
  const an = params.get('an');
  if (an === null || !DECIMAL.test(an)) return ANCHOR_STOWED;
  const chainOutM = Number(an);
  if (!(chainOutM > 0) || chainOutM > boat.physics.anchor.chainLengthM) return ANCHOR_STOWED;
  const hanging: AnchorState = { ...ANCHOR_STOWED, phase: 'hanging', chainOutM };
  const ax = params.get('ax');
  const [east, north, ...rest] = ax === null ? [] : ax.split(',');
  if (
    east === undefined ||
    north === undefined ||
    rest.length > 0 ||
    !POSITION_M.test(east) ||
    !POSITION_M.test(north)
  ) {
    return hanging;
  }
  const eastM = Number(east);
  const northM = Number(north);
  const r = rollerPoint();
  const [re, rn] = pointToMap(boatState, r.x, r.z);
  const depthM = depthAt(eastM, northM);
  const effectiveM = depthM + r.y;
  if (
    depthM <= 0 ||
    chainOutM < effectiveM ||
    Math.hypot(eastM - re, northM - rn) > Math.sqrt(chainOutM ** 2 - effectiveM ** 2) + 1
  ) {
    return hanging;
  }
  return { ...hanging, phase: params.get('as') === '1' ? 'set' : 'bottom', eastM, northM };
}

/** `an`, `ax` and `as` while the anchor is down (M46); nothing when it is stowed or in open water. */
export function anchorParams(state: AppState): [string, string][] {
  const { anchor } = state;
  if (placeKind(state.harbour.place) === 'open' || anchor.phase === 'stowed') return [];
  const result: [string, string][] = [['an', anchor.chainOutM.toFixed(1)]];
  if (anchor.phase === 'bottom' || anchor.phase === 'set') {
    result.push(['ax', `${metresWritten(anchor.eastM)},${metresWritten(anchor.northM)}`]);
    if (anchor.phase === 'set') result.push(['as', '1']);
  }
  return result;
}

/** A position written to one decimal, within the five digits a link can read. */
function metresWritten(metres: number): string {
  const clamped = Math.max(-99999.9, Math.min(99999.9, metres)).toFixed(1);
  return clamped === '-0.0' ? '0.0' : clamped;
}

/** The lines that are on, in the order sp, ss, ll, bl, sl, as `ln` (M44, M45); nothing when none is on. */
export function linesParams(state: AppState): [string, string][] {
  if (placeKind(state.harbour.place) === 'open' || state.lines.lines.length === 0) return [];
  const entry = (line: MooringLine) =>
    `${line.code}${line.farIndex >= 0 ? line.farIndex : ''}:${line.lengthM.toFixed(2)}`;
  return [['ln', state.lines.lines.map(entry).join(',')]];
}

/**
 * The place parameters (PHASE7_SPEC 8.4, PHASE_REAL_AREA_SPEC 4.2): `pl` when the place is not
 * the area's first; outside open water `ml` and `tr` (a marina-kind place, when not medium / half),
 * `ba=0` (arrow over our berth off), then the boat's position `pe`, `pn`, the lines and the anchor.
 */
export function placeParams(state: AppState): [string, string][] {
  const { place, layout, traffic, berthArrow } = state.harbour;
  const result: [string, string][] = place === defaultPlace() ? [] : [['pl', place]];
  const kind = placeKind(place);
  if (kind === 'open') return result;
  if (kind === 'marina') {
    if (layout !== DEFAULT_HARBOUR.layout) result.push(['ml', layout]);
    if (traffic !== DEFAULT_HARBOUR.traffic) result.push(['tr', traffic]);
  }
  if (!berthArrow) result.push(['ba', '0']);
  result.push(['pe', metresWritten(state.boat.eastM)], ['pn', metresWritten(state.boat.northM)]);
  result.push(...linesParams(state), ...anchorParams(state));
  return result;
}

/**
 * The time on board (M17): `clk` = local `YYYYMMDDHHmm`. Missing or not a real time: the area's
 * default (noon, 1 June), so old links open at noon.
 */
function parseClock(params: URLSearchParams): { clockUtcMs?: number } {
  const value = params.get('clk');
  const utcMs = value === null ? null : parseClockParam(value);
  return utcMs === null ? {} : { clockUtcMs: utcMs };
}

/** The clock parameters: `clk` when the time is not the default minute, `clock=0` when hidden. */
export function clockParams(state: AppState): [string, string][] {
  const result: [string, string][] = [];
  const written = clockParam(state.clock.utcMs);
  if (written !== clockParam(defaultClockUtcMs())) result.push(['clk', written]);
  if (state.settings.clock !== DEFAULT_SETTINGS.clock) result.push(['clock', '0']);
  return result;
}

/**
 * The Waves setting (M14): `sea` = flat | sheltered | coastal | open. A link without it, or with
 * another value, opens with the default (Coastal): old links open with waves.
 */
function parseSea(params: URLSearchParams, start: PlaceStart | null = null) {
  const sea = params.get('sea');
  return sea !== null && isSeaSetting(sea) ? sea : (start?.sea ?? defaultSeaSetting());
}

/**
 * The Waves parameter: written only when the setting is not the default; in a place always (a
 * place link without it opens with the place's own sea).
 */
export function seaParams(state: AppState): [string, string][] {
  return state.sea.setting === defaultSeaSetting() && placeKind(state.harbour.place) === 'open'
    ? []
    : [['sea', state.sea.setting]];
}

/**
 * The engine in the link (PHASE2_SPEC 12.3): `eng=1` running, `lv` the lever in % (−100 … 100,
 * whole numbers; absent = 0, neutral). Out-of-range values are left out.
 */
function parseEngine(
  params: URLSearchParams,
  ready = false,
): { running: boolean; leverPct: number } {
  const eng = params.get('eng');
  return {
    // A place link without `eng` opens with the engine running (M42); `eng=0` stops it.
    running: eng === '1' || (ready && eng === null),
    leverPct: wholeNumber(params.get('lv'), -100, 100) ?? 0,
  };
}

/**
 * The engine parameters for a state: `eng=1` while running, `lv` when the lever is not at 0. In a
 * place a stopped engine is written `eng=0`, because a place link without `eng` runs it.
 */
export function engineParams(state: AppState): [string, string][] {
  const result: [string, string][] = [];
  if (state.engine.running) result.push(['eng', '1']);
  else if (placeKind(state.harbour.place) !== 'open') result.push(['eng', '0']);
  if (state.engine.leverPct !== 0) result.push(['lv', String(Math.round(state.engine.leverPct))]);
  return result;
}

/** Whole numbers only (no decimals, no text). */
function wholeNumber(value: string | null, min: number, max: number): number | undefined {
  if (value === null || !INTEGER.test(value)) return undefined;
  const number = Number(value);
  return number >= min && number <= max ? number : undefined;
}

/** The wind mode's short name in the link (`wm`); absent = steady. */
export const WIND_MODE_PARAMS: Readonly<
  Record<Exclude<WindModeId, 'steady' | 'scripted'>, string>
> = {
  gusty: 'gusty',
  shifty: 'shifty',
  building: 'build',
  dying: 'die',
  summer: 'summer',
  bura: 'bura',
  jugo: 'jugo',
};

/**
 * The wind mode in the link (PHASE2_SPEC 10.3): `wm` = gusty | shifty | build | die | summer | bura | jugo (the local winds, M94), `seed` the
 * pattern (1 … 99,999; default 1), `wg` its size (a value outside the mode's range falls back to
 * the mode's default). The pattern always starts at its beginning when a link opens.
 */
function parseWindMode(params: URLSearchParams): Partial<WindModeState> {
  const wm = params.get('wm');
  const entry = Object.entries(WIND_MODE_PARAMS).find(([, name]) => name === wm);
  if (!entry) return {};
  const mode = entry[0] as WindModeId;
  const result: Partial<WindModeState> = { mode };
  const seed = wholeNumber(params.get('seed'), 1, 99999);
  if (seed !== undefined && isSeed(seed)) result.seed = seed;
  const range = sizeRange(mode);
  const size = wholeNumber(params.get('wg'), range?.min ?? 0, range?.max ?? 0);
  if (size !== undefined) result.size = size;
  return result;
}

/** The wind-mode, time scale (`tx`) and time bar (`tb=0`) parameters: only what is not the default. */
export function windModeParams(state: AppState): [string, string][] {
  const result: [string, string][] = [];
  const { windMode, settings } = state;
  // `scripted` is the exercise's own wind: the link has no `wm`, `seed` or `wg` (M97).
  if (windMode.mode !== 'steady' && windMode.mode !== 'scripted') {
    result.push(['wm', WIND_MODE_PARAMS[windMode.mode]]);
    if (windMode.seed !== initialWindMode().seed) result.push(['seed', String(windMode.seed)]);
    if (windMode.size !== initialWindMode({ mode: windMode.mode }).size) {
      result.push(['wg', String(windMode.size)]);
    }
  }
  if (settings.timeScale !== DEFAULT_SETTINGS.timeScale) {
    result.push(['tx', String(settings.timeScale)]);
  }
  if (settings.timeBar !== DEFAULT_SETTINGS.timeBar) result.push(['tb', '0']);
  return result;
}

/** Boat speed in the link: knots with at most one decimal, −10 … 15. */
const SPEED_KN = /^-?\d+(\.\d)?$/;
const BOAT_SPEED_KN = { min: -10, max: 15 };

const AUTOPILOT_PARAMS = { off: 'off', heading: 'hdg', wind: 'wind' } as const;

/**
 * The boat in the link (PHASE2_SPEC 6.4): `hdg` heading, `bs` speed in knots (without it she
 * starts at her steady speed), `held=1` held still, `ap=off|hdg|wind` with its target `apt`.
 * Without `ap` the autopilot holds the heading, so an old link shows the boat sailing on.
 */
function parseBoat(
  params: URLSearchParams,
  windDirDeg: number,
  start: PlaceStart | null = null,
): { boat: Partial<BoatState>; autopilot: AutopilotState } {
  // In a place (M42) what the link does not give is the place's ready state: its heading, at
  // rest, autopilot off.
  const headingDeg = wholeNumber(params.get('hdg'), 0, 359) ?? start?.headingDeg ?? 0;
  const boatState: Partial<BoatState> = { headingDeg };
  if (params.get('held') === '1') boatState.mode = 'held';
  else {
    const raw = params.get('bs');
    const kn = raw !== null && SPEED_KN.test(raw) ? Number(raw) : undefined;
    if (kn !== undefined && kn >= BOAT_SPEED_KN.min && kn <= BOAT_SPEED_KN.max) {
      boatState.speedMps = knToMps(kn);
    } else if (start) boatState.speedMps = 0;
  }
  const ap = params.get('ap');
  // A boat with no autopilot (the dinghy) is always steered by hand.
  const mode =
    ap === 'off' || !hasFeature('autopilot')
      ? 'off'
      : ap === 'wind'
        ? 'wind'
        : ap === null && start
          ? 'off'
          : 'heading';
  const apt = params.get('apt');
  const targetDeg =
    mode === 'wind'
      ? (wholeNumber(apt, -180, 180) ?? Math.round(wrap180(windDirDeg - headingDeg)))
      : (wholeNumber(apt, 0, 359) ?? headingDeg);
  return {
    boat: boatState,
    autopilot: {
      mode,
      targetDeg: mode === 'wind' ? wrap180(targetDeg) : targetDeg,
      integralDeg: 0,
    },
  };
}

/** Compass heading as a whole number, 0–359. */
function headingParam(boat: BoatState): number {
  return wrap360(Math.round(boat.headingDeg)) % 360;
}

/**
 * The boat parameters for a state (PHASE2_SPEC 6.4): `hdg` when not 0, `bs` while sailing,
 * `held` when held still, `ap` and `apt` unless the autopilot holds the heading.
 */
export function boatParams(state: AppState): [string, string][] {
  const result: [string, string][] = [];
  const { boat: boatState, autopilot } = state;
  const heading = headingParam(boatState);
  // In a place `hdg` is always written: a link without it opens at the place's heading (east in the marina).
  if (heading !== 0 || placeKind(state.harbour.place) !== 'open') {
    result.push(['hdg', String(heading)]);
  }
  if (boatState.mode === 'held') result.push(['held', '1']);
  else {
    const kn = Math.round(mpsToKn(boatState.speedMps) * 10) / 10;
    const clamped = Math.min(BOAT_SPEED_KN.max, Math.max(BOAT_SPEED_KN.min, kn));
    result.push(['bs', (clamped === 0 ? 0 : clamped).toFixed(1)]);
  }
  const target = Math.round(autopilot.targetDeg);
  const holdsHeading = autopilot.mode === 'heading' && wrap360(target) % 360 === heading;
  // In a place a link without `ap` means off, so a heading hold is written too.
  if (holdsHeading && placeKind(state.harbour.place) !== 'open') result.push(['ap', 'hdg']);
  if (!holdsHeading) {
    result.push(['ap', AUTOPILOT_PARAMS[autopilot.mode]]);
    if (autopilot.mode === 'heading') result.push(['apt', String(compassDeg(target) % 360)]);
    if (autopilot.mode === 'wind') result.push(['apt', String(wrap180(target))]);
  }
  return result;
}

/**
 * Realistic mode in the link (PHASE1_SPEC 9.2, decided in M4b): `st` the station (when not
 * Port), `co` the open clutches by key (e.g. `co=a5,b3`), and one parameter per winch with the
 * rope on it: `wp` (port winch) and `wsb` (starboard winch), as `<clutch key>.<turns>.<t|h>`
 * (turns negative = wrapped anticlockwise; t = tail in the self-tailer, h = in the hand), e.g.
 * `wsb=a5.3.t`. M4c adds `hd` (the winch handle, see parseHandle) and `gb` (the mast gearbox
 * switch, `in` or `out`). Cranking the handle is not stored. Anything invalid is left out
 * silently.
 */
export const WINCH_PARAMS: Readonly<Record<string, string>> = { port: 'wp', starboard: 'wsb' };

const WINCH_VALUE = /^([a-z]\d+)\.(-?\d)\.([th])$/;

function parseRealistic(params: URLSearchParams): RealisticState {
  const state = initialRealistic();
  const station = params.get('st');
  if (station !== null && isStationId(station)) state.station = station;
  for (const key of (params.get('co') ?? '').split(',')) {
    // A line led straight to a winch has no clutch to open (M107).
    const spec = tailSpec(key);
    if (spec?.controlId && spec.clutch) state.open[key] = true;
  }
  // The gennaker's sheets are on a winch only from the rigging step that leads them there.
  const gn = params.get('gn');
  const stage = gn !== null && /^[1-4]$/.test(gn) ? Number(gn) : 0;
  const maxTurns = boat.realisticMode.capstan.maxTurns;
  for (const [stationId, name] of Object.entries(WINCH_PARAMS)) {
    const match = WINCH_VALUE.exec(params.get(name) ?? '');
    const winchId = isStationId(stationId) ? stationWinch(stationId) : null;
    const winch = winchId ? state.winches[winchId] : undefined;
    if (!match || !winch) continue;
    const [, key = '', turnsText = '0', hold] = match;
    const spec = tailSpec(key);
    const turns = Number(turnsText);
    if (!spec?.controlId || spec.winchId !== winchId || Math.abs(turns) > maxTurns) continue;
    if (!spec.clutch && stage < boat.cockpitHardware.winchLeads.minStage) continue;
    winch.tail = key;
    winch.turns = turns;
    winch.selfTailer = hold === 't' && turns > 0;
  }
  const handle = parseHandle(params.get('hd'), state.station);
  if (handle) state.handle = handle;
  const gearbox = params.get('gb');
  if (gearbox === 'in' || gearbox === 'out') state.gearbox = gearbox;
  return state;
}

/**
 * The winch handle in the link (M4c): `hd=c` carried by the user, `hd=<station>.s` lying at a
 * station, `hd=<station>.w` in the socket there (the winch, or the mast gearbox). Only written
 * when it is not where it starts. A socket where there is none (the helm) is ignored.
 */
function parseHandle(value: string | null, station: StationId): HandleState | null {
  if (value === null) return null;
  const start = initialHandle();
  if (value === 'c') return { ...start, station, place: 'carried' };
  const match = /^([a-z]+)\.([sw])$/.exec(value);
  const at = match?.[1] ?? '';
  // The Bow station has no slot for the handle (M46): a link that puts it there is ignored.
  if (!match || !isStationId(at) || at === 'bow') return null;
  if (match[2] === 'w' && !socketAt(at)) return null;
  return { ...start, station: at, place: match[2] === 'w' ? 'socket' : 'stowed' };
}

function handleParam(handle: HandleState): string | null {
  const start = initialHandle();
  if (handle.place === 'carried') return 'c';
  if (handle.place === start.place && handle.station === start.station) return null;
  return `${handle.station}.${handle.place === 'socket' ? 'w' : 's'}`;
}

/**
 * The Realistic-mode parameters for a state. A rope running out is not stored (PHASE1_SPEC
 * 7.2.2): its clutch is written closed, so the link opens with everything held.
 */
export function realisticParams(state: RealisticState): [string, string][] {
  const result: [string, string][] = [];
  if (state.station !== 'port') result.push(['st', state.station]);
  const open = Object.keys(state.open)
    .filter((key) => state.open[key] && state.reports[key]?.motion !== 'running')
    .sort();
  if (open.length > 0) result.push(['co', open.join(',')]);
  for (const [stationId, name] of Object.entries(WINCH_PARAMS)) {
    const winchId = stationWinch(stationId as StationId);
    const winch = winchId ? state.winches[winchId] : undefined;
    if (!winch?.tail) continue;
    result.push([name, `${winch.tail}.${winch.turns}.${winch.selfTailer ? 't' : 'h'}`]);
  }
  const handle = handleParam(state.handle);
  if (handle) result.push(['hd', handle]);
  if (state.gearbox !== initialGearbox()) result.push(['gb', state.gearbox]);
  return result;
}

/**
 * The jib out its sheet was taken up on, for `jr`: a whole percentage, or null when a link without
 * it opens the same (the jib never reefed, or its sheet released).
 */
export function jibReachedParam(state: AppState): number | null {
  const { sheetedFor, sheetReleased } = state.rig.jibSolution;
  // Never below "Jib out": it would be ignored, and a jib still rolling out ends up there.
  const pct = Math.max(Math.round(sheetedFor * 100), Math.ceil(state.controls.ctl_jib_furl ?? 0));
  return sheetReleased || pct >= 100 ? null : pct;
}

/** Writes the state as a readable query string (with the leading `?`). */
export function serializeUrlState(now: AppState): string {
  // The speed the day out sets by itself is not in the link.
  const state = slowed(now);
  const run = state.exercise;
  if (run !== null) {
    const last = run.waypoints[run.waypoints.length - 1];
    if (last) return waypointLink(state, last);
    if (run.status === 'setup' && run.startStep > 0) {
      return waypointLink(state, { step: run.startStep, atS: 0, state });
    }
    return exerciseStartLink(run.id, state, state.settings.ropesMode);
  }
  const params = new URLSearchParams();
  params.set('v', String(URL_STATE_VERSION));
  // The area comes first after the version, only when it is not the Adriatic (PHASE_REAL_AREA_SPEC 4.2; `main.ts` reads it).
  if (area.id !== DEFAULT_AREA_ID) params.set('ar', area.id);
  // M58: the boat comes right after the version, only when it is not the Hanse 508 (`parseUrlState` ignores it).
  if (boatId !== HANSE_508.meta.id) params.set('boat', boatId);
  // A clock wind (M94) sets the wind itself: `wd` and `ws` would be stale, so they are not written.
  const clockWind = isClockWind(state.windMode.mode);
  for (const [key, id] of URL_CONTROLS) {
    if (clockWind && (id === 'ctl_wind_dir' || id === 'ctl_wind_speed')) continue;
    // The gennaker's two controls (M106) are written only when they differ from their defaults.
    if (
      (id === 'ctl_gennaker_sheet' || id === 'ctl_gennaker_sock') &&
      Math.round(state.controls[id]) === controlSpec(id).default
    ) {
      continue;
    }
    params.set(key, String(Math.round(state.controls[id])));
  }
  const jr = jibReachedParam(state);
  if (jr !== null) params.set('jr', String(jr));
  params.set('cam', state.camera.preset);
  if (state.camera.preset === 'helm') {
    if (state.camera.helm.wheel === 'starboard') params.set('hw', 's');
    if (state.camera.helm.look === 'panel') params.set('hl', 'p');
    else if (state.camera.helm.look === 'ropes') params.set('hl', 'r');
  }
  if (keepsRopesMode(state.appMode)) params.set('m', state.appMode);
  if (state.selection) params.set('sel', state.selection);
  // The open entry is written only in Learn mode: a link with `learn=` opens in Learn mode.
  if (state.appMode === 'learn' && state.learn) params.set('learn', state.learn);
  params.set('step', String(state.settings.step));
  params.set('detail', state.settings.detail);
  if (state.settings.language !== DEFAULT_SETTINGS.language) {
    params.set('lang', state.settings.language);
  }
  // Settings that are rarely changed are only written when they differ from the default.
  if (state.settings.labels !== DEFAULT_SETTINGS.labels) {
    params.set('lb', state.settings.labels ? '1' : '0');
  }
  if (state.settings.miniMap !== DEFAULT_SETTINGS.miniMap) {
    params.set('mm', '0');
  }
  if (state.settings.sky !== DEFAULT_SETTINGS.sky) params.set('sky', state.settings.sky);
  if (state.settings.ropesMode !== DEFAULT_SETTINGS.ropesMode) {
    params.set('mode', state.settings.ropesMode);
  }
  for (const [name, value] of boatParams(state)) params.set(name, value);
  for (const [name, value] of windModeParams(state)) params.set(name, value);
  for (const [name, value] of seaParams(state)) params.set(name, value);
  for (const [name, value] of engineParams(state)) params.set(name, value);
  for (const [name, value] of placeParams(state)) params.set(name, value);
  for (const [name, value] of clockParams(state)) params.set(name, value);
  if (state.harbour.fendersOut) params.set('fd', '1');
  for (const [name, value] of realisticParams(state.realistic)) params.set(name, value);
  for (const [name, value] of gennakerParams(state.gennaker)) params.set(name, value);
  if (state.picture !== null) params.set('pic', state.picture);
  if (state.picture === 'traveller' && state.travellerCarPct !== 0)
    params.set('tv', String(state.travellerCarPct));
  for (const [name, value] of goalParams(state.goal, state.settings)) params.set(name, value);
  const part = state.trip?.def.parts[state.trip.part];
  if (part) params.set('day', part.id);
  if (state.settings.debug) params.set('debug', '1');
  for (const [name, value] of dinghyParams(state)) params.set(name, value);
  // The dinghy has none of these things (M113): its link never carries their keys.
  if (isDinghy()) {
    for (const key of DINGHY_IGNORED_KEYS) params.delete(key);
    for (const [key, id] of URL_CONTROLS) if (!boatHasControl(id)) params.delete(key);
  }
  // Commas and colons need no escaping in a query (co=a5,b3 and ln=sp:2.55 stay readable).
  return `?${params.toString().replace(/%2C/g, ',').replace(/%3A/g, ':')}`;
}
