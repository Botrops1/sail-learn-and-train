/**
 * What this device remembers of the settings (M168, PHASE_LOOK_SPEC 7): the language, the picture
 * quality, the step of one tap, the names, the mini-map, the clock and the time widget's speeds.
 * Only a choice made in the settings is stored. A link that says something else wins while its page
 * is open and is not stored. Storage may be blocked: then nothing is remembered.
 */
import { isLanguage } from '../model/languages';
import type { AppState, Store } from './store';
import { DEFAULT_SETTINGS, isDetail, isStepSize, type Settings } from '../model/settings';

export const REMEMBERED_KEY = 'sail-learn.settings';

export type RememberedSettings = Pick<
  Settings,
  'language' | 'detail' | 'step' | 'labels' | 'miniMap' | 'clock' | 'timeBar'
>;

const SWITCHES = [
  ['labels', 'lb'],
  ['miniMap', 'mm'],
  ['clock', 'clock'],
  ['timeBar', 'tb'],
] as const;

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The stored choices; anything missing or not understood is left out. */
export function remembered(): Partial<RememberedSettings> {
  let raw: unknown;
  try {
    raw = JSON.parse(storage()?.getItem(REMEMBERED_KEY) ?? '{}');
  } catch {
    return {};
  }
  if (typeof raw !== 'object' || raw === null) return {};
  const o = raw as Record<string, unknown>;
  const out: Partial<RememberedSettings> = {};
  if (typeof o.language === 'string' && isLanguage(o.language)) out.language = o.language;
  if (typeof o.detail === 'string' && isDetail(o.detail)) out.detail = o.detail;
  if (typeof o.step === 'number' && isStepSize(o.step)) out.step = o.step;
  for (const [name] of SWITCHES) {
    const value = o[name];
    if (typeof value === 'boolean') out[name] = value;
  }
  return out;
}

/** Stores a choice made in the settings beside the others. */
export function remember(choice: Partial<RememberedSettings>): void {
  try {
    storage()?.setItem(REMEMBERED_KEY, JSON.stringify({ ...remembered(), ...choice }));
  } catch {
    // Blocked or full storage: the choice holds until the page is closed.
  }
}

/** The names belong to Easy ropes: Realistic opens without them, and an exercise has its own ropes. */
const hidesNames = (params: URLSearchParams) =>
  params.get('mode') === 'realistic' || params.has('ex');

/** An exercise and a day out set the speed themselves (`watchRemembered` takes the speeds away after). */
const lendsSpeeds = (params: URLSearchParams) => params.has('ex') || params.has('day');

/** A setup file is loaded: this device remembers what its link says, also where that is the default. */
export function rememberLink(search: string): void {
  const params = new URLSearchParams(search);
  const language = params.get('lang') ?? '';
  const detail = params.get('detail') ?? '';
  const step = Number(params.get('step'));
  const choice: Partial<RememberedSettings> = {
    language: isLanguage(language) ? language : DEFAULT_SETTINGS.language,
    step: isStepSize(step) ? step : DEFAULT_SETTINGS.step,
  };
  if (isDetail(detail)) choice.detail = detail;
  for (const [name, key] of SWITCHES) {
    const value = params.get(key);
    // What the app itself had set when the file was saved is nobody's choice.
    if (value === null && name === 'labels' && hidesNames(params)) continue;
    if (value === null && name === 'timeBar' && lendsSpeeds(params)) continue;
    choice[name] = value === '1' || (value !== '0' && DEFAULT_SETTINGS[name]);
  }
  remember(choice);
}

/** The start link with what this device remembers added, for each setting the link says nothing about. */
export function withRemembered(search: string): string {
  const choice = remembered();
  const params = new URLSearchParams(search);
  const add = (key: string, value: string) => {
    if (!params.has(key)) params.set(key, value);
  };
  const { language, detail, step } = choice;
  if (language !== undefined && language !== DEFAULT_SETTINGS.language) add('lang', language);
  if (detail !== undefined) add('detail', detail);
  if (step !== undefined) add('step', String(step));
  for (const [name, key] of SWITCHES) {
    const value = choice[name];
    if (value === undefined || value === DEFAULT_SETTINGS[name]) continue;
    if (name === 'labels' && hidesNames(params)) continue;
    if (name === 'timeBar' && (lendsSpeeds(params) || params.has('tx'))) continue;
    add(key, value ? '1' : '0');
  }
  const text = params.toString();
  return text === '' ? '' : `?${text}`;
}

/**
 * A link for this page's own address. A link leaves out a setting at its default; where this device
 * remembers another value the default is written too, or loading the page again would change it.
 */
export function ownLink(search: string, settings: RememberedSettings): string {
  const choice = remembered();
  const extra: string[] = [];
  const missing = (key: string) => !new URLSearchParams(search).has(key);
  const { language } = DEFAULT_SETTINGS;
  if (settings.language === language && (choice.language ?? language) !== language) {
    if (missing('lang')) extra.push(`lang=${language}`);
  }
  for (const [name, key] of SWITCHES) {
    const value = DEFAULT_SETTINGS[name];
    if (settings[name] === value && (choice[name] ?? value) !== value && missing(key))
      extra.push(`${key}=${value ? '1' : '0'}`);
  }
  if (extra.length === 0) return search;
  return `${search === '' ? '?' : `${search}&`}${extra.join('&')}`;
}

/** The language's part of a link the app starts afresh on; nothing where the start gives it anyway. */
export function languageKey(language: string): string {
  const start = remembered().language ?? DEFAULT_SETTINGS.language;
  return language === DEFAULT_SETTINGS.language && start === language
    ? ''
    : `&lang=${encodeURIComponent(language)}`;
}

/**
 * An exercise and a day out have the time widget's speeds whatever this device remembers, and an
 * exercise and Realistic hide the names: afterwards the remembered choice is back.
 */
export function watchRemembered(store: Store): void {
  const speedsLent = (s: AppState) => s.exercise !== null || s.trip !== null;
  const namesHidden = (s: AppState) => s.exercise !== null || s.settings.ropesMode === 'realistic';
  store.subscribe((state, previous) => {
    const speedsBack = speedsLent(previous) && !speedsLent(state);
    const namesBack = namesHidden(previous) && !namesHidden(state);
    if (!speedsBack && !namesBack) return;
    const { timeBar, labels } = remembered();
    // A scene opened out of the exercise may run at a speed of its own.
    if (speedsBack && timeBar === false && state.settings.timeBar && state.settings.timeScale === 1)
      store.dispatch({ type: 'setTimeBar', timeBar: false });
    if (namesBack && labels === true && !state.settings.labels)
      store.dispatch({ type: 'setLabels', labels: true });
  });
}
