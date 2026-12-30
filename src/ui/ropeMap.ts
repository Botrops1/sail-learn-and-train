import type { Store } from '../app/store';
import {
  isParked,
  quizDeeds,
  ropeMapRopes,
  type MapRope,
  type QuizDeed,
  type RopeDeed,
} from '../model/ropeMap';
import { el, isTypingTarget } from './dom';
import { t } from './i18n';
import type { LayoutShell } from './layout';
import { createRopeMapBoard, mapRopeName } from './ropeMapBoard';
import { printRopeMap } from './ropeMapSheet';
import { requestSpotlight } from './spotlight';
import { setText } from './stepper';

const LOOK = {
  /** The map covers the controls too where the view over them is lower than this. */
  roomPx: 560,
  questions: 6,
} as const;

interface Quiz {
  asks: QuizDeed[];
  index: number;
  /** Right at the first try. */
  right: number;
  /** The wrong one just chosen, and whether this question had one. */
  wrong: MapRope | null;
  missed: boolean;
  answered: boolean;
}

export interface RopeMapView {
  open(): void;
  close(): void;
  isOpen(): boolean;
  /** The button that opens the map, for a title row or a list. */
  button(testId: string): HTMLButtonElement;
  element: HTMLElement;
}

/**
 * The rope map (PHASE_DESKTOP2_SPEC 7): every rope from the place where it pulls, by the foot of
 * the mast, to its clutch and winch, seen from the wheel. Pointing at a rope lights its whole way
 * and selects it, so the boat and the line blocks show it too; a click keeps it. "Quiz me" takes
 * the names and colours away and asks which rope does a job. Console layout only, and only on a
 * boat with clutches (`hasRopeMap`).
 */
