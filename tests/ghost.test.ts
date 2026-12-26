import { describe, expect, it } from 'vitest';
import { GHOST, ghostNow } from '../src/app/ghost';
import { createRewind, REWIND } from '../src/app/rewind';
import { marksOf, type SheetWords } from '../src/app/rewindMarks';
import { createStore, type Action, type AppState } from '../src/app/store';
import { parseUrlState } from '../src/app/urlState';

// M146 (PHASE_PRACTISE_SPEC section 9): the last try beside her, and the marks on the bar.
const DT = 0.05;

function sailing(query: string) {
  const store = createStore(parseUrlState(`?sea=flat&hdg=0&${query}`));
  const rewind = createRewind(store);
  rewind.frame();
  return {
    store,
    rewind,
    act: (action: Action) => store.dispatch(action),
    ghost: () => ghostNow(rewind.lastTry(), store.getState()),
    run: (seconds: number, words?: SheetWords) => {
      for (let i = 0; i < Math.round(seconds / DT); i += 1) {
        store.dispatch({ type: 'step', dt: DT });
        rewind.frame(words);
      }
    },
  };
}
const REACH = 'wd=60&ws=14&ms=22&js=30&ap=hdg';

describe('M146: the last try as a see-through boat', () => {
  it('there is none before going back, and none while an earlier moment is looked at', () => {
    const app = sailing(REACH);
    app.run(30);
    expect(app.ghost()).toBeNull();
    app.rewind.show(20);
    expect(app.ghost()).toBeNull();
    app.rewind.sailOn();
    app.run(1);
    expect(app.ghost()).not.toBeNull();
  });

  it('sails exactly the way that was taken back, and covers her while nothing is done differently', () => {
    const app = sailing(REACH);
    const way = new Map<string, AppState>();
    const now = () => app.store.getState().rig.timeS.toFixed(2);
    for (let i = 0; i < 30 / DT; i += 1) {
      app.run(DT);
      way.set(now(), app.store.getState());
    }
    app.rewind.show(20);
    app.rewind.sailOn();
    let compared = 0;
    for (let i = 0; i < 15; i += 1) {
      app.run(1);
      const ghost = app.ghost();
      const then = way.get(now());
      if (!ghost || !then) continue;
      compared += 1;
      expect(ghost.shown).toBe(0);
      expect(
        Math.hypot(ghost.eastM - then.boat.eastM, ghost.northM - then.boat.northM),
      ).toBeLessThan(0.05);
    }
    expect(compared).toBeGreaterThan(10);
  });

  it('with the mainsheet far out the last try is ahead; eased sails lose', () => {
    const app = sailing(REACH);
    app.run(60);
    app.rewind.show(45);
    app.act({ type: 'setControls', values: { ctl_mainsheet: 100 } });
    app.rewind.sailOn();
    app.run(40);
    const ghost = app.ghost();
    expect(ghost?.gap).toBe('ahead');
    expect(ghost?.gapM ?? 0).toBeGreaterThan(GHOST.levelM);
    expect(ghost?.shown ?? 0).toBeGreaterThan(0);
  });

  it('is over soon after its last moment, and × takes it away at once', () => {
    const app = sailing(REACH);
    app.run(30);
    app.rewind.show(10);
    app.act({ type: 'setControls', values: { ctl_mainsheet: 100 } });
    app.rewind.sailOn();
    app.run(5);
    expect(app.ghost()).not.toBeNull();
    app.run(5 + 2 * GHOST.goesOnS + 2);
    expect(app.ghost()).toBeNull();

    app.rewind.show(5);
    app.rewind.sailOn();
    app.run(1);
    expect(app.ghost()).not.toBeNull();
    app.rewind.forgetTry();
    expect(app.ghost()).toBeNull();
  });

  it('after its last moment it goes on as it sailed: the metres do not jump', () => {
    const app = sailing(REACH);
    app.run(60);
    app.rewind.show(20);
    app.act({ type: 'setControls', values: { ctl_mainsheet: 100 } });
    app.rewind.sailOn();
    const endS = app.rewind.lastTry().at(-1)?.rig.timeS ?? 0;
    app.run(endS - app.store.getState().rig.timeS);
    const atEnd = app.ghost()?.gapM ?? 0;
    app.run(GHOST.goesOnS - 0.5);
    const later = app.ghost();
    expect(later?.shown).toBeGreaterThan(0);
    // The slower boat falls back a little more, by the difference of two speeds and no more.
    expect((later?.gapM ?? 0) - atEnd).toBeGreaterThan(0);
    expect((later?.gapM ?? 0) - atEnd).toBeLessThan(6);
  });

  it('another place forgets it', () => {
    const app = sailing(REACH);
    app.run(30);
    app.rewind.show(20);
    app.rewind.sailOn();
    app.run(1);
    app.act({ type: 'reset' });
    app.run(3);
    expect(app.ghost()).toBeNull();
  });

  it('says behind, ahead or to the side along her own course', () => {
    const state = parseUrlState('?hdg=90');
    const past = (northM: number, eastM: number): AppState[] => [
      { ...state, boat: { ...state.boat, northM, eastM } },
    ];
    const { northM, eastM } = state.boat;
    // She heads east.
    expect(ghostNow(past(northM, eastM - 19), state)).toMatchObject({ gap: 'behind', gapM: 19 });
    expect(ghostNow(past(northM, eastM + 19), state)).toMatchObject({ gap: 'ahead', gapM: 19 });
    expect(ghostNow(past(northM + 15, eastM), state)).toMatchObject({ gap: 'beside', gapM: 15 });
    expect(ghostNow(past(northM, eastM - GHOST.farM - 1), state)).toBeNull();
  });
});

