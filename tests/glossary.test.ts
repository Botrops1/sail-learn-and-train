import { readdirSync, readFileSync, statSync } from 'node:fs';
import { QUOTED_UI_LABELS } from './quotedLabels';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import registry from '../content/registry/parts.json';
import trogirFile from '../content/areas/trogir.json';
import { area, useArea, type AreaData } from '../src/model/area';
import { mpsToKn } from '../src/model/angles';
import { DINGHY, HANSE_508, useBoat } from '../src/model/boat';
import { boatLabelsFor } from '../src/model/boatLabels';
import { BUILT_IN_BOATS } from '../src/model/boat';
import { part } from '../src/ui/i18n';
import {
  GLOSSARIES,
  GROUPS,
  glossaryText,
  groupEntries,
  learnEntry,
  partOnBoat,
  searchGlossary,
  FAR_AWAY,
  NOT_DRAWN,
  sourceLink,
  type GlossaryText,
} from '../src/model/glossary';
import { dangerZone } from '../src/model/gybe';
import { entryFor } from '../src/model/panelEntries';
import { significantHeightM, waveTrains } from '../src/model/waves';
import { reduce } from '../src/app/store';
import {
  buildExercisesReviewDoc,
  buildReviewDoc,
  buildUiReviewDoc,
} from '../scripts/review-doc.mjs';
import { parseUrlState, serializeUrlState } from '../src/app/urlState';

/** The entries that are complete in every language (3.2): M20's 18, M21's 55 and M22's 58 (every registry id). */
const COMPLETE_IDS = [
  'rope_mainsheet',
  'rope_jib_sheet',
  'rope_vang',
  'rope_topping_lift',
  'rope_outhaul',
  'rope_main_furling_line',
  'rope_jib_furling_line',
  'rope_main_halyard',
  'rope_spi_halyard',
  'sail_main',
  'sail_jib',
  'sail_gennaker',
  'sailpart_head',
  'sailpart_tack',
  'sailpart_clew',
  'sailpart_luff',
  'sailpart_leech',
  'sailpart_foot',
  'part_hull',
  'part_bow',
  'part_stern',
  'part_deck',
  'part_coachroof',
  'part_cockpit',
  'part_companionway',
  'part_keel',
  'part_rudder',
  'part_saildrive',
  'part_lifelines',
  'part_mast',
  'part_boom',
  'part_gooseneck',
  'part_spreader',
  'part_shroud',
  'part_forestay',
  'part_backstay',
  'part_windex',
  'part_telltale',
  'part_vang_strut',
  'fit_sprayhood',
  'part_main_furling_gearbox',
  'part_jib_furler',
  'fit_mainsheet_boom_blocks',
  'fit_mainsheet_deck_blocks',
  'fit_self_tacking_track',
  'fit_self_tacking_car',
  'fit_clutch',
  'clutch_bank_a',
  'clutch_bank_b',
  'clutch_jib_roll',
  'fit_rope_bin',
  'fit_winch',
  'winch_primary_port',
  'winch_primary_starboard',
  'part_winch_handle',
  'winch_secondary_port',
  'winch_secondary_starboard',
  'helm_port',
  'helm_starboard',
  'fit_compass',
  'engine_control',
  'fit_mast_base_turning_blocks',
  'fit_line_channels',
  'fit_anchor_windlass',
  'fit_bow_roller',
  'fit_mooring_cleat',
  'fit_anchor',
  'fit_anchor_chain',
  'fit_fairlead',
  'fit_fender',
  'fit_fender_ball',
  'fit_autopilot_control',
  'fit_instrument_display',
  'env_water',
  'env_wind',
  'env_wake',
  'env_boom_danger_zone',
  'env_buoy',
  // M128: the real area's sea marks
  'env_mark_port',
  'env_mark_starboard',
  'env_mark_cardinal',
  'env_mark_danger',
  'env_mark_special',
  'env_mark_safe',
  'env_light',
  // M22: the 25 sailing words and the 33 new words
  'term_sheet',
  'term_halyard',
  'term_port',
  'term_starboard',
  'term_windward',
  'term_leeward',
  'term_true_wind',
  'term_apparent_wind',
  'term_starboard_tack',
  'term_port_tack',
  'term_tacking',
  'term_gybe',
  'term_luffing',
  'term_ease',
  'term_trim',
  'term_twist',
  'term_telltale',
  'term_no_go_zone',
  'term_close_hauled',
  'term_close_reach',
  'term_beam_reach',
  'term_broad_reach',
  'term_run',
  'term_reef',
  'term_preventer',
  'term_north',
  'term_east',
  'term_south',
  'term_west',
  'term_compass_point',
  'term_ahead',
  'term_astern',
  'term_abeam',
  'term_quarter',
  'term_heading',
  'term_wind_direction',
  'term_knot',
  'term_beaufort',
  'term_gust',
  'term_lull',
  'term_wind_shift',
  'term_bora',
  'term_jugo',
  'term_maestral',
  'term_heel',
  'term_weather_helm',
  'term_round_up',
  'term_in_irons',
  'term_head_up',
  'term_bear_away',
  'term_stall',
  'term_hull_speed',
  'term_fetch',
  'term_white_horses',
  'term_wave_height',
  'term_heave',
  'term_pitch',
  'term_roll',
];

