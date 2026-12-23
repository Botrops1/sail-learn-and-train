import { chainGauge, PULL_ZONES, pullGauge } from '../app/harbourGuide';
import type { AppState } from '../app/store';
import { el } from './dom';
import { t } from './i18n';
import { setText } from './stepper';

/** The gauges of the console's harbour card (PHASE_CONSOLE_SPEC 15); the phone's panel hides them (CSS). */
const percent = (share: number) => `${(100 * share).toFixed(1)}%`;

/** A line's pull: slack, holding, tight, and a needle. */
export function createPullGauge(testId: string) {
  const zone = (name: 'slack' | 'holding' | 'tight', width: number) => {
    const node = el('span', { class: 'pull-zone', 'data-zone': name }, [
      el('span', { class: 'pull-word' }, [t(`lines.gauge.${name}`)]),
    ]);
    node.style.flexBasis = percent(width);
    return node;
  };
  const needle = el('span', { class: 'pull-needle' });
  const element = el(
    'div',
    { class: 'pull-gauge', role: 'img', 'data-testid': testId, 'data-zone': 'slack' },
    [
      zone('slack', PULL_ZONES.slack),
      zone('holding', PULL_ZONES.holding - PULL_ZONES.slack),
      zone('tight', 1 - PULL_ZONES.holding),
      needle,
    ],
  );
  return {
    element,
    set(tensionN: number) {
      const { zone: name, at } = pullGauge(tensionN);
      const left = percent(at);
      if (needle.style.left !== left) needle.style.left = left;
      if (element.dataset.zone === name && element.hasAttribute('aria-label')) return;
      element.dataset.zone = name;
      element.setAttribute('aria-label', `${t('lines.gauge.label')}: ${t(`lines.gauge.${name}`)}`);
    },
  };
}

/** How far a line's end still is from what it goes to: full when it is near enough to take. */
export function createReachBar(testId: string) {
  const words = el('p', { class: 'reach-words' });
  const fill = el('span', { class: 'reach-fill' });
  const element = el('div', { class: 'line-reach', 'data-testid': testId }, [
    words,
    el('span', { class: 'reach-bar', 'aria-hidden': 'true' }, [fill]),
  ]);
  return {
    element,
    set(text: string, distanceM: number, reachM: number) {
      setText(words, text);
      const width = percent(Math.min(1, reachM / Math.max(distanceM, 0.01)));
      if (fill.style.width !== width) fill.style.width = width;
      const near = String(distanceM <= reachM);
      if (element.dataset.near !== near) element.dataset.near = near;
    },
  };
}

/** The chain: how much of it is out, and the part of the scale where it is enough (PT-31). */
export function createChainGauge() {
  const enough = el('span', { class: 'chain-enough' });
  const out = el('span', { class: 'chain-out' });
  const needle = el('span', { class: 'chain-needle' });
  const words = el('p', { class: 'chain-words', 'data-testid': 'chain-need' });
  const element = el('div', { class: 'chain-gauge' }, [
    el('span', { class: 'chain-scale', 'aria-hidden': 'true' }, [enough, out, needle]),
    words,
  ]);
  return {
    element,
    set(state: AppState) {
      const gauge = chainGauge(state);
      const top = percent(gauge.enough ?? 1);
      if (enough.style.top !== top) enough.style.top = top;
      const height = percent(gauge.out);
      if (out.style.height !== height) {
        out.style.height = height;
        needle.style.top = height;
      }
      const { aimM: m } = gauge;
      setText(
        words,
        gauge.enough === null
          ? t('anchor.tooDeep')
          : t(gauge.all ? 'anchor.allAt' : 'anchor.enoughAt', { m }),
      );
      const ok = String(gauge.enough !== null && gauge.out >= gauge.enough);
      if (element.dataset.enough !== ok) element.dataset.enough = ok;
    },
  };
}
