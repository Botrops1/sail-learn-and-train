/**
 * The speed picture's data (PHASE_DESKTOP2_SPEC 14.3): the curve for the wind and the sails as they
 * are, worked out a little in every frame while the picture shows, and what the learner has sailed,
 * kept on this device.
 */
import { boatHasControl } from '../model/boat';
import {
  NOT_SAILED,
  parseSailed,
  searchCurve,
  withSailed,
  type CurvePoint,
  type Sailed,
} from '../model/speedPicture';
import type { ZoneInput } from '../model/trimZone';
import { waveTrains } from '../model/waves';
import { wrap180 } from '../model/angles';
import type { AppState } from './store';
import { zonesMoved, type Zones } from './trimZones';
import { workFor } from './workSlice';

export const SAILED_KEY = 'sail-learn.sailed';

/** The part of a frame for the curve, which takes about a second in all: more while nothing shows. */
const FIRST = { share: 0.5, longestMs: 40 };
const AGAIN = { share: 0.2, longestMs: 4 };
/** Of a gusty wind the curve follows only a real change, kn. */
const WIND_CHANGE_KN = 2;
/** With both sails rolled in, the picture is that of the full sails. */
const ROLLED_IN_PCT = 5;

export interface SpeedCurve {
  points: readonly CurvePoint[];
  windKn: number;
}

export interface SpeedPictureData {
  /** Null while the first one is being worked out. */
  curve(): SpeedCurve | null;
  sailed(): Sailed;
  /** `wanted`: the picture shows. */
  frame(state: AppState, zones: Zones, wanted: boolean): void;
  /** What a finished run reached. */
  add(parts: readonly { twaDeg: number; share: number }[]): void;
  onChange(listener: () => void): void;
}

/** The boat as she is rigged, heading north, with the sheets where they make no difference. */
export function curveInput(state: AppState): ZoneInput {
  const { controls } = state;
  const rolledIn =
    controls.ctl_main_furl <= ROLLED_IN_PCT && controls.ctl_jib_furl <= ROLLED_IN_PCT;
  return {
    controls: {
      ...controls,
      ctl_mainsheet: 0,
      ctl_jib_sheet: 0,
      ...(rolledIn ? { ctl_main_furl: 100, ctl_jib_furl: 100 } : {}),
    },
    headingDeg: 0,
    windDirDeg: 0,
    twsKn: Math.round(state.wind.twsKn),
    gennaker: state.gennaker,
    trains: waveTrains(state.sea),
  };
}

export function createSpeedPicture(
  clock: () => number = () => performance.now(),
): SpeedPictureData {
  let sailed = read();
  let curve: SpeedCurve | null = null;
  let doneFor: ZoneInput | null = null;
  let work: Generator<undefined, void, undefined> | null = null;
  let lastFrameMs: number | null = null;
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach((listener) => listener());

  function add(parts: readonly { twaDeg: number; share: number }[]): void {
    const next = withSailed(sailed, parts);
    if (next === sailed) return;
    sailed = next;
    write(sailed);
    changed();
  }

  function* draw(input: ZoneInput): Generator<undefined, void, undefined> {
    const points = yield* searchCurve(input);
    curve = { points, windKn: input.twsKn };
    changed();
  }

  /** The wind counts from 2 kn on; everything else as for the green zones. */
  const moved = (then: ZoneInput, now: ZoneInput): boolean =>
    Math.abs(then.twsKn - now.twsKn) >= WIND_CHANGE_KN ||
    zonesMoved({ ...then, twsKn: now.twsKn }, now);

  return {
    curve: () => curve,
    sailed: () => sailed,
    add,
    frame(state, zones, wanted) {
      const nowMs = clock();
      const frameMs = lastFrameMs === null ? 0 : nowMs - lastFrameMs;
      lastFrameMs = nowMs;
      if (!boatHasControl('ctl_jib_sheet')) return;
      // Sailing freely counts too, wherever the green zones know the best speed.
      const { possibleKn, settledKn } = zones;
      if (state.exercise === null && possibleKn !== null && settledKn !== null && possibleKn > 0) {
        const twaDeg = wrap180(state.wind.dirDeg - state.boat.headingDeg);
        add([{ twaDeg, share: settledKn / possibleKn }]);
      }
      if (!wanted) return;
      const input = curveInput(state);
      if (doneFor === null || moved(doneFor, input)) {
        doneFor = input;
        work = draw(input);
      }
      if (work === null) return;
      const running = work;
      const { share, longestMs } = curve === null ? FIRST : AGAIN;
      workFor(clock, Math.min(longestMs, frameMs * share), () => {
        if (running.next().done) work = null;
        return work === null;
      });
    },
    onChange: (listener) => {
      listeners.add(listener);
    },
  };
}

function read(): Sailed {
  try {
    return parseSailed(globalThis.localStorage?.getItem(SAILED_KEY) ?? null);
  } catch {
    return NOT_SAILED;
  }
}

function write(sailed: Sailed): void {
  try {
    globalThis.localStorage?.setItem(SAILED_KEY, JSON.stringify(sailed));
  } catch {
    // Storage blocked: the picture keeps it until the page closes.
  }
}
