import type { LayoutShell } from './layout';

/**
 * The console's columns over the 3D view (owner, PR #311): at the left the instrument card, the
 * menu under it and the mini-map at the bottom; the time widget and Attention centred at the top;
 * the step card and the drawer in the right column. CSS places them from the values set here:
 *
 * - `--console-left-w`: the instrument card's width;
 * - `--menu-top`, `--menu-left`: under the card; `--menu-item-h`, `--menu-max-h`: the menu's
 *   button height and its most height, so it fits above the mini-map (`data-menu-place` = `under`);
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
        '--top-chips-bottom',
      ])
        view.style.removeProperty(name);
      delete view.dataset.menuPlace;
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
    const floor =
      map && map.offsetHeight > 0
        ? map.getBoundingClientRect().top - box.top - gap
        : box.height - gap;
    // Owner, PR #320: the menu always stands in the left column, under the card and above the
    // mini-map. Where that room is short its buttons get lower (44 px down to 24 px) rather than
    // the menu moving; below that it scrolls.
    const items = menu.querySelectorAll('.console-menu-item:not([hidden])').length || 1;
    const room = Math.max(0, floor - under);
    const itemH = Math.max(24, Math.min(44 * scale, Math.floor((room - 8) / items)));
    view.dataset.menuPlace = 'under';
    view.style.setProperty('--menu-top', `${under}px`);
    view.style.setProperty('--menu-left', `${gap}px`);
    view.style.setProperty('--menu-item-h', `${itemH}px`);
    view.style.setProperty('--menu-max-h', `${Math.max(itemH + 8, room)}px`);
    view.style.setProperty('--top-chips-left', `${width}px`);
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
