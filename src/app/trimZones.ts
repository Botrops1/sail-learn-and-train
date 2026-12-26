/**
 * When the green zones are worked out (PHASE_DESKTOP_SPEC 7.3). The search itself is
 * `src/model/trimZone.ts`; here it is spread over frames and started again when the wind, the
 * course or a rope has changed enough to move a zone.
 */
import { wrap180 } from '../model/angles';
import { boatHasControl, isDinghy } from '../model/boat';
import type { ControlId } from '../model/controls';
import { engineThrustN } from '../model/engine';
import {
  searchPossibleKn,
  searchSettled,
  searchZone,
  type TrimZone,
  type ZoneInput,
  type ZoneSheet,
} from '../model/trimZone';
import { isTorn } from '../model/trim';
import { waveTrains } from '../model/waves';
import { capsized, type AppState } from './store';
import { workFor } from './workSlice';

/** What moves a zone: this much more or less wind, this much of a turn, this much of another rope. */
const WIND_CHANGE_KN = 1;
const TURN_DEG = 3;
const ROPE_PCT = 2;
/** And this much higher or lower waves, as a share. */
const WAVES_SHARE = 0.1;
/** At most five searches a second. */
const SEARCH_GAP_MS = 200;
/**
 * Of every frame this part goes into the search, and never more than `LONGEST_SLICE_MS`: a slow
 * machine gets its zones later, not longer frames. A round of settling, the smallest step, takes
 * under 1 ms.
 */
const FRAME_SHARE = 0.2;
const LONGEST_SLICE_MS = 2;
/** Below this wind the sails hang and no setting is better than another, kn. */
const MIN_WIND_KN = 2;

export interface Zones {
  ctl_mainsheet: TrimZone | null;
  ctl_jib_sheet: TrimZone | null;
  /** The speed with both sheets at their best, kn. */
  possibleKn: number | null;
  /** The speed she settles at as she is trimmed now, kn. */
  settledKn: number | null;
  /**
   * The last search that came to its end: the course, and the share of the possible speed that the
   * ropes allowed there. Null: she heeled too far, or no speed is possible.
   */
  sailed: { twaDeg: number; share: number } | null;
}
export const NO_ZONES: Zones = {
  ctl_mainsheet: null,
  ctl_jib_sheet: null,
  possibleKn: null,
  settledKn: null,
  sailed: null,
};

/** Pure: the zone of a control: only the two sheets have one, and not where any setting is as good. */
export function zoneOf(zones: Zones, id: ControlId | null | undefined): TrimZone | null {
  if (id !== 'ctl_mainsheet' && id !== 'ctl_jib_sheet') return null;
  const zone = zones[id satisfies ZoneSheet];
  return zone === null || zone.kind === 'any' ? null : zone;
}

/** Pure: a setting inside its zone (the ends belong to it). */
export function inZone(zone: TrimZone | null, value: number): boolean {
  return zone !== null && value >= zone.from - 0.5 && value <= zone.to + 0.5;
}

/** Pure: what the search needs, or null while the sails do not decide how fast she goes. */
export function zoneInput(state: AppState): ZoneInput | null {
  if (state.boat.mode !== 'sailing' || state.wind.twsKn < MIN_WIND_KN) return null;
  if (engineThrustN(state.engine) !== 0) return null;
  if (state.lines.lines.length > 0 || state.anchor.phase !== 'stowed') return null;
  if (capsized(state) || Object.keys(state.contact.touching).length > 0) return null;
  const { sit, boardPct, outhaulPct } = state.dinghy;
  const torn = { main: isTorn(state.sailDamage, 'main'), jib: isTorn(state.sailDamage, 'jib') };
  return {
    controls: state.controls,
    headingDeg: state.boat.headingDeg,
    windDirDeg: state.wind.dirDeg,
    twsKn: state.wind.twsKn,
    gennaker: state.gennaker,
    trains: waveTrains(state.sea),
    ...(isDinghy() ? { dinghy: { sit, boardPct, outhaulPct } } : {}),
    ...(torn.main || torn.jib
      ? { damage: { main: torn.main ? 1 : 0, jib: torn.jib ? 1 : 0 } }
      : {}),
  };
}

const waveHeight = (input: ZoneInput): number =>
  (input.trains ?? []).reduce((sum, train) => sum + train.amplitudeM, 0);

/** Pure: `now` differs so much from what the zones were worked out for that they may have moved. */
export function zonesMoved(then: ZoneInput, now: ZoneInput): boolean {
  if (Math.abs(then.twsKn - now.twsKn) >= WIND_CHANGE_KN) return true;
  const twa = (input: ZoneInput) => wrap180(input.windDirDeg - input.headingDeg);
  if (Math.abs(wrap180(twa(then) - twa(now))) >= TURN_DEG) return true;
  if (then.gennaker !== now.gennaker) return true;
  if (then.damage?.main !== now.damage?.main || then.damage?.jib !== now.damage?.jib) return true;
  const [before, after] = [waveHeight(then), waveHeight(now)];
  if (Math.abs(before - after) > WAVES_SHARE * Math.max(before, after)) return true;
  const { sit, boardPct, outhaulPct } = now.dinghy ?? {};
  if (
    then.dinghy?.sit !== sit ||
    then.dinghy?.boardPct !== boardPct ||
    then.dinghy?.outhaulPct !== outhaulPct
  )
    return true;
  return SAIL_CONTROLS.some((id) => Math.abs(then.controls[id] - now.controls[id]) >= ROPE_PCT);
}

/** The ropes that shape the sails. */
export const SAIL_CONTROLS = [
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
    const { kn: settledKn, tooFar } = yield* searchSettled(input);
    show({ ...zones, settledKn });
    const main = yield* zone('ctl_mainsheet');
    show({ ...zones, ctl_mainsheet: main });
    const jib = yield* zone('ctl_jib_sheet');
    show({ ...zones, ctl_jib_sheet: jib });
    const possibleKn = main || jib ? yield* searchPossibleKn(input, main, jib) : null;
    const sailed =
      possibleKn !== null && possibleKn > 0 && !tooFar
        ? { twaDeg: wrap180(input.windDirDeg - input.headingDeg), share: settledKn / possibleKn }
        : null;
    show({ ...zones, possibleKn, sailed });
  }

  return {
    now: () => zones,
    frame(state, nowMs, wanted) {
      const frameMs = lastFrameMs === null ? 0 : nowMs - lastFrameMs;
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
      const running = search;
      workFor(clock, Math.min(LONGEST_SLICE_MS, frameMs * FRAME_SHARE), () => {
        if (running.next().done) search = null;
        return search === null;
      });
    },
    onChange: (listener) => {
      listeners.add(listener);
    },
  };
}
