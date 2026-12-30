import type { Store } from '../app/store';
import { stepSpeedUp } from '../app/exerciseRun';
import { watchedParts, watchedStep, watchingNow, watchText } from '../app/watching';
import { exerciseDef, exerciseText } from '../model/exercises';
import { el } from './dom';
import { currentLanguage, t } from './i18n';
import type { LayoutShell } from './layout';
import type { Sheet } from './sheet';
import { endSpotlight, requestSpotlight } from './spotlight';

/** How often the drawn parts are looked up again (a line thrown in the middle of a step), ms. */
const LOOK_MS = 500;
/** Next, in the middle of a step: this much of each frame goes into playing it to its end, ms. */
const HURRY_MS = 12;
/** A step waits this long before it starts: its words are read and the view arrives, ms. */
const READ_MS = 2000;

export interface WatchCard {
  /** Time stands still at the start of a step, for its words. */
  reading(): boolean;
  /** One frame of the app's playing: `part` is one part of the time it plays in. */
  hurry(part: () => void): void;
}

/**
 * Watching an exercise on an upright phone (M173, PHASE_PHONE_SPEC 9), in the place of the sheet
 * and the top line: which step, what happens in it, and Again, Pause, Next and ×2. What works in
 * the step stays bright, the rest of the picture fades. The larger screens have the step card.
 */
