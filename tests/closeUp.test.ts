import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  anchorLine,
  berthFrame,
  closeUpWanted,
  createCloseUpChooser,
  sternInBerth,
  telltaleLine,
  type CloseUpSubject,
} from '../src/app/closeUp';
import { reduce, type AppState } from '../src/app/store';
import { forgetTeaching, setTeaching } from '../src/app/teaching';
import { NO_ZONES, zoneInput, type Zones } from '../src/app/trimZones';
import { parseUrlState } from '../src/app/urlState';
import {
  anchorAboveBottomM,
  chainLifted,
  rollerPoint,
  type AnchorState,
} from '../src/model/anchor';
import { boat } from '../src/model/boat';
import type { WalkState } from '../src/model/people';
import { LANGUAGES } from '../src/model/languages';
import type { SailGrid } from '../src/model/sailShape';
import { sailTrim } from '../src/model/trim';
import { finish, searchZone } from '../src/model/trimZone';
import type { BoatMaterials } from '../src/render3d/boat/materials';
import { buildTelltales } from '../src/render3d/boat/telltales';
import { berthRoom } from '../src/render3d/closeUp';
import { closeUpPlace } from '../src/ui/closeUpWindow';
import { keyAction } from '../src/ui/keyboard';
import { sailsStatus } from '../src/ui/sailsPanel';
import { sheetNow } from '../src/ui/trimAdvice';

const at = (query: string): AppState => parseUrlState(`?sea=flat&hdg=0&${query}`);
const sheets = (state: AppState, values: Record<string, number>): AppState =>
  reduce(state, { type: 'setControls', values });
const saw = (subject: CloseUpSubject | null) =>
  subject?.kind === 'telltales' ? subject.sail : (subject?.kind ?? null);

const zonesOf = (state: AppState): Zones => {
  const input = zoneInput(state);
  if (!input) throw new Error('no zones');
  return {
    ...NO_ZONES,
    ctl_mainsheet: finish(searchZone(input, 'ctl_mainsheet')),
    ctl_jib_sheet: finish(searchZone(input, 'ctl_jib_sheet')),
  };
};
/** What the line says, beside the word the sails strip shows for the same sail. */
const said = (state: AppState, zones: Zones, sail: 'main' | 'jib') => ({
  line: telltaleLine(state, sail, sheetNow(state, zones, sail)),
  strip: sailsStatus(state, zones).find((one) => one.sail === sail)?.word ?? '',
});
const PULL_IN = ['lifting', 'loose'];
const EASE = ['stalled', 'tight', 'heels'];

describe('M143: what the telltale line says', () => {
  it('never advises against the sails strip, on any course, and is true of the ribbons shown', () => {
    const seen = new Set<string>();
    for (const wd of [20, 40, 60, 90, 120, 135, 150]) {
      const zones = zonesOf(at(`wd=${wd}&ws=12&ms=30&js=30`));
      const green = [zones.ctl_mainsheet, zones.ctl_jib_sheet].flatMap((zone) =>
        zone ? [zone.from, zone.to] : [],
      );
      for (const sheet of new Set([0, 20, 40, 60, 80, 100, ...green])) {
        const state = at(`wd=${wd}&ws=12&ms=${sheet}&js=${sheet}`);
        for (const sail of ['main', 'jib'] as const) {
          const { line, strip } = said(state, zones, sail);
          const label = `${sail} wd=${wd} sheet=${sheet}: "${strip}", ${line}`;
          seen.add(line);
          expect(EASE.includes(line), label).toBe(/^Too tight|^Heels/.test(strip));
          if (line === 'noGo') expect(strip, label).toMatch(/^Flaps(, turn away|$)/);
          else expect(PULL_IN.includes(line), label).toBe(/^Too loose|^Flaps/.test(strip));
          if (/turn away/.test(strip)) expect(line, label).toBe('noGo');
          if (strip === 'Good') expect(['good', 'edge', 'hangs'], label).toContain(line);
          // Nobody is told to ease a sheet that is all the way out, or to pull in one that is in.
          if (sheet === 100) expect(EASE, label).not.toContain(line);
          if (sheet === 0) expect(PULL_IN, label).not.toContain(line);
          const middle = sailTrim(sail, state.rig, state.rig.wind.awaDeg).telltales[1];
          if (line === 'good')
            expect(middle, label).toMatchObject({ windward: 'streaming', leeward: 'streaming' });
          if (line === 'lifting' || line === 'edge')
            expect(middle?.windward, label).toBe('lifting');
          if (line === 'stalled' || line === 'hangs')
            expect(middle?.leeward, label).toBe('stalled');
        }
      }
    }
    for (const line of ['good', 'hangs', 'lifting', 'stalled', 'noGo'])
      expect(seen).toContain(line);
  });

  it('in an exercise it only says what the ribbons show; too close to the wind it says so', () => {
    const lineOf = (query: string) => telltaleLine(at(query), 'main', null);
    expect(lineOf('wd=60&ws=12&ms=80')).toBe('flutters');
    expect(lineOf('wd=60&ws=12&ms=0')).toBe('drops');
    expect(lineOf('wd=20&ws=12&ms=60')).toBe('noGo');
  });

  it('a torn sail says so', () => {
    const state = { ...at('wd=60&ws=12'), sailDamage: { main: 1, jib: 0 } };
    expect(telltaleLine(state, 'main', null)).toBe('torn');
    expect(telltaleLine(state, 'jib', null)).not.toBe('torn');
  });
});

