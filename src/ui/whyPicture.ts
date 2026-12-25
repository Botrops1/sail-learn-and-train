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
      // What stands at the left edge: the menu's buttons and the small map.
      const atLeft = ['.console-menu', '[data-testid="mini-map"]:not([hidden])'].flatMap(
        (selector) => view.querySelector(selector)?.getBoundingClientRect() ?? [],
      );
      for (const [id, node] of words) {
        const at = tips.find((tip) => tip.id === id);
        node.hidden = at === undefined;
        if (!at) continue;
        const force =
          id === 'forward' ? pushes.forwardN : id === 'keel' ? pushes.keelN : pushes.sidewaysN;
        const key = id === 'forward' && force < 0 ? 'back' : id;
        setText(node, t(`why.${key}`, { kg: String(pushKg(force)) }));
        const [w, h] = [node.offsetWidth, node.offsetHeight];
        // Beyond the tip, on the side of the picture's middle that the tip is on; never off the view.
        const left = at.x < frame.width / 2 ? at.x - w - GAP_PX : at.x + GAP_PX;
        const y = Math.max(EDGE_PX, at.y - h / 2);
        const beside = atLeft.filter(
          (box) => y < box.bottom - frame.top && y + h > box.top - frame.top,
        );
        const from = Math.max(0, ...beside.map((box) => box.right - frame.left)) + EDGE_PX;
        const x = Math.max(from, Math.min(left, frame.width - w - EDGE_PX));
        node.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      }
    },
  };
}
