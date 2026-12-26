import type { AlertEntry } from '../model/alerts';
import { reefFor } from './captainAdvice';
import type { AppState } from './store';

/**
 * What happened in one part of the day out (PHASE_DAYOUT_SPEC 5), pure: the moments worth a line
 * each, and her track. Words, not points: each moment went well, or is worth doing again.
 */
export type MomentKind =
  | 'leave'
  | 'bump'
  | 'anchored'
  | 'weighed'
  | 'tacks'
  | 'gybes'
  | 'reef'
  | 'roundUp'
  | 'held'
  | 'moored';

/** How a part ends: at anchor, after the hours there, or tied up in our berth. */
export type PartEnd = Extract<MomentKind, 'anchored' | 'held' | 'moored'>;

export interface Moment {
  kind: MomentKind;
  ok: boolean;
  /** When (UTC ms) and where, and the true wind then. */
  utcMs: number;
  eastM: number;
  northM: number;
  kn: number;
  /** How often: tacks, gybes, tries at anchoring; and how many of them went wrong. */
  n: number;
  bad: number;
}

/** A corner of the track: metres east and north, and whether the engine drove her from here on. */
export type TrackPoint = readonly [eastM: number, northM: number, engine: 0 | 1];

export interface PartLog {
  /** The part's id. */
  part: string;
  moments: readonly Moment[];
  track: readonly TrackPoint[];
  /** She still lies at the anchor of the part before. */
  lay: boolean;
  /** The part began tied up in a marina: only then is letting the lines go leaving a berth. */
  leaves: boolean;
  /** At the last look she was tied up in a marina; the mainsail has been all out. */
  tied: boolean;
  full: boolean;
  /** The last alert looked at. */
  seenN: number;
}

/** The exercise to repeat for a moment that went wrong. */
export const PRACTISE: Readonly<Partial<Record<MomentKind, string>>> = {
  leave: 'leave-berth',
  bump: 'leave-berth',
  anchored: 'night-anchor',
  tacks: 'tacking',
  gybes: 'gybing',
  reef: 'reduce-sail',
  roundUp: 'reduce-sail',
  held: 'night-anchor',
  moored: 'enter-berth',
};

/** Of several moments that went wrong the first one here is worth doing again. */
const WORST: readonly MomentKind[] = [
  'held',
  'leave',
  'moored',
  'bump',
  'gybes',
  'tacks',
  'anchored',
  'reef',
  'roundUp',
];

/** The track gets a point this often, metres: fine enough for a chart of the whole day. */
const TRACK_M = 60;
/** The mainsail counts as set from here on, and as made smaller under `lessPct`, % rolled out. */
const SAIL = { setPct: 20, fullPct: 90, lessPct: 85 };

export const newPartLog = (part: string, s: AppState): PartLog => ({
  part,
  moments: [],
  track: [pointOf(s)],
  lay: s.anchor.phase !== 'stowed',
  leaves: marinaLines(s),
  tied: marinaLines(s),
  full: s.controls.ctl_main_furl >= SAIL.fullPct,
  seenN: s.alerts.written,
});

const drives = (s: AppState): 0 | 1 => (s.engine.running && s.engine.leverPct !== 0 ? 1 : 0);
const pointOf = (s: AppState): TrackPoint => [
  Math.round(s.boat.eastM),
  Math.round(s.boat.northM),
  drives(s),
];

const now = (s: AppState, kind: MomentKind, ok: boolean, n = 1): Moment => ({
  kind,
  ok,
  utcMs: s.clock.utcMs,
  eastM: Math.round(s.boat.eastM),
  northM: Math.round(s.boat.northM),
  kn: Math.round(s.wind.twsKn),
  n,
  bad: ok ? 0 : 1,
});

const changed = (moments: readonly Moment[], old: Moment, next: Moment): readonly Moment[] =>
  moments.map((m) => (m === old ? next : m));

/** One more of a kind that is counted in one line. The line stands where the first one went wrong. */
function counted(moments: readonly Moment[], more: Moment): readonly Moment[] {
  const old = moments.find((m) => m.kind === more.kind);
  if (!old) return [...moments, more];
  const from = old.ok && !more.ok ? more : old;
  const sum = { ok: old.ok && more.ok, n: old.n + more.n, bad: old.bad + more.bad };
  return changed(moments, old, { ...from, ...sum });
}

/** What is known only later: the berth was left, but then she touched something. */
function wentWrong(moments: readonly Moment[], kind: MomentKind): readonly Moment[] | null {
  const old = moments.find((m) => m.kind === kind);
  return old ? changed(moments, old, { ...old, ok: false, bad: old.bad + 1 }) : null;
}

const marinaLines = (s: AppState): boolean =>
  s.lines.lines.some((l) => l.code === 'sp' || l.code === 'ss' || l.code === 'll');
/** A contact harder than a touch, or a line in the propeller. */
const isBump = ({ kind, severity, contact }: AlertEntry): boolean =>
  kind === 'contact' && severity !== 'info' && contact?.severity !== 'touch';
const isReef = (m: Moment): boolean => m.kind === 'reef';

