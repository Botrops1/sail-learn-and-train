import { el } from './dom';

/** One entry of a chip menu. */
export interface ChipMenuItem {
  id: string;
  testId: string;
  content: (string | HTMLElement)[];
  /** A tooltip with a line of help for this item (M115: the Sailor view). */
  title?: string;
  /** The key that chooses it, shown at the item's right end on the console. */
  cap?: string;
}

export interface ChipMenuOptions {
  /** The menu's accessible name. */
  label: string;
  /** A line of explanation under the items. */
  hint?: string;
  /** `data-testid` of the menu itself. */
  testId?: string;
  /** Extra class of the hint paragraph. */
  hintClass?: string;
  /** M140: a switch under the choices (console only). */
  toggle?: {
    label: string;
    testId: string;
    on: () => boolean;
    set: (on: boolean) => void;
    onChange: (listener: () => void) => void;
  };
}

export interface ChipMenu {
  setChecked(id: string): void;
  close(): void;
}

/** The gap between a chip and the menu above it, and the menu's margin to the view's top, px. */
const MENU_GAP_PX = 8;
const MENU_TOP_MARGIN_PX = 16;

/** The one menu that is open now (only one at a time, PHASE5_SPEC 3.2). */
let openMenu: { close(): void } | undefined;

/** The chip card that holds the slot (M52): it closes when a chip menu or another card opens. */
let overlay: { close: () => void } | undefined;

/**
 * Closes whichever chip menu is open, and the card that holds the overlay slot (M52). A chip menu
 * runs it when it opens.
 */
export function closeOpenMenus(): void {
  closeChipOverlays();
  drawerClose?.();
}

/** Closes the chip menu and the chip card that are open, not the console's drawer (M119). */
export function closeChipOverlays(): void {
  openMenu?.close();
  overlay?.close();
}

/** M119: the console's one drawer; it closes when a chip menu or a chip card opens (it is not an overlay: the keys keep working). */
let drawerClose: (() => void) | undefined;
export function registerDrawer(close: () => void): void {
  drawerClose = close;
}

/** True while a chip menu or a registered chip card is open (the exercise bar's keys wait then). */
export function overlayOpen(): boolean {
  return openMenu !== undefined || overlay !== undefined;
}

/**
 * M52: a chip card takes the one overlay slot (one overlay open at a time). It first closes any
 * chip menu and the card that held the slot; the returned function releases the slot again.
 */
export function registerOverlay(close: () => void): () => void {
  closeOpenMenus();
  const handle = { close };
  overlay = handle;
  return () => {
    if (overlay === handle) overlay = undefined;
  };
}

/**
 * A menu that opens above a chip over the 3D view (PHASE5_SPEC 3.2): radio items, arrow keys,
 * Escape, outside tap. Used by the camera chip (M25) and, from M27, the mode chip.
 */
export function createChipMenu(
  view: HTMLElement,
  chip: HTMLButtonElement,
  items: ChipMenuItem[],
  onChoose: (id: string) => void,
  options: ChipMenuOptions,
): ChipMenu {
  const buttons = items.map((item) => {
    const button = el(
      'button',
      {
        type: 'button',
        role: 'menuitemradio',
        'aria-checked': 'false',
        tabindex: '-1',
        'data-testid': item.testId,
        'data-item': item.id,
        ...(item.title ? { title: item.title } : {}),
        ...(item.cap ? { 'data-cap': item.cap } : {}),
      },
      item.content,
    );
    button.addEventListener('click', () => {
      close();
      chip.focus();
      onChoose(item.id);
    });
    return { id: item.id, button };
  });

  const menu = el('div', { class: 'chip-menu', role: 'menu', 'aria-label': options.label }, []);
  menu.hidden = true;
  if (options.testId) menu.setAttribute('data-testid', options.testId);
  menu.append(...buttons.map(({ button }) => button));
  // A switch under the choices (M140); it leaves the menu open, so that its effect is seen.
  const { toggle } = options;
  let switchButton: HTMLButtonElement | null = null;
  if (toggle) {
    const button = el('button', {
      type: 'button',
      role: 'menuitemcheckbox',
      tabindex: '-1',
      class: 'console-only',
      'aria-checked': String(toggle.on()),
      'data-testid': toggle.testId,
    });
    button.append(toggle.label);
    button.addEventListener('click', () => toggle.set(!toggle.on()));
    toggle.onChange(() => button.setAttribute('aria-checked', String(toggle.on())));
    menu.append(button);
    switchButton = button;
  }
  if (options.hint) {
    menu.append(el('p', { class: `hint ${options.hintClass ?? ''}`.trim() }, [options.hint]));
  }
  view.append(menu);

  chip.setAttribute('aria-haspopup', 'menu');
  chip.setAttribute('aria-expanded', 'false');

  const handle = { close };
  let isOpen = false;

  const onDocumentKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    close();
    chip.focus();
  };
  const onPointerDown = (event: PointerEvent) => {
    const target = event.target as Node | null;
    if (target && (menu.contains(target) || chip.contains(target))) return;
    close();
  };

  menu.addEventListener('keydown', (event) => {
    // The switch is not there on the phone (CSS), so the arrow keys pass it by.
    const all = buttons.map(({ button }) => button);
    if (switchButton && getComputedStyle(switchButton).display !== 'none') all.push(switchButton);
    const index = all.findIndex((button) => button === document.activeElement);
    const last = all.length - 1;
    let next: number | undefined;
    if (event.key === 'ArrowDown') next = index >= last ? 0 : index + 1;
    else if (event.key === 'ArrowUp') next = index <= 0 ? last : index - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = last;
    else if (event.key === 'Tab') {
      event.preventDefault();
      close();
      chip.focus();
      return;
    }
    if (next === undefined) return;
    event.preventDefault();
    all[next]?.focus();
  });

  chip.addEventListener('click', () => (isOpen ? close() : open()));

  function open(): void {
    closeOpenMenus();
    isOpen = true;
    openMenu = handle;
    menu.hidden = false;
    chip.setAttribute('aria-expanded', 'true');
    place();
    document.addEventListener('keydown', onDocumentKey, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    (
      buttons.find(({ button }) => button.getAttribute('aria-checked') === 'true') ?? buttons[0]
    )?.button.focus();
  }

  function close(): void {
    if (!isOpen) return;
    isOpen = false;
    if (openMenu === handle) openMenu = undefined;
    menu.hidden = true;
    chip.setAttribute('aria-expanded', 'false');
    document.removeEventListener('keydown', onDocumentKey, true);
    document.removeEventListener('pointerdown', onPointerDown, true);
  }

  /** Left edge at the chip's, bottom MENU_GAP_PX above the chip's top; scrolls inside when low. */
  function place(): void {
    const viewRect = view.getBoundingClientRect();
    const chipRect = chip.getBoundingClientRect();
    menu.style.maxHeight = `${Math.max(0, chipRect.top - viewRect.top - MENU_TOP_MARGIN_PX)}px`;
    menu.style.bottom = `${viewRect.bottom - chipRect.top + MENU_GAP_PX}px`;
    menu.style.left = `${chipRect.left - viewRect.left}px`;
    // Keep the menu inside the view's right edge.
    const overflow = menu.getBoundingClientRect().right - (viewRect.right - MENU_GAP_PX);
    if (overflow > 0) {
      menu.style.left = `${Math.max(MENU_GAP_PX, chipRect.left - viewRect.left - overflow)}px`;
    }
  }

  return {
    setChecked: (id) => {
      for (const { id: itemId, button } of buttons) {
        button.setAttribute('aria-checked', String(itemId === id));
      }
    },
    close,
  };
}