const LANGUAGES = Object.keys(GLOSSARIES);

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`missing: ${what}`);
  return value;
}
const textOf = (id: string, code: string): GlossaryText =>
  must(glossaryText(id, code), `${code}/${id}`);
const entries = registry.entries as {
  id: string;
  kind: string;
  status: string;
  sources: string[];
  controls?: string[];
  related?: string[];
  showMe?: string;
}[];
const REGISTRY_IDS = entries.map((entry) => entry.id);
/** M117: a key `<id>@<boatId>` is a boat's own text for an entry. */
const isOwnText = (key: string): boolean => key.includes('@');

const nonEmpty = (text: string | undefined): boolean =>
  typeof text === 'string' && text.trim() !== '';

/** Complete (3.2): `short`, `what`, and everything optional that the English entry has. */
function isComplete(id: string, text: GlossaryText): boolean {
  const en = glossaryText(id, 'en');
  if (!en) return false;
  if (!nonEmpty(text.short) || !nonEmpty(text.what)) return false;
  if (en.onThisBoat !== undefined && !nonEmpty(text.onThisBoat)) return false;
  if (en.mistakes !== undefined && text.mistakes?.length !== en.mistakes.length) return false;
  if (en.showMe !== undefined && !nonEmpty(text.showMe)) return false;
  return true;
}

describe('glossary files (PHASE4_SPEC 6.8)', () => {
  it('1. every registry id has an entry in every glossary, and no glossary has another id', () => {
    expect(LANGUAGES).toContain('en');
    expect(LANGUAGES).toContain('ru');
    for (const code of LANGUAGES) {
      const file = must(GLOSSARIES[code], code);
      expect(file.language, code).toBe(code);
      expect(
        Object.keys(file.entries).filter((key) => !isOwnText(key)),
        code,
      ).toEqual(REGISTRY_IDS);
    }
  });

  it('1b. every @ key names a registry id and a built-in boat; every language has the same @ keys as en', () => {
    const ownKeys = (code: string): string[] =>
      Object.keys(must(GLOSSARIES[code], code).entries).filter(isOwnText);
    const english = ownKeys('en');
    expect(english.length).toBeGreaterThan(0);
    for (const key of english) {
      const [id, boatOf] = key.split('@');
      expect(REGISTRY_IDS, key).toContain(id);
      expect(
        BUILT_IN_BOATS.map((boat) => boat.id),
        key,
      ).toContain(boatOf);
      // The boat's text replaces the whole entry: every field of a complete entry is there.
      for (const code of LANGUAGES) {
        const text = must(GLOSSARIES[code]?.entries[key], `${code}/${key}`);
        expect(nonEmpty(text.name), `${code}/${key}`).toBe(true);
        expect(nonEmpty(text.short), `${code}/${key}`).toBe(true);
        expect(nonEmpty(text.what), `${code}/${key}`).toBe(true);
        expect(text.textStatus, `${code}/${key}`).toBe('draft');
      }
    }
    for (const code of LANGUAGES) expect(ownKeys(code), code).toEqual(english);
  });

  it('2. names, alternatives and text status are well formed', () => {
    for (const code of LANGUAGES) {
      for (const entry of entries) {
        const text = textOf(entry.id, code);
        const where = `${code}/${entry.id}`;
        expect(nonEmpty(text.name), where).toBe(true);
        expect(Array.isArray(text.alternatives), where).toBe(true);
        const seen = new Set<string>([
          text.name.toLowerCase(),
          ...boatLabelsFor(entry.id).map((label) => label.toLowerCase()),
        ]);
        for (const alt of text.alternatives) {
          expect(nonEmpty(alt.term), where).toBe(true);
          if (alt.note !== undefined) expect(nonEmpty(alt.note), where).toBe(true);
          expect(seen.has(alt.term.toLowerCase()), `${where}: "${alt.term}" repeats`).toBe(false);
          seen.add(alt.term.toLowerCase());
        }
        expect(['draft', 'sailor-reviewed'], where).toContain(text.textStatus);
      }
    }
  });

  it('3. English has a one-liner everywhere; the complete entries are complete in every language', () => {
    for (const entry of entries) {
      expect(nonEmpty(glossaryText(entry.id, 'en')?.short), entry.id).toBe(true);
    }
    for (const code of LANGUAGES) {
      for (const id of COMPLETE_IDS) {
        expect(isComplete(id, textOf(id, code)), `${code}/${id}`).toBe(true);
      }
    }
  });

  it('4. show-me text exactly where the registry has a scene', () => {
    for (const entry of entries) {
      for (const code of LANGUAGES) {
        const text = textOf(entry.id, code);
        if (entry.showMe === undefined) {
          expect(text.showMe, `${code}/${entry.id}`).toBeUndefined();
        } else if (isComplete(entry.id, text)) {
          expect(nonEmpty(text.showMe), `${code}/${entry.id}`).toBe(true);
        }
      }
    }
  });

  it('5. registry facts: version 2, statuses, sources, controls and related', () => {
    expect(registry.schemaVersion).toBe(2);
    const idSet = new Set(REGISTRY_IDS);
    for (const entry of entries) {
      expect(Object.keys(registry.statusValues), entry.id).toContain(entry.status);
      for (const key of entry.sources) {
        expect(Object.keys(registry.sourceKeys), `${entry.id}: ${key}`).toContain(key);
        expect(sourceLink(key, 'https://example.org/repo'), `${entry.id}: ${key}`).toBeDefined();
      }
      for (const id of entry.controls ?? []) {
        expect(entryFor(id), `${entry.id} controls ${id}`).toBeDefined();
      }
      const related = entry.related ?? [];
      expect(new Set(related).size, `${entry.id} related repeats`).toBe(related.length);
      for (const id of related) {
        expect(idSet.has(id), `${entry.id} related ${id}`).toBe(true);
        expect(id, `${entry.id} relates to itself`).not.toBe(entry.id);
      }
      // The words on the boat come from the boat file (owner, PR #54), not the registry.
      for (const old of ['names', 'aliases', 'short', 'boatLabel']) {
        expect(old in entry, entry.id).toBe(false);
      }
    }
  });

  it('sourceLink shows each kind of key', () => {
    const repo = 'https://github.com/o/r';
    expect(sourceLink('brochure', repo)).toEqual({ kind: 'brochure' });
    expect(sourceLink('owner', repo)).toEqual({ kind: 'owner' });
    expect(sourceLink('photo:vang', repo)).toEqual({
      kind: 'photo',
      href: `${repo}/blob/main/docs/reference/photos/mast-gooseneck-vang-outhaul.jpg`,
      name: 'mast-gooseneck-vang-outhaul',
    });
    expect(sourceLink('wiki:point-of-sail', repo)).toEqual({
      kind: 'url',
      href: 'https://en.wikipedia.org/wiki/Point_of_sail',
      text: 'en.wikipedia.org/wiki/Point_of_sail',
    });
    expect(sourceLink('no-such-key', repo)).toBeUndefined();
  });

  it('learnEntry joins the registry facts and the text', () => {
    const vang = learnEntry('rope_vang');
    expect(vang?.text.name).toBe('Vang');
    expect(vang?.boatLabels).toEqual(['Vang']);
    expect(vang?.status).toBe('photo-confirmed');
    expect(vang?.controls).toEqual(['rope_vang']);
    expect(vang?.showMeQuery).toMatch(/^\?wd=90/);
    expect(learnEntry('sail_gennaker')?.showMeQuery).toBeNull();
    expect(learnEntry('part_made_up')).toBeUndefined();
    expect(learnEntry('rope_vang', 'xx')).toBeUndefined();
    expect(learnEntry('rope_vang', 'ru')?.text.name).toBe('оттяжка гика');
  });
});

