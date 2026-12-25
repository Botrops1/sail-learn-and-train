import type { Store } from '../app/store';
import { el } from './dom';
import { part } from './i18n';
import { onPointing, type Pointing } from './pointing';
import { ropeCss } from './ropeColours';

/** From the pointer to the label, and from the label to the view's edge, px. */
const GAP_PX = 16;
const EDGE_PX = 8;
/** A row lights its rope at once; its words come when the mouse stays, ms. */
const ROW_REST_MS = 600;

/**
 * The small label beside the mouse (PHASE_DESKTOP_SPEC 10): the name of the part it rests on and one
 * line from the dictionary. For a row of the panel it stands over the sea above it. The mouse goes
 * through it. A screen reader has the same words in the rows and the dictionary.
 */
export function createPointLabel(view: HTMLElement, store: Store): HTMLElement {
  const tick = el('span', { class: 'rope-tick', 'aria-hidden': 'true' });
  const name = el('strong', {}, []);
  const short = el('span', { class: 'point-label-short' });
  const label = el(
    'div',
    { class: 'point-label', 'data-testid': 'point-label', 'aria-hidden': 'true', hidden: '' },
    [el('span', { class: 'point-label-head' }, [tick, name]), short],
  );
  view.append(label);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const show = (pointing: Pointing) => {
    const info = part(pointing.partId);
    if (!info) return;
    name.textContent = info.name;
    short.textContent = info.short;
    label.dataset.partId = pointing.partId;
    const colour = ropeCss(pointing.partId);
    tick.hidden = !colour;
    tick.style.background = colour ?? '';
    label.hidden = false;
    const frame = view.getBoundingClientRect();
    const box = label.getBoundingClientRect();
    let x = pointing.x - frame.left;
    let y = pointing.y - frame.top;
    if (pointing.from === 'view') {
      // Beside the pointer; on its other side where there is no room.
      x += x + GAP_PX + box.width + EDGE_PX > frame.width ? -GAP_PX - box.width : GAP_PX;
      y += y + GAP_PX + box.height + EDGE_PX > frame.height ? -GAP_PX - box.height : GAP_PX;
    } else {
      // Over the sea above the chips, clear of the rows and of the small map.
      const boxOf = (selector: string) => view.querySelector(selector)?.getBoundingClientRect();
      const chips = boxOf('.view-bottom');
      const map = boxOf('[data-testid="mini-map"]:not([hidden])');
      if (chips) y = chips.top - frame.top;
      if (map && x < map.right - frame.left) x = map.right - frame.left + EDGE_PX;
      y -= EDGE_PX + box.height;
    }
    label.style.left = `${Math.max(EDGE_PX, Math.min(x, frame.width - box.width - EDGE_PX))}px`;
    label.style.top = `${Math.max(EDGE_PX, y)}px`;
  };

  onPointing((pointing) => {
    clearTimeout(timer);
    label.hidden = true;
    if (pointing === null) return;
    const showUnlessChosen = () => {
      // The part that is chosen has its card open already.
      if (pointing.partId !== store.getState().selection) show(pointing);
    };
    if (pointing.from === 'view') showUnlessChosen();
    else if (pointing.from === 'row') timer = setTimeout(showUnlessChosen, ROW_REST_MS);
  });
  return label;
}
