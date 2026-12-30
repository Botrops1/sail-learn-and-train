import { sailingInPlace } from '../src/app/activity';
import { describe, expect, it } from 'vitest';
import { placeIds, placeKind } from '../src/model/places';
import { APP_MODES } from '../src/app/appMode';
import { initialState, reduce, type AppState } from '../src/app/store';
import { parseUrlState, serializeUrlState } from '../src/app/urlState';
import { DINGHY, HANSE_508, useBoat } from '../src/model/boat';
import trogirFile from '../content/areas/trogir.json';
import { area, useArea, type AreaData } from '../src/model/area';
import { GROUPS, groupEntries, learnEntry } from '../src/model/glossary';
import {
  layoutOrder,
  MODE_LAYOUTS,
  SECTION_IDS,
  TAB_OF,
  consolePlace,
  drawerOf,
  drawerSections,
  sectionAvailable,
  aloneOnTab,
  tabOf,
} from '../src/ui/modes';
import { placeOf } from '../src/ui/panelTabs';

describe('MODE_LAYOUTS (PHASE5_SPEC 4.4, 8.8 test 1)', () => {
  for (const mode of APP_MODES) {
    it(`${mode}: every section once`, () => {
      const layout = MODE_LAYOUTS[mode];
      expect([...layout.order].sort()).toEqual([...SECTION_IDS].sort());
      expect(new Set(layout.order).size).toBe(layout.order.length);
    });
  }
});

describe('sectionAvailable (8.8 test 2)', () => {
  it('autopilot and engine only in Easy; Settings on the phone only (M52: the chips open cards elsewhere); the rest always', () => {
    const easy = initialState();
    const real = reduce(easy, { type: 'setAppMode', mode: 'realistic' });
    for (const id of ['autopilot', 'engine'] as const) {
      expect(sectionAvailable(id, easy)).toBe(true);
      expect(sectionAvailable(id, real)).toBe(false);
    }
    // M174: a phone has simple lines only, so no choice of controls.
    expect(sectionAvailable('settings', easy, 'stacked')).toBe(true);
    expect(sectionAvailable('mode', easy, 'stacked')).toBe(false);
    for (const id of ['mode', 'settings'] as const) {
      expect(sectionAvailable(id, easy, 'console')).toBe(false);
      expect(sectionAvailable(id, easy)).toBe(false);
      expect(sectionAvailable(id, real, 'console')).toBe(false);
    }
    for (const id of ['ropes', 'sails', 'conditions', 'learn', 'place', 'harbour'] as const) {
      expect(sectionAvailable(id, easy)).toBe(true);
      expect(sectionAvailable(id, real)).toBe(true);
    }
  });
});

describe('M130: the section Sail to (PHASE_GOAL_SPEC 6.5)', () => {
  it('stands under the choice of controls, in Sail', () => {
    for (const mode of APP_MODES) expect(MODE_LAYOUTS[mode].order[1], mode).toBe('goal');
    expect(TAB_OF.goal).toBe('sail');
  });

  it('shows while sailing freely, on the console; not on a phone (M174), in Learn, Exercises or on the dinghy', () => {
    const easy = initialState();
    for (const layout of ['stacked', 'console'] as const) {
      const wide = layout === 'console';
      expect(sectionAvailable('goal', easy, layout)).toBe(wide);
      expect(sectionAvailable('goal', { ...easy, appMode: 'realistic' }, layout)).toBe(wide);
      expect(sectionAvailable('goal', { ...easy, appMode: 'learn' }, layout)).toBe(false);
      expect(sectionAvailable('goal', { ...easy, appMode: 'exercise' }, layout)).toBe(false);
    }
    useBoat(DINGHY.id, DINGHY.name, DINGHY.data);
    try {
      expect(sectionAvailable('goal', easy)).toBe(false);
    } finally {
      useBoat(HANSE_508.meta.id, HANSE_508.meta.name, HANSE_508);
    }
  });
});