describe('show-me links (PHASE4_SPEC 3.5, 6.8)', () => {
  const withScene = entries.filter((entry) => entry.showMe !== undefined);

  it('6. every link is canonical and keeps the viewer’s own keys out', () => {
    expect(withScene.length).toBeGreaterThan(0);
    for (const entry of withScene) {
      const query = must(entry.showMe, entry.id);
      expect(query.startsWith('?'), entry.id).toBe(true);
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
        expect(back.get(key), `${entry.id}: ${key}`).toBe(value);
        expect(['learn', 'detail', 'debug', 'lang'], `${entry.id}: ${key}`).not.toContain(key);
      }
    }
  });
});

/** A scene as the Show me button opens it, stepped for `seconds` (5 s unless said). */
function scene(query: string, seconds = 5) {
  let state = parseUrlState(query, 'low');
  for (let i = 0; i < seconds * 60; i++) state = reduce(state, { type: 'step', dt: 1 / 60 });
  return state;
}
const showMe = (id: string): string => must(entries.find((entry) => entry.id === id)?.showMe, id);
const between = (value: number, low: number, high: number) => {
  expect(value).toBeGreaterThanOrEqual(low);
  expect(value).toBeLessThanOrEqual(high);
};

describe('7. show-me scenes show what their text says', () => {
  it('rope_mainsheet: the boom is out, and in at ms=0', () => {
    const out = scene(showMe('rope_mainsheet'));
    between(Math.abs(out.rig.theta.value), 44, 54);
    const inn = scene(showMe('rope_mainsheet').replace('ms=60', 'ms=0'));
    expect(Math.abs(inn.rig.theta.value)).toBeLessThan(2);
  });

  it('rope_jib_sheet: about 30° out, and about 14° with the sheet in', () => {
    between(Math.abs(scene(showMe('rope_jib_sheet')).rig.jibSolution.headingDeg), 29, 33);
    const inn = scene(showMe('rope_jib_sheet').replace('js=100', 'js=0'));
    between(Math.abs(inn.rig.jibSolution.headingDeg), 12, 16);
  });

  it('rope_vang: the boom end lifts when the vang is eased', () => {
    expect(scene(showMe('rope_vang')).rig.psi.value).toBeGreaterThanOrEqual(8);
    expect(scene(showMe('rope_vang').replace('vg=100', 'vg=0')).rig.psi.value).toBeLessThanOrEqual(
      0,
    );
  });

  it('rope_topping_lift: the two ropes fight', () => {
    const { solution } = scene(showMe('rope_topping_lift')).rig;
    expect(solution.vang.state).toBe('fighting');
    expect(solution.toppingLift.state).toBe('fighting');
  });

  it('rope_jib_furling_line: the jib is 40 % out', () => {
    between(scene(showMe('rope_jib_furling_line')).rig.jibSolution.unfurled, 0.38, 0.42);
  });

  it('sail_main: she sails at about 7 kn', () => {
    between(mpsToKn(scene(showMe('sail_main'), 10).boat.speedMps), 6.8, 7.8);
  });

  it('fit_fender and fit_fender_ball: the fenders are out', () => {
    expect(scene(showMe('fit_fender')).harbour.fendersOut).toBe(true);
    expect(scene(showMe('fit_fender_ball')).harbour.fendersOut).toBe(true);
  });

  it('sail_jib: the car is on the lee side, and crosses with the wind', () => {
    expect(scene(showMe('sail_jib')).rig.jibSolution.side).toBe(-1);
    expect(scene(showMe('sail_jib').replace('wd=30', 'wd=-30')).rig.jibSolution.side).toBe(1);
  });
});