describe('M143: what the close-up shows', () => {
  it('starts with a badly trimmed sail and follows the sheet that was worked last', () => {
    const chooser = createCloseUpChooser();
    let state = at('wd=60&ws=14&ms=0&js=30');
    expect(saw(chooser.now(state, 0))).toBe('main');
    state = sheets(state, { ctl_jib_sheet: 35 });
    expect(saw(chooser.now(state, 0))).toBe('jib');
    expect(saw(chooser.now(state, 0))).toBe('jib');
    state = sheets(state, { ctl_mainsheet: 10 });
    expect(saw(chooser.now(state, 0))).toBe('main');
  });

  it('starts with the sail that flaps, not with one that is good but at its limit', () => {
    const state = at('wd=40&ws=12&ms=60&js=40');
    expect(sailTrim('main', state.rig, state.rig.wind.awaDeg).state).toBe('luffing');
    expect(sailTrim('jib', state.rig, state.rig.wind.awaDeg).state).toBe('good');
    expect(saw(createCloseUpChooser().now(state, 0))).toBe('main');
  });

  it('a picked sail stays until a sheet moves', () => {
    const chooser = createCloseUpChooser();
    let state = at('wd=60&ws=14&ms=22&js=30');
    chooser.now(state, 0);
    chooser.pick('main');
    expect(saw(chooser.now(state, 0))).toBe('main');
    state = sheets(state, { ctl_jib_sheet: 40 });
    expect(saw(chooser.now(state, 0))).toBe('jib');
  });

  it('shows only a sail that is set, and nothing with none set at sea', () => {
    const jibOnly = at('wd=60&ws=14&mf=0&ms=22');
    const chooser = createCloseUpChooser();
    chooser.pick('main');
    expect(saw(chooser.now(jibOnly, 0))).toBe('jib');
    expect(createCloseUpChooser().now(at('wd=60&ws=14&mf=0&jf=0&js=100'), 0)).toBeNull();
  });

  it('shows the berth in harbour near it, and not from far off or under sail', () => {
    const moored = at('pl=marina&eng=1&mf=0&jf=0');
    const berth = berthFrame(moored);
    if (!berth) throw new Error('no berth');
    const place = (outM: number, sailing = false): AppState => ({
      ...(sailing ? at('pl=marina&wd=60&ws=10&mf=100&jf=100&js=30&eng=0') : moored),
      boat: { ...moored.boat, eastM: berth.eastM, northM: berth.northM + outM },
    });
    const near = place(boat.hull.stemX);
    expect(saw(createCloseUpChooser().now(near, 0))).toBe('berth');
    expect(createCloseUpChooser().now(place(300), 0)).toBeNull();
    expect(saw(createCloseUpChooser().now(place(boat.hull.stemX, true), 0))).not.toBe('berth');
  });

  it('measures from the stern to the quay, along the way out of the berth', () => {
    const moored = at('pl=marina&eng=1&mf=0&jf=0');
    const berth = berthFrame(moored);
    if (!berth) throw new Error('no berth');
    const h = (berth.headingDeg * Math.PI) / 180;
    const from = (outM: number, acrossM: number): AppState => ({
      ...moored,
      boat: {
        ...moored.boat,
        headingDeg: berth.headingDeg,
        eastM: berth.eastM + outM * Math.sin(h) + acrossM * Math.cos(h),
        northM: berth.northM + outM * Math.cos(h) - acrossM * Math.sin(h),
      },
    });
    const stern = sternInBerth(from(10, 0), berth);
    const farther = sternInBerth(from(13, 2), berth);
    expect(farther.outM - stern.outM).toBeCloseTo(3, 6);
    expect(farther.acrossM - stern.acrossM).toBeCloseTo(2, 6);
    // The picture always holds the quay, the berth and the whole boat.
    const room = berthRoom(from(40, 12).boat, berth);
    expect(room.outMin).toBeLessThan(0);
    expect(room.outMax).toBeGreaterThan(40);
    expect(room.acrossMin).toBeLessThanOrEqual(-berth.widthM / 2);
    expect(room.acrossMax).toBeGreaterThan(12 + boat.dimensions.beam / 2);
  });
});

