import { mpsToKn, wrap180, wrap360 } from '../model/angles';
import { boat } from '../model/boat';
import type { ControlId, Controls } from '../model/controls';
import { bearing, clearWay, distance, goPoint, type Point } from '../model/route';
import type { LineCode } from '../model/mooringLines';
import { exitOf, type GoalLeg, type GoalMemo, type GoalState } from './goal';
import type { AppState } from './store';

/**
 * What the captain says on the way to the goal (PHASE_GOAL_SPEC 7, 8.4), pure: one instruction at a
 * time, the first rule that applies. `act` is the same instruction as data; the bubble makes the
 * words from `id` and `params`. The numbers are the boat's `captain` block, read at call time.
 */
export const ADVICE_IDS = [
  'arrived',
  'noWay',
  'leaveMarina',
  'clearPropeller',
  'engineOn',
  'letGoLazy',
  'letGoPort',
  'letGoStarboard',
  'fendersIn',
  'turnOnSpot',
  'motorOut',
  'irons',
  'fallOff',
  'steerLand',
  'reefMain',
  'easeJibToRoll',
  'reefJib',
  'jibAway',
  'headUp',
  'mainAway',
  'motorOn',
  'gybePrepare',
  'gybe',
  'tack',
  'gainSpeed',
  'steer',
  'meet',
  'mainOut',
  'jibOut',
  'easeMain',
  'trimMain',
  'easeJib',
  'trimJib',
  'leverZero',
  'engineOff',
  'good',
] as const;
export type AdviceId = (typeof ADVICE_IDS)[number];

/**
 * What the instruction asks for. A field that is absent means "leave it as it is"; an absent `bow`
 * or `stern` means that thruster is let go.
 */
export interface AdviceAct {
  /** Hold this heading, degrees. */
  steer?: number;
  /** Hold the wheel here, degrees of rudder. */
  rudder?: number;
  controls?: Partial<Record<ControlId, number>>;
  engine?: 'start' | 'stop';
  /** The engine lever, % (+ ahead). */
  lever?: number;
  /** The mooring line to let go. */
  letGo?: LineCode;
  /** The fenders out, or in. */
  fenders?: boolean;
  /** The thrusters: that end to starboard (1) or to port (-1). */
  bow?: -1 | 0 | 1;
  stern?: -1 | 0 | 1;
}
export interface Advice {
  id: AdviceId;
  act: AdviceAct;
  params: Record<string, number | string>;
  /** Shown at once, without waiting for the last text's time to be up. */
  urgent: boolean;
}

const URGENT: ReadonlySet<AdviceId> = new Set<AdviceId>([
  'clearPropeller',
  'turnOnSpot',
  'irons',
  'steerLand',
  'tack',
  'gybe',
  'reefMain',
  'easeJibToRoll',
  'reefJib',
]);
const STEERING: ReadonlySet<string> = new Set<AdviceId>(['steer', 'meet', 'tack', 'gybe']);

const at = (s: AppState): Point => [s.boat.eastM, s.boat.northM];

/** A row of the `sheets` and `reef` tables: from (° or kn), main, jib (%). */
type Row = [number, number, number];
const rows = (table: number[][]) => table as Row[];

/** Column `col`, linear between the rows by column 0, clamped at both ends. */
function lerp(table: number[][], x: number, col: 1 | 2): number {
  const [first, ...rest] = rows(table) as [Row, ...Row[]];
  let before = first;
  if (x <= before[0]) return before[col];
  for (const row of rest) {
    if (x <= row[0]) {
      return before[col] + ((x - before[0]) / (row[0] - before[0])) * (row[col] - before[col]);
    }
    before = row;
  }
  return before[col];
}
const to5 = (x: number) => Math.round(x / 5) * 5;

/** The sheet settings (%) for a true wind angle and wind speed. */
export function sheetFor(
  twa: number,
  twsKn: number,
  jibFurlPct: number,
): { main: number; jib: number } {
  const C = boat.captain;
  const a = Math.abs(twa);
  const ease = twsKn >= C.strongWindKn && a < 100 ? C.strongMainEasePct : 0;
  return {
    main: to5(lerp(C.sheets, a, 1) + ease),
    jib: Math.min(jibFurlPct < 90 ? C.rolledJibMaxPct : 100, to5(lerp(C.sheets, a, 2))),
  };
}

/** How much sail to carry (% out). `mainNow`: a reef taken is kept until the wind is `reefBackKn` below its row. */
export function reefFor(twsKn: number, mainNow: number): { main: number; jib: number } {
  const C = boat.captain;
  let sail = { main: 100, jib: 100 };
  for (const [fromKn, main, jib] of rows(C.reef)) {
    if (twsKn >= fromKn - (mainNow <= main && fromKn > 0 ? C.reefBackKn : 0)) sail = { main, jib };
  }
  return sail;
}