/** After each step on the way, and at anchor. */
export function stepLog(log: PartLog, prev: AppState, s: AppState): PartLog {
  let { moments, track, lay } = log;
  const add = (kind: MomentKind, ok: boolean) => {
    moments = [...moments, now(s, kind, ok)];
  };
  const { entries, written } = s.alerts;
  if (written > log.seenN) {
    for (const entry of entries) {
      if (entry.n <= log.seenN) continue;
      if (entry.kind === 'tack' && !drives(s)) moments = counted(moments, now(s, 'tacks', true));
      if (entry.kind === 'gybe') {
        moments = counted(moments, now(s, 'gybes', !entry.report?.accidental));
      }
      if (isBump(entry)) {
        const early = !moments.some((m) => m.kind === 'anchored' || m.kind === 'bump');
        moments =
          (early ? wentWrong(moments, 'leave') : null) ?? counted(moments, now(s, 'bump', false));
      }
      if (entry.kind === 'roundUp') {
        moments = wentWrong(moments, 'reef') ?? counted(moments, now(s, 'roundUp', false));
      }
    }
  }
  const tied = marinaLines(s);
  if (log.leaves && log.tied && !tied && !moments.some((m) => m.kind === 'leave')) {
    // Touched something with a line still on: that belongs to it.
    const bump = moments.find((m) => m.kind === 'bump');
    moments = [...moments.filter((m) => m !== bump), now(s, 'leave', !bump)];
  }
  // Stuck with the bow in the wind: a tack that did not get through.
  if (s.goal?.advice?.id === 'irons' && prev.goal?.advice?.id !== 'irons') {
    moments = counted(moments, now(s, 'tacks', false));
  }
  // Made smaller for the wind: it was all out before, and is not on its way into the mast.
  const mainPct = s.controls.ctl_main_furl;
  const full = log.full || mainPct >= SAIL.fullPct;
  const asked = reefFor(s.wind.twsKn, 100).main < 100 && !drives(s);
  const less = mainPct < SAIL.lessPct && mainPct > SAIL.setPct;
  if (full && less && asked && !moments.some(isReef)) {
    const late = moments.find((m) => m.kind === 'roundUp');
    moments = [...moments.filter((m) => m !== late), now(s, 'reef', !late)];
  }
  const { anchor } = s;
  const weighed = moments.some((m) => m.kind === 'weighed');
  if (lay && anchor.cutOut && !prev.anchor.cutOut && !weighed) add('weighed', false);
  if (anchor.phase === 'stowed' && prev.anchor.phase !== 'stowed') {
    if (!lay) moments = counted(moments, now(s, 'anchored', false));
    else if (!weighed) add('weighed', true);
    lay = false;
  }
  const last = track.at(-1);
  const point = pointOf(s);
  const moved = last ? Math.hypot(point[0] - last[0], point[1] - last[1]) : Infinity;
  if (moved >= TRACK_M || (last && last[2] !== point[2] && moved > 1)) track = [...track, point];
  const next = { ...log, moments, track, lay, tied, full, seenN: written };
  const same = (Object.keys(next) as (keyof PartLog)[]).every((key) => next[key] === log[key]);
  return same ? log : next;
}

/** The part is over: she lies at anchor, or the hours there have passed. */
export function endLog(log: PartLog, s: AppState, kind: PartEnd): PartLog {
  const track = [...log.track, pointOf(s)];
  if (kind === 'held') {
    const slipped = log.moments.some((m) => m.kind === 'held');
    return slipped ? log : { ...log, moments: [now(s, 'held', true)], track };
  }
  const { moments } = log;
  if (kind === 'moored') {
    // A bump on the way into the berth belongs to this moment.
    const bump = moments.find((m) => m.kind === 'bump');
    const here = now(s, 'moored', !bump);
    return { ...log, moments: [...moments.filter((m) => m !== bump), here], track };
  }
  const tries = moments.find((m) => m.kind === 'anchored');
  const done = now(s, 'anchored', !tries);
  const here = tries ? { ...done, n: tries.bad + 1, bad: tries.bad } : done;
  return { ...log, moments: [...moments.filter((m) => m !== tries), here], track };
}

/** The anchor slipped while she waited. */
export const slippedLog = (log: PartLog, s: AppState): PartLog => ({
  ...log,
  moments: [now(s, 'held', false)],
});

/** Metres sailed, and how many of them under engine. */
export function trackLength(track: readonly TrackPoint[]): { allM: number; engineM: number } {
  let allM = 0;
  let engineM = 0;
  track.forEach((point, i) => {
    const next = track[i + 1];
    if (!next) return;
    const m = Math.hypot(next[0] - point[0], next[1] - point[1]);
    allM += m;
    if (point[2] === 1) engineM += m;
  });
  return { allM, engineM };
}

/** The one thing worth doing again. */
export function worthAgain(moments: readonly Moment[]): Moment | null {
  const wrong = moments.filter((m) => !m.ok);
  return (
    WORST.map((kind) => wrong.find((m) => m.kind === kind)).find((m) => m !== undefined) ?? null
  );
}
