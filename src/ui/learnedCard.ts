import { createGoodTrims, ENOUGH } from '../app/goodTrims';
import type { AppState, Store } from '../app/store';
import { goodTrims, setGoodTrims, setTeaching } from '../app/teaching';
import type { Zones } from '../app/trimZones';
import { el } from './dom';
import { t } from './i18n';

/**
 * "You find the green on your own. Hide it?" (PHASE_DESKTOP_SPEC 8.5): offered once on a device,
 * after ten good trims, and not in the middle of an exercise. Settings brings the green back.
 */
export function createLearnedCard(view: HTMLElement, store: Store) {
  let offered = false;
  const button = (key: 'zones.hide' | 'zones.keep', act: () => void) => {
    const node = el('button', { type: 'button', 'data-testid': key.replace('.', '-') }, [t(key)]);
    node.addEventListener('click', () => {
      offered = false;
      card.hidden = true;
      act();
    });
    return node;
  };
  const card = el(
    'div',
    { class: 'learned-card', role: 'status', 'data-testid': 'learned-card', hidden: '' },
    [
      el('span', {}, [t('zones.learned')]),
      button('zones.hide', () => {
        setTeaching('zones', store.getState().settings.ropesMode, false);
      }),
      button('zones.keep', () => undefined),
    ],
  );
  view.append(card);
  const trims = createGoodTrims();
  let count = goodTrims();
  return {
    /** `covered`: the card of "Why?" stands in its place; the offer waits. */
    frame(state: AppState, zones: Zones, nowMs: number, covered: boolean): void {
      card.hidden = !offered || covered;
      if (count === null) return;
      const more = trims.frame(state, zones, nowMs);
      if (more > 0) {
        count += more;
        setGoodTrims(count);
      }
      if (count < ENOUGH || state.exercise !== null) return;
      count = null;
      setGoodTrims(null);
      offered = true;
    },
  };
}