const BAY = '?sea=flat&wd=90&ws=15&pl=bay&pe=-1640&pn=0&hdg=90&mf=0&jf=0';
const STATION = 'mode=realistic&wd=60&ws=14&ms=0&mf=100&js=30&wsb=a5.3.t&st=starboard';

describe('M144: the anchor and the winch in the close-up window', () => {
  it('shows the anchor while it is out, not the sails, and nothing once it is up', () => {
    const chooser = createCloseUpChooser();
    const out = parseUrlState(`${BAY}&an=34&ax=-1606,0&as=1`);
    expect(out.anchor.phase).toBe('set');
    expect(saw(chooser.now(out, 0))).toBe('anchor');
    expect(chooser.topics()).toEqual(['anchor']);
    const sailing: AppState = { ...at('wd=60&ws=14&ms=22&js=30'), anchor: out.anchor };
    expect(saw(chooser.now(sailing, 0))).toBe('anchor');
    expect(chooser.topics()).toEqual(['anchor']);
    expect(chooser.now(parseUrlState(BAY), 0)).toBeNull();
  });

  it('near her berth the berth comes first, and the anchor has a tab', () => {
    const moored = at('pl=marina&eng=1&mf=0&jf=0');
    const berth = berthFrame(moored);
    if (!berth) throw new Error('no berth');
    const state: AppState = {
      ...moored,
      boat: { ...moored.boat, eastM: berth.eastM, northM: berth.northM + boat.hull.stemX },
      anchor: { ...moored.anchor, phase: 'hanging', chainOutM: 2 },
    };
    const chooser = createCloseUpChooser();
    expect(saw(chooser.now(state, 0))).toBe('berth');
    expect(chooser.topics()).toEqual(['berth', 'anchor']);
    chooser.pick('anchor');
    expect(saw(chooser.now(state, 0))).toBe('anchor');
    expect(saw(chooser.now(state, 100))).toBe('anchor');
  });

  it('says what the anchor does: hangs, lies, slides, holds, and when the chain is lifted', () => {
    const base = parseUrlState(`${BAY}&an=34&ax=-1606,0&as=1`);
    const line = (anchor: Partial<AnchorState>, seabed: 'sand' | 'rock' = 'sand') =>
      anchorLine(
        { ...base, anchor: { ...base.anchor, dragging: false, alarm: false, ...anchor } },
        { depthAt: () => 5, seabedAt: () => seabed },
      );
    expect(line({ phase: 'hanging', chainOutM: 2 })).toBe('hanging');
    expect(line({ phase: 'bottom' })).toBe('lies');
    expect(line({ phase: 'bottom', dragging: true })).toBe('digging');
    expect(line({ phase: 'bottom', dragging: true, alarm: true })).toBe('drags');
    expect(line({ phase: 'bottom', dragging: true }, 'rock')).toBe('rock');
    // Just dug in it may slide a little on; farther means that it does not hold.
    expect(line({ phase: 'set', dragging: true, draggedM: 1.2 })).toBe('digging');
    expect(line({ phase: 'set', dragging: true, draggedM: 3 })).toBe('drags');
    // It has stopped; only the alarm has not been silenced yet.
    expect(line({ phase: 'set', chainOutM: 60, alarm: true, draggedM: 3 })).toBe('holds');
    // 60 m of chain on the bottom of 5 m of water stays there; 20 m so far from the bow does not.
    expect(line({ phase: 'set', chainOutM: 60 })).toBe('holds');
    expect(line({ phase: 'set', chainOutM: 20 })).toBe('lifts');
  });

  it('the chain counts as lifted up to the length the catenary gives, not in slack or on land', () => {
    const { anchor, boat: at0 } = parseUrlState(`${BAY}&an=34&ax=-1606,0&as=1`);
    const bottom = (depthM: number) => ({
      depthAt: () => depthM,
      seabedAt: () => 'sand' as const,
    });
    const roller = rollerPoint();
    const high = 5 + roller.y;
    const away = Math.hypot(at0.eastM + roller.x - anchor.eastM, at0.northM - anchor.northM);
    // A chain of length L that only just lies flat at the anchor: its shape has the parameter
    // a = (L² − D²) / 2D and spans a · asinh(L / a). The longest one the distance still lifts:
    const spans = (L: number) => {
      const a = (L * L - high * high) / (2 * high);
      return a * Math.asinh(L / a);
    };
    let longest = high + 0.01;
    while (spans(longest) < away) longest += 0.01;
    expect(longest).toBeGreaterThan(away);
    const lifted = (chainOutM: number, depthM = 5) =>
      chainLifted({ ...anchor, chainOutM }, at0, bottom(depthM));
    expect(lifted(longest - 0.1)).toBe(true);
    expect(lifted(longest + 0.1)).toBe(false);
    expect(lifted(60)).toBe(false);
    expect(lifted(20, 0)).toBe(false);
    expect(chainLifted({ ...anchor, phase: 'hanging', chainOutM: 2 }, at0, bottom(5))).toBe(false);
  });

  it('counts the metres a hanging anchor still has to go down', () => {
    const { anchor, boat: at0 } = parseUrlState(`${BAY}&an=2`);
    const env = { depthAt: () => 5, seabedAt: () => 'sand' as const };
    expect(anchor.phase).toBe('hanging');
    expect(anchorAboveBottomM(anchor, at0, env)).toBeCloseTo(5 + rollerPoint().y - 2, 6);
    expect(anchorAboveBottomM({ ...anchor, chainOutM: 30 }, at0, env)).toBe(0);
  });

  it('a winch picked at anchor stays while its sheet is worked', () => {
    const still = at(STATION);
    const out = parseUrlState(`${BAY}&an=34&ax=-1606,0&as=1`);
    const state: AppState = { ...still, anchor: out.anchor };
    const chooser = createCloseUpChooser();
    expect(saw(chooser.now(state, 0))).toBe('anchor');
    chooser.pick('winch');
    expect(saw(chooser.now(state, 100))).toBe('winch');
    expect(saw(chooser.now(sheets(state, { ctl_jib_sheet: 45 }), 200))).toBe('winch');
  });

  it('a turn more, or the self-tailer, is work at the winch too; walking up to it is not', () => {
    const still = at(STATION);
    const winch = still.realistic.winches.winch_primary_starboard;
    if (!winch) throw new Error('no winch');
    const having = (change: Partial<typeof winch>): AppState => ({
      ...still,
      realistic: {
        ...still.realistic,
        winches: {
          ...still.realistic.winches,
          winch_primary_starboard: { ...winch, ...change },
        },
      },
    });
    for (const change of [{ turns: 2 }, { selfTailer: false }]) {
      const chooser = createCloseUpChooser();
      expect(saw(chooser.now(still, 0))).toBe('main');
      expect(saw(chooser.now(having(change), 100))).toBe('winch');
    }
    const roped = createCloseUpChooser();
    roped.now(having({ tail: null, turns: 0 }), 0);
    expect(saw(roped.now(still, 100))).toBe('winch');
    const arrives = createCloseUpChooser();
    arrives.now({ ...still, realistic: { ...still.realistic, station: 'helm' } }, 0);
    expect(saw(arrives.now(still, 100))).toBe('main');
  });

  it('Realistic: the winch while it is worked and 6 seconds longer, then the sails again', () => {
    const chooser = createCloseUpChooser();
    const still = at(STATION);
    const worked: AppState = {
      ...still,
      realistic: { ...still.realistic, ease: { a5: 1 } },
    };
    expect(saw(chooser.now(still, 0))).toBe('main');
    expect(chooser.topics()).toEqual(['winch', 'jib', 'main']);
    expect(chooser.now(worked, 1000)).toMatchObject({ kind: 'winch', tail: 'a5' });
    // The sheet moves while it is worked: the picture stays at the winch.
    const eased = sheets(worked, { ctl_jib_sheet: 45 });
    expect(saw(chooser.now(eased, 2000))).toBe('winch');
    const after = sheets(still, { ctl_jib_sheet: 45 });
    expect(saw(chooser.now(after, 7900))).toBe('winch');
    expect(saw(chooser.now(after, 8100))).toBe('jib');
  });

  it('no winch in Easy, at the helm, while walking, or with no rope on it', () => {
    const topics = (state: AppState) => {
      const chooser = createCloseUpChooser();
      chooser.now(state, 0);
      return chooser.topics();
    };
    const still = at(STATION);
    const with_ = (realistic: Partial<AppState['realistic']>): AppState => ({
      ...still,
      realistic: { ...still.realistic, ...realistic },
    });
    expect(topics(at('mode=easy&wd=60&ws=14&ms=22&js=30'))).not.toContain('winch');
    expect(topics(with_({ station: 'helm' }))).not.toContain('winch');
    expect(topics(with_({ winches: {} }))).not.toContain('winch');
    const walk: WalkState = {
      to: 'starboard',
      start: [0, 0, 0],
      from: 'helm',
      nodes: ['starboard'],
      lengthM: 3,
      doneM: 1,
    };
    expect(topics(with_({ walk }))).not.toContain('winch');
    expect(topics(with_({}))).toContain('winch');
  });
});