/** The heading that follows the plan: to the leg's end, never closer to the wind than 48°, nor deeper than 160°. */
function wantHeading(s: AppState, g: GoalState, l: GoalLeg): number {
  const C = boat.captain;
  const b = bearing(at(s), l.to);
  if (l.kind === 'motor' || g.memo.calm) return b;
  const twa = wrap180(g.windDeg - b);
  const a = Math.abs(twa);
  const side =
    l.kind === 'reach'
      ? Math.sign(twa) || 1
      : Math.sign(wrap180(g.windDeg - bearing(l.from, l.to)));
  if (a < C.upwindTwaDeg - 2) return wrap360(g.windDeg - side * (C.upwindTwaDeg - 2));
  if (a > C.downwindTwaDeg + 5) return wrap360(g.windDeg - side * (C.downwindTwaDeg + 5));
  return b;
}

/** Which way to turn, by how much and to where; the shown figures stay until they are 10° out. */
function turnParams(
  g: GoalState,
  id: AdviceId,
  err: number,
  want: number,
): Record<string, number | string> {
  const side = err >= 0 ? 'starboard' : 'port';
  const deg = Math.max(5, to5(Math.abs(err)));
  const old = g.advice?.id === id ? g.advice.params : null;
  if (old && old.side === side && Math.abs(deg - Number(old.deg)) < 10) {
    return { side, deg: old.deg as number, hdg: old.hdg as string };
  }
  return { side, deg, hdg: String(to5(want) % 360).padStart(3, '0') };
}

/** What comes at the end of this leg, and in how many minutes. */
function nextParams(s: AppState, g: GoalState, l: GoalLeg): Record<string, number | string> {
  const next = g.legs[g.leg + 1];
  const min = Math.min(99, Math.round(distance(at(s), l.to) / Math.max(0.5, s.boat.speedMps) / 60));
  if (!next) return { turn: 'goal', min };
  const a = wrap180(g.windDeg - bearing(l.from, l.to));
  const b = wrap180(g.windDeg - bearing(next.from, next.to));
  if (Math.sign(a) === Math.sign(b)) return { turn: 'turn', min };
  return { turn: Math.abs(a) + Math.abs(b) < 180 ? 'tack' : 'gybe', min };
}

type Draft = Omit<Advice, 'urgent'> & { side?: 1 | -1 };

const signOf = (x: number): -1 | 0 | 1 => Math.sign(x) as -1 | 0 | 1;

/** The lines that hold her in the berth, in the order they are let go. */
const LET_GO: readonly (readonly [LineCode, AdviceId])[] = [
  ['ll', 'letGoLazy'],
  ['sp', 'letGoPort'],
  ['ss', 'letGoStarboard'],
];
const CLEAR_PROPELLER: Draft = { id: 'clearPropeller', act: {}, params: {} };
const FENDERS_IN: Draft = { id: 'fendersIn', act: { fenders: false }, params: {} };
const engineOn = (why: 'marina' | 'park' | 'calm' | 'narrow'): Draft => ({
  id: 'engineOn',
  act: { engine: 'start' },
  params: { why },
});

/** Out of the marina under engine, point by point (PHASE_GOAL_SPEC 8.4). */
function leaveMarina(s: AppState, g: GoalState, exit: Point[]): Draft {
  if (exit.length === 1) return { id: 'leaveMarina', act: {}, params: {} };
  if (s.lines.fouled) return CLEAR_PROPELLER;
  if (!s.engine.running) return engineOn('marina');
  for (const [code, id] of LET_GO) {
    if (s.lines.lines.some((l) => l.code === code)) return { id, act: { letGo: code }, params: {} };
  }
  if (g.memo.exit >= 3 && s.harbour.fendersOut) return FENDERS_IN;
  const steer = bearing(at(s), exit[g.memo.exit] as Point);
  const e = wrap180(steer - s.boat.headingDeg);
  const { speedMps } = s.boat;
  if (g.memo.exit > 0 && Math.abs(e) > (g.memo.last === 'turnOnSpot' ? 8 : 35)) {
    return {
      id: 'turnOnSpot',
      act: { steer, lever: speedMps > 1.1 ? 0 : 20, bow: signOf(e), stern: signOf(-e) },
      params: { side: e >= 0 ? 'starboard' : 'port' },
    };
  }
  const lever = Math.abs(e) > 40 ? 20 : 30;
  return {
    id: 'motorOut',
    act: { steer, lever, bow: Math.abs(e) > 4 && speedMps < 1 ? signOf(e) : 0 },
    params: { ...turnParams(g, 'motorOut', e, steer), pct: lever },
  };
}

/** Open water into the wind, to roll the mainsail in or out head to wind. */
const clearUpwind = (s: AppState, m: number): boolean =>
  clearWay(at(s), goPoint(at(s), s.wind.dirDeg, m), 20);

