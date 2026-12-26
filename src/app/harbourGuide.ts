import { rollerPoint, scopeNeededM } from '../model/anchor';
import { area } from '../model/area';
import { boat } from '../model/boat';
import { exerciseDef } from '../model/exercises';
import { fenderHintShown } from '../model/harbour';
import { pointToMap } from '../model/lowSpeed';
import {
  BAY_LINE_CODES,
  canTake,
  isLineCode,
  MARINA_LINE_CODES,
  mooringOf,
  takeGapM,
  type LineCode,
  type LinesInputs,
} from '../model/mooringLines';
import { placeKind } from '../model/places';
import { depthAt } from '../model/seabed';
import { consoleTargets } from './consoleTargets';
import { barShown } from './exerciseBar';
import type { AppState } from './store';

/**
 * What the harbour card of the console shows and suggests (PHASE_CONSOLE_SPEC 15), pure: the parts
 * of the place, which of them glow as the next step, and where the needles of its gauges stand.
 */
export type GearPart = 'fenders' | 'anchor' | LineCode;

/** What the learner just did by hand: the guide does not suggest undoing it. */
export interface GuideMemo {
  /** Lines let go here, until the boat has been out of their reach. */
  letGo: ReadonlySet<LineCode>;
  /** The chain was last pulled in, not let out. */
  heaving: boolean;
}

export const NO_MEMO: GuideMemo = { letGo: new Set(), heaving: false };

/** The fenders are suggested from this many boat lengths off our berth. */
const BERTH_NEAR_LENGTHS = 4;

export function linesInputs(state: AppState): LinesInputs {
  return {
    lines: state.lines,
    boat: state.boat,
    harbour: state.harbour,
    geometry: mooringOf(state.harbour),
    engine: state.engine,
    area,
  };
}

/** The lines of the place she is in: the marina's three, the bay's two, none in open water. */
export function linesHere(state: AppState): readonly LineCode[] {
  if (state.harbour.place === 'bay') return BAY_LINE_CODES;
  return placeKind(state.harbour.place) === 'marina' ? MARINA_LINE_CODES : [];
}

/** The depth the scope check uses: at the anchor on the bottom, under the roller otherwise. */
export function chainDepthM(state: AppState): number {
  const { anchor } = state;
  if (anchor.phase === 'bottom' || anchor.phase === 'set') {
    return depthAt(anchor.eastM, anchor.northM);
  }
  const roller = rollerPoint();
  const [east, north] = pointToMap(state.boat, roller.x, roller.z);
  return depthAt(east, north);
}

/** The chain the rules ask for here, metres (PT-31). */
export function chainNeededM(state: AppState): number {
  return scopeNeededM(chainDepthM(state), state.controls.ctl_wind_speed);
}

/**
 * The chain to let out here, metres: what the rules ask for, but in strong wind no more than she
 * can let out (the captain stops there too). Null where the water is too deep for her chain even in
 * a light wind.
 */
export function chainAimM(state: AppState): number | null {
  if (scopeNeededM(chainDepthM(state), 0) > boat.physics.anchor.chainLengthM) return null;
  return Math.min(chainNeededM(state), boat.captain.maxChainM);
}

/** Whether more chain is to be let out here. */
function chainShort(state: AppState): boolean {
  const aimM = chainAimM(state);
  return aimM !== null && state.anchor.chainOutM < aimM;
}

export type ChainCheck =
  /** `allOut`: the rules ask for more than she can let out, and all of that is out. */
  | { id: 'enough' | 'allOut' | 'deep'; needM: number }
  /** `moreAll`: `moreM` more is all she can let out, and still less than the rules ask for. */
  | { id: 'more' | 'moreAll'; needM: number; moreM: number };

/** What the Anchor section says about the chain (PT-31). */
export function chainCheck(state: AppState): ChainCheck {
  const { chainOutM } = state.anchor;
  const needM = chainNeededM(state);
  const aimM = chainAimM(state);
  if (chainOutM >= needM) return { id: 'enough', needM };
  if (aimM === null) return { id: 'deep', needM };
  if (chainOutM >= aimM) return { id: 'allOut', needM };
  return { id: aimM < needM ? 'moreAll' : 'more', needM, moreM: Math.ceil(aimM - chainOutM) };
}

/** Whether the step is to let chain out, so that half of the lever glows (`glow` from `nextGear`). */
export function chainOutNext(state: AppState, glow: readonly GearPart[]): boolean {
  if (!glow.includes('anchor') || state.exercise) return false;
  if (state.goal?.advice && !state.goal.done) return state.goal.advice.act.windlass === 'down';
  return chainShort(state);
}

/** Whether a line is tied or on its way (the crew walks or swims with it). */
function busy(state: AppState, code: LineCode): boolean {
  return (
    state.lines.crew?.code === code ||
    state.lines.lines.some((candidate) => candidate.code === code)
  );
}

