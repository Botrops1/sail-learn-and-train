import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import harbourFile from '../content/areas/trogir-harbour.json';
import trogirFile from '../content/areas/trogir.json';
import { reduce, type AppState } from '../src/app/store';
import {
  endLog,
  newPartLog,
  PRACTISE,
  slippedLog,
  stepLog,
  trackLength,
  worthAgain,
  type Moment,
  type PartLog,
} from '../src/app/tripLog';
import { readTrips, recordPart, TRIPS_KEY } from '../src/app/tripMemory';
import { parseUrlState } from '../src/app/urlState';
import type { AlertEntry } from '../src/model/alerts';
import type { ContactReport } from '../src/model/contact';
import { AREAS, useArea, type AreaData } from '../src/model/area';
import { EXERCISES } from '../src/model/exercises';
import type { GybeReport } from '../src/model/gybe';
import type { RealAreaData } from '../src/model/realArea';
import type { RealHarbourData } from '../src/model/realHarbour';
import { sailToGoal } from './goalLearner';

/** What the day out notes (PHASE_DAYOUT_SPEC 5). */
const trogir = trogirFile as unknown as AreaData;
beforeAll(() => {
  (trogir.real as RealAreaData).harbour = harbourFile as unknown as RealHarbourData;
  useArea(trogir);
});
afterAll(() => useArea(AREAS.adriatic as AreaData));

const day = (part: string) => parseUrlState(`?ar=trogir&day=${part}`);
const go = (s: AppState) => reduce(s, { type: 'trip', command: 'go' });

/** The notes after these changes, one step each. */
function noted(start: AppState, ...steps: ((s: AppState) => AppState)[]): PartLog {
  let log = newPartLog('x', start);
  let s = start;
  for (const change of steps) {
    const next = change(s);
    log = stepLog(log, s, next);
    s = next;
  }
  return log;
}
const alert =
  (kind: AlertEntry['kind'], rest: Partial<AlertEntry> = {}) =>
  (s: AppState): AppState => {
    const n = s.alerts.written + 1;
    const entry: AlertEntry = { n, kind, atS: s.rig.timeS, severity: 'warning', ...rest };
    return { ...s, alerts: { entries: [...s.alerts.entries, entry], written: n } };
  };
const gybe = (accidental: boolean) =>
  alert('gybe', { report: { accidental } as unknown as GybeReport });
const main =
  (pct: number) =>
  (s: AppState): AppState => ({ ...s, controls: { ...s.controls, ctl_main_furl: pct } });
const anchor =
  (change: Partial<AppState['anchor']>) =>
  (s: AppState): AppState => ({ ...s, anchor: { ...s.anchor, ...change } });
const linesOff = (s: AppState): AppState => ({ ...s, lines: { ...s.lines, lines: [] } });
const said = (log: PartLog) => log.moments.map(({ kind, ok, n, bad }) => [kind, ok, n, bad]);

