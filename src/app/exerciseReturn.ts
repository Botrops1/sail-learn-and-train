/**
 * The way back from the exercises (PHASE_DESKTOP_SPEC 6.3): the link of what was showing before
 * the learner went to them. It is kept for this tab only, so it outlives the page load between the
 * real area and the practice waters and never reaches a shared link.
 */
import type { AreaId } from '../model/area';
import { linkAreaId } from './areaStore';
import type { AppState, Store } from './store';
import { serializeUrlState } from './urlState';

const RETURN_KEY = 'sail.exerciseReturn';

function storage(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/** Keeps `link` as the place to come back to. Without storage there is simply no way back. */
export function rememberReturn(link: string): void {
  try {
    storage()?.setItem(RETURN_KEY, link);
  } catch {
    // A private window may refuse storage.
  }
}

export function storedReturn(): string | null {
  try {
    return storage()?.getItem(RETURN_KEY) ?? null;
  } catch {
    return null;
  }
}

export function forgetReturn(): void {
  try {
    storage()?.removeItem(RETURN_KEY);
  } catch {
    // Nothing was kept.
  }
}

/** Pure: the kept link in the language the page is in now (the language may have changed since). */
export function returnLink(link: string, language: string): string {
  const params = new URLSearchParams(link);
  if (language === 'en') params.delete('lang');
  else params.set('lang', language);
  return `?${params.toString()}`;
}

/** Pure: the waters a kept link leads back to. */
export function returnArea(link: string): AreaId {
  return linkAreaId(link);
}

/** The state the kept link was made from, while this page lives: a link leaves out her place at sea. */
let kept: { link: string; state: AppState } | null = null;

/**
 * Pure: the state to go back to in the same waters: the boat, the sea and the ropes as they were,
 * the viewer's own settings as they are now.
 */
export function returnState(before: AppState, now: AppState): AppState {
  const { ropesMode, timeScale } = before.settings;
  return { ...before, settings: { ...now.settings, ropesMode, timeScale } };
}

/** The state that belongs to a kept link, or null after a page load. */
export function keptState(link: string): AppState | null {
  return kept?.link === link ? kept.state : null;
}

/**
 * Keeps the link of the last state before the exercises, however the learner gets there: the menu,
 * a Learn entry's Watch, the mode card. Going from one exercise to the next keeps the first link.
 */
export function watchForExercises(store: Store): void {
  store.subscribe((state, previous) => {
    if (state.appMode === 'exercise' && previous.appMode !== 'exercise') {
      const link = serializeUrlState(previous);
      rememberReturn(link);
      kept = { link, state: previous };
    }
  });
}
