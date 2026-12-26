import type { GhostNow } from '../app/ghost';
import { el } from './dom';
import { t } from './i18n';
import { setText } from './stepper';
import { AT_LEFT, boxesOn, IN_THE_WAY, placeWord } from './whyPicture';

export interface GhostLabel {
  /** Once a frame; `tip`: where it belongs on the view now, px, or null while that is out of sight. */
  frame(ghost: GhostNow | null, tip: { x: number; y: number } | null): void;
}

/**
 * The words beside the see-through boat (PHASE_PRACTISE_SPEC 9): how far behind or ahead the last try
 * is, and × to be rid of it. While the boat is out of the picture they rest under the time widget.
 */
export function createGhostLabel(view: HTMLElement, close: () => void): GhostLabel {
  const words = el('span', { 'data-testid': 'ghost-words' });
  const off = el(
    'button',
    {
      type: 'button',
      class: 'ghost-close',
      'data-testid': 'ghost-close',
      title: t('ghost.close'),
      'aria-label': t('ghost.close'),
    },
    ['×'],
  );
  off.addEventListener('click', close);
  const label = el('div', { class: 'ghost-label', 'data-testid': 'ghost-label', hidden: '' }, [
    words,
    off,
  ]);
  view.append(label);
  return {
    frame(ghost, tip) {
      label.hidden = ghost === null || ghost.shown <= 0;
      if (!ghost || label.hidden) return;
      setText(words, t(`ghost.${ghost.gap}`, { m: String(Math.round(ghost.gapM)) }));
      const frame = view.getBoundingClientRect();
      const inTheWay = boxesOn(view, IN_THE_WAY);
      const size = { w: label.offsetWidth, h: label.offsetHeight };
      const at = tip ?? { x: frame.width / 2, y: 0 };
      const place = placeWord(
        // Centred on the point: a word beside an arrow would stand on its far side.
        { x: at.x + (at.x < frame.width / 2 ? size.w / 2 + 12 : -size.w / 2 - 12), y: at.y },
        size,
        { w: frame.width, h: frame.height },
        boxesOn(view, AT_LEFT),
        inTheWay,
      );
      label.style.transform = `translate(${Math.round(place.left)}px, ${Math.round(place.top)}px)`;
    },
  };
}