describe('M21 scenes (PHASE4_SPEC 7.6)', () => {
  it('env_boom_danger_zone: the faint outline at about 4 s, the boom’s sweep at about 6.5 s', () => {
    let state = parseUrlState(showMe('env_boom_danger_zone'), 'low');
    const first: Record<string, number> = {};
    for (let i = 1; i <= 8 * 60; i++) {
      state = reduce(state, { type: 'step', dt: 1 / 60 });
      const kind = dangerZone(state.rig)?.kind;
      if (kind && !(kind in first)) first[kind] = i / 60;
    }
    between(first.risk ?? -1, 4.0, 4.2);
    between(first.sweep ?? -1, 6.0, 7.0);
  });

  it('part_rudder: the wheel is at 25°', () => {
    expect(scene(showMe('part_rudder')).rig.applied.rudder).toBe(25);
  });

  it('engine_control: after 30 s she motors at about 8 kn and 1,850 rpm', () => {
    const state = scene(showMe('engine_control'), 30);
    between(mpsToKn(state.boat.speedMps), 7.6, 8.2);
    between(state.engine.rpm, 1800, 1900);
  });

  it('env_water: the waves are about 2.04 m high', () => {
    between(significantHeightM(waveTrains(scene(showMe('env_water')).sea)), 2.03, 2.04);
  });

  it('fit_self_tacking_track: the car is on the lee side', () => {
    expect(scene(showMe('fit_self_tacking_track')).rig.jibSolution.side).toBe(-1);
  });
});

/** Runs a scene and returns the state at the given times (seconds), in order. */
function sceneAt(query: string, times: number[]) {
  let state = parseUrlState(query, 'low');
  const out = [];
  const last = Math.max(...times) * 60;
  for (let i = 1; i <= last; i++) {
    state = reduce(state, { type: 'step', dt: 1 / 60 });
    if (times.some((t) => Math.round(t * 60) === i)) out.push(state);
  }
  return out;
}
const knots = (state: ReturnType<typeof scene>) => mpsToKn(state.boat.speedMps);