describe('M143: when the window is open', () => {
  afterEach(forgetTeaching);

  it('by itself in Easy and in exercises; once chosen, the choice stays', () => {
    forgetTeaching();
    const easy = at('mode=easy');
    const real = at('mode=realistic');
    const exercise = at('mode=realistic&ex=tacking');
    expect(exercise.exercise).not.toBeNull();
    expect(closeUpWanted(easy)).toBe(true);
    expect(closeUpWanted(real)).toBe(false);
    expect(closeUpWanted({ ...real, exercise: exercise.exercise })).toBe(true);
    setTeaching('closeUp', 'easy', false);
    expect(closeUpWanted(easy)).toBe(false);
    expect(closeUpWanted({ ...easy, exercise: exercise.exercise })).toBe(false);
  });

  it('V opens and closes it on a computer, not on a phone', () => {
    const state = at('mode=easy');
    expect(keyAction('KeyV', 'v', false, state, true)).toBe('closeUp');
    expect(keyAction('KeyV', 'v', false, state, false)).toBeNull();
  });
});

describe('M143: where the window stands', () => {
  const view = { w: 1440, h: 660 };
  const box = (left: number, top: number, right: number, bottom: number) => ({
    left,
    top,
    right,
    bottom,
  });

  it('at the top right, as wide as the picture needs and no wider', () => {
    const place = closeUpPlace({ view, scale: 1, floor: 600, taken: [] });
    expect(place).not.toBeNull();
    expect(place?.top).toBe(8);
    expect((place?.left ?? 0) + (place?.width ?? 0)).toBe(1432);
  });

  it('leaves a narrow window one more line of text', () => {
    const wide = closeUpPlace({ view, scale: 1, floor: 600, taken: [] });
    const slim = closeUpPlace({ view: { w: 820, h: 740 }, scale: 1, floor: 680, taken: [] });
    expect(slim?.width).toBe(240);
    expect(slim?.foot).toBeGreaterThan((wide?.foot ?? 0) + 15);
  });

  it('under the step card, over an open card at the bottom, and ignores what stands left of it', () => {
    const step = box(950, 8, 1432, 162);
    const drawer = box(1000, 470, 1432, 600);
    const menu = box(8, 8, 257, 420);
    const place = closeUpPlace({ view, scale: 1, floor: 600, taken: [step, drawer, menu] });
    if (!place) throw new Error('no place');
    expect(place.top).toBeGreaterThan(step.bottom);
    expect(place.top + place.picture + 88).toBeLessThan(drawer.top);
  });

  it('nowhere when the column is full or the window low', () => {
    expect(
      closeUpPlace({ view, scale: 1, floor: 600, taken: [box(1000, 8, 1432, 560)] }),
    ).toBeNull();
    expect(closeUpPlace({ view: { w: 1152, h: 200 }, scale: 1, floor: 190, taken: [] })).toBeNull();
  });
});