export function createRopeMap(
  view: HTMLElement,
  store: Store,
  layout: LayoutShell,
  onOpen: () => void,
): RopeMapView {
  const ropes = ropeMapRopes();
  let opened = false;
  let pointed: RopeDeed | null = null;
  let kept: RopeDeed | null = null;
  let quiz: Quiz | null = null;
  /** The part this map selected, so that closing it takes only its own selection back. */
  let chose: string | null = null;

  const firstOf = (deed: RopeDeed) => ropes.find((rope) => rope.deed === deed) as MapRope;

  const head = el('h2', { id: 'rope-map-title' }, [t('ropemap.title')]);
  const quizButton = el(
    'button',
    { type: 'button', class: 'rope-map-act', 'data-testid': 'rope-map-quiz' },
    [t('ropemap.quiz')],
  );
  const printButton = el(
    'button',
    { type: 'button', class: 'rope-map-act', 'data-testid': 'rope-map-print' },
    [t('ropemap.print')],
  );
  const closeButton = el(
    'button',
    {
      type: 'button',
      class: 'rope-map-close',
      'data-testid': 'rope-map-close',
      'aria-label': t('ropemap.close'),
    },
    ['×'],
  );
  const strong = el('strong', { 'data-testid': 'rope-map-name' });
  const text = el('span', { 'data-testid': 'rope-map-text' });
  const act = el('button', {
    type: 'button',
    class: 'rope-map-act',
    'data-testid': 'rope-map-act',
  });
  const say = el('div', { class: 'rope-map-say' }, [
    el('p', { 'aria-live': 'polite' }, [strong, ' ', text]),
    act,
  ]);

  const { element: board, places, plates, draw: drawLines } = createRopeMapBoard(ropes, choose);
  const root = el(
    'section',
    {
      class: 'rope-map',
      'data-testid': 'rope-map',
      role: 'dialog',
      'aria-modal': 'false',
      'aria-labelledby': 'rope-map-title',
      tabindex: '-1',
    },
    [
      el('div', { class: 'rope-map-head' }, [head, printButton, quizButton, closeButton]),
      say,
      board,
    ],
  );
  root.hidden = true;
  view.append(root);

  function draw(): void {
    if (!opened) return;
    drawLines(layout.viewport().scale);
    light();
  }

  const lit = (): RopeDeed | null => {
    if (quiz) return quiz.answered ? (quiz.asks[quiz.index] as RopeDeed) : null;
    return pointed ?? kept;
  };

  const parked = (rope: MapRope) => isParked(rope, store.getState().gennaker.stage);

  function light(): void {
    const now = lit();
    for (const line of board.querySelectorAll('.rope-map-lines [data-key]')) {
      const rope = ropes.find(({ key }) => key === line.getAttribute('data-key'));
      line.classList.toggle('parked', rope !== undefined && parked(rope));
    }
    if (now) root.dataset.lit = now;
    else delete root.dataset.lit;
    for (const node of board.querySelectorAll('[data-deed]')) {
      node.toggleAttribute('data-on', node.getAttribute('data-deed') === now);
    }
    for (const [place, card] of places) {
      card.toggleAttribute('data-on', now !== null && firstOf(now).place === place);
    }
    for (const [key, plate] of plates) {
      plate.toggleAttribute('data-wrong', quiz?.wrong?.key === key);
      plate.setAttribute('aria-pressed', String(!quiz && kept === plate.dataset.deed));
    }
    if (!opened) return;
    const partId = now ? firstOf(now).ropeId : null;
    if (partId === chose) return;
    const own = store.getState().selection === chose;
    // Noted before it is sent: the map listens to the selection too.
    chose = partId;
    if (partId !== null || own) store.dispatch({ type: 'select', partId });
  }

  function words(): void {
    root.dataset.mode = !quiz ? 'map' : quiz.index < quiz.asks.length ? 'quiz' : 'done';
    printButton.hidden = quiz !== null;
    setText(quizButton, t(quiz ? 'ropemap.quiz.back' : 'ropemap.quiz'));
    if (quiz) {
      const total = quiz.asks.length;
      const ask = quiz.asks[quiz.index];
      if (!ask) {
        root.removeAttribute('data-ask');
        setText(strong, t('ropemap.quiz.done', { right: quiz.right, total }));
        setText(text, t(quiz.right === total ? 'ropemap.quiz.all' : 'ropemap.quiz.some'));
        setText(act, t('ropemap.quiz.again'));
        act.hidden = false;
        return;
      }
      root.dataset.ask = ask;
      const count = `${quiz.index + 1}/${total}`;
      setText(act, t('ropemap.quiz.next'));
      act.hidden = !quiz.answered;
      if (quiz.answered) {
        setText(strong, t('ropemap.quiz.right', { name: mapRopeName(firstOf(ask)) }));
        setText(text, wayOf(ask));
      } else {
        setText(strong, `${count} ${t(`ropemap.ask.${ask}`)}`);
        const wrong = quiz.wrong;
        setText(
          text,
          wrong
            ? t('ropemap.quiz.wrong', {
                name: mapRopeName(wrong),
                does: t(`ropemap.does.${wrong.deed}`),
              })
            : t('ropemap.quiz.which'),
        );
      }
      return;
    }
    root.removeAttribute('data-ask');
    const now = lit();
    act.hidden = kept === null;
    setText(act, t('learn.whereIsIt'));
    if (!now) {
      setText(strong, '');
      setText(text, t('ropemap.hint'));
      return;
    }
    const rope = firstOf(now);
    setText(strong, `${mapRopeName(rope)}: ${t(`ropemap.does.${now}`)}.`);
    const way = rope.three ? `${wayOf(now)}. ${t('ropemap.three')}` : wayOf(now);
    setText(
      text,
      parked(rope)
        ? t(`ropemap.parked.${now}` as 'ropemap.parked.mainUp')
        : rope.parked
          ? t('ropemap.up.gennakerUp', { way })
          : way,
    );
  }

  /** The stops of a rope, from where it pulls to the winch; both winches for the main sheet. */
  function wayOf(deed: RopeDeed): string {
    const same = ropes.filter((rope) => rope.deed === deed);
    const rope = same[0] as MapRope;
    return [
      t(`ropemap.place.${rope.place}`),
      ...(rope.via && rope.via !== rope.place ? [t(`ropemap.place.${rope.via}`)] : []),
      t(rope.mastFoot ? 'ropemap.foot' : 'ropemap.sideDeck'),
      !rope.mastFoot
        ? t('ropemap.clutchForward')
        : t(same.length > 1 ? 'ropemap.clutches' : 'ropemap.clutch'),
      ...same.map((end) => t(`ropemap.winch.${end.side}`)),
    ].join(' › ');
  }

  function refresh(): void {
    light();
    words();
  }

  function choose(rope: MapRope): void {
    if (quiz) {
      const ask = quiz.asks[quiz.index];
      if (!ask || quiz.answered) return;
      if (rope.deed === ask) {
        quiz.answered = true;
        quiz.wrong = null;
        if (!quiz.missed) quiz.right += 1;
      } else {
        quiz.wrong = rope;
        quiz.missed = true;
      }
    } else {
      kept = kept === rope.deed ? null : rope.deed;
      pointed = null;
    }
    refresh();
    if (quiz?.answered) act.focus({ preventScroll: true });
  }

  function startQuiz(): void {
    const pool = quizDeeds(ropes);
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j] as QuizDeed, pool[i] as QuizDeed];
    }
    quiz = {
      asks: pool.slice(0, LOOK.questions),
      index: 0,
      right: 0,
      wrong: null,
      missed: false,
      answered: false,
    };
    pointed = null;
    kept = null;
    refresh();
  }

  const deedAt = (target: EventTarget | null): RopeDeed | null =>
    ((target as Element | null)?.closest?.('[data-deed]')?.getAttribute('data-deed') as
      RopeDeed | undefined) ?? null;
  const point = (deed: RopeDeed | null) => {
    if (quiz || pointed === deed) return;
    pointed = deed;
    refresh();
  };
  board.addEventListener('pointerover', (event) => {
    if (event.pointerType !== 'touch') point(deedAt(event.target));
  });
  board.addEventListener('pointerleave', () => point(null));
  board.addEventListener('focusin', (event) => {
    if ((event.target as Element).matches(':focus-visible')) point(deedAt(event.target));
  });
  board.addEventListener('focusout', (event) => {
    if (!board.contains(event.relatedTarget as Node | null)) point(null);
  });
  // A click on a line or on what it does counts as one on its clutch.
  board.addEventListener('click', (event) => {
    if ((event.target as Element).closest('.rope-map-plate')) return;
    const deed = deedAt(event.target);
    if (deed) choose(firstOf(deed));
  });
  quizButton.addEventListener('click', () => {
    if (quiz) {
      quiz = null;
      refresh();
    } else startQuiz();
  });
  act.addEventListener('click', () => {
    if (!quiz) {
      if (!kept) return;
      const partId = firstOf(kept).ropeId;
      close();
      store.dispatch({ type: 'select', partId });
      requestSpotlight(partId, 'where');
    } else if (quiz.index >= quiz.asks.length) startQuiz();
    else {
      quiz.index += 1;
      quiz.answered = false;
      quiz.missed = false;
      refresh();
    }
  });
  printButton.addEventListener('click', () => window.print());
  closeButton.addEventListener('click', () => close());
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || isTypingTarget(event.target)) return;
    event.stopPropagation();
    close();
  };

  const allowed = () => layout.viewport().mode === 'console' && store.getState().exercise === null;

  function place(): void {
    root.removeAttribute('data-over');
    root.toggleAttribute('data-over', root.offsetHeight < LOOK.roomPx * layout.viewport().scale);
    draw();
  }

  let openedBy: HTMLElement | null = null;
  function open(): void {
    if (opened || !allowed()) return;
    onOpen();
    opened = true;
    openedBy = document.activeElement as HTMLElement | null;
    root.hidden = false;
    view.toggleAttribute('data-rope-map', true);
    document.addEventListener('keydown', onKey, true);
    place();
    refresh();
    root.focus({ preventScroll: true });
  }

  function close(): void {
    if (!opened) return;
    pointed = null;
    kept = null;
    quiz = null;
    refresh();
    opened = false;
    root.hidden = true;
    view.removeAttribute('data-rope-map');
    document.removeEventListener('keydown', onKey, true);
    if (openedBy?.isConnected) openedBy.focus({ preventScroll: true });
  }

  const buttons: HTMLButtonElement[] = [];
  const syncButtons = () => {
    for (const button of buttons) button.hidden = !allowed();
    if (!allowed()) close();
  };
  function button(testId: string): HTMLButtonElement {
    const node = el('button', { type: 'button', class: 'rope-map-open', 'data-testid': testId }, [
      t('ropemap.title'),
    ]);
    node.hidden = !allowed();
    node.addEventListener('click', () => (opened ? close() : open()));
    buttons.push(node);
    return node;
  }
  layout.onChange(() => {
    syncButtons();
    if (opened) place();
  });
  store.subscribe((state, previous) => {
    // A rope tapped on the boat while the map is open is kept on the map, as if clicked here.
    if (opened && !quiz && state.selection !== previous.selection && state.selection !== chose) {
      const rope = ropes.find((candidate) => candidate.ropeId === state.selection);
      chose = state.selection;
      pointed = null;
      kept = rope?.deed ?? null;
      refresh();
    }
    if (opened && state.gennaker.stage !== previous.gennaker.stage) refresh();
    if ((state.exercise === null) !== (previous.exercise === null)) syncButtons();
  });
  new ResizeObserver(() => draw()).observe(board);

  // The browser's own print command makes the sheet too, while the map is open and no quiz runs.
  printRopeMap(ropes, () => opened && !quiz);

  return { open, close, isOpen: () => opened, button, element: root };
}
