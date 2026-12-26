import type { Store } from '../app/store';
import type { LayoutShell } from './layout';

/**
 * A page over the whole window of the console (Your course, the logbook): the boat waits behind it
 * with the time stopped, the keys belong to the page, Escape closes it. It closes when the window
 * becomes a phone's.
 */
export interface FullPage {
  /** Shows `page` and puts the keyboard on `focus`; nothing on a phone or while it is open. */
  show(build: () => { page: HTMLElement; focus: HTMLElement }): void;
  /** `leave`: she goes somewhere else, so the keyboard does not return to where it was. */
  close(leave?: boolean): void;
}

export function createFullPage(store: Store, layout: LayoutShell): FullPage {
  let shown: HTMLElement | null = null;
  let returnFocus: HTMLElement | null = null;
  /** The page stopped the time, so closing it lets it run on. */
  let stopped = false;

  function close(leave = false): void {
    if (!shown) return;
    shown.remove();
    shown = null;
    layout.root.removeAttribute('inert');
    if (stopped) store.dispatch({ type: 'setPaused', paused: false });
    if (!leave && returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    returnFocus = null;
  }

  layout.onChange(() => {
    if (layout.viewport().mode !== 'console') close();
  });
  return {
    close,
    show(build) {
      if (shown || layout.viewport().mode !== 'console') return;
      returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const { page, focus } = build();
      shown = page;
      // The keys belong to the page while it is open, not to the boat.
      page.addEventListener('keydown', (event) => {
        event.stopPropagation();
        if (event.key !== 'Escape') return;
        event.preventDefault();
        close();
      });
      const before = store.getState().paused;
      if (!before) store.dispatch({ type: 'setPaused', paused: true });
      // An exercise sailed alone has no Pause (M71): it goes on behind the page.
      stopped = !before && store.getState().paused;
      document.body.append(page);
      layout.root.setAttribute('inert', '');
      focus.focus();
    },
  };
}
