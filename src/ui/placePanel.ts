import { areaKey, setChosenArea, startPlaceKey } from '../app/areaStore';
import type { AppState, Store } from '../app/store';
import { MARINA_LAYOUT_IDS, TRAFFIC_IDS } from '../model/marina';
import { AREA_IDS, area, isAreaId, isRealArea, type AreaId } from '../model/area';
import { HANSE_508, boatId, hasFeature } from '../model/boat';
import { placeIds, placeKind } from '../model/places';
import { el } from './dom';
import { placeName, t, type StringKey } from './i18n';
import { openAfterReload } from './settingsMenu';

/** The area's name and description keys. */
const AREA_TEXT: Record<AreaId, { name: StringKey; desc: StringKey }> = {
  adriatic: { name: 'area.adriatic', desc: 'area.adriatic.desc' },
  trogir: { name: 'area.trogir', desc: 'area.trogir.desc' },
};

/**
 * Starts the app fresh in another area, on the same boat, in the same language
 * (PHASE_REAL_AREA_SPEC 6.5); the Location section opens again after the reload.
 */
function startOnArea(store: Store, id: AreaId): void {
  openAfterReload('place');
  const { language } = store.getState().settings;
  const boatKey = boatId === HANSE_508.meta.id ? '' : `&boat=${boatId}`;
  const langKey = language === 'en' ? '' : `&lang=${language}`;
  const placeKey = boatId === HANSE_508.meta.id ? startPlaceKey(id) : '';
  window.location.assign(
    `${window.location.pathname}?v=1${areaKey(id)}${placeKey}${boatKey}${langKey}`,
  );
}

/**
 * Area (PHASE_REAL_AREA_SPEC 6.5; in the Location section since 2026-12-08, owner): the made-up
 * practice waters or the real map round Trogir; a change remembers the choice on this device and
 * starts the app fresh there.
 */
function buildAreaField(store: Store): HTMLElement {
  const current: AreaId = isAreaId(area.id) ? area.id : 'adriatic';
  const select = el(
    'select',
    { class: 'area-select', 'aria-label': t('area.label'), 'data-testid': 'area-select' },
    AREA_IDS.map((id) => el('option', { value: id }, [t(AREA_TEXT[id].name)])),
  );
  select.value = current;
  const hint = el('p', { class: 'hint', 'data-testid': 'area-hint' }, [t(AREA_TEXT[current].desc)]);
  select.addEventListener('change', () => {
    const id = select.value;
    if (!isAreaId(id) || id === current) return;
    setChosenArea(id);
    startOnArea(store, id);
  });
  return el('div', { class: 'field', 'data-testid': 'area-field' }, [
    el('p', { class: 'field-title' }, [t('settings.area')]),
    select,
    hint,
  ]);
}

/** A row of buttons, one pressed (the same look as the autopilot's modes). */
function choiceRow<T extends string>(
  testId: string,
  buttonPrefix: string,
  label: string,
  ids: readonly T[],
  text: (id: T) => string,
  onChoose: (id: T) => void,
): { row: HTMLElement; sync(current: T): void } {
  const buttons = ids.map((id) => {
    const button = el(
      'button',
      {
        type: 'button',
        class: 'segment place-choice',
        'aria-pressed': 'false',
        'data-testid': `${buttonPrefix}-${id}`,
      },
      [text(id)],
    );
    button.addEventListener('click', () => onChoose(id));
    return { id, button };
  });
  const row = el('div', { class: 'field place-field', 'data-testid': testId }, [
    el('span', { class: 'place-label' }, [label]),
    el(
      'div',
      { class: 'segments', role: 'group', 'aria-label': label },
      buttons.map((entry) => entry.button),
    ),
  ]);
  return {
    row,
    sync(current) {
      for (const { id, button } of buttons)
        button.setAttribute('aria-pressed', String(id === current));
    },
  };
}

/**
 * The Location section (the Place section of M42, PHASE7_SPEC 8.6): the sailing area first, then,
 * on a boat with harbour gear, Open water or Marina, and in the marina its layout
 * how many other yachts lie there, and the arrow over our berth. Choosing a place puts the boat there ready for harbour
 * work (also choosing the one she is in: back to the start). The damage report moved to the Status section (M55).
 */
export function createPlacePanel(store: Store): HTMLElement[] {
  const areaField = buildAreaField(store);
  // A boat without harbour gear (the dinghy) has no places to choose: only the area.
  if (!hasFeature('harbour')) return [areaField];
  const places = choiceRow(
    'place-choice',
    'place',
    t('place.label'),
    placeIds(),
    (id) => placeName(id),
    (place) => store.dispatch({ type: 'goToPlace', place }),
  );
  const layouts = choiceRow(
    'marina-layout',
    'marina-layout',
    t('place.layout'),
    MARINA_LAYOUT_IDS,
    (id) => t(`place.layout.${id}`),
    (layout) => store.dispatch({ type: 'setMarinaLayout', layout }),
  );
  const traffic = choiceRow(
    'marina-traffic',
    'marina-traffic',
    t('place.traffic'),
    TRAFFIC_IDS,
    (id) => t(`place.traffic.${id}`),
    (value) => store.dispatch({ type: 'setTraffic', traffic: value }),
  );
  const arrowBox = el('input', { type: 'checkbox', 'data-testid': 'berth-arrow' });
  arrowBox.addEventListener('change', () =>
    store.dispatch({ type: 'setBerthArrow', on: arrowBox.checked }),
  );
  const arrow = el('label', { class: 'toggle', 'data-testid': 'berth-arrow-row' }, [
    arrowBox,
    el('span', {}, [t('place.berthArrow')]),
  ]);
  const status = el('p', { class: 'hint', 'data-testid': 'place-status', 'aria-live': 'polite' });
  const hint = el('p', { class: 'hint explain' }, [t('place.hint')]);

  const sync = (state: AppState, previous?: AppState) => {
    if (previous && state.harbour === previous.harbour) return;
    const { place, layout, traffic: level } = state.harbour;
    places.sync(place);
    layouts.sync(layout);
    traffic.sync(level);
    const kind = placeKind(place);
    // The real marina's piers are what they are: only the made-up one has a layout to choose.
    layouts.row.hidden = kind !== 'marina' || isRealArea();
    traffic.row.hidden = kind !== 'marina';
    arrow.hidden = kind !== 'marina';
    arrowBox.checked = state.harbour.berthArrow;
    // The status lines describe the made-up places; of the real ones only the marina has one.
    const real = isRealArea();
    status.hidden = real && kind !== 'marina';
    status.textContent = !real
      ? t(`place.status.${kind}`)
      : kind === 'marina'
        ? t('place.trogir.aci.status')
        : '';
  };
  store.subscribe(sync);
  sync(store.getState());
  return [areaField, places.row, layouts.row, traffic.row, arrow, status, hint];
}