describe('M143: the ribbons sit on the faces the wind gives them', () => {
  /** An upright sail along the boat, bulging `bulgeM` to starboard (a flapping sail: either way). */
  const grid = (bulgeM: number): SailGrid => {
    const [rows, columns] = [8, 8];
    const points: SailGrid['points'] = [];
    for (let i = 0; i <= rows; i += 1)
      for (let j = 0; j <= columns; j += 1)
        points.push([-j * 0.6, 2 + i * 2, bulgeM * Math.sin((Math.PI * j) / columns)]);
    return { rows, columns, points } as SailGrid;
  };

  it('a sail that flaps to the wrong side still lifts the ribbon on the windward face', () => {
    const material = () => new THREE.MeshBasicMaterial();
    const telltales = buildTelltales({
      telltalePort: material(),
      telltaleStarboard: material(),
      tear: material(),
    } as unknown as BoatMaterials);
    // Wind from starboard, the sheets out: both sails flap.
    const state = at('wd=60&ws=12&ms=100&js=100');
    expect(sailTrim('main', state.rig, state.rig.wind.awaDeg).state).toBe('luffing');
    for (const bulge of [0.5, -0.5]) {
      const draw = { shown: true, grid: grid(bulge) };
      telltales.update(state.rig, state.rig.wind.awaDeg, draw, draw, { main: 0, jib: 0 }, 1);
      expect(telltales.spot('main')?.leeSide, `bulge ${bulge}`).toBe(-1);
    }
    // Head to wind the side does not jump with every small shift.
    const draw = { shown: true, grid: grid(0) };
    telltales.update(state.rig, -1, draw, draw, { main: 0, jib: 0 }, 1.1);
    expect(telltales.spot('main')?.leeSide).toBe(-1);
    telltales.update(state.rig, -30, draw, draw, { main: 0, jib: 0 }, 1.2);
    expect(telltales.spot('main')?.leeSide).toBe(1);
  });
});

describe('language files', () => {
  it('no text stands twice in a file: the second one would silently win', () => {
    for (const code of LANGUAGES) {
      const text = readFileSync(`content/lang/${code}/ui.json`, 'utf8');
      const keys = [...text.matchAll(/^ {2}"([^"]+)":/gm)].map((match) => match[1]);
      const twice = keys.filter((key, i) => keys.indexOf(key) !== i);
      expect(keys.length, code).toBeGreaterThan(100);
      expect(twice, code).toEqual([]);
    }
  });
});