describe('M146: the marks on the bar', () => {
  /** One moment every half second; `words` by the second. */
  const moments = (seconds: number, words: (s: number) => SheetWords) =>
    Array.from({ length: seconds * 2 }, (_, i) => ({ atS: i / 2, words: words(i / 2) }));
  const both = (main: SheetWords['main'], jib: SheetWords['jib'] = 'good') => ({ main, jib });

  it('good trim and a wrong sheet are marked where they begin', () => {
    const marks = marksOf(
      moments(60, (s) => both(s < 20 ? 'loose' : s < 40 ? 'good' : 'tight')),
      [],
    );
    expect(marks.map(({ kind, atS }) => [kind, atS])).toEqual([
      ['loose.main', 0],
      ['good', 20],
      ['tight.main', 40],
    ]);
  });

  it('good from the start is no news, and a moment on the way to another trim is no mark', () => {
    expect(
      marksOf(
        moments(60, () => both('good')),
        [],
      ),
    ).toEqual([]);
    const marks = marksOf(
      moments(60, (s) => both(s > 30 && s < 33 ? 'tight' : 'good')),
      [],
    );
    expect(marks).toEqual([]);
    // The green is worked out a moment after the start.
    expect(
      marksOf(
        moments(60, (s) => (s < 2 ? both(null, null) : both('good'))),
        [],
      ),
    ).toEqual([]);
  });

  it('too much wind is no sheet that is too tight', () => {
    const marks = marksOf(
      moments(60, (s) => both(s < 20 ? 'good' : 'heels')),
      [],
    );
    expect(marks.map(({ kind, atS }) => [kind, atS])).toEqual([['heels', 20]]);
  });

  it('a sail nobody can judge does not stand in the way of "good", none at all does', () => {
    const one = marksOf(
      moments(30, (s) => both(s < 10 ? 'loose' : 'good', null)),
      [],
    );
    expect(one.map(({ kind }) => kind)).toContain('good');
    expect(
      marksOf(
        moments(30, (s) => both(s < 10 ? 'loose' : null, null)),
        [],
      ).map(({ kind }) => kind),
    ).toEqual(['loose.main']);
  });

  it('a gybe that happened stands on the bar, and is gone once it is taken back', () => {
    const app = sailing('wd=-170&ws=14&ms=90&js=60&ap=off&rd=8');
    for (let i = 0; i < 90 && app.rewind.mistake() === null; i += 1) app.run(1);
    const mistake = app.rewind.mistake();
    expect(mistake?.kind).toBe('gybe');
    expect(app.rewind.marks()).toContainEqual({ kind: 'gybe', tone: 'warn', atS: mistake?.atS });
    app.rewind.show(REWIND.beforeMistakeS + 1);
    expect(app.rewind.marks().map(({ kind }) => kind)).toContain('gybe');
    app.rewind.sailOn();
    expect(app.rewind.marks().map(({ kind }) => kind)).not.toContain('gybe');
  });
});
