import { activityOf } from '../app/activity';
import type { AppMode } from '../app/appMode';
import type { Store } from '../app/store';
import { boatId } from '../model/boat';
import { exercisesForBoat } from '../model/exercises';
import { el } from './dom';
import { t } from './i18n';
import { gearIcon } from './settingsMenu';

/**
 * The phone's three places (M170, PHASE_PHONE_SPEC 6): Boat, Practise and Sail in a bar at the
 * foot of the sheet, and the settings behind a gear in the top line. It only says which one is
 * chosen; `panel.ts` decides what each shows (`TAB_OF` in `modes.ts`), sets the app's mode and
 * moves the sheet. UI state: never in the store or the link.
 */
export const PLACES = ['boat', 'practise', 'sail'] as const;
export type PlaceTab = (typeof PLACES)[number];
export type PanelTab = PlaceTab | 'settings';

/** The place that shows an app mode. */
export function placeOf(mode: AppMode): PlaceTab {
  const activity = activityOf(mode);
  return activity === 'learn' ? 'boat' : activity === 'exercise' ? 'practise' : 'sail';
}

export interface PanelTabs {
  /** The bar, `div.place-bar[role=tablist]`. */
  readonly element: HTMLElement;
  /** The gear of the top line. */
  readonly gear: HTMLButtonElement;
  current(): PanelTab;
  /** The place shown now, or shown before the settings. */
  place(): PlaceTab;
  /**
   * Shows the tab. notify = true (`showSection`, code that means "go there"): runs the listeners,
   * also for the tab already shown. notify = false (a layout change, a mode change): only the state
   * (`aria-selected`, `data-tab`), no listeners, so the sheet does not move.
   */
  select(tab: PanelTab, notify?: boolean): void;
  onSelect(listener: (tab: PanelTab, previous: PanelTab) => void): void;
  /** The learner tapped a place or the gear. */
  onTap(listener: (tab: PanelTab, previous: PanelTab) => void): void;
}

const NS = 'http://www.w3.org/2000/svg';
const PATHS: Record<PlaceTab, string> = {
  boat: 'M3 17h18l-3 4H6zM11 3v11H4zM14 6v8h5z',
  practise: 'M4 6l2 2 3-4M4 14l2 2 3-4M13 6h8M13 14h8M13 20h5',
  sail: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M9.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M12 3v6.5M12 14.5V21M3 12h6.5M14.5 12H21',
};

function icon(place: PlaceTab): SVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'place-icon');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', PATHS[place]);
  svg.append(path);
  return svg;
}

export function createPanelTabs(store: Store): PanelTabs {
  let place: PlaceTab = placeOf(store.getState().appMode);
  let current: PanelTab = place;
  const listeners: ((tab: PanelTab, previous: PanelTab) => void)[] = [];
  const tapped: ((tab: PanelTab, previous: PanelTab) => void)[] = [];

  // A boat without exercises has no Practise.
  const offered = PLACES.filter((id) => id !== 'practise' || exercisesForBoat(boatId).length > 0);
  const buttons = offered.map((tab) => ({
    tab,
    button: el(
      'button',
      {
        type: 'button',
        class: 'place-tab',
        role: 'tab',
        id: `panel-tab-${tab}`,
        'data-tab': tab,
        'data-testid': `panel-tab-${tab}`,
        'aria-selected': 'false',
        'aria-controls': 'panel-body',
        tabindex: '-1',
      },
      [icon(tab), el('span', { class: 'place-name' }, [t(`place.${tab}`)])],
    ),
  }));
  const element = el(
    'div',
    { class: 'place-bar', role: 'tablist', 'aria-label': t('tabs.label') },
    buttons.map(({ button }) => button),
  );
  const gear = el(
    'button',
    {
      type: 'button',
      class: 'phone-gear',
      id: 'panel-tab-settings',
      'data-tab': 'settings',
      'data-testid': 'panel-tab-settings',
      'aria-label': t('settings.title'),
      'aria-pressed': 'false',
    },
    [gearIcon()],
  );

  function select(tab: PanelTab, notify = false): void {
    const previous = current;
    current = tab;
    if (tab !== 'settings') place = tab;
    element.dataset.tab = tab;
    for (const { tab: id, button } of buttons) {
      button.setAttribute('aria-selected', String(id === tab));
      button.tabIndex = id === place ? 0 : -1;
    }
    gear.setAttribute('aria-pressed', String(tab === 'settings'));
    if (notify) listeners.forEach((listener) => listener(tab, previous));
  }
  const tap = (tab: PanelTab) => {
    const previous = current;
    tapped.forEach((listener) => listener(tab, previous));
  };

  for (const { tab, button } of buttons) button.addEventListener('click', () => tap(tab));
  gear.addEventListener('click', () => tap('settings'));
  element.addEventListener('keydown', (event) => {
    const index = buttons.findIndex(({ tab }) => tab === place);
    const count = buttons.length;
    let next: number | undefined;
    if (event.key === 'ArrowRight') next = (index + 1) % count;
    else if (event.key === 'ArrowLeft') next = (index - 1 + count) % count;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = count - 1;
    const target = next === undefined ? undefined : buttons[next];
    if (!target) return;
    event.preventDefault();
    if (target.tab !== current) tap(target.tab);
    target.button.focus();
  });
  select(current);

  return {
    element,
    gear,
    current: () => current,
    place: () => place,
    select,
    onSelect: (listener) => listeners.push(listener),
    onTap: (listener) => tapped.push(listener),
  };
}