describe('M170: the three places of the phone', () => {
  it('Boat has the parts, Practise the exercises, Sail the rest; the settings are apart', () => {
    const apart = SECTION_IDS.filter((id) => TAB_OF[id] !== 'sail');
    expect(apart.map((id) => [id, TAB_OF[id]])).toEqual([
      ['exercises', 'practise'],
      ['learn', 'boat'],
      ['settings', 'settings'],
    ]);
  });

  it('a loaded exercise keeps all it uses in Practise', () => {
    const state = initialState();
    const loaded = parseUrlState('?m=exercise&ex=points-of-sail');
    expect(loaded.exercise).not.toBeNull();
    for (const id of SECTION_IDS) {
      expect(tabOf(id, state), id).toBe(TAB_OF[id]);
      expect(tabOf(id, loaded), id).toBe(id === 'settings' ? 'settings' : 'practise');
    }
    expect(SECTION_IDS.filter((id) => aloneOnTab(id, state))).toEqual([
      'exercises',
      'learn',
      'settings',
    ]);
    expect(SECTION_IDS.filter((id) => aloneOnTab(id, loaded))).toEqual(['settings']);
  });

  it('each app mode has its place', () => {
    expect(APP_MODES.map(placeOf)).toEqual(['boat', 'sail', 'sail', 'practise']);
  });
});

describe('M38: Mode first and Settings last (issues #91, #93)', () => {
  for (const mode of APP_MODES) {
    it(`${mode}: Mode is the first section of column 1 and Settings the last; neither is in column 2; no Rope colours section`, () => {
      const layout = MODE_LAYOUTS[mode];
      expect(layout.order[0]).toBe('mode');
      expect(layout.order[layout.order.length - 1]).toBe('settings');
      expect(SECTION_IDS as readonly string[]).not.toContain('legend');
    });
  }
});

describe('the mode in the store (8.8 test 3)', () => {
  it('follows the ropes mode, except in Learn', () => {
    const state = initialState();
    expect(state.appMode).toBe('easy');
    const real = reduce(state, { type: 'setAppMode', mode: 'realistic' });
    expect(real.appMode).toBe('realistic');
    expect(real.settings.ropesMode).toBe('realistic');
    const learn = reduce(real, { type: 'setAppMode', mode: 'learn' });
    expect(learn.appMode).toBe('learn');
    expect(learn.settings.ropesMode).toBe('realistic');
    const easyRopes = reduce(learn, { type: 'setRopesMode', mode: 'easy' });
    expect(easyRopes.settings.ropesMode).toBe('easy');
    expect(easyRopes.appMode).toBe('learn');
    expect(reduce(state, { type: 'setRopesMode', mode: 'realistic' }).appMode).toBe('realistic');
    expect(reduce(learn, { type: 'reset' }).appMode).toBe('easy');
    expect(reduce(state, { type: 'setAppMode', mode: 'easy' })).toBe(state);
    expect(reduce(learn, { type: 'setAppMode', mode: 'learn' })).toBe(learn);
  });

  it('keeps the invariant: learn, or the ropes mode', () => {
    let state: AppState = initialState();
    for (const mode of ['realistic', 'learn', 'easy', 'learn', 'realistic'] as const) {
      state = reduce(state, { type: 'setAppMode', mode });
      expect(state.appMode === 'learn' || state.appMode === state.settings.ropesMode).toBe(true);
    }
  });
});

