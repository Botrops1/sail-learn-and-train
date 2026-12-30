/**
 * The sailing area to start in (PHASE_REAL_AREA_SPEC 4.2), as `boatStore.ts` does for the boat:
 * the link's `ar`, else the area chosen last on this device. `main.ts` reads this before the
 * app's modules are loaded, so this file imports only `model/area`. Every storage access is in
 * `try/catch` through `globalThis.localStorage`, so tests can put a stand-in there.
 */
import { DEFAULT_AREA_ID, isAreaId, type AreaId } from '../model/area';

export const AREA_KEY = 'sail-learn.area';

/**
 * The area a first visit opens in, with no link and nothing chosen on this device: the real map
 * round Trogir, the showcase (owner, 2026-12-08). A link with no `ar` still means the Adriatic,
 * so every older link, exercise link and test opens as before.
 */
export const FIRST_VISIT_AREA_ID: AreaId = 'trogir';

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The area chosen last on this device, else the first visit's area. */
export function chosenArea(): AreaId {
  try {
    const id = storage()?.getItem(AREA_KEY) ?? null;
    return id !== null && isAreaId(id) ? id : FIRST_VISIT_AREA_ID;
  } catch {
    return FIRST_VISIT_AREA_ID;
  }
}

export function setChosenArea(id: AreaId): void {
  try {
    storage()?.setItem(AREA_KEY, id);
  } catch {
    // The choice just is not remembered.
  }
}

/** Pure: the area a link names: a known `ar`, else the Adriatic. */
export function linkAreaId(search: string): AreaId {
  const id = new URLSearchParams(search).get('ar');
  return id !== null && isAreaId(id) ? id : DEFAULT_AREA_ID;
}

/**
 * The area to start in: the link's area when the address has a query; with none, the area chosen
 * last (on a first visit, Trogir), and on an upright phone the open practice waters (M174).
 */
export function startAreaId(search: string, onPhone = false): AreaId {
  if (search.replace(/^\?/, '') !== '') return linkAreaId(search);
  return onPhone ? DEFAULT_AREA_ID : chosenArea();
}

/**
 * The `&pl=` part of a link that opens an area afresh: in the real area the boat starts tied up in
 * the ACI marina. A link without `pl` still opens at the channel's entrance, as older links do.
 */
export function startPlaceKey(id: AreaId): string {
  return id === 'trogir' ? '&pl=aci' : '';
}

/** The `&ar=` part of a reload link: nothing for the Adriatic. */
export function areaKey(id: AreaId): string {
  return id === DEFAULT_AREA_ID ? '' : `&ar=${id}`;
}
