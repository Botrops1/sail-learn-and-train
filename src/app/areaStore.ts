/**
 * The sailing area to start in (PHASE_REAL_AREA_SPEC 4.2), as `boatStore.ts` does for the boat:
 * the link's `ar`, else the area chosen last on this device. `main.ts` reads this before the app's
 * modules load, so this file imports only `model/area`. Storage is in `try/catch` through
 * `globalThis.localStorage`, so tests can put a stand-in there.
 */
import { DEFAULT_AREA_ID, isAreaId, type AreaId } from '../model/area';

export const AREA_KEY = 'sail-learn.area';

/** The area chosen last on this device, else the Adriatic. */
export function chosenArea(): AreaId {
  try {
    const id = globalThis.localStorage?.getItem(AREA_KEY) ?? null;
    return id !== null && isAreaId(id) ? id : DEFAULT_AREA_ID;
  } catch {
    return DEFAULT_AREA_ID;
  }
}

export function setChosenArea(id: AreaId): void {
  try {
    globalThis.localStorage?.setItem(AREA_KEY, id);
  } catch {
    // The choice just is not remembered.
  }
}

/** Pure: the area a link names: a known `ar`, else the Adriatic. */
export function linkAreaId(search: string): AreaId {
  const id = new URLSearchParams(search).get('ar');
  return id !== null && isAreaId(id) ? id : DEFAULT_AREA_ID;
}

/** The area to start in: the link's when the address has a query; with no query, the one chosen last. */
export function startAreaId(search: string): AreaId {
  if (search.replace(/^\?/, '') !== '') return linkAreaId(search);
  return chosenArea();
}
