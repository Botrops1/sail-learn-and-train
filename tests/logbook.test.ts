import { describe, expect, it } from 'vitest';
import { fitChart, logbookOf, spreadBadges, trackRuns } from '../src/app/logbook';
import type { Moment, MomentKind, PartLog, TrackPoint } from '../src/app/tripLog';
import { TRIPS } from '../src/model/trips';

const moment = (kind: MomentKind, utcMs: number, ok = true): Moment => ({
  kind,
  ok,
  utcMs,
  eastM: 0,
  northM: 0,
  kn: 10,
  n: 1,
  bad: ok ? 0 : 1,
});
const log = (part: string, moments: Moment[], track: TrackPoint[]): PartLog => ({
  part,
  moments,
  track,
  lay: false,
  tied: false,
  full: false,
  seenN: 0,
});

describe('the logbook of the day out (PHASE_DAYOUT_SPEC 6)', () => {
  it('is empty until a part was sailed to its end', () => {
    expect(logbookOf(TRIPS, {})).toBeNull();
    expect(logbookOf(TRIPS, { elsewhere: log('elsewhere', [], []) })).toBeNull();
  });

  it('puts the moments of all parts in the order of the day, with the miles and one thing to repeat', () => {
    const book = logbookOf(TRIPS, {
      home: log('home', [moment('moored', 900)], [[0, 0, 1]]),
      sail: log(
        'sail',
        [moment('gybes', 500, false), moment('weighed', 400)],
        [
          [0, 0, 1],
          [0, 1000, 0],
          [0, 4000, 0],
        ],
      ),
      leave: log('leave', [moment('leave', 100)], [[0, 0, 1]]),
    });
    expect(book?.moments.map((m) => m.kind)).toEqual(['leave', 'weighed', 'gybes', 'moored']);
    expect([book?.allM, book?.engineM]).toEqual([4000, 1000]);
    expect(book?.worth?.kind).toBe('gybes');
  });

  it('draws the track in runs of engine and sails without a gap between them', () => {
    const runs = trackRuns([
      [0, 0, 1],
      [0, 60, 1],
      [0, 120, 0],
      [0, 180, 0],
    ]);
    expect(runs).toEqual([
      {
        engine: true,
        points: [
          [0, 0],
          [0, 60],
          [0, 120],
        ],
      },
      {
        engine: false,
        points: [
          [0, 120],
          [0, 180],
        ],
      },
    ]);
  });

  it('puts numbers at one spot beside each other', () => {
    const spots = Array.from({ length: 9 }, () => ({ x: 100, y: 100 }));
    const placed = spreadBadges(spots, 30);
    expect(placed[0]).toEqual({ x: 100, y: 100 });
    for (const [i, a] of placed.entries()) {
      for (const b of placed.slice(i + 1)) {
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(29);
      }
    }
  });

  it('fits the track into the picture, and slides away from the edge of the chart', () => {
    const track = [
      [0, 0],
      [4000, 8000],
    ];
    const size = { w: 1000, h: 1000 };
    expect(fitChart(track, size, 100)).toEqual({ eastM: 2000, northM: 4000, metresPerPx: 10 });
    // The chart ends 500 m south of the picture's middle strip: 50 px, of which 30 are allowed.
    const within = { west: -9000, east: 9000, south: -500, north: 9000 };
    expect(fitChart(track, size, 100, within, 30)).toMatchObject({ eastM: 2000, northM: 4300 });
    // An hour at one anchor does not fill the picture.
    expect(fitChart([[5, 5]], size, 100).metresPerPx).toBeGreaterThanOrEqual(1);
  });
});
