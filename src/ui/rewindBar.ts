import { REWIND, rewindAllowed, type Rewind } from '../app/rewind';
import type { Store } from '../app/store';
import { el } from './dom';
import { t } from './i18n';
import type { LayoutShell } from './layout';
import { setText } from './stepper';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** An arrow that turns back. */
function backIcon(): SVGSVGElement {
  const node = document.createElementNS(SVG_NS, 'svg');
  const attrs = { viewBox: '0 0 24 24', width: '24', height: '24', 'aria-hidden': 'true' };
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  for (const d of ['M9 5 L4 10 L9 15', 'M4 10 H14 A5.5 5.5 0 0 1 14 21 H9']) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    node.append(path);
  }
  return node;
}

export interface RewindBar {
  /** Once a frame. */
  frame(): void;
  /** The key B: ten seconds back, and ten more with every press. */
  press(): void;
  /** Space while an earlier moment shows: sail on. False when none shows. */
  sailOn(): boolean;
}

/**
 * Going back in time on the console (PHASE_PRACTISE_SPEC 8): the button beside the time widget,
 * the one click to ten seconds before a mistake, and the bar over the last two minutes.
 */
export function createRewindBar(
  host: HTMLElement,
  view: HTMLElement,
  store: Store,
  layout: LayoutShell,
  rewind: Rewind,
): RewindBar {
  const open = el('button', {
    type: 'button',
    class: 'rewind-open',
    'data-testid': 'rewind-open',
    'aria-expanded': 'false',
    'aria-controls': 'rewind',
  });
  open.append(backIcon());
  open.dataset.cap = 'B';
  const undo = el('button', {
    type: 'button',
    class: 'rewind-undo',
    'data-testid': 'rewind-undo',
    hidden: '',
  });
  const undoText = el('span');
  undo.append(backIcon(), undoText);
  host.append(open, undo);

  const from = el('span', { class: 'rewind-from' });
  const title = el('output', { class: 'rewind-title', 'data-testid': 'rewind-title' });
  const slider = el('input', {
    type: 'range',
    class: 'rewind-slider',
    'data-testid': 'rewind-slider',
    'aria-label': t('rewind.slider'),
    max: '0',
    step: String(REWIND.everyS),
  });
  const sail = el(
    'button',
    { type: 'button', class: 'rewind-sail', 'data-testid': 'rewind-sail' },
    [t('rewind.sail')],
  );
  const cancel = el(
    'button',
    { type: 'button', class: 'console-button rewind-cancel', 'data-testid': 'rewind-cancel' },
    [t('rewind.cancel')],
  );
  const bar = el(
    'section',
    {
      id: 'rewind',
      class: 'rewind',
      'data-testid': 'rewind',
      'aria-label': t('rewind.label'),
      hidden: '',
    },
    [
      el('div', { class: 'rewind-words' }, [
        from,
        title,
        el('span', { class: 'rewind-to' }, [t('rewind.now')]),
      ]),
      slider,
      el('p', { class: 'rewind-hint' }, [t('rewind.hint')]),
      el('div', { class: 'rewind-buttons' }, [cancel, sail]),
    ],
  );
  view.append(bar);

  /** The bar opens where the learner is taken, and is as long as what was kept then. */
  const show = (backS: number) => {
    if (!rewind.browsing()) slider.min = String(-Math.floor(rewind.lengthS() * 2) / 2);
    rewind.show(Math.min(backS, -Number(slider.min)));
    draw();
  };
  const back = () => show((rewind.browsing() ? rewind.backS() : 0) + REWIND.beforeMistakeS);
  const sailOn = () => {
    if (!rewind.browsing()) return false;
    rewind.sailOn();
    draw();
    return true;
  };
  const leave = () => {
    rewind.cancel();
    draw();
  };

  open.addEventListener('click', () => {
    if (rewind.browsing()) leave();
    else if (rewind.lengthS() > 0) back();
  });
  undo.addEventListener('click', () => {
    const mistake = rewind.mistake();
    if (mistake) {
      show(store.getState().rig.timeS - mistake.atS + REWIND.beforeMistakeS);
      sail.focus({ preventScroll: true });
    }
  });
  sail.addEventListener('click', sailOn);
  cancel.addEventListener('click', leave);
  slider.addEventListener('input', () => show(-Number(slider.value)));
  // Dragged with the hand, it gives the keys back to the boat.
  slider.addEventListener('pointerup', () => slider.blur());
  slider.addEventListener('keydown', (event) => {
    if (event.code === 'Space') sailOn();
    else if (event.code === 'KeyB') {
      back();
      slider.value = String(-rewind.backS());
    } else return;
    event.preventDefault();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.defaultPrevented && rewind.browsing()) leave();
  });

  const draw = () => {
    const onConsole = layout.viewport().mode === 'console';
    if (!onConsole && rewind.browsing()) rewind.cancel();
    const state = store.getState();
    const on = rewind.browsing();
    const can = on || rewind.lengthS() > 0;
    open.hidden = !onConsole || (!on && !rewindAllowed(state));
    open.setAttribute('aria-disabled', String(!can));
    open.setAttribute('aria-expanded', String(on));
    const label = t(on ? 'rewind.cancel' : can ? 'rewind.open' : 'rewind.none');
    if (open.title !== label) {
      open.title = label;
      open.setAttribute('aria-label', label);
    }
    const mistake = onConsole && can && !on ? rewind.mistake() : null;
    undo.hidden = mistake === null;
    if (mistake) {
      const sinceS = state.rig.timeS - mistake.atS;
      const beforeS = Math.min(REWIND.beforeMistakeS, Math.floor(rewind.lengthS() - sinceS));
      undo.hidden = beforeS < 1;
      setText(undoText, t(`rewind.before.${mistake.kind}`, { s: String(beforeS) }));
    }
    bar.hidden = !on;
    view.toggleAttribute('data-rewind', on);
    if (!on) return;
    const backS = rewind.backS();
    const longest = -Number(slider.min);
    if (document.activeElement !== slider) slider.value = String(-backS);
    slider.style.setProperty('--done', `${100 * (1 - backS / Math.max(longest, 1))}%`);
    const said =
      backS < REWIND.everyS ? t('rewind.now') : t('rewind.back', { s: String(Math.round(backS)) });
    setText(title, said);
    slider.setAttribute('aria-valuetext', said);
    setText(
      from,
      longest >= REWIND.keepS - 1
        ? t('rewind.fromMin')
        : t('rewind.from', { s: String(Math.round(longest)) }),
    );
  };
  layout.onChange(draw);
  draw();

  return {
    frame() {
      rewind.frame();
      draw();
    },
    press() {
      if (!open.hidden && (rewind.browsing() || rewind.lengthS() > 0)) back();
    },
    sailOn,
  };
}