describe('M22 scenes (PHASE4_SPEC 8.5)', () => {
  it('term_heel: about 31° of heel with the main in, about 16° with it eased to 60 %', () => {
    between(Math.abs(scene(showMe('term_heel'), 20).boat.heelDeg), 28, 34);
    const eased = scene(showMe('term_heel').replace('ms=15', 'ms=60'), 20);
    between(Math.abs(eased.boat.heelDeg), 13, 19);
  });

  it('term_in_irons: she is almost stopped after 40 s', () => {
    expect(knots(scene(showMe('term_in_irons'), 40))).toBeLessThan(1.5);
  });

  it('term_hull_speed: about 9.3 kn at 2,500 rpm after 60 s', () => {
    const state = scene(showMe('term_hull_speed'), 60);
    between(knots(state), 9.1, 9.5);
    expect(state.engine.rpm).toBe(2500);
  });

  it('term_close_hauled, term_beam_reach, term_run and term_close_reach: the speeds the texts quote', () => {
    const close = scene(showMe('term_close_hauled'), 20);
    between(knots(close), 6.0, 6.7);
    between(Math.abs(close.boat.heelDeg), 15, 19);
    between(knots(scene(showMe('term_beam_reach'), 20)), 7.9, 8.5);
    between(knots(scene(showMe('term_run'), 20)), 4.4, 5.0);
    between(knots(scene(showMe('term_close_reach'), 20)), 7.2, 7.8);
  });

  it('term_white_horses: the waves are about 2.24 m high', () => {
    between(significantHeightM(waveTrains(scene(showMe('term_white_horses')).sea)), 2.15, 2.35);
  });

  it('term_heading: she starts on 060° and is under way at over 7 kn after 20 s', () => {
    expect(parseUrlState(showMe('term_heading'), 'low').boat.headingDeg).toBe(60);
    const [later] = sceneAt(showMe('term_heading'), [20]);
    expect(knots(must(later, 'later'))).toBeGreaterThan(7);
  });

  it('term_port_tack and term_starboard_tack: the boom is out on the lee side', () => {
    expect(scene(showMe('term_port_tack')).rig.solution.side).toBe(1);
    expect(scene(showMe('term_starboard_tack')).rig.solution.side).toBe(-1);
  });

  it('term_gybe: the boom’s sweep is drawn at about 6.5 s', () => {
    let state = parseUrlState(showMe('term_gybe'), 'low');
    let first = -1;
    for (let i = 1; i <= 8 * 60 && first < 0; i++) {
      state = reduce(state, { type: 'step', dt: 1 / 60 });
      if (dangerZone(state.rig)?.kind === 'sweep') first = i / 60;
    }
    between(first, 6.0, 7.0);
  });

  it('term_wave_height: 0.68 m waves, one every 3.8 s', () => {
    const { sea } = scene(showMe('term_wave_height'));
    const trains = waveTrains(sea);
    between(significantHeightM(trains), 0.65, 0.72);
    between(trains[0]?.periodS ?? -1, 3.7, 3.9);
  });

  it('term_heave, term_pitch and term_roll: the largest motion between 20 s and 60 s', () => {
    const peak = (id: string, pick: (state: ReturnType<typeof scene>) => number) => {
      let state = parseUrlState(showMe(id), 'low');
      let best = 0;
      for (let i = 1; i <= 60 * 60; i++) {
        state = reduce(state, { type: 'step', dt: 1 / 60 });
        if (i > 20 * 60) best = Math.max(best, Math.abs(pick(state)));
      }
      return best;
    };
    between(
      peak('term_heave', (state) => state.boat.waves.heaveM),
      0.8,
      1.05,
    );
    between(
      peak('term_pitch', (state) => state.boat.waves.pitchDeg),
      2.4,
      3.1,
    );
    between(
      peak('term_roll', (state) => state.boat.waves.rollDeg),
      4.3,
      5.4,
    );
  });

  it('term_beaufort: there are waves at 10 kn', () => {
    expect(significantHeightM(waveTrains(scene(showMe('term_beaufort')).sea))).toBeGreaterThan(0);
  });
});

export { QUOTED_UI_LABELS };