/** Towards the wind under engine, before the mainsail is rolled away (`furl`) or out (`set`). */
function headUp(s: AppState, g: GoalState, steer: number, why: 'furl' | 'set'): Draft {
  const params = turnParams(g, 'headUp', wrap180(steer - s.boat.headingDeg), steer);
  return { id: 'headUp', act: { steer, lever: 30 }, params: { ...params, pct: 30, why } };
}

/** Along the way under engine: the sails away, then ahead (PHASE_GOAL_SPEC 8.4). */
function motorAlong(s: AppState, g: GoalState, want: number): Draft {
  const c = s.controls;
  const wind = wrap360(s.wind.dirDeg);
  if (s.lines.fouled) return CLEAR_PROPELLER;
  if (!s.engine.running) return engineOn(g.memo.calm ? 'calm' : 'narrow');
  if (c.ctl_jib_furl > 5) {
    return c.ctl_jib_sheet < 95
      ? { id: 'easeJibToRoll', act: { controls: { ctl_jib_sheet: 100 } }, params: { pct: 100 } }
      : { id: 'jibAway', act: { controls: { ctl_jib_furl: 0 } }, params: {} };
  }
  if (c.ctl_main_furl > 5) {
    const room = clearUpwind(s, 120);
    const abs = Math.abs(wrap180(wind - s.boat.headingDeg));
    if (room && abs > 30 && g.memo.last !== 'mainAway') return headUp(s, g, wind, 'furl');
    // Land close to windward: the sail is rolled away on the way she goes.
    return {
      id: 'mainAway',
      act: { controls: { ctl_main_furl: 0 }, steer: room ? wind : want, lever: 25 },
      params: { pct: 25 },
    };
  }
  const lever = boat.captain.cruiseLeverPct;
  return {
    id: 'motorOn',
    act: { steer: want, lever },
    params: { ...turnParams(g, 'motorOn', wrap180(want - s.boat.headingDeg), want), pct: lever },
  };
}

