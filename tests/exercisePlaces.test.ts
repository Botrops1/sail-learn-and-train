// Issue #314: the exercise texts name the places of the screen they are read on (the phone's
// tabs and sections, the console's blocks and sails strip), from the same keys as the titles.
import { afterEach, describe, expect, it } from 'vitest';
import {
  EXERCISE_TEXTS,
  PLACE_IDS,
  exerciseText,
  fillPlaceText,
  fillPlaces,
} from '../src/model/exercises';
import { DEFAULT_LANGUAGE, LANGUAGES } from '../src/model/languages';
import { placeNames, type PlaceScreen } from '../src/ui/exercisePlaces';
import { setLanguage, t } from '../src/ui/i18n';
import { SECTION_TITLES } from '../src/ui/modes';

afterEach(() => setLanguage(DEFAULT_LANGUAGE));

const SCREENS: PlaceScreen[] = [
  { layout: 'stacked', ropes: 'easy' },
  { layout: 'stacked', ropes: 'realistic' },
  { layout: 'console', ropes: 'easy' },
  { layout: 'console', ropes: 'realistic' },
];

/** Every text of a language's exercises.json, with a label. */
function strings(code: string): [string, string][] {
  const out: [string, string][] = [];
  const walk = (node: unknown, label: string): void => {
    if (typeof node === 'string') out.push([label, node]);
    else if (node !== null && typeof node === 'object')
      for (const [key, child] of Object.entries(node)) walk(child, `${label}.${key}`);
  };
  walk(EXERCISE_TEXTS[code], code);
  return out;
}
const marks = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? '').sort();

describe('exercise places (issue #314)', () => {
  it('every {mark} in an exercise text is a known place, and each language has the marks of English', () => {
    const en = new Map(strings('en').map(([label, text]) => [label.slice(3), text]));
    for (const code of LANGUAGES) {
      for (const [label, text] of strings(code)) {
        for (const mark of marks(text))
          expect(PLACE_IDS as readonly string[], `${label}: {${mark}}`).toContain(mark);
        const source = en.get(label.slice(code.length + 1));
        if (source !== undefined) expect(marks(text), label).toEqual(marks(source));
      }
    }
  });

  it('no English text names the old panel (the bar, In Lines, the Helm/Steering/Sails section)', () => {
    const old =
      /\bthe bar\b|\b[Ii]n (Lines|Steering|Helm|Sails|Engine)\b|(Lines|Steering|Helm|Sails|Engine) section|Autopilot block/;
    for (const [label, text] of strings('en')) expect(text, label).not.toMatch(old);
  });

  it('the names come from the titles the screen shows', () => {
    const phone = placeNames({ layout: 'stacked', ropes: 'easy' });
    expect(phone.lines).toBe('in the Lines section');
    expect(phone.steering).toContain(t(SECTION_TITLES.autopilot));
    expect(phone.sails).toBe('in the Sails section');
    expect(phone.gennaker).toBe('in the step bar, or in Sails → Gennaker');
    const phoneReal = placeNames({ layout: 'stacked', ropes: 'realistic' });
    expect(phoneReal.steering).toBe('in the Helm section');
    expect(phoneReal.engine).toBe('in the Helm section');
    const console = placeNames({ layout: 'console', ropes: 'easy' });
    expect(console.steering).toBe(`in the ${t('wheel.title')} block`);
    expect(console.engine).toBe(`in the ${t('engine.title')} block`);
    expect(console.lines).toBe(`in the ${t('lines.port')} or ${t('lines.starboard')} block`);
    expect(console.sails).toBe('in the sails strip');
    expect(console.gennaker).toBe(`in ${t('menu.sails')} → Gennaker`);
    // Realistic: the blocks are titled by the station ("Port · clutch bank B").
    expect(placeNames({ layout: 'console', ropes: 'realistic' }).lines).toBe(
      'in the Port or Starboard block',
    );
  });

  it('a filled text has no mark left, in every language and on every screen', () => {
    for (const code of LANGUAGES) {
      setLanguage(code);
      for (const screen of SCREENS) {
        const names = placeNames(screen);
        for (const id of Object.keys(EXERCISE_TEXTS.en ?? {})) {
          const filled = fillPlaces(exerciseText(id, code), names);
          expect(JSON.stringify(filled), `${code}/${id}`).not.toMatch(/\{(\w+)\}/);
        }
      }
    }
  });

  it('a place at the start of a sentence gets a capital, inside one it does not', () => {
    const names = placeNames({ layout: 'console', ropes: 'easy' });
    expect(fillPlaceText('{steering}, tap −10. {lines}, ease it.', names)).toBe(
      'In the Wheel block, tap −10. In the Port lines or Starboard lines block, ease it.',
    );
    expect(fillPlaceText('Tap Tack {steering}: done.', names)).toBe(
      'Tap Tack in the Wheel block: done.',
    );
    expect(fillPlaceText('Ease it: {lines}, set it.', names)).toBe(
      'Ease it: in the Port lines or Starboard lines block, set it.',
    );
  });

  it('the step "set the sails, 3" reads right on the phone and on the console (the owner\'s example)', () => {
    const text = exerciseText('set-sails', 'en').steps['bear-away']?.how ?? '';
    const phone = fillPlaceText(text, placeNames({ layout: 'stacked', ropes: 'realistic' }));
    const console = fillPlaceText(text, placeNames({ layout: 'console', ropes: 'realistic' }));
    expect(phone).toContain('In the Helm section, set the autopilot to Wind and tap −10 six times');
    expect(console).toContain(
      'In the Wheel block, set the autopilot to Wind and tap −10 six times',
    );
  });
});
