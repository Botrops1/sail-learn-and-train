/**
 * When the green zones are worked out (PHASE_DESKTOP_SPEC 7.3). The search itself is
 * `src/model/trimZone.ts`; here it is spread over frames and started again when the wind, the
 * course or a rope has changed enough to move a zone.
 */
import { wrap180 } from '../model/angles';
import { boatHasControl, isDinghy } from '../model/boat';
import { engineThrustN } from '../model/engine';
import {
  searchPossibleKn,
  searchZone,
  type TrimZone,
  type ZoneInput,
  type ZoneSheet,
} from '../model/trimZone';
import { waveTrains } from '../model/waves';
import { capsized, type AppState } from './store';

/** What moves a zone: this much more or less wind, this much of a turn, this much of another rope. */
const WIND_CHANGE_KN = 1;
const TURN_DEG = 3;
const ROPE_PCT = 2;
/** At most five searches a second. */
const SEARCH_GAP_MS = 200;
/**
 * Of every frame about this part goes into the search (3 ms at 60 frames a second), more on a slow
 * machine, whose frames are long anyway. A round of settling, the smallest step, takes under 1 ms.
 */
const FRAME_SHARE = 0.2;
/** A longer frame than this counts as this long: the browser tab was away, ms. */
const LONGEST_FRAME_MS = 100;
/** Below this wind the sails hang and no setting is better than another, kn. */
const MIN_WIND_KN = 2;

export interface Zones {
  ctl_mainsheet: TrimZone | null;
  ctl_jib_sheet: TrimZone | null;
  /** The speed with both sheets at their best, kn. */
  possibleKn: number | null;
}
export const NO_ZONES: Zones = { ctl_mainsheet: null, ctl_jib_sheet: null, possibleKn: null };

/** Pure: what the search needs, or null while the sails do not decide how fast she goes. */
export function zoneInput(state: AppState): ZoneInput | null {
  if (state.boat.mode !== 'sailing' || state.wind.twsKn < MIN_WIND_KN) return null;
  if (engineThrustN(state.engine) !== 0) return null;
  if (state.lines.lines.length > 0 || state.anchor.phase !== 'stowed') return null;
  if (capsized(state) || Object.keys(state.contact.touching).length > 0) return null;
  const { sit, boardPct, outhaulPct } = state.dinghy;
  return {
    controls: state.controls,
    headingDeg: state.boat.headingDeg,
    windDirDeg: state.wind.dirDeg,
    twsKn: state.wind.twsKn,
    gennaker: state.gennaker,
    trains: waveTrains(state.sea),
    ...(isDinghy() ? { dinghy: { sit, boardPct, outhaulPct } } : {}),
  };
}

/** Pure: `now` differs so much from what the zones were worked out for that they may have moved. */
export function zonesMoved(then: ZoneInput, now: ZoneInput): boolean {
  if (Math.abs(then.twsKn - now.twsKn) >= WIND_CHANGE_KN) return true;
  const twa = (input: ZoneInput) => wrap180(input.windDirDeg - input.headingDeg);
  if (Math.abs(wrap180(twa(then) - twa(now))) >= TURN_DEG) return true;
  if (then.gennaker !== now.gennaker) return true;
  const { sit, boardPct, outhaulPct } = now.dinghy ?? {};
  if (
    then.dinghy?.sit !== sit ||
    then.dinghy?.boardPct !== boardPct ||
    then.dinghy?.outhaulPct !== outhaulPct
  )
    return true;
  return SAIL_CONTROLS.some((id) => Math.abs(then.controls[id] - now.controls[id]) >= ROPE_PCT);
}

const SAIL_CONTROLS = [
  'ctl_mainsheet',
  'ctl_jib_sheet',
  'ctl_vang',
  'ctl_topping_lift',
  'ctl_main_furl',
  'ctl_jib_furl',
  'ctl_gennaker_sheet',
  'ctl_gennaker_sock',
] as const;

export interface TrimZones {
  /** The zones as last worked out; all null while there are none. */
  now(): Zones;
  /** One step of the work; `wanted`: something on the page shows the zones. */
  frame(state: AppState, nowMs: number, wanted: boolean): void;
  onChange(listener: (zones: Zones) => void): void;
}

/** `clock`: real milliseconds, for the share of a frame. */
export function createTrimZones(clock: () => number = () => performance.now()): TrimZones {
  let zones = NO_ZONES;
  /** What `zones` was worked out for, and the search under way. */
  let doneFor: ZoneInput | null = null;
  let search: Generator<undefined, void, undefined> | null = null;
  let startedMs = -Infinity;
  let lastFrameMs: number | null = null;
  const listeners = new Set<(zones: Zones) => void>();
  const show = (next: Zones) => {
    zones = next;
    for (const listener of listeners) listener(zones);
  };

  function* work(input: ZoneInput): Generator<undefined, void, undefined> {
    function* zone(sheet: ZoneSheet): Generator<undefined, TrimZone | null, undefined> {
      return boatHasControl(sheet) ? yield* searchZone(input, sheet) : null;
    }
    const main = yield* zone('ctl_mainsheet');
    show({ ...zones, ctl_mainsheet: main });
    const jib = yield* zone('ctl_jib_sheet');
    show({ ...zones, ctl_jib_sheet: jib });
    const possibleKn = main || jib ? yield* searchPossibleKn(input, main, jib) : null;
    show({ ...zones, possibleKn });
  }

  return {
    now: () => zones,
    frame(state, nowMs, wanted) {
      const frameMs = lastFrameMs === null ? 0 : Math.min(LONGEST_FRAME_MS, nowMs - lastFrameMs);
      lastFrameMs = nowMs;
      const input = wanted ? zoneInput(state) : null;
      if (input === null) {
        search = null;
        doneFor = null;
        if (zones !== NO_ZONES) show(NO_ZONES);
        return;
      }
      if (search === null) {
        if (doneFor && !zonesMoved(doneFor, input)) return;
        if (nowMs - startedMs < SEARCH_GAP_MS) return;
        startedMs = nowMs;
        doneFor = input;
        search = work(input);
      }
      const until = clock() + frameMs * FRAME_SHARE;
      do {
        if (search.next().done) search = null;
      } while (search !== null && clock() < until);
    },
    onChange: (listener) => {
      listeners.add(listener);
    },
  };
}
