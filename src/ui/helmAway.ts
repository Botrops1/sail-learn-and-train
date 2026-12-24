import type { AppState, Store } from '../app/store';
import { el } from './dom';
import { t, type StringKey } from './i18n';
import { walkText } from './realisticPanel';
import { setText } from './stepper';

/**
 * Realistic ropes: the wheel, the engine, the autopilot and the thrusters are worked from the
 * helm. True while the captain stands somewhere else, or is walking: nothing there may be used.
 */
export function helmCovered(state: AppState): boolean {
  return (
    state.settings.ropesMode === 'realistic' &&
    (state.realistic.station !== 'helm' || state.realistic.walk !== null)
  );
}

/** The layer over a block of the console that says where the captain is and offers "Go to the helm". */
export interface HelmAway {
  /** Goes in the block, over the controls (the block is `position: relative`). */
  layer: HTMLElement;
  /** Shows or hides the layer and makes the controls inert while it covers them. */
  sync(state: AppState, controls: HTMLElement): void;
}

/**
 * `prefix` names the test ids: `helm` gives `helm-layer`, `helm-away` and `helm-go`. The way back to
 * the helm is the Wheel's: with `button` false the layer only covers the controls.
 */
export function createHelmAway(store: Store, prefix: string, button = true): HelmAway {
  const away = el('p', { class: 'helm-away-text', 'data-testid': `${prefix}-away` });
  const go = el(
    'button',
    { type: 'button', class: 'console-button', 'data-testid': `${prefix}-go` },
    [t('real.helm.go')],
  );
  go.addEventListener('click', () =>
    store.dispatch({ type: 'realistic', action: { type: 'station', station: 'helm' } }),
  );
  const layer = el('div', { class: 'helm-layer', 'data-testid': `${prefix}-layer`, hidden: '' }, [
    away,
    ...(button ? [go] : []),
  ]);
  return {
    layer,
    sync(state, controls) {
      const covered = helmCovered(state);
      layer.hidden = !covered;
      controls.toggleAttribute('inert', covered);
      go.hidden = state.realistic.walk !== null || !covered;
      if (covered) {
        setText(
          away,
          state.realistic.walk
            ? walkText(state.realistic.walk)
            : t('real.helm.away', {
                station: t(`real.station.${state.realistic.station}` as StringKey),
              }),
        );
      }
    },
  };
}
