import type { AppState, Store } from '../app/store';
import { SKY_SETTINGS, skyKind, type SkyKind } from '../model/weather';
import { el } from './dom';
import { t } from './i18n';
import { setText } from './stepper';

const NOW = {
  clear: 'sky.nowClear',
  fair: 'sky.nowFair',
  cloudy: 'sky.nowCloudy',
  rain: 'sky.nowRain',
} as const satisfies Record<SkyKind, string>;

/** The Sky block under the waves: [Automatic] [Clear] [Cloudy] [Rain], and what shows now. */
export function createSkyPanel(store: Store): HTMLElement {
  const options = el('div', { class: 'segments segments-wrap' });
  const inputs = SKY_SETTINGS.map((sky) => {
    const input = el('input', {
      type: 'radio',
      name: 'sky-setting',
      value: sky,
      'data-testid': `sky-${sky}`,
    });
    input.addEventListener('change', () => {
      if (input.checked) store.dispatch({ type: 'setSky', sky });
    });
    options.append(el('label', { class: 'segment' }, [input, el('span', {}, [t(`sky.${sky}`)])]));
    return { sky, input };
  });
  const now = el('p', { class: 'hint', 'data-testid': 'sky-now', 'aria-live': 'polite' });
  const refresh = (state: AppState, previous?: AppState) => {
    if (
      previous &&
      state.settings.sky === previous.settings.sky &&
      state.windMode.mode === previous.windMode.mode
    )
      return;
    for (const { sky, input } of inputs) input.checked = sky === state.settings.sky;
    setText(now, t(NOW[skyKind(state.settings.sky, state.windMode.mode)]));
  };
  store.subscribe(refresh);
  refresh(store.getState());
  return el('fieldset', { class: 'field segmented', 'data-testid': 'sky-setting' }, [
    el('legend', {}, [t('sky.label')]),
    options,
    now,
    el('p', { class: 'hint explain' }, [t('sky.hint')]),
  ]);
}