describe('the mode in the link (8.8 test 4)', () => {
  const parse = (query: string) => parseUrlState(query, 'low');
  it('parses m and the old learn links', () => {
    expect(parse('?m=learn').appMode).toBe('learn');
    expect(parse('?m=learn').learn).toBeNull();
    expect(parse('?learn=rope_vang').appMode).toBe('learn');
    expect(parse('?learn=part_made_up').appMode).toBe('easy');
    expect(parse('?mode=realistic').appMode).toBe('realistic');
    const both = parse('?mode=realistic&learn=rope_vang');
    expect(both.appMode).toBe('learn');
    expect(both.settings.ropesMode).toBe('realistic');
    expect(parse('?m=easy').appMode).toBe('easy');
    expect(parse('?m=easy&mode=realistic').appMode).toBe('realistic');
  });

  it('writes m=learn right after cam, and learn= only in Learn mode', () => {
    const learn = reduce(initialState(), { type: 'setAppMode', mode: 'learn' });
    expect(serializeUrlState(learn)).toContain('&cam=side-port&m=learn&');
    const open = reduce(learn, { type: 'openLearn', id: 'rope_vang' });
    const link = serializeUrlState(open);
    expect(link).toContain('&m=learn');
    expect(link).toContain('learn=rope_vang');
    const easy = reduce(open, { type: 'setAppMode', mode: 'easy' });
    expect(easy.learn).toBe('rope_vang');
    const easyLink = serializeUrlState(easy);
    expect(easyLink).not.toMatch(/[?&]m=/);
    expect(easyLink).not.toMatch(/[?&]learn=/);
  });

  it('round-trips the three modes', () => {
    for (const mode of APP_MODES) {
      const state = reduce(initialState(), { type: 'setAppMode', mode });
      expect(parseUrlState(serializeUrlState(state), 'low').appMode).toBe(mode);
    }
  });
});