describe('the moments of a part', () => {
  it('out of the berth, without a bump and with one', () => {
    expect(said(noted(day('leave'), linesOff))).toEqual([['leave', true, 1, 0]]);
    expect(said(noted(day('leave'), linesOff, alert('contact')))).toEqual([['leave', false, 1, 1]]);
    // A light touch of a fender is no bump.
    const touch = alert('contact', { severity: 'info' });
    expect(said(noted(day('leave'), linesOff, touch))).toEqual([['leave', true, 1, 0]]);
    const light = alert('contact', { contact: { severity: 'touch' } as ContactReport });
    expect(said(noted(day('leave'), linesOff, light))).toEqual([['leave', true, 1, 0]]);
    // With a line still on, and a line taken again: one moment all the same.
    const { lines } = day('leave').lines;
    const linesOn = (s: AppState): AppState => ({ ...s, lines: { ...s.lines, lines } });
    expect(said(noted(day('leave'), alert('contact'), linesOff, linesOn, linesOff))).toEqual([
      ['leave', false, 1, 1],
    ]);
    expect(said(noted(day('sail'), alert('contact')))).toEqual([['bump', false, 1, 1]]);
  });

  it('turns are counted in one line each, with those that went wrong', () => {
    const log = noted(day('sail'), alert('tack'), gybe(false), alert('tack'), gybe(true));
    expect(said(log)).toEqual([
      ['tacks', true, 2, 0],
      ['gybes', false, 2, 1],
    ]);
    const stuck = (s: AppState): AppState => ({
      ...s,
      goal: s.goal && { ...s.goal, advice: { id: 'irons', act: {}, params: {}, urgent: true } },
    });
    expect(said(noted(go(day('sail')), alert('tack'), stuck))).toEqual([['tacks', false, 2, 1]]);
  });

  it('less sail counts once it was all out: in time, or after a gust turned her', () => {
    const day = (part: string) => {
      const s = parseUrlState(`?ar=trogir&day=${part}`);
      return { ...s, wind: { ...s.wind, twsKn: 18 } };
    };
    expect(said(noted(day('sail'), main(60)))).toEqual([]);
    expect(said(noted(day('sail'), main(100), main(65), main(45)))).toEqual([['reef', true, 1, 0]]);
    expect(said(noted(day('sail'), main(100), alert('roundUp'), main(65)))).toEqual([
      ['reef', false, 1, 1],
    ]);
    expect(said(noted(day('sail'), main(100), alert('roundUp')))).toEqual([
      ['roundUp', false, 1, 1],
    ]);
    // Rolled away for the harbour is not less sail for the wind.
    const calm = (s: AppState): AppState => ({ ...s, wind: { ...s.wind, twsKn: 12 } });
    expect(said(noted(day('sail'), main(100), calm, main(70), main(40), main(0)))).toEqual([]);
    const motor = (s: AppState): AppState => ({
      ...s,
      engine: { ...s.engine, running: true, leverPct: 40 },
    });
    expect(said(noted(day('sail'), motor, main(100), main(70), main(0)))).toEqual([]);
  });

  it('the anchor up, and how many tries until it held', () => {
    const up = anchor({ phase: 'stowed' });
    const down = anchor({ phase: 'set' });
    expect(said(noted(day('sail'), up))).toEqual([['weighed', true, 1, 0]]);
    expect(said(noted(day('sail'), anchor({ cutOut: true }), up))).toEqual([
      ['weighed', false, 1, 1],
    ]);
    const s = day('leave');
    expect(said(endLog(noted(s, down), s, 'anchored'))).toEqual([['anchored', true, 1, 0]]);
    expect(said(endLog(noted(s, down, up, down), s, 'anchored'))).toEqual([
      ['anchored', false, 2, 1],
    ]);
  });

  it('into our berth: a bump on the way in belongs to it', () => {
    const s = day('home');
    const log = newPartLog('home', s);
    expect(said(endLog(log, s, 'moored'))).toEqual([['moored', true, 1, 0]]);
    // A line on, off and on again is not leaving a berth.
    const { lines } = day('leave').lines;
    const on = (q: AppState): AppState => ({ ...q, lines: { ...q.lines, lines } });
    expect(said(noted(s, on, linesOff, on))).toEqual([]);
    expect(said(noted(s, on, alert('contact'), linesOff, on))).toEqual([['bump', false, 1, 1]]);
    const bumped = noted(s, alert('contact'));
    expect(said(bumped)).toEqual([['bump', false, 1, 1]]);
    expect(said(endLog(bumped, s, 'moored'))).toEqual([['moored', false, 1, 1]]);
  });

  it('the hours at anchor: held, or slipped', () => {
    const s = day('night');
    const log = newPartLog('night', s);
    expect(said(endLog(log, s, 'held'))).toEqual([['held', true, 1, 0]]);
    expect(said(endLog(slippedLog(log, s), s, 'held'))).toEqual([['held', false, 1, 1]]);
  });

  it('nothing is noted without a day out, and a step without news keeps the notes', () => {
    const s = parseUrlState('?ar=trogir&pl=saldun');
    expect(reduce(s, { type: 'step', dt: 0.1 }).trip).toBeNull();
    const log = newPartLog('sail', day('sail'));
    expect(stepLog(log, day('sail'), day('sail'))).toBe(log);
  });

  it('one thing to do again, and an exercise for it that exists', () => {
    const m = (kind: Moment['kind'], ok: boolean) => ({ kind, ok }) as Moment;
    expect(worthAgain([m('tacks', true), m('held', true)])).toBeNull();
    expect(worthAgain([m('tacks', false), m('gybes', false)])?.kind).toBe('gybes');
    const ids = new Set(EXERCISES.map((e) => e.id));
    for (const id of Object.values(PRACTISE)) expect(ids).toContain(id);
  });
});

describe('the track', () => {
  it('a sailed stretch: under engine to the anchor, then on, with the moments in the trip', () => {
    const r = sailToGoal(go(day('sail')), null, { maxS: 300 });
    const log = r.state.trip?.log as PartLog;
    expect(said(log).slice(0, 1)).toEqual([['weighed', true, 1, 0]]);
    const { allM, engineM } = trackLength(log.track);
    expect(engineM).toBeGreaterThan(40);
    expect(allM).toBeGreaterThan(engineM + 100);
    expect(log.track.length).toBeLessThan(40);
  });

  it('metres in all and under engine', () => {
    const track = [
      [0, 0, 1],
      [100, 0, 0],
      [100, 50, 0],
    ] as const;
    expect(trackLength(track)).toEqual({ allM: 150, engineM: 100 });
  });
});

describe('kept on this device', () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    kept.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => kept.set(key, value),
    });
    return () => vi.unstubAllGlobals();
  });

  it('each part by itself; a broken value is left out', () => {
    const log = noted(day('leave'), linesOff);
    recordPart({ ...log, part: 'leave' });
    recordPart({ ...log, part: 'sail' });
    expect(Object.keys(readTrips())).toEqual(['leave', 'sail']);
    expect(readTrips().leave?.moments).toEqual(log.moments);
    const good = JSON.parse(kept.get(TRIPS_KEY) ?? '{}') as Record<string, unknown>;
    kept.set(TRIPS_KEY, JSON.stringify({ ...good, sail: { part: 'sail', moments: [5] }, x: 1 }));
    expect(Object.keys(readTrips())).toEqual(['leave']);
    kept.set(TRIPS_KEY, 'junk');
    expect(readTrips()).toEqual({});
  });
});
