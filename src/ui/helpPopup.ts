import { el } from './dom';
import { t } from './i18n';

export interface HelpPopup {
  /** The small "?" button; the popup opens above it. */
  button: HTMLButtonElement;
  close(): void;
  isOpen(): boolean;
}

/** Room kept between the popup and the window's edge (CSS px). */
const EDGE = 8;

/**
 * A "?" button that opens a small popup window with explaining text (owner, after M121): the
 * explanation takes no room in the block until it is asked for. The popup closes with its X
 * button, with Escape, or with a tap or click anywhere outside it. It is a child of the page's
 * body, so the block's edge does not clip it. `build` runs each time it opens, so the text is
 * the current one.
 */
export function createHelpPopup(
  label: string,
  build: (close: () => void) => HTMLElement[],
  testid: string,
): HelpPopup {
  const button = el(
    'button',
    {
      type: 'button',
      class: 'help-button',
      'data-testid': testid,
      'aria-label': label,
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
    },
    ['?'],
  );
  let popup: HTMLElement | null = null;

  const onPointerDown = (event: Event) => {
    const target = event.target as Node | null;
    if (!popup || !target || popup.contains(target) || button.contains(target)) return;
    close();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    close();
    button.focus();
  };

  function close() {
    if (!popup) return;
    popup.remove();
    popup = null;
    button.setAttribute('aria-expanded', 'false');
    const doc = button.ownerDocument;
    doc.removeEventListener('pointerdown', onPointerDown, true);
    doc.removeEventListener('keydown', onKey, true);
  }

  function open() {
    const doc = button.ownerDocument;
    const closeButton = el(
      'button',
      {
        type: 'button',
        class: 'help-pop-close',
        'data-testid': `${testid}-close`,
        'aria-label': t('help.close'),
      },
      ['×'],
    );
    closeButton.addEventListener('click', () => {
      close();
      button.focus();
    });
    const body = el('div', { class: 'help-pop-body' }, build(close));
    popup = el(
      'div',
      {
        class: 'help-pop',
        role: 'dialog',
        'aria-label': label,
        'data-testid': `${testid}-pop`,
      },
      [closeButton, body],
    );
    doc.body.append(popup);
    // Above the button and flush with its right edge, kept inside the window.
    const rect = button.getBoundingClientRect();
    const view = doc.defaultView;
    const width = view?.innerWidth ?? 1024;
    const height = view?.innerHeight ?? 768;
    popup.style.right = `${Math.max(EDGE, width - rect.right)}px`;
    popup.style.bottom = `${Math.max(EDGE, height - rect.top + 6)}px`;
    popup.style.maxHeight = `${Math.max(120, rect.top - 6 - EDGE)}px`;
    button.setAttribute('aria-expanded', 'true');
    doc.addEventListener('pointerdown', onPointerDown, true);
    doc.addEventListener('keydown', onKey, true);
    closeButton.focus();
  }

  button.addEventListener('click', () => (popup ? close() : open()));
  return { button, close, isOpen: () => popup !== null };
}