describe('quoted UI labels (PHASE4_SPEC 8.4)', () => {
  const ui = JSON.parse(readFileSync('content/lang/en/ui.json', 'utf8')) as Record<string, string>;
  /** Where an English text quotes a label: the label in quotes, or as “Ropes section”, or in capitals. */
  const quoting = (text: string, key: string): boolean => {
    const label = ui[key] ?? '';
    if (key === 'tab.ropes') return /\bRopes section\b/.test(text);
    if (key === 'section.conditions') return /\bConditions\b/.test(text);
    if (key === 'autopilot.label') return /\bAutopilot section\b/.test(text);
    if (key === 'engine.label') return /\bEngine section\b/.test(text);
    if (key === 'instruments.gust') return new RegExp(`\\b${label}\\b`).test(text);
    // “Tack” is also the name of a sail's corner (sailpart_tack): only the button counts.
    if (key === 'autopilot.tack') return text.includes(`press “${label}”`);
    return text.includes(`“${label}”`) || (key === 'waves.label' && /\bWaves block\b/.test(text));
  };
  const fields = (text: GlossaryText): string[] => [
    text.short ?? '',
    text.what ?? '',
    text.onThisBoat ?? '',
    text.showMe ?? '',
    ...(text.mistakes ?? []).flatMap((item) => [item.mistake, item.fix]),
  ];

  it('the keys are real UI keys with the English labels the texts quote', () => {
    expect(Object.keys(QUOTED_UI_LABELS).sort()).toEqual(
      [
        'autopilot.label',
        'autopilot.tack',
        'engine.label',
        'instruments.gust',
        'section.conditions',
        'tab.ropes',
        'waves.label',
        'waves.open',
      ].sort(),
    );
    for (const key of Object.keys(QUOTED_UI_LABELS)) expect(ui[key], key).toBeDefined();
  });

  it('every Russian text that belongs to an English text quoting a label uses the Russian wording', () => {
    let checked = 0;
    for (const id of REGISTRY_IDS) {
      const en = textOf(id, 'en');
      const ru = textOf(id, 'ru');
      const english = [...fields(en)];
      const russian = fields(ru).join('\n');
      for (const [key, wording] of Object.entries(QUOTED_UI_LABELS)) {
        if (english.some((text) => quoting(text, key))) {
          checked++;
          expect(russian, `ru/${id} quotes ${key}`).toContain(`«${wording}»`);
        }
      }
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('every Norwegian text that belongs to an English text quoting a label uses the Norwegian wording', () => {
    const no = JSON.parse(readFileSync('content/lang/no/ui.json', 'utf8')) as Record<
      string,
      string
    >;
    let checked = 0;
    for (const id of REGISTRY_IDS) {
      const english = fields(textOf(id, 'en'));
      const norwegian = fields(textOf(id, 'no')).join('\n');
      for (const key of Object.keys(QUOTED_UI_LABELS)) {
        if (english.some((text) => quoting(text, key))) {
          checked++;
          expect(norwegian, `no/${id} quotes ${key}`).toContain(`«${no[key]}»`);
        }
      }
    }
    expect(checked).toBeGreaterThan(10);
  });
});

describe('groups (PHASE4_SPEC 7.2, 7.6)', () => {
  it('every entry is in exactly one group, from GROUPS', () => {
    for (const entry of entries as { id: string; group?: string }[]) {
      expect(GROUPS as readonly string[], entry.id).toContain(entry.group);
    }
  });

  it('the groups have the expected sizes and members', () => {
    // The Hanse 508's list (M117: without the dinghy's own parts).
    expect(GROUPS.map((group) => groupEntries(group).length)).toEqual([
      19, 13, 15, 9, 22, 23, 13, 14, 34, 20, 20,
    ]);
    // The registry as a whole: the hull and the cockpit hold the dinghy's parts, sailing its two terms (M117).
    const inRegistry = (group: string): number =>
      (entries as { group?: string }[]).filter((entry) => entry.group === group).length;
    expect(GROUPS.map(inRegistry)).toEqual([19, 13, 15, 10, 22, 27, 13, 14, 36, 20, 20]);
    const samples: Record<string, string> = {
      rope_vang: 'ropes',
      part_telltale: 'sails',
      part_mast: 'rig',
      part_keel: 'hull',
      part_deck: 'deck',
      fit_winch: 'cockpit',
      env_wind: 'wind',
      term_port: 'directions',
      term_gybe: 'sailing',
      env_water: 'sea',
      term_north: 'directions',
      term_beaufort: 'wind',
      term_heel: 'sailing',
      term_fetch: 'sea',
    };
    for (const [id, group] of Object.entries(samples)) {
      expect(groupEntries(group as (typeof GROUPS)[number]), id).toContain(id);
    }
  });
});

describe('M117: Learn per boat (PHASE_DINGHY_SPEC 11)', () => {
  const onDinghy = <T>(body: () => T): T => {
    useBoat(DINGHY.id, DINGHY.name, DINGHY.data);
    try {
      return body();
    } finally {
      useBoat(HANSE_508.meta.id, HANSE_508.meta.name, HANSE_508);
    }
  };

  it('2. partOnBoat reads the registry boats field', () => {
    expect(partOnBoat('fit_winch', 'dinghy')).toBe(false);
    expect(partOnBoat('part_tiller', 'hanse508')).toBe(false);
    expect(partOnBoat('rope_mainsheet', 'dinghy')).toBe(true);
    expect(partOnBoat('rope_mainsheet', 'hanse508')).toBe(true);
    expect(partOnBoat('term_hiking', 'dinghy')).toBe(true);
    expect(partOnBoat('term_hiking', 'hanse508')).toBe(false);
    expect(partOnBoat('term_heel', 'dinghy')).toBe(true);
    expect(partOnBoat('sail_gennaker', 'dinghy')).toBe(false);
  });

  it('3. the boat in use decides the name and the text', () => {
    expect(part('rope_vang')?.name).toBe('Vang');
    expect(learnEntry('rope_vang')?.text.what).toMatch(/rigid vang|runs from low on the mast/);
    onDinghy(() => {
      expect(part('rope_vang')?.name).toBe('Kicker');
      expect(learnEntry('rope_vang')?.text.name).toBe('Kicker');
      expect(learnEntry('rope_vang')?.text.onThisBoat).toBeFalsy();
      expect(learnEntry('term_capsize')?.text.what).toMatch(/centreboard/);
      expect(learnEntry('term_hiking')?.text.alternatives.map((alt) => alt.term)).toEqual([
        'hiking',
        'sitting out',
      ]);
    });
    expect(part('rope_vang')?.name).toBe('Vang');
  });

  it('on the dinghy an entry without its own text has no "On this boat" block', () => {
    expect(learnEntry('part_boom')?.text.onThisBoat).toBeTruthy();
    onDinghy(() => {
      expect(glossaryText('part_boom')?.onThisBoat).toBeUndefined();
      expect(glossaryText('part_boom')?.what).toBeTruthy();
    });
  });

  it('an id that is not on the boat has no entry, no hit and no place in the list, and links to it are left out', () => {
    expect(learnEntry('part_tiller')).toBeUndefined();
    expect(learnEntry('term_capsize')).toBeUndefined();
    expect(searchGlossary('tiller').length).toBe(0);
    expect(groupEntries('sailing')).not.toContain('term_hiking');
    onDinghy(() => {
      expect(learnEntry('fit_winch')).toBeUndefined();
      expect(learnEntry('part_tiller')?.id).toBe('part_tiller');
      expect(searchGlossary('winch')).toEqual([]);
      expect(searchGlossary('tiller').map((hit) => hit.id)).toEqual([
        'part_tiller',
        'part_tiller_extension',
      ]);
      expect(groupEntries('sailing')).toContain('term_capsize');
      for (const group of GROUPS) {
        for (const id of groupEntries(group)) {
          const entry = learnEntry(id);
          expect(entry, id).toBeDefined();
          for (const other of [...(entry?.related ?? []), ...(entry?.controls ?? [])]) {
            expect(partOnBoat(other, 'dinghy'), `${id} -> ${other}`).toBe(true);
          }
        }
      }
      // part_boom's controls: the topping lift is not on the dinghy.
      expect(learnEntry('part_boom')?.controls).toEqual(['rope_mainsheet', 'rope_vang']);
    });
  });

  it('the words printed on the boat are the Hanse’s: none on the dinghy', () => {
    expect(boatLabelsFor('rope_vang')).toEqual(['Vang']);
    onDinghy(() => {
      expect(boatLabelsFor('rope_vang')).toEqual([]);
      expect(boatLabelsFor('rope_outhaul')).toEqual([]);
    });
  });

  it('the shared ids stay on both boats, and the Hanse-only groups are marked', () => {
    const hanseOnlyGroups = new Set(['hull', 'deck', 'cockpit', 'rig', 'ropes', 'harbour']);
    const both = new Set([
      'part_hull',
      'part_bow',
      'part_stern',
      'part_rudder',
      'part_deck',
      'part_cockpit',
      'part_mast',
      'part_boom',
      'part_gooseneck',
      'part_windex',
      'rope_mainsheet',
      'rope_vang',
      'rope_outhaul',
      'person_captain',
      'env_exercise_target',
    ]);
    const boatsOf = (entry: { id: string }): string[] | undefined =>
      (entry as { boats?: string[] }).boats;
    for (const entry of entries as { id: string; group?: string }[]) {
      if (both.has(entry.id)) expect(boatsOf(entry), entry.id).toBeUndefined();
      else if (hanseOnlyGroups.has(entry.group ?? '') && boatsOf(entry)?.[0] !== 'dinghy') {
        expect(boatsOf(entry), entry.id).toEqual(['hanse508']);
      }
    }
    for (const id of [
      'part_tiller',
      'part_tiller_extension',
      'part_centreboard',
      'fit_toe_straps',
      'fit_ratchet_block',
      'term_hiking',
      'term_capsize',
    ]) {
      expect(boatsOf({ id, ...(entries.find((e) => e.id === id) as object) }), id).toEqual([
        'dinghy',
      ]);
    }
    for (const id of [
      'sail_jib',
      'sail_gennaker',
      'part_gennaker_sock',
      'sail_spinnaker',
      'sail_code_zero',
      'term_lazy_sheet',
      'term_prop_walk',
      'term_downwind_sails',
      'term_med_mooring',
    ]) {
      expect(boatsOf({ id, ...(entries.find((e) => e.id === id) as object) }), id).toEqual([
        'hanse508',
      ]);
    }
  });

  it('the dinghy’s two new terms carry their sources and a scene set on the dinghy', () => {
    for (const id of ['term_hiking', 'term_capsize']) {
      const entry = entries.find((candidate) => candidate.id === id);
      expect(entry?.status).toBe('draft');
      expect(entry?.showMe, id).toContain('boat=dinghy');
      expect(entry?.sources, id).toEqual([id === 'term_hiking' ? 'wiki:hiking' : 'wiki:capsizing']);
      expect(sourceLink(entry?.sources[0] ?? '', 'https://example.test')?.kind, id).toBe('url');
    }
  });
});

describe('11. NOT_DRAWN lists exactly the ids that no mesh or rope carries', () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? files(path) : [path];
    });
  // glossary.ts itself lists the NOT_DRAWN ids; alerts.ts (M55) only names the Learn entry each alert opens, it draws nothing.
  const text = [...files('src'), ...files('content/boat')]
    .filter((path) => !path.endsWith(join('model', 'glossary.ts')))
    .filter((path) => !path.endsWith(join('model', 'alerts.ts')))
    .map((path) => readFileSync(path, 'utf8'))
    .join('\n');

  it('every listed id is a registry id', () => {
    for (const id of NOT_DRAWN) expect(REGISTRY_IDS, id).toContain(id);
  });

  it('every FAR_AWAY id is a registry id and none is in NOT_DRAWN', () => {
    for (const id of FAR_AWAY) {
      expect(REGISTRY_IDS, id).toContain(id);
      expect(NOT_DRAWN.has(id), id).toBe(false);
    }
  });

  it('every other id that is not a word appears in the code or the boat data; no listed id does', () => {
    for (const entry of entries) {
      if (entry.kind === 'term') continue;
      const found = text.includes(`'${entry.id}'`) || text.includes(`"${entry.id}"`);
      expect(found, entry.id).toBe(!NOT_DRAWN.has(entry.id));
    }
  });
});

