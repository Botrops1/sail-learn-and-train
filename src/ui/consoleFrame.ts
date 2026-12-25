import type { LayoutShell } from './layout';

/** A menu button gets no lower than this (owner, PR #320); below it the menu stands beside the card. */
const LOWEST_BUTTON_PX = 24;
/** The menu's own edge and padding, above and below its buttons together. */
const MENU_EDGE_PX = 10;

export interface MenuSpot {
  place: 'under' | 'beside';
  /** The height of one button and the most height of the menu, in CSS px. */
  itemH: number;
  maxH: number;
}

/**
 * Pure: where the menu stands. Under the instrument card and above the mini-map (`under` to
 * `floor`), with lower buttons where that room is short (owner, PR #320). A low window has no room
 * for all of them there: then beside the card, from the top of the view (`top`) down to the chip row
 * (`chips`), or to the view's `end` where even that is too little.
 */
export function menuSpot(room: {
  items: number;
  under: number;
  floor: number;
  top: number;
  chips: number;
  end: number;
  buttonPx: number;
}): MenuSpot {
  const { items, under, floor, top, chips, end, buttonPx } = room;
  const least = items * LOWEST_BUTTON_PX + MENU_EDGE_PX;
  const fit = (height: number) =>
    Math.max(LOWEST_BUTTON_PX, Math.min(buttonPx, Math.floor((height - MENU_EDGE_PX) / items)));
  const place = floor - under >= least ? 'under' : 'beside';
  const beside = chips - top >= least ? chips - top : end - top;
  const height = place === 'under' ? floor - under : beside;
  const itemH = fit(height);
  return { place, itemH, maxH: Math.max(itemH + MENU_EDGE_PX, height) };
}

/**
 * The console's columns over the 3D view (owner, PR #311): at the left the instrument card, the
 * menu under it and the mini-map at the bottom; the time widget and Attention centred at the top;
 * the step card and the drawer in the right column. CSS places them from the values set here:
 *
 * - `--console-left-w`: the instrument card's width;
 * - `--menu-top`, `--menu-left`: under the card; `--menu-item-h`, `--menu-max-h`: the menu's
 *   button height and its most height, so it fits above the mini-map (`data-menu-place` = `under`);
 *   in a low window, where it does not fit there, beside the card (`beside`, M160);
 * - `data-map-room` = `none`: the view is too low for the mini-map under the card;
 * - `--top-chips-left`: where the room of the centred time widget and Attention starts;
 * - `--top-chips-bottom`: the bottom of the centred time widget and Attention, for their cards.
 */
export function createConsoleFrame(view: HTMLElement, layout: LayoutShell): void {
  let queued = false;
  // The lowest the card has reached at this view size: its empty heel and AUTO lines fold away
  // (owner, PR #317), and the menu under it should not move each time one comes or goes.
  let lowest = 0;
  let sized = '';
  const place = () => {
    queued = false;
    if (layout.viewport().mode === 'stacked') {
      for (const name of [
        '--console-left-w',
        '--menu-top',
        '--menu-left',
        '--menu-item-h',
        '--menu-max-h',
        '--top-chips-left',
        '--chip-row-left',
        '--top-chips-bottom',
      ])
        view.style.removeProperty(name);
      delete view.dataset.menuPlace;
      delete view.dataset.mapRoom;
      return;
    }
    const { scale } = layout.viewport();
    const gap = 8 * scale;
    const box = view.getBoundingClientRect();
    const strip = view.querySelector<HTMLElement>('.instrument-strip');
    const menu = view.querySelector<HTMLElement>('.console-menu');
    const map = view.querySelector<HTMLElement>('.mini-map');
    const chips = view.querySelector<HTMLElement>('.top-right');
    const card = strip && strip.offsetHeight > 0 ? strip.getBoundingClientRect() : null;
    const width = card ? Math.ceil(card.width) : 128;
    view.style.setProperty('--console-left-w', `${width}px`);
    if (chips && chips.offsetHeight > 0)
      view.style.setProperty(
        '--top-chips-bottom',
        `${Math.ceil(chips.getBoundingClientRect().bottom - box.top)}px`,
      );
    if (!menu) {
      view.style.setProperty('--top-chips-left', `${width}px`);
      return;
    }
    const size = `${Math.round(box.width)}x${Math.round(box.height)}`;
    if (size !== sized) {
      sized = size;
      lowest = 0;
    }
    lowest = Math.max(lowest, card ? card.bottom - box.top + gap : gap);
    const under = lowest;
    const { offsetHeight: bandH } = view.querySelector<HTMLElement>('.console') ?? {
      offsetHeight: 0,
    };
    const end = box.height - bandH - gap;
    const chipRow = end - 44 * scale;
    const topOf = (node: HTMLElement | null) =>
      node && node.offsetHeight > 0 ? node.getBoundingClientRect().top - box.top : Infinity;
    const mapTop = topOf(map);
    // On the big map its scale stands there instead, over the Close button.
    const lowerTop = Math.min(
      mapTop,
      'map' in view.dataset ? topOf(view.querySelector('.map-scale')) : Infinity,
    );
    // Too low for card and mini-map one above the other: M still opens the map.
    const mapFits = mapTop >= under;
    view.dataset.mapRoom = mapFits ? 'yes' : 'none';
    const items = menu.querySelectorAll('.console-menu-item:not([hidden])').length || 1;
    const spot = menuSpot({
      items,
      under,
      floor: mapFits ? Math.min(lowerTop - gap, end) : end,
      top: gap,
      chips: chipRow - gap,
      end,
      buttonPx: 44 * scale,
    });
    const left = spot.place === 'under' ? gap : gap + width + gap;
    view.dataset.menuPlace = spot.place;
    view.style.setProperty('--menu-top', `${spot.place === 'under' ? under : gap}px`);
    view.style.setProperty('--menu-left', `${left}px`);
    view.style.setProperty('--menu-item-h', `${spot.itemH}px`);
    view.style.setProperty('--menu-max-h', `${spot.maxH}px`);
    const right = spot.place === 'under' ? width : left - gap + menu.offsetWidth;
    view.style.setProperty('--top-chips-left', `${right}px`);
    // The chip row over the band starts right of a menu that reaches down to it.
    const low = spot.place === 'beside' && gap + spot.itemH * items + MENU_EDGE_PX > chipRow;
    view.style.setProperty('--chip-row-left', low ? `${right + 2 * gap}px` : '0px');
  };
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(place);
  };
  const observer = new ResizeObserver(queue);
  observer.observe(view);
  // The parts are built after the frame: observed once they are in the page.
  requestAnimationFrame(() => {
    // The band too: the mini-map stands on it, so the menu's room changes with its height.
    for (const selector of [
      '.instrument-strip',
      '.console-menu',
      '.mini-map',
      '.top-right',
      '.console',
    ]) {
      const node = view.querySelector(selector);
      if (node) observer.observe(node);
    }
    place();
  });
  layout.onChange(queue);
}