export function createWatchCard(
  layout: LayoutShell,
  store: Store,
  sheet: Sheet,
  isDrawn: (partId: string) => boolean,
): WatchCard {
  const button = (testId: string, text: string, onClick: () => void, className = '') => {
    const node = el(
      'button',
      { type: 'button', class: `part-button ${className}`.trim(), 'data-testid': testId },
      [text],
    );
    node.addEventListener('click', onClick);
    return node;
  };
  const where = el('p', { class: 'watch-where', 'data-testid': 'watch-where' });
  const close = el(
    'button',
    {
      type: 'button',
      class: 'watch-close',
      'data-testid': 'watch-close',
      'aria-label': t('watch.close'),
    },
    ['×'],
  );
  const head = el('div', { class: 'watch-head', hidden: '' }, [where, close]);
  const title = el('h2', { class: 'watch-title', 'data-testid': 'watch-title' });
  const more = el('p', { class: 'part-short', 'data-testid': 'watch-more' });
  const words = el('div', { 'aria-live': 'polite' }, [title, more]);

  /** ×2 is on (it outlasts a step). */
  let fast = false;
  /** Next was tapped in this step: it is played to its end at once. */
  let hurryIn: number | null = null;

  const again = button('watch-again', t('watch.again'), () => {
    const run = store.getState().exercise;
    const now = watchingNow(store.getState());
    if (!run || !now) return;
    hurryIn = null;
    // The words are read again; between the two commands the card stays as it is (and ×2 with it).
    shownText = '';
    restarting = true;
    if (run.demo === 'watch') {
      store.dispatch({ type: 'exercise', command: { back: now.step } });
      store.dispatch({ type: 'exercise', command: { demo: 'watch' } });
    } else store.dispatch({ type: 'exercise', command: { demo: 'showMe' } });
    restarting = false;
    render();
  });
  const pause = button('watch-pause', t('watch.pause'), () => {
    hurryIn = null;
    store.dispatch({ type: 'setPaused', paused: !store.getState().paused });
  });
  const next = button('exercise-demo-next', t('watch.next'), () => {
    const now = watchingNow(store.getState());
    if (!now) return;
    if (!now.ended) hurryIn = now.step;
    store.dispatch({ type: 'setPaused', paused: false });
  });
  const twice = button(
    'watch-fast',
    '×2',
    () => {
      fast = !fast;
      setSpeed(fast);
      render();
    },
    'watch-fast',
  );
  twice.setAttribute('aria-label', t('watch.fast'));
  close.addEventListener('click', () => {
    const watching = store.getState().exercise?.demo === 'watch';
    store.dispatch({ type: 'exercise', command: watching ? 'stop' : { demo: null } });
    // Back to the list, which fills the screen.
    if (watching) sheet.setHeight('full');
  });
  const card = el(
    'section',
    { class: 'part-card watch-card', 'data-testid': 'watch-card', hidden: '' },
    [words, el('div', { class: 'part-buttons watch-buttons' }, [again, pause, next, twice])],
  );
  layout.view.append(head, card);

  let shown = false;
  let shownText = '';
  let lit = '';
  let readUntil = 0;
  /** Again is between its two commands. */
  let restarting = false;

  /** Lights what works in the step and is drawn now; the view goes to small gear. */
  const light = () => {
    const step = shown ? watchedStep(store.getState()) : undefined;
    const { ids, close: near } = step ? watchedParts(step) : { ids: [], close: false };
    const [first, ...also] = ids.filter(isDrawn);
    const key = `${near}|${[first, ...also].join()}`;
    if (key === lit) return;
    if (lit !== '') endSpotlight();
    lit = first ? key : '';
    if (first) requestSpotlight(first, 'where', { stays: true, still: !near, also });
  };

  const setSpeed = (on: boolean) => {
    const state = store.getState();
    if (stepSpeedUp(state) !== null) return;
    const scale = on ? 2 : 1;
    if (state.settings.timeScale !== scale) store.dispatch({ type: 'setTimeScale', scale });
  };

  function render(): void {
    if (restarting) return;
    const state = store.getState();
    const now = layout.viewport().mode === 'stacked' ? watchingNow(state) : null;
    const run = state.exercise;
    const def = run ? exerciseDef(run.id) : undefined;
    if (!now || !run || !def) {
      if (!shown) return;
      shown = false;
      hurryIn = null;
      shownText = '';
      head.hidden = true;
      card.hidden = true;
      layout.view.removeAttribute('data-watch');
      sheet.setAway('watch', null);
      light();
      if (fast) {
        fast = false;
        if (state.settings.timeScale === 2) setSpeed(false);
      }
      return;
    }
    shown = true;
    const key = `${run.id}|${now.step}|${run.demo}|${now.ended}|${currentLanguage()}`;
    if (key !== shownText) {
      shownText = key;
      const mark = now.ended ? '✓ ' : '';
      where.textContent = `${mark}${t(run.demo === 'watch' ? 'watch.head' : 'watch.headShow', {
        n: now.step + 1,
        total: def.steps.length,
      })}`;
      const id = def.steps[now.step]?.id ?? '';
      const step = exerciseText(def.id, currentLanguage()).steps[id];
      const text = watchText(step?.watch || step?.goal || '');
      title.textContent = text.title;
      more.textContent = text.more;
      card.scrollTop = 0;
      readUntil = now.ended || hurryIn !== null ? 0 : performance.now() + READ_MS;
      light();
    }
    pause.textContent = t(state.paused && !now.ended ? 'watch.resume' : 'watch.pause');
    card.toggleAttribute('data-ended', now.ended);
    pause.disabled = now.ended;
    pause.toggleAttribute('data-main', !now.ended);
    next.hidden = run.demo !== 'watch';
    next.toggleAttribute('data-main', now.ended);
    twice.setAttribute('aria-pressed', String(fast));
    // A step with its own speed-up runs fast already.
    twice.disabled = stepSpeedUp(state) !== null;
    if (card.hidden) {
      head.hidden = false;
      card.hidden = false;
      layout.view.setAttribute('data-watch', '');
      light();
    }
    sheet.setAway('watch', card.offsetHeight);
    // Next in the middle of a step leads on to the one after it.
    if (now.ended && hurryIn === now.step) {
      hurryIn = null;
      store.dispatch({ type: 'setPaused', paused: false });
      return;
    }
    if (fast) setSpeed(true);
  }

  new ResizeObserver(() => {
    if (shown) sheet.setAway('watch', card.offsetHeight);
  }).observe(card);
  window.setInterval(() => {
    if (shown) light();
  }, LOOK_MS);
  layout.onChange(render);
  store.subscribe(render);
  render();

  return {
    reading: () => shown && hurryIn === null && performance.now() < readUntil,
    hurry(part) {
      if (hurryIn === null) return;
      const until = performance.now() + HURRY_MS;
      while (hurryIn !== null && performance.now() < until) {
        const { exercise, paused } = store.getState();
        if (paused || exercise?.status !== 'running' || exercise.step !== hurryIn) return;
        part();
      }
    },
  };
}
