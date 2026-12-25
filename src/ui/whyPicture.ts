import { createWhyLine, pushKg, whyInput, type Pushes, type WhyLine } from '../app/pushes';
import type { AppState } from '../app/store';
import { el } from './dom';
import { t } from './i18n';
import { setText } from './stepper';

/** The lines that go with "the keel holds, so she goes forward"; the others stand alone. */
const WITH_HOW: readonly WhyLine[] = ['holds', 'try', 'eased'];

const IDS = ['forward', 'sideways', 'keel'] as const;
type PushId = (typeof IDS)[number];

/** How near a word may come to the view's edge, px. */
const EDGE_PX = 8;
const GAP_PX = 12;
/** Between a word and what it makes way for, px. */
const CLEAR_PX = 4;

/** What stands at the left edge: a word goes beside it. */
export const AT_LEFT = ['.console-menu', '[data-testid="mini-map"]:not([hidden])'];
/** What else stands on the view: a word goes above or below it. */
export const IN_THE_WAY = [
  '.why-card',
  '.close-up',
  '.rewind',
  '.console',
  '.rig-alerts > *',
  '.view-top > *',
  '.view-bottom > *',
];

/** A rectangle on the view, px. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Where these things stand on the view now; what is hidden is left out. */
export function boxesOn(view: HTMLElement, selectors: readonly string[]): Box[] {
  const frame = view.getBoundingClientRect();
  return [...view.querySelectorAll(selectors.join())]
    .map((node) => node.getBoundingClientRect())
    .filter((box) => box.width > 0 && box.height > 0)
    .map((box) => ({
      left: box.left - frame.left,
      top: box.top - frame.top,
      right: box.right - frame.left,
      bottom: box.bottom - frame.top,
    }));
}

const meet = (a: Box, b: Box): boolean =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/**
 * Pure: where a word stands. Beyond its arrow's tip, on the side of the picture's middle that the tip
 * is on; never off the view, beside what stands at the left edge, and as near to its tip as it can be
 * without lying on something else (a low window has little room). Where nothing is free: at its tip.
 */
export function placeWord(
  tip: { x: number; y: number },
  size: { w: number; h: number },
  view: { w: number; h: number },
  atLeft: readonly Box[],
  inTheWay: readonly Box[],
): Box {
  const { w, h } = size;
  const between = (least: number, value: number, most: number) =>
    Math.max(least, Math.min(value, most));
  const boxAt = (left: number, top: number): Box => {
    const beside = atLeft.filter((box) => top < box.bottom && top + h > box.top);
    const from = Math.max(0, ...beside.map((box) => box.right)) + EDGE_PX;
    const x = Math.max(from, Math.min(left, view.w - w - EDGE_PX));
    return { left: x, top, right: x + w, bottom: top + h };
  };
  const wanted = boxAt(
    tip.x < view.w / 2 ? tip.x - w - GAP_PX : tip.x + GAP_PX,
    between(EDGE_PX, tip.y - h / 2, view.h - h - EDGE_PX),
  );
  const isFree = (box: Box) => !inTheWay.some((other) => meet(box, other));
  if (isFree(wanted)) return wanted;
  const lefts = [
    wanted.left,
    ...inTheWay.flatMap((box) => [box.left - w - CLEAR_PX, box.right + CLEAR_PX]),
  ];
  const tops = [
    wanted.top,
    ...inTheWay.flatMap((box) => [box.top - h - CLEAR_PX, box.bottom + CLEAR_PX]),
  ].filter((top) => top >= EDGE_PX && top + h <= view.h - EDGE_PX);
  const farFrom = (box: Box) => Math.hypot(box.left - wanted.left, box.top - wanted.top);
  let nearest: Box | null = null;
  for (const top of tops) {
    for (const left of lefts) {
      const box = boxAt(left, top);
      if ((!nearest || farFrom(box) < farFrom(nearest)) && isFree(box)) nearest = box;
    }
  }
  return nearest ?? wanted;
}

export interface WhyPicture {
  button: HTMLButtonElement;
  on(): boolean;
  set(on: boolean): void;
  /** Every frame while it is on: the pushes as drawn, and where their arrows end on the view (px). */
  frame(
    state: AppState,
    pushes: Pushes | null,
    tips: readonly { id: PushId; x: number; y: number }[],
  ): void;
}

/**
 * "Why?" (PHASE_DESKTOP_SPEC 11): the button on the sails strip, the words at the arrows' tips and the
 * lines that say what the picture shows. The arrows are drawn by `render3d/forceArrows.ts`.
 */
export function createWhyPicture(view: HTMLElement): WhyPicture {
  let shown = false;
  let line = createWhyLine();
  const button = el(
    'button',
    {
      type: 'button',
      class: 'sails-more sails-why',
      'data-testid': 'sails-strip-why',
      'aria-pressed': 'false',
      title: t('why.hint'),
    },
    [t('why.button')],
  );
  const words = new Map(
    IDS.map((id) => {
      const node = el('span', {
        class: 'why-word',
        'data-push': id,
        'data-testid': `why-${id}`,
        hidden: '',
      });
      return [id, node] as const;
    }),
  );
  const how = el('span', {}, [t('why.how')]);
  const next = el('span', { class: 'why-next', 'data-testid': 'why-next' });
  const card = el(
    'div',
    { class: 'why-card', 'data-testid': 'why-card', role: 'status', hidden: '' },
    [how, next],
  );
  view.append(...words.values(), card);

  const set = (on: boolean) => {
    if (on === shown) return;
    shown = on;
    line = createWhyLine();
    button.setAttribute('aria-pressed', String(on));
    card.hidden = !on;
    if (!on) for (const node of words.values()) node.hidden = true;
  };
  button.addEventListener('click', () => set(!shown));

  return {
    button,
    on: () => shown,
    set,
    frame(state, pushes, tips) {
      if (!shown || !pushes) return;
      const said = line(pushes, whyInput(state));
      how.hidden = !WITH_HOW.includes(said);
      next.hidden = said === 'holds';
      setText(next, said === 'holds' ? '' : t(`why.${said}`));
      card.dataset.line = said;
      const frame = view.getBoundingClientRect();
      const atLeft = boxesOn(view, AT_LEFT);
      // In a low window (M160) the menu reaches down beside the card: the card takes the room next to it.
      const cardTop = card.getBoundingClientRect().top - frame.top;
      const menuRight = Math.max(
        0,
        ...boxesOn(view, ['.console-menu']).map((box) => (box.bottom > cardTop ? box.right : 0)),
      );
      card.style.setProperty('--why-from', `${Math.round(menuRight)}px`);
      const inTheWay = boxesOn(view, IN_THE_WAY);
      for (const [id, node] of words) {
        const at = tips.find((tip) => tip.id === id);
        node.hidden = at === undefined;
        if (!at) continue;
        const force =
          id === 'forward' ? pushes.forwardN : id === 'keel' ? pushes.keelN : pushes.sidewaysN;
        const key = id === 'forward' && force < 0 ? 'backPush' : id;
        setText(node, t(`why.${key}`, { kg: String(pushKg(force)) }));
        const size = { w: node.offsetWidth, h: node.offsetHeight };
        const place = placeWord(at, size, { w: frame.width, h: frame.height }, atLeft, inTheWay);
        inTheWay.push(place);
        node.style.transform = `translate(${Math.round(place.left)}px, ${Math.round(place.top)}px)`;
      }
    },
  };
}
