import type { AppState, Store } from '../app/store';
import { controlSpec, SHEET_CONTROL_IDS, snapControl, type ControlId } from '../model/controls';
import { el } from './dom';
import { t, type StringKey } from './i18n';
import { controlView, valueText } from './ropeControls';
import { setText, stepButton } from './stepper';

export interface OneSlider {
  /** The control's name in the language. */
  name: string;
  /** The name's element, in the middle of the top line. */
  label: HTMLElement;
  /** The top line: what the left end does, the name and value, what the right end does. */
  top: HTMLElement;
  /** −, the slider, +. */
  line: HTMLElement;
  nudge(direction: 1 | -1): void;
  refresh(state: AppState): void;
}

/**
 * One line, furling line or the wheel as a slider the width of a phone (PHASE_PHONE_SPEC 5.1): −
 * and + at its ends, the value above, and in words what each end does. The step bar and the part's
 * card use it. `prefix` starts its test ids.
 */
export function createOneSlider(store: Store, id: ControlId, prefix: string): OneSlider {
  const view = controlView(id);
  const name = t(view.name);
  const ends: readonly [StringKey, StringKey] =
    id === 'ctl_rudder'
      ? ['exercise.bar.toPort', 'exercise.bar.toStarboard']
      : id === 'ctl_main_furl' || id === 'ctl_jib_furl'
        ? ['exercise.bar.rollIn', 'exercise.bar.rollOut']
        : id === 'ctl_gennaker_sock'
          ? ['exercise.bar.down', 'exercise.bar.up']
          : ['exercise.bar.pullIn', 'exercise.bar.letOut'];
  const set = (value: number) =>
    store.dispatch({
      type: 'setControls',
      values: { [id]: snapControl(id, value, store.getState().settings.step) },
    });
  const nudge = (direction: 1 | -1) => {
    const state = store.getState();
    set(state.controls[id] + direction * state.settings.step);
  };
  const sheet = SHEET_CONTROL_IDS.has(id);
  const less = stepButton(
    '−',
    t(sheet ? 'exercise.bar.trimAria' : 'exercise.bar.lessAria', { name }),
    () => nudge(-1),
  );
  const more = stepButton(
    '+',
    t(sheet ? 'exercise.bar.easeAria' : 'exercise.bar.moreAria', { name }),
    () => nudge(1),
  );
  less.dataset.testid = `${prefix}-${id}-less`;
  more.dataset.testid = `${prefix}-${id}-more`;
  const value = el('span', { class: 'bar-value', 'data-testid': `${prefix}-value-${id}` });
  const spec = controlSpec(id);
  const slider = el('input', {
    type: 'range',
    class: 'bar-slider',
    min: String(spec.min),
    max: String(spec.max),
    'aria-label': name,
    'data-testid': `${prefix}-slider-${id}`,
  });
  slider.addEventListener('input', () => set(Number(slider.value)));
  const label = el('span', { class: 'bar-row-title' }, [name]);
  const end = (key: StringKey) => el('span', { class: 'bar-row-small' }, [t(key)]);
  return {
    name,
    label,
    top: el('div', { class: 'bar-slider-top' }, [
      end(ends[0]),
      el('span', { class: 'bar-slider-now' }, [label, value]),
      end(ends[1]),
    ]),
    line: el('div', { class: 'bar-slider-line' }, [less, slider, more]),
    nudge,
    refresh(state) {
      const now = state.controls[id];
      const text = valueText(view, now);
      setText(value, text);
      const step = String(state.settings.step);
      if (slider.step !== step) slider.step = step;
      if (slider.value !== String(now)) slider.value = String(now);
      slider.setAttribute('aria-valuetext', text);
    },
  };
}
