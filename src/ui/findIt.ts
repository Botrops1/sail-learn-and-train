import { readNames, recordName } from '../app/practiceMemory';
import type { Store } from '../app/store';
import { boatId } from '../model/boat';
import { findables, isRight, roundOf, type Findable } from '../model/findIt';
import { el } from './dom';
import { part, t } from './i18n';
import type { LayoutShell } from './layout';
import { endSpotlight, requestSpotlight } from './spotlight';
import { quietPointing } from './pointing';
import type { Sheet } from './sheet';
import { setText } from './stepper';
import { takeTaps } from './viewTap';

export interface FindIt {
  start(): void;
}

/** A second click that is wrong, and it is shown. */
const CLICKS = 2;

interface Round {
  asks: Findable[];
  index: number;
  wrong: number;
  /** The question is answered or was shown. */
  over: boolean;
  missed: string[];
  /** The quiz stopped the time, so its end lets it run on. */
  stopped: boolean;
}

/**
 * Find it on the boat (M148, PHASE_PRACTISE_SPEC 11): a card at the top asks for a part by its name,
 * and a click (on a phone, a tap) on the boat answers. Time stands still, and the names the app else shows beside the
 * mouse are away (`data-find` on the view).
 */
export function createFindIt(
  view: HTMLElement,
  store: Store,
  layout: LayoutShell,
  sheet: Sheet,
  begin: () => void,
  isDrawn: (partId: string) => boolean,
): FindIt {
  let round: Round | null = null;
  const count = el('span', { 'data-testid': 'find-count' });
  const name = el('strong', { class: 'find-name', 'data-testid': 'find-name' });
  const line = el('p', { class: 'find-line', 'data-testid': 'find-line', 'aria-live': 'polite' });
  const button = (testId: string, className: string, text = '') =>
    el('button', { type: 'button', class: className, 'data-testid': testId }, [text]);
  const show = button('find-show', 'console-button', t('find.show'));
  const next = button('find-next', 'rewind-sail');
  const close = button('find-close', 'find-close', '×');
  close.setAttribute('aria-label', t('find.close'));
  close.title = t('find.close');
  const card = el(
    'section',
    { class: 'find-it', 'data-testid': 'find-it', 'aria-label': t('find.title'), hidden: '' },
    [
      el('div', { class: 'find-head' }, [el('span', {}, [t('find.title')]), count, close]),
      name,
      line,
      el('div', { class: 'find-buttons' }, [show, next]),
    ],
  );
  view.append(card);

  const onPhone = () => layout.viewport().mode === 'stacked';
  const nameOf = (id: string): string => part(id)?.name ?? id;
  const shortOf = (id: string): string => part(id)?.short ?? '';

  const say = (text: string, tone: 'ask' | 'right' | 'wrong') => {
    setText(line, text);
    card.dataset.tone = tone;
  };

  function draw(): void {
    if (!round) return;
    const ask = round.asks[round.index];
    const { over, missed, asks } = round;
    show.hidden = !ask || over;
    next.hidden = ask !== undefined && !over;
    if (ask) {
      setText(count, t('find.count', { n: round.index + 1, total: asks.length }));
      setText(name, nameOf(ask.id));
      setText(next, t('find.next'));
      if (!over && round.wrong === 0) say(t(onPhone() ? 'find.askTap' : 'find.ask'), 'ask');
      return;
    }
    setText(count, '');
    setText(
      name,
      t(onPhone() ? 'find.doneTap' : 'find.done', {
        right: asks.length - missed.length,
        total: asks.length,
      }),
    );
    say(
      missed.length === 0
        ? t('find.all')
        : t('find.missed', { names: missed.map(nameOf).join(', ') }),
      'ask',
    );
    setText(next, t('find.again'));
  }

  function settle(ask: Findable, found: boolean): void {
    if (!round) return;
    round.over = true;
    recordName(ask.id, found);
    if (!found) round.missed.push(ask.id);
    draw();
    next.focus({ preventScroll: true });
  }

  /** Where it is: the camera goes there and the rest fades. */
  function light(ask: Findable): void {
    requestSpotlight(ask.show ?? ask.id, 'where');
  }

  function answer(partId: string | null): void {
    const ask = round?.asks[round.index];
    // A click on the sea, the land or the sky is no answer, and after one the boat can be looked at
    // in peace.
    if (!round || !ask || round.over || partId === null || partId.startsWith('env_')) return;
    if (isRight(ask, partId)) {
      say(t('find.right', { short: shortOf(ask.id) }), 'right');
      settle(ask, round.wrong === 0);
      store.dispatch({ type: 'select', partId });
      return;
    }
    round.wrong += 1;
    if (round.wrong < CLICKS) {
      say(t('find.wrong', { name: nameOf(partId), short: shortOf(ask.id) }), 'wrong');
      return;
    }
    say(t('find.shown', { short: shortOf(ask.id) }), 'wrong');
    light(ask);
    settle(ask, false);
  }

  function ask(): void {
    endSpotlight();
    store.dispatch({ type: 'select', partId: null });
    draw();
  }

  function newRound(stopped: boolean): void {
    round = {
      // A mainsail rolled into the mast cannot be clicked.
      asks: roundOf(
        findables(boatId).filter(({ id, show: lit }) => isDrawn(lit ?? id)),
        readNames(),
      ),
      index: 0,
      wrong: 0,
      over: false,
      missed: [],
      stopped,
    };
    ask();
  }

  function stop(): void {
    if (!round) return;
    const { stopped } = round;
    round = null;
    takeTaps(null);
    endSpotlight();
    store.dispatch({ type: 'select', partId: null });
    card.hidden = true;
    view.removeAttribute('data-find');
    quietPointing(false);
    sheet.setAway('quiz', null);
    if (stopped && store.getState().paused) store.dispatch({ type: 'setPaused', paused: false });
  }

  show.addEventListener('click', () => {
    const now = round?.asks[round.index];
    if (!now) return;
    say(t('find.shown', { short: shortOf(now.id) }), 'wrong');
    light(now);
    settle(now, false);
  });
  next.addEventListener('click', () => {
    if (!round) return;
    if (round.index >= round.asks.length) {
      newRound(round.stopped);
      return;
    }
    round.index += 1;
    round.wrong = 0;
    round.over = false;
    ask();
  });
  close.addEventListener('click', stop);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.defaultPrevented && round) stop();
  });
  // Another page of the app (an exercise, the map, a phone's window) ends it.
  store.subscribe((state) => {
    if (!round) return;
    if (state.exercise !== null || state.camera.preset === 'map') stop();
    // A name in the panel selects its rope, which would light up on the boat and tell.
    else if (!round.over && state.selection !== null) {
      store.dispatch({ type: 'select', partId: null });
    }
  });
  let phone = onPhone();
  layout.onChange(() => {
    // Folded or unfolded: the card and the words are the other screen's.
    if (onPhone() !== phone) stop();
    phone = onPhone();
  });

  return {
    start() {
      if (round) return;
      begin();
      const state = store.getState();
      if (state.exercise !== null) store.dispatch({ type: 'exercise', command: 'stop' });
      if (state.camera.preset === 'map') {
        store.dispatch({ type: 'setCameraPreset', preset: 'side-port' });
      }
      const stopped = !store.getState().paused;
      if (stopped) store.dispatch({ type: 'setPaused', paused: true });
      view.setAttribute('data-find', '');
      quietPointing(true);
      // M171: on a phone the boat has the screen to herself.
      if (onPhone()) sheet.setAway('quiz', 0);
      card.hidden = false;
      takeTaps(answer);
      newRound(stopped);
    },
  };
}