describe('Show me links (8.8 test 5)', () => {
  it('still round-trip and never carry m=', () => {
    let checked = 0;
    for (const group of GROUPS) {
      for (const id of groupEntries(group, 'en')) {
        const query = learnEntry(id, 'en')?.showMeQuery;
        if (!query) continue;
        checked++;
        expect(query, id).not.toMatch(/[?&]m=/);
        // A link for the training dinghy is read with the dinghy in use, as the app starts it (M113).
        const dinghy = new URLSearchParams(query).get('boat') === 'dinghy';
        if (dinghy) useBoat(DINGHY.id, DINGHY.name, DINGHY.data);
        // A link in the real area is read with that area in use, as the app starts it (M128).
        const real = new URLSearchParams(query).get('ar') === 'trogir';
        const was = area;
        if (real) useArea(trogirFile as unknown as AreaData);
        const back = new URLSearchParams(serializeUrlState(parseUrlState(query, 'low')));
        if (real) useArea(was);
        if (dinghy) useBoat(HANSE_508.meta.id, HANSE_508.meta.name, HANSE_508);
        for (const [key, value] of new URLSearchParams(query)) {
          expect(back.get(key), `${id}: ${key}`).toBe(value);
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});

/** M124 (PHASE_CONSOLE_SPEC 12.5): the order Harbour mode had, now Sail freely in a place. */
const AT_MARINA = layoutOrder({
  appMode: 'easy',
  harbour: { ...initialState().harbour, place: 'marina' },
});

describe('Sail freely in a place (M41 Harbour mode, M124, PHASE7_SPEC 7.5)', () => {
  it('12.8 test 4: layoutOrder by the mode and the place', () => {
    const easy = initialState();
    const marina = { ...easy.harbour, place: 'marina' as const };
    expect(layoutOrder(easy)).toEqual(MODE_LAYOUTS.easy.order);
    expect(layoutOrder({ appMode: 'easy', harbour: marina })).toEqual([
      'mode',
      'goal',
      'engine',
      'helm',
      'harbour',
      'status',
      'anchor',
      'place',
      'conditions',
      'sails',
      'ropes',
      'dinghy',
      'autopilot',
      'learn',
      'exercises',
      'settings',
    ]);
    expect(layoutOrder({ appMode: 'learn', harbour: marina })).toEqual(MODE_LAYOUTS.learn.order);
  });

  it('12.8 test 5: sailingInPlace is false for Learn and Exercise in any place', () => {
    for (const place of placeIds()) {
      const harbour = { ...initialState().harbour, place };
      expect(sailingInPlace({ appMode: 'learn', harbour })).toBe(false);
      expect(sailingInPlace({ appMode: 'exercise', harbour })).toBe(false);
      expect(sailingInPlace({ appMode: 'realistic', harbour })).toBe(placeKind(place) !== 'open');
    }
  });

  it('puts the engine (which holds the thrusters) first, then the harbour gear', () => {
    // M53: the Helm section (Realistic ropes only) follows the engine; it is left out here.
    const order = AT_MARINA.filter((id) => id !== 'mode' && id !== 'goal' && id !== 'helm');
    expect(order[0]).toBe('engine');
    expect(order[1]).toBe('harbour');
  });

  it('M42, M46: the Place and Anchor sections come just before the Harbour gear in the other modes, and after it in Harbour', () => {
    for (const mode of ['easy', 'realistic', 'learn'] as const) {
      const order = MODE_LAYOUTS[mode].order;
      expect(order.indexOf('place'), mode).toBe(order.indexOf('harbour') - 2);
      expect(order.indexOf('anchor'), mode).toBe(order.indexOf('harbour') - 1);
    }
    // M55: the Status section follows the Harbour gear in every mode; it is left out here.
    const rest = AT_MARINA.filter(
      (id) => id !== 'mode' && id !== 'goal' && id !== 'helm' && id !== 'status',
    );
    expect(rest.slice(0, 4)).toEqual(['engine', 'harbour', 'anchor', 'place']);
  });
});

describe('M53: the Helm section (11.5)', () => {
  it('is available only with Realistic ropes', () => {
    const easy = initialState();
    const real = reduce(easy, { type: 'setAppMode', mode: 'realistic' });
    expect(sectionAvailable('helm', easy)).toBe(false);
    expect(sectionAvailable('helm', real)).toBe(true);
    expect(sectionAvailable('helm', real, 'stacked')).toBe(false);
    expect(sectionAvailable('helm', real, 'console')).toBe(true);
  });

  it('follows ropes in Easy, Learn and Realistic, and engine in Harbour', () => {
    for (const mode of ['easy', 'learn', 'realistic'] as const) {
      const { order } = MODE_LAYOUTS[mode];
      // M114: the Balance section stands between Ropes and Helm.
      expect(order.indexOf('dinghy'), mode).toBe(order.indexOf('ropes') + 1);
      expect(order.indexOf('helm'), mode).toBe(order.indexOf('dinghy') + 1);
    }
    expect(AT_MARINA.indexOf('helm')).toBe(AT_MARINA.indexOf('engine') + 1);
  });

  it('is in Sail', () => {
    expect(TAB_OF.helm).toBe('sail');
  });
});

describe('M55: the Status section (13.4)', () => {
  it('is always available on the console and follows the Harbour gear in every mode', () => {
    const easy = initialState();
    const real = reduce(easy, { type: 'setAppMode', mode: 'realistic' });
    expect(sectionAvailable('status', easy, 'console')).toBe(true);
    expect(sectionAvailable('status', real, 'console')).toBe(true);
    expect(TAB_OF.status).toBe('sail');
    for (const order of [
      ...(['easy', 'realistic', 'learn'] as const).map((mode) => MODE_LAYOUTS[mode].order),
      AT_MARINA,
    ]) {
      expect(order.indexOf('status')).toBe(order.indexOf('harbour') + 1);
    }
  });
});

describe('Exercises mode (M66)', () => {
  it('the exercises section is always available for a boat with exercises, on a phone too (M170)', () => {
    const easy = initialState();
    expect(sectionAvailable('exercises', easy, 'stacked')).toBe(true);
    const exercise = reduce(easy, { type: 'setAppMode', mode: 'exercise' });
    expect(sectionAvailable('exercises', exercise, 'stacked')).toBe(true);
    expect(exercise.settings.ropesMode).toBe('easy');
    expect(exercise.exercise).toBeNull();
  });
});

describe('an exercise hides the sections it does not use (owner, PR 144)', () => {
  it('keeps Mode, Exercises, Settings and the listed sections, hides the rest', () => {
    const setup = parseUrlState('?m=exercise&ex=points-of-sail');
    expect(setup.exercise).not.toBeNull();
    for (const id of ['ropes', 'sails', 'autopilot', 'conditions', 'learn', 'exercises'] as const) {
      expect(sectionAvailable(id, setup), id).toBe(true);
    }
    for (const id of ['engine', 'place', 'anchor', 'harbour', 'status'] as const) {
      expect(sectionAvailable(id, setup, 'stacked'), id).toBe(false);
    }
    // M123 (PHASE_CONSOLE_SPEC 11.5): on the console only drawers follow the list; blocks stay.
    for (const id of ['place', 'status'] as const) {
      expect(sectionAvailable(id, setup, 'console'), id).toBe(false);
    }
    for (const id of ['engine', 'anchor', 'harbour', 'ropes'] as const) {
      expect(sectionAvailable(id, setup, 'console'), id).toBe(true);
    }
    expect(sectionAvailable('mode', setup, 'stacked')).toBe(false);
    expect(sectionAvailable('settings', setup, 'stacked')).toBe(true);
  });

  it('shows the sections again in the list, with no exercise loaded', () => {
    const list = parseUrlState('?m=exercise');
    expect(list.exercise).toBeNull();
    for (const id of ['engine', 'place', 'anchor', 'harbour', 'status'] as const) {
      expect(sectionAvailable(id, list), id).toBe(true);
    }
  });
});

describe('console places (PHASE_CONSOLE_SPEC 7.4)', () => {
  it('the steering and the helm share the wheel block, one per ropes mode', () => {
    // M120: the wheel block is drawn by consoleWheel.ts; the sections it replaces leave the page.
    for (const ropes of ['easy', 'realistic'] as const) {
      expect(consolePlace('autopilot', ropes)).toEqual({ replacedBy: 'wheel' });
      expect(consolePlace('helm', ropes)).toEqual({ replacedBy: 'wheel' });
    }
  });

  it('the engine block replaces the Engine section, Balance stays in it, Sails is a drawer (both ropes modes)', () => {
    for (const ropes of ['easy', 'realistic'] as const) {
      expect(consolePlace('engine', ropes)).toEqual({ replacedBy: 'engine' });
      expect(consolePlace('dinghy', ropes)).toEqual({ block: 'engine' });
      expect(consolePlace('sails', ropes)).toEqual({ drawer: 'sails' });
    }
  });

  it('the rest are drawers (Ropes is the line blocks, M121); Mode and Settings have no place (both ropes modes)', () => {
    for (const ropes of ['easy', 'realistic'] as const) {
      expect(consolePlace('ropes', ropes)).toEqual({ replacedBy: 'port' });
      expect(consolePlace('harbour', ropes)).toEqual({ block: 'harbour' });
      expect(consolePlace('anchor', ropes)).toEqual({ block: 'harbour' });
      for (const id of ['conditions', 'exercises', 'learn', 'place', 'status'] as const) {
        expect(consolePlace(id, ropes)).toEqual({ drawer: id });
      }
      expect(consolePlace('mode', ropes)).toBeNull();
      expect(consolePlace('settings', ropes)).toBeNull();
    }
  });

  it('M122: the anchor is available on the console in both ropes modes; the phone has none (M174)', () => {
    const base = initialState();
    const realistic = reduce(base, { type: 'setRopesMode', mode: 'realistic' });
    expect(sectionAvailable('anchor', realistic, 'console')).toBe(true);
    expect(sectionAvailable('anchor', realistic, 'stacked')).toBe(false);
    expect(sectionAvailable('anchor', base, 'stacked')).toBe(false);
  });

  it('a drawer holds the sections whose place is that drawer', () => {
    expect(drawerSections('conditions')).toEqual(['conditions']);
    expect(drawerSections('status')).toEqual(['status']);
    expect(drawerOf('ropes', 'easy')).toBeNull();
    expect(drawerOf('engine', 'easy')).toBeNull();
  });
});
