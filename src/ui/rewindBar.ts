import { REWIND, rewindAllowed, type Rewind } from '../app/rewind';
import type { Mark, SheetWords } from '../app/rewindMarks';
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

/** The words of a mark; about a sheet they are those of the run's picture (M164). */
function markText({ kind }: Mark): string {
  const [what, sail] = kind.split('.') as [string, 'main' | 'jib' | undefined];
  return sail
    ? t(`picture.${what as 'tight' | 'loose'}.${sail}`)
    : t(`rewind.mark.${kind as Exclude<Mark['kind'], `${string}.${string}`>}`);
}

/** So near to a mark the title says its words, seconds; and so much room between two of them, px. */
const AT_MARK_S = 1;
const BETWEEN_PX = 10;
/** The dot that is dragged, as in the styles: the rail begins and ends at its middle, px. */
const THUMB_PX = 24;

/** Which words come first where there is no room for all: what went wrong, then the trim, then the rest. */
const rank = ({ kind, tone }: Mark): number =>
  tone === 'warn' ? (kind.includes('.') ? 1 : 0) : tone === 'plain' ? 2 : 3;

export interface RewindBar {
  /** Once a frame; `words`: what the strip says about the two sheets now. */
  frame(words: SheetWords): void;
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
  /** The marks: a dot on the rail, and under it the words that take her there. */
  const dots = el('div', { class: 'rewind-dots', 'aria-hidden': 'true' });
  const words = el('div', { class: 'rewind-marks', 'data-testid': 'rewind-marks' });
  let marks: { mark: Mark; text: string; dot: HTMLElement; word: HTMLElement }[] = [];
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
      el('div', { class: 'rewind-rail' }, [slider, dots]),
      words,
      el('p', { class: 'rewind-hint' }, [t('rewind.hint')]),
      el('div', { class: 'rewind-buttons' }, [cancel, sail]),
    ],
  );
  view.append(bar);

  /** The app's time at the right end of the bar. */
  let endS = 0;
  const setMarks = () => {
    marks = rewind.marks().map((mark) => {
      const text = markText(mark);
      const dot = el('span', { class: 'rewind-dot', 'data-tone': mark.tone });
      const word = el(
        'button',
        { type: 'button', class: 'rewind-mark', 'data-tone': mark.tone, 'data-kind': mark.kind },
        [text],
      );
      word.addEventListener('click', () => show(endS - mark.atS));
      return { mark, text, dot, word };
    });
    dots.replaceChildren(...marks.map(({ dot }) => dot));
    words.replaceChildren(...marks.map(({ word }) => word));
    placeMarks();
  };
  /** Each word under its dot, moved in at the ends; one that would lie on a weightier one is left out. */
  const placeMarks = () => {
    if (bar.hidden) return;
    const longest = Math.max(1, -Number(slider.min));
    const width = words.clientWidth;
    const taken: [number, number][] = [];
    const inTurn = [...marks].sort(
      (a, b) => rank(a.mark) - rank(b.mark) || b.mark.atS - a.mark.atS,
    );
    for (const { mark, dot, word } of inTurn) {
      const share = 1 - (endS - mark.atS) / longest;
      dot.hidden = share < 0;
      dot.style.setProperty('--at', String(share));
      word.hidden = share < 0;
      if (word.hidden) continue;
      const w = word.offsetWidth;
      const middle = THUMB_PX / 2 + share * (width - THUMB_PX);
      const left = Math.max(0, Math.min(middle - w / 2, width - w));
      word.hidden = taken.some(
        ([from, to]) => left < to + BETWEEN_PX && left + w > from - BETWEEN_PX,
      );
      if (word.hidden) continue;
      taken.push([left, left + w]);
      word.style.left = `${Math.round(left)}px`;
    }
  };

  /** The bar opens where the learner is taken, and is as long as what was kept then. */
  const show = (backS: number) => {
    const opens = !rewind.browsing();
    if (opens) slider.min = String(-Math.floor(rewind.lengthS() * 2) / 2);
    if (opens) endS = store.getState().rig.timeS;
    rewind.show(Math.min(backS, -Number(slider.min)));
    draw();
    if (opens) setMarks();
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
    const time =
      backS < REWIND.everyS ? t('rewind.now') : t('rewind.back', { s: String(Math.round(backS)) });
    const near = marks
      .map(({ mark, text }) => ({ text, offS: Math.abs(endS - backS - mark.atS) }))
      .sort((a, b) => a.offS - b.offS)[0];
    const said = near && near.offS <= AT_MARK_S ? `${time} · ${near.text}` : time;
    setText(title, said);
    slider.setAttribute('aria-valuetext', said);
    setText(
      from,
      longest >= REWIND.keepS - 1
        ? t('rewind.fromMin')
        : t('rewind.from', { s: String(Math.round(longest)) }),
    );
  };
  layout.onChange(() => {
    draw();
    placeMarks();
  });
  draw();

  return {
    frame(words) {
      rewind.frame(words);
      draw();
    },
    press() {
      if (!open.hidden && (rewind.browsing() || rewind.lengthS() > 0)) back();
    },
    sailOn,
  };
}