describe('12. The review document for a sailor (PHASE4_SPEC 10.2)', () => {
  it('docs/review/ru.md is up to date', () => {
    const committed = readFileSync('docs/review/ru.md', 'utf8');
    expect(
      buildReviewDoc('ru') === committed,
      'a Russian text changed: run `npm run review-doc -- ru` and commit docs/review/ru.md',
    ).toBe(true);
  });

  it('docs/review/ru-ui.md (the interface texts) is up to date', () => {
    const committed = readFileSync('docs/review/ru-ui.md', 'utf8');
    expect(
      buildUiReviewDoc('ru') === committed,
      'a Russian interface text changed: run `npm run review-doc -- ru` and commit docs/review/ru-ui.md',
    ).toBe(true);
  });

  it('docs/review/ru-exercises.md (the exercise texts) is up to date', () => {
    const committed = readFileSync('docs/review/ru-exercises.md', 'utf8');
    expect(
      buildExercisesReviewDoc('ru') === committed,
      'a Russian exercise text changed: run `npm run review-doc -- ru` and commit docs/review/ru-exercises.md',
    ).toBe(true);
  });

  it('docs/review/de.md, de-ui.md and de-exercises.md (the German texts) are up to date', () => {
    expect(
      buildUiReviewDoc('de') === readFileSync('docs/review/de-ui.md', 'utf8'),
      'a German interface text changed: run `npm run review-doc -- de` and commit docs/review/de-ui.md',
    ).toBe(true);
    expect(
      buildReviewDoc('de') === readFileSync('docs/review/de.md', 'utf8'),
      'a German text changed: run `npm run review-doc -- de` and commit docs/review/de.md',
    ).toBe(true);
    expect(
      buildExercisesReviewDoc('de') === readFileSync('docs/review/de-exercises.md', 'utf8'),
      'a German exercise text changed: run `npm run review-doc -- de` and commit docs/review/de-exercises.md',
    ).toBe(true);
  });

  it('docs/review/no.md, no-ui.md and no-exercises.md (the Norwegian texts) are up to date', () => {
    expect(
      buildUiReviewDoc('no') === readFileSync('docs/review/no-ui.md', 'utf8'),
      'a Norwegian interface text changed: run `npm run review-doc -- no` and commit docs/review/no-ui.md',
    ).toBe(true);
    expect(
      buildReviewDoc('no') === readFileSync('docs/review/no.md', 'utf8'),
      'a Norwegian text changed: run `npm run review-doc -- no` and commit docs/review/no.md',
    ).toBe(true);
    expect(
      buildExercisesReviewDoc('no') === readFileSync('docs/review/no-exercises.md', 'utf8'),
      'a Norwegian exercise text changed: run `npm run review-doc -- no` and commit docs/review/no-exercises.md',
    ).toBe(true);
  });

  it('lists every entry once, under the groups of the Learn list', () => {
    const doc = buildReviewDoc('ru');
    for (const id of REGISTRY_IDS) {
      expect(doc.split(`(\`${id}\`)`).length - 1, id).toBe(1);
    }
    const labels = [...doc.matchAll(/^## (.+)$/gm)].map((match) => match[1]);
    const ui = JSON.parse(readFileSync('content/lang/ru/ui.json', 'utf8')) as Record<
      string,
      string
    >;
    const expected = GROUPS.map((group) =>
      (ui[`learn.group.${group}`] ?? '').replace(/\s*\(?\{count\}\)?/, '').trim(),
    );
    expect(labels.slice(0, GROUPS.length)).toEqual(expected);
    // Only the groups (the interface texts are in ru-ui.md since M105, the exercise texts in ru-exercises.md since M71).
    expect(labels.length).toBe(GROUPS.length);
  });

  it('is smaller than GitHub shows as Markdown, and has no date', () => {
    const doc = buildReviewDoc('ru');
    expect(Buffer.byteLength(doc, 'utf8')).toBeLessThan(450 * 1024);
    expect(doc).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    const ui = buildUiReviewDoc('ru');
    expect(Buffer.byteLength(ui, 'utf8')).toBeLessThan(450 * 1024);
    expect(ui).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    const exercises = buildExercisesReviewDoc('ru');
    expect(Buffer.byteLength(exercises, 'utf8')).toBeLessThan(450 * 1024);
    expect(exercises).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  it('refuses a language that has no review wording', () => {
    expect(() => buildReviewDoc('xx')).toThrow('no review wording for xx');
  });
});