/** The rules of PHASE_GOAL_SPEC 7.3 and 8.4, in their order. */
function choose(s: AppState, g: GoalState): Draft {
  if (g.done) return { id: 'arrived', act: {}, params: {} };
  const leg = g.legs[g.leg];
  if (!leg) return { id: 'noWay', act: {}, params: {} };
  const exit = exitOf(s);
  if (exit && !g.memo.out) return leaveMarina(s, g, exit);
  if (exit && s.harbour.fendersOut) return FENDERS_IN;
  const C = boat.captain;
  const c = s.controls;
  const { last } = g.memo;
  const motor = leg.kind === 'motor' || g.memo.calm;
  const engine = s.engine;
  const pushing = engine.running && engine.leverPct > 10;
  const heading = s.boat.headingDeg;
  const wind = s.wind.dirDeg;
  const v = mpsToKn(s.boat.speedMps);
  const twa = wrap180(wind - heading);
  const abs = Math.abs(twa);
  const want = wantHeading(s, g, leg);
  const err = wrap180(want - heading);
  const wantTwa = wrap180(wind - want);
  const reef = reefFor(g.twsKn, c.ctl_main_furl);
  const tackMin = g.twsKn < C.tackMinKn.lightBelowKn ? C.tackMinKn.light : C.tackMinKn.normal;
  const sail = (id: AdviceId, controls: Partial<Controls>, pct: number): Draft => ({
    id,
    act: { controls },
    params: { pct },
  });
  const turn = (id: AdviceId): Draft => ({
    id,
    act: { steer: want },
    params: turnParams(g, id, err, want),
  });
  const awayFromWind = wrap360(wind - Math.sign(twa) * 65);

  // Stopped with the bow in the wind, then out of it and gaining speed; not under engine.
  const bySail = !pushing && !motor;
  if (bySail && ((v < 1 && abs < 35) || (last === 'irons' && abs < 45 && v < 2))) {
    const side = last === 'irons' ? g.memo.side : twa >= 0 ? 1 : -1;
    return {
      id: 'irons',
      act: { rudder: side * 30, controls: { ctl_mainsheet: 60, ctl_jib_sheet: 60 } },
      params: { side: side > 0 ? 'starboard' : 'port' },
      side,
    };
  }
  if (bySail && (last === 'irons' || last === 'fallOff') && v < tackMin) {
    const sheets = sheetFor(65, g.twsKn, c.ctl_jib_furl);
    const controls = { ctl_mainsheet: sheets.main, ctl_jib_sheet: sheets.jib };
    return {
      id: 'fallOff',
      act: v < 0.2 ? { rudder: 0, controls } : { steer: awayFromWind, controls },
      params: {},
    };
  }

  // Land or a rock ahead.
  if (
    s.boat.speedMps > 0.5 &&
    Math.abs(err) > C.steerOnDeg &&
    Math.sign(wantTwa) === Math.sign(twa)
  ) {
    const ahead = Math.max(C.landAheadMinM, s.boat.speedMps * C.landAheadS);
    if (!clearWay(at(s), goPoint(at(s), heading, ahead), C.landAheadClearM)) {
      return turn('steerLand');
    }
  }

  // Under engine; then the mainsail out again, before the engine stops.
  if (motor) return motorAlong(s, g, want);
  if (engine.running && c.ctl_main_furl < 20) {
    if (abs > 35 && last !== 'mainOut' && clearUpwind(s, 150)) {
      return headUp(s, g, wrap360(wind - Math.sign(twa) * 25), 'set');
    }
    const { main } = reefFor(g.twsKn, 100);
    return sail('mainOut', { ctl_main_furl: main, ctl_mainsheet: 30 }, main);
  }

  // Less sail.
  if (c.ctl_main_furl > reef.main + 8) {
    return sail('reefMain', { ctl_main_furl: reef.main }, reef.main);
  }
  if (c.ctl_jib_furl > reef.jib + 8) {
    return c.ctl_jib_sheet < 95
      ? sail('easeJibToRoll', { ctl_jib_sheet: 100 }, 100)
      : sail('reefJib', { ctl_jib_furl: reef.jib }, reef.jib);
  }

  // Steering.
  const steering = last !== null && STEERING.has(last);
  if (Math.abs(err) > (steering ? C.steerOffDeg : C.steerOnDeg)) {
    const cross = Math.sign(wantTwa) !== Math.sign(twa) && Math.abs(err) > C.steerOnDeg;
    const via = cross ? (abs + Math.abs(wantTwa) < 180 ? 'tack' : 'gybe') : null;
    if (via === 'gybe' && c.ctl_mainsheet > 15) return sail('gybePrepare', { ctl_mainsheet: 5 }, 5);
    if (via === 'tack' && !pushing && v < tackMin && abs > 38 && !steering) {
      return { id: 'gainSpeed', act: { steer: awayFromWind }, params: {} };
    }
    const yaw = s.boat.yawRateDegS;
    if (
      s.autopilot.mode === 'off' &&
      steering &&
      Math.abs(c.ctl_rudder) > 3 &&
      Math.sign(yaw) === Math.sign(err) &&
      Math.abs(err) < 3 * Math.abs(yaw)
    ) {
      return turn('meet');
    }
    return turn(via ?? 'steer');
  }

  // Sails out, then their sheets.
  if (c.ctl_main_furl < reef.main - 20) {
    return sail('mainOut', { ctl_main_furl: reef.main }, reef.main);
  }
  if (c.ctl_jib_furl < reef.jib - 20) {
    return sail('jibOut', { ctl_jib_furl: reef.jib, ctl_jib_sheet: 30 }, reef.jib);
  }
  const sheets = sheetFor(wantTwa, g.twsKn, c.ctl_jib_furl);
  const mainOff = sheets.main - c.ctl_mainsheet;
  if (Math.abs(mainOff) > (last === 'easeMain' || last === 'trimMain' ? 3 : 12)) {
    const id = mainOff > 0 ? 'easeMain' : 'trimMain';
    return sail(id, { ctl_mainsheet: sheets.main }, sheets.main);
  }
  const jibOff = sheets.jib - c.ctl_jib_sheet;
  if (Math.abs(jibOff) > (last === 'easeJib' || last === 'trimJib' ? 3 : 20)) {
    const id = jibOff > 0 ? 'easeJib' : 'trimJib';
    return sail(id, { ctl_jib_sheet: sheets.jib }, sheets.jib);
  }
  if (engine.running) {
    return engine.leverPct !== 0
      ? { id: 'leverZero', act: { lever: 0 }, params: {} }
      : { id: 'engineOff', act: { engine: 'stop' }, params: {} };
  }
  return { id: 'good', act: { steer: want }, params: nextParams(s, g, leg) };
}

const same = (a: Advice, b: Advice): boolean =>
  a.id === b.id &&
  JSON.stringify(a.params) === JSON.stringify(b.params) &&
  JSON.stringify(a.act) === JSON.stringify(b.act);

/** The instruction for this moment, and what the captain remembers of it. */
export function adviseCaptain(s: AppState, g: GoalState): { advice: Advice; memo: GoalMemo } {
  const { side = g.memo.side, ...draft } = choose(s, g);
  const advice: Advice = { ...draft, urgent: URGENT.has(draft.id) };
  return {
    advice: g.advice && same(g.advice, advice) ? g.advice : advice,
    memo:
      g.memo.last === advice.id && g.memo.side === side
        ? g.memo
        : { ...g.memo, last: advice.id, side },
  };
}