/** The parts the step of a running exercise needs; an exercise that is not running needs none. */
function exerciseGear(state: AppState): GearPart[] {
  const run = state.exercise;
  const def = run ? exerciseDef(run.id) : undefined;
  if (!run || !def || !barShown(state)) return [];
  return consoleTargets(def, run.step, state.settings.ropesMode).flatMap((target): GearPart[] => {
    if (target === 'fenders') return ['fenders'];
    if (target === 'windlass') return ['anchor'];
    const code = target.startsWith('line:') ? target.slice(5) : '';
    return isLineCode(code) ? [code] : [];
  });
}

/**
 * The parts that glow, the first one first. In an exercise: what its step needs. On the way to a goal it is what the captain asks for and
 * nothing else, so the two never disagree. Without a goal: more chain while the anchor needs it; in
 * the marina the fenders, then the stern lines in reach, then the lazy line; in the bay the buoy; at
 * sea the fenders that still hang out.
 */
export function nextGear(state: AppState, memo: GuideMemo = NO_MEMO): GearPart[] {
  const { anchor, goal, harbour } = state;
  if (state.exercise) return exerciseGear(state);
  if (anchor.alarm || anchor.dragging) return ['anchor'];
  if (goal?.advice && !goal.done) {
    const { act } = goal.advice;
    if (act.fenders !== undefined && act.fenders !== harbour.fendersOut) return ['fenders'];
    const line = act.letGo ?? act.take ?? act.tighten;
    if (line) return [line];
    return act.windlass === 'down' || act.windlass === 'up' ? ['anchor'] : [];
  }
  if (anchor.phase !== 'stowed') {
    return !memo.heaving && chainShort(state) ? ['anchor'] : [];
  }
  const inputs = linesInputs(state);
  const ready = (code: LineCode) =>
    !busy(state, code) && !memo.letGo.has(code) && canTake(code, inputs).ok;
  const kind = placeKind(harbour.place);
  if (kind === 'marina') {
    const near = takeGapM('ll', inputs);
    const tied = busy(state, 'sp') || busy(state, 'ss');
    if (!harbour.fendersOut && !tied && near !== null) {
      if (near.distanceM <= BERTH_NEAR_LENGTHS * boat.dimensions.loa) return ['fenders'];
    }
    const stern = (['sp', 'ss'] as const).filter(ready);
    if (stern.length > 0) return stern;
    return ready('ll') ? ['ll'] : [];
  }
  if (harbour.place === 'bay') return ready('bl') ? ['bl'] : [];
  return fenderHintShown(harbour, state.boat.mode) ? ['fenders'] : [];
}

export type PullZone = 'slack' | 'holding' | 'tight';

/** Where the zones of the pull gauge end, as shares of its length. */
export const PULL_ZONES = { slack: 0.18, holding: 0.78 } as const;
/** Slack up to this share of what two crew pull by hand; the gauge's end is this many times that pull. */
const SLACK_SHARE = 0.05;
const FULL_SCALE = 5;

/**
 * A line's pull on its gauge: slack, holding, or tight (more than the crew can pull by hand, so
 * Tighten does nothing), and the needle's place from 0 to 1.
 */
export function pullGauge(tensionN: number): { zone: PullZone; at: number } {
  const share = tensionN / boat.physics.lines.crewPullN;
  const { slack, holding } = PULL_ZONES;
  if (share < SLACK_SHARE) return { zone: 'slack', at: (slack / 2) * (1 + share / SLACK_SHARE) };
  // Just under hand tight counts as tight: the length that gives it is found with float noise.
  if (share < 1 - 1e-5) {
    return {
      zone: 'holding',
      at: slack + ((holding - slack) * (share - SLACK_SHARE)) / (1 - SLACK_SHARE),
    };
  }
  const over = Math.min(1, Math.max(0, (share - 1) / (FULL_SCALE - 1)));
  return { zone: 'tight', at: holding + 0.03 + (1 - holding - 0.05) * over };
}

/**
 * The chain on its gauge: how much is out and from where it is enough, as shares of all the chain;
 * `enough` is null where the water is too deep for it. `all`: the rules ask for more than she can
 * let out, so `aimM` is all of that.
 */
export function chainGauge(state: AppState): {
  out: number;
  enough: number | null;
  aimM: number;
  all: boolean;
} {
  const lengthM = boat.physics.anchor.chainLengthM;
  const needM = chainNeededM(state);
  const aim = chainAimM(state);
  const aimM = Math.ceil(aim ?? needM);
  return {
    out: Math.min(1, state.anchor.chainOutM / lengthM),
    enough: aim === null ? null : aimM / lengthM,
    aimM,
    all: aim !== null && aim < needM,
  };
}

/** The way the captain asks that thruster to push now, on the way to a goal; 0 once it does. */
export function nextPush({ goal, thrusters }: AppState, which: 'bow' | 'stern'): -1 | 0 | 1 {
  const asked = goal && !goal.done ? (goal.advice?.act[which] ?? 0) : 0;
  return asked === thrusters[which] ? 0 : asked;
}
