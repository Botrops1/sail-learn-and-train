import { el } from './dom';
import { t } from './i18n';

/** The pages behind the front page of the settings (PHASE_LOOK_SPEC 3). */
export type SettingsPageId = 'sound' | 'see' | 'boat' | 'share' | 'help';

const PAGE_IDS: readonly SettingsPageId[] = ['sound', 'see', 'boat', 'share', 'help'];

export function isSettingsPageId(value: string | undefined): value is SettingsPageId {
  return PAGE_IDS.includes(value as SettingsPageId);
}

export interface SettingsPages {
  readonly element: HTMLElement;
  /** Shows a page, or the front page (null). */
  show(page: SettingsPageId | null): void;
  /** Called after each change with the page's title, or null on the front page. */
  onChange(listener: (title: string | null) => void): void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** One line drawing per row of the front page, on a 24 × 24 grid. */
const ICONS: Record<SettingsPageId | 'language', string> = {
  sound: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6',
  language: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  see: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  boat: 'M3 17h18l-3 4H6zM12 3v12M12 4l6 10h-6M11 7l-5 7h5',
  share: 'M12 15V3M8 7l4-4 4 4M5 13v7h14v-7',
  help: 'M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 17v.5M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',
};

export function rowIcon(name: SettingsPageId | 'language'): SVGSVGElement {
  const icon = document.createElementNS(SVG_NS, 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('class', 'settings-icon');
  icon.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', ICONS[name]);
  icon.append(path);
  return icon;
}

function rowText(label: string, hint?: string, id?: string): HTMLElement {
  return el('span', { class: 'settings-text' }, [
    el('span', id ? { class: 'settings-name', id: `${id}-name` } : { class: 'settings-name' }, [
      label,
    ]),
    ...(hint
      ? [
          el(
            'span',
            id ? { class: 'settings-hint', id: `${id}-hint` } : { class: 'settings-hint' },
            [hint],
          ),
        ]
      : []),
  ]);
}

/** A row that does something when pressed: what it is, what it gives, and an arrow. */
export function buttonRow(
  testId: string,
  label: string,
  onPress: () => void,
  extra: { hint?: string; class?: string } = {},
): HTMLButtonElement {
  const row = el(
    'button',
    {
      type: 'button',
      class: `settings-row${extra.class ? ` ${extra.class}` : ''}`,
      'data-testid': testId,
    },
    [
      rowText(label, extra.hint),
      el('span', { class: 'settings-arrow', 'aria-hidden': 'true' }, ['›']),
    ],
  );
  row.addEventListener('click', onPress);
  return row;
}

/** A row with a switch at its end; the whole row works the switch. */
export function switchRow(
  id: string,
  label: string,
  onChange: (on: boolean) => void,
  extra: { hint?: string; class?: string; testId?: string } = {},
): { row: HTMLElement; input: HTMLInputElement } {
  const input = el('input', {
    type: 'checkbox',
    id,
    class: 'settings-switch',
    'data-testid': extra.testId ?? id,
    'aria-labelledby': `${id}-name`,
    ...(extra.hint ? { 'aria-describedby': `${id}-hint` } : {}),
  });
  input.addEventListener('change', () => onChange(input.checked));
  const row = el(
    'label',
    { class: `settings-row${extra.class ? ` ${extra.class}` : ''}`, for: id },
    [rowText(label, extra.hint, id), input],
  );
  return { row, input };
}

/** A row with two or three answers side by side. */
export function choiceRow<T>(
  name: string,
  label: string,
  options: readonly { value: T; text: string }[],
  onChoose: (value: T) => void,
  hint?: string,
): { row: HTMLElement; sync(value: T): void } {
  const inputs = options.map(({ value, text }) => {
    const input = el('input', { type: 'radio', name, value: String(value) });
    input.addEventListener('change', () => {
      if (input.checked) onChoose(value);
    });
    return {
      value,
      input,
      label: el('label', { class: 'segment' }, [input, el('span', {}, [text])]),
    };
  });
  const row = el(
    'div',
    {
      class: 'settings-row',
      role: 'radiogroup',
      'aria-labelledby': `settings-${name}-name`,
      'data-testid': `settings-${name}`,
    },
    [
      rowText(label, hint, `settings-${name}`),
      el(
        'div',
        { class: 'segments' },
        inputs.map((option) => option.label),
      ),
    ],
  );
  return {
    row,
    sync: (value) => {
      for (const option of inputs) option.input.checked = option.value === value;
    },
  };
}

/** A row that stands for itself: its text, and what is put at its end. */
export function plainRow(label: string, end: HTMLElement[], hint?: string): HTMLElement {
  return el('div', { class: 'settings-row' }, [rowText(label, hint), ...end]);
}

/** A row that folds the rest of a page away until it is wanted. */
export function foldRow(testId: string, label: string, children: HTMLElement[]): HTMLElement {
  return el('details', { class: 'settings-fold', 'data-testid': testId }, [
    el('summary', { class: 'settings-row' }, [
      rowText(label),
      el('span', { class: 'settings-arrow', 'aria-hidden': 'true' }, ['›']),
    ]),
    el('div', { class: 'settings-fold-body' }, children),
  ]);
}

export function groupTitle(text: string): HTMLElement {
  return el('h3', { class: 'settings-group' }, [text]);
}

/** A front row: a picture, a name, what is set now, and an arrow. */
export function frontRow(
  icon: SettingsPageId | 'language',
  testId: string,
  label: string,
  onPress: () => void,
  extra: { hint?: string; value?: HTMLElement } = {},
): HTMLButtonElement {
  const row = buttonRow(testId, label, onPress, extra.hint ? { hint: extra.hint } : {});
  row.prepend(rowIcon(icon));
  if (extra.value) row.insertBefore(extra.value, row.lastElementChild);
  return row;
}

/**
 * The front page and the pages behind it, all in the DOM, one shown at a time. A page starts with
 * a way back and its title; on a computer the card's own head says both (`createSettingsMenu`), so
 * CSS hides this one there.
 */
export function createSettingsPages(
  front: (open: (page: SettingsPageId) => void) => HTMLElement[],
  pages: readonly { id: SettingsPageId; title: string; body: HTMLElement[] }[],
): SettingsPages {
  const listeners: ((title: string | null) => void)[] = [];
  let shown: SettingsPageId | null = null;

  const frontPage = el(
    'div',
    { class: 'settings-page', 'data-testid': 'settings-page-front' },
    front((page) => show(page)),
  );
  const built = pages.map(({ id, title, body }) => {
    const back = el(
      'button',
      {
        type: 'button',
        class: 'settings-back',
        'aria-label': t('settings.back'),
        'data-testid': `settings-back-${id}`,
      },
      ['‹'],
    );
    back.addEventListener('click', () => show(null));
    const node = el(
      'div',
      { class: 'settings-page', 'data-testid': `settings-page-${id}`, hidden: '' },
      [el('div', { class: 'settings-page-head' }, [back, el('h2', {}, [title])]), ...body],
    );
    return { id, title, node, back };
  });
  const element = el('div', { class: 'settings-content', 'data-testid': 'settings-content' }, [
    frontPage,
    ...built.map((page) => page.node),
  ]);

  function show(page: SettingsPageId | null): void {
    if (page === shown) return;
    const left = shown;
    // Only a press inside the settings moves the focus.
    const inside = element.closest('section')?.contains(document.activeElement);
    shown = page;
    frontPage.hidden = page !== null;
    for (const entry of built) entry.node.hidden = entry.id !== page;
    for (let node = element.parentElement; node; node = node.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(node).overflowY)) {
        node.scrollTop = 0;
        break;
      }
    }
    const now = built.find((entry) => entry.id === page);
    for (const listener of listeners) listener(now?.title ?? null);
    if (!inside) return;
    if (now) now.back.focus();
    else frontPage.querySelector<HTMLElement>(`[data-testid="settings-open-${left}"]`)?.focus();
  }

  return { element, show, onChange: (listener) => void listeners.push(listener) };
}
