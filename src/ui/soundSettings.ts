import {
  getSoundPrefs,
  groupSlider,
  groupSliderPatch,
  onSoundPrefs,
  setSoundPrefs,
} from '../audio/prefs';
import { soundSupported } from '../audio/support';
import type { SoundGroup } from '../audio/types';
import { el } from './dom';
import { t } from './i18n';
import { frontRow, plainRow, switchRow } from './settingsPages';

/**
 * Settings → Sound (M87, PHASE_AUDIO_SPEC 6.4; PHASE_LOOK_SPEC 3): the switch, the overall volume
 * and one slider per group, whose far left is off. The setting is a device preference
 * (`src/audio/prefs.ts`), not app state: no store action, nothing in the link. The listeners are
 * never removed (the settings are built once).
 */

/** The row of the front page: the way to the Sound page, with the switch at its end. */
export function buildSoundRow(open: () => void): HTMLElement {
  const input = el('input', {
    type: 'checkbox',
    class: 'settings-switch',
    'data-testid': 'sound-front-switch',
    'aria-label': t('sound.on'),
  });
  input.disabled = !soundSupported();
  input.addEventListener('change', () => setSoundPrefs({ on: input.checked }));
  const sync = () => {
    input.checked = getSoundPrefs().on;
  };
  onSoundPrefs(sync);
  sync();
  return el('div', { class: 'settings-split' }, [
    frontRow('sound', 'settings-open-sound', t('sound.label'), open),
    el('label', { class: 'settings-split-switch' }, [input]),
  ]);
}

/** A 0–100 slider in a row, with its value as text; `offAtZero` says Off instead of 0 %. */
function sliderRow(
  testId: string,
  label: string,
  ariaLabel: string,
  offAtZero: boolean,
  onInput: (value: number) => void,
): { row: HTMLElement; input: HTMLInputElement; sync(value: number): void } {
  const input = el('input', {
    type: 'range',
    id: testId,
    min: '0',
    max: '100',
    step: '5',
    'data-testid': testId,
    class: 'sound-volume',
    'aria-label': ariaLabel,
  });
  const value = el('span', { class: 'settings-value', 'data-testid': `${testId}-value` });
  input.addEventListener('input', () => onInput(Number(input.value)));
  const sync = (now: number) => {
    input.value = String(now);
    const text = offAtZero && now === 0 ? t('sound.off') : t('sound.volumeValue', { value: now });
    value.textContent = text;
    input.setAttribute('aria-valuetext', text);
  };
  return { row: plainRow(label, [input, value]), input, sync };
}

export function buildSoundPage(): HTMLElement[] {
  const supported = soundSupported();
  const main = switchRow('sound-toggle', t('sound.on'), (on) => setSoundPrefs({ on }), {
    testId: 'sound-switch',
    ...(supported ? {} : { hint: t('sound.unsupported') }),
  });
  const volume = sliderRow('sound-volume', t('sound.volume'), t('sound.volume'), false, (v) =>
    setSoundPrefs({ volume: v }),
  );
  const names: [SoundGroup, string][] = [
    ['music', t('sound.music')],
    ['surroundings', t('sound.surroundings')],
    ['boat', t('sound.boat')],
  ];
  const groups = names.map(([group, name]) => ({
    group,
    slider: sliderRow(`sound-${group}-volume`, name, t('sound.groupVolume', { name }), true, (v) =>
      setSoundPrefs(groupSliderPatch(group, v)),
    ),
  }));
  if (!supported) {
    for (const input of [main.input, volume.input, ...groups.map((g) => g.slider.input)])
      input.disabled = true;
  }

  const sync = () => {
    const prefs = getSoundPrefs();
    main.input.checked = prefs.on;
    volume.sync(prefs.volume);
    for (const { group, slider } of groups) slider.sync(groupSlider(prefs, group));
  };
  onSoundPrefs(sync);
  sync();

  return [main.row, volume.row, ...groups.map((g) => g.slider.row)];
}
