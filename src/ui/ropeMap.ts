import type { Store } from '../app/store';
import {
  quizDeeds,
  ROPE_PLACES,
  ropeMapRopes,
  type MapRope,
  type QuizDeed,
  type RopeDeed,
  type RopePlace,
} from '../model/ropeMap';
import { el, isTypingTarget } from './dom';
import { part, t } from './i18n';
import type { LayoutShell } from './layout';
import { ropeCss } from './ropeColours';
import { crossings, linePath, type Ends } from './ropeMapLines';
import { requestSpotlight } from './spotlight';
import { setText } from './stepper';

/** Sizes of the drawing in px of the style sheet; those of the text are in style.css. */
const LOOK = {
  /** Between the ropes of one place, and between the dots at the foot of the mast. */
  endGapPx: 20,
  footGapPx: 24,
  dotPx: 5.5,
  /** The map covers the controls too where the view over them is lower than this. */
  roomPx: 560,
  questions: 6,
} as const;

/** The little yacht of each place (a view of 124 × 112): where the ring stands and what is tinted. */
const PLACE_LOOK: Readonly<
  Record<RopePlace, { ring: readonly [number, number]; sail?: 'main' | 'jib'; boom?: true }>
> = {
  bow: { ring: [114, 90], sail: 'jib' },
  masthead: { ring: [70, 11] },
  boomEnd: { ring: [20, 82], boom: true },
  boom: { ring: [43, 82], sail: 'main', boom: true },
  mast: { ring: [70, 56], sail: 'main' },
  mainHead: { ring: [66, 16], sail: 'main' },
  jibClew: { ring: [80, 82], sail: 'jib' },
};

/** A size as the build writes those of the style sheet: it follows the monitor (M137). */
const css = (px: number) => `calc(${px} * var(--px))`;

const SVG = 'http://www.w3.org/2000/svg';
function svg(tag: string, attributes: Record<string, string | number>): SVGElement {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

function yacht(place: RopePlace): SVGElement {
  const { ring, sail, boom } = PLACE_LOOK[place];
  const root = svg('svg', {
    viewBox: '0 0 124 112',
    class: 'rope-map-yacht',
    'aria-hidden': 'true',
  });
  const path = (d: string, name: string) => root.append(svg('path', { d, class: name }));
  path('M6 92H118Q112 106 98 108H20Q10 106 6 92Z', 'hull');
  path('M68 8V78L22 80Q50 44 66 10Z', sail === 'main' ? 'sail main' : 'sail');
  path('M73 14L114 88L80 82Z', sail === 'jib' ? 'sail jib' : 'sail');
  path('M70 4V92', 'spar');
  path('M70 82H20', boom ? 'spar boom' : 'spar');
  root.append(svg('circle', { cx: ring[0], cy: ring[1], r: 9, class: 'ring' }));
  return root;
}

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

  const colour = (rope: MapRope) => ropeCss(rope.ropeId) ?? 'currentColor';
  /** The app's name, with a capital: some languages write rope names small. */
  const nameOf = (rope: MapRope) => {
    const name = part(rope.ropeId)?.name ?? rope.label;
    return name.charAt(0).toLocaleUpperCase() + name.slice(1);
  };
  /** Under the boat's own words: the app's name; the two ends of the furling line say which. */
  const appName = (rope: MapRope) => {
    if (rope.deed === 'mainRollIn') return t('ropemap.end.in', { name: nameOf(rope) });
    if (rope.deed === 'mainRollOut') return t('ropemap.end.out', { name: nameOf(rope) });
    return nameOf(rope).toLowerCase() === rope.label.toLowerCase() ? '' : nameOf(rope);
  };
  const firstOf = (deed: RopeDeed) => ropes.find((rope) => rope.deed === deed) as MapRope;

  const head = el('h2', { id: 'rope-map-title' }, [t('ropemap.title')]);
  const quizButton = el(
    'button',
    { type: 'button', class: 'rope-map-act', 'data-testid': 'rope-map-quiz' },
    [t('ropemap.quiz')],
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

  // The rows of the board; the lines are drawn between them once they have their places.
  const lines = svg('svg', { class: 'rope-map-lines', 'aria-hidden': 'true' });
  const places = new Map<RopePlace, HTMLElement>();
  const placeRow = el(
    'div',
    { class: 'rope-map-places' },
    ROPE_PLACES.map((place) => {
      const here = ropes.filter((rope) => rope.place === place);
      const deeds = [...new Set(here.map((rope) => rope.deed))];
      const card = el('div', { class: 'rope-map-place', 'data-place': place }, [
        el('h3', {}, [t(`ropemap.place.${place}`)]),
        yacht(place) as unknown as HTMLElement,
        el(
          'ul',
          {},
          deeds.map((deed) => {
            const row = el('li', { 'data-deed': deed }, [t(`ropemap.does.${deed}`)]);
            row.style.setProperty('--rope', colour(firstOf(deed)));
            return row;
          }),
        ),
      ]);
      card.style.setProperty('--rope', colour(here[0] as MapRope));
      places.set(place, card);
      return card;
    }),
  );
  const foot = el('div', { class: 'rope-map-foot' }, [
    el('span', { class: 'rope-map-pill' }),
    el('p', {}, [el('strong', {}, [t('ropemap.foot')]), ' ', t('ropemap.footNote')]),
  ]);
  const deckNote = el('p', { class: 'rope-map-deck' }, [t('ropemap.sideDeck')]);
  const plates = new Map<string, HTMLButtonElement>();
  const plateOf = (rope: MapRope) => {
    const plate = el(
      'button',
      {
        type: 'button',
        class: 'rope-map-plate',
        'data-testid': `rope-map-${rope.key}`,
        'data-deed': rope.deed,
      },
      [
        el('span', { class: 'rope-map-label' }, [rope.label]),
        el('span', { class: 'rope-map-app' }, [appName(rope)]),
        // The one clutch that is not beside the others.
        ...(rope.mastFoot
          ? []
          : [el('span', { class: 'rope-map-forward' }, [t('ropemap.forward')])]),
      ],
    );
    plate.style.setProperty('--rope', colour(rope));
    plate.addEventListener('click', () => choose(rope));
    plates.set(rope.key, plate);
    return plate;
  };
  const side = (id: 'port' | 'starboard') =>
    el('div', { class: 'rope-map-side', 'data-side': id }, [
      el(
        'div',
        { class: 'rope-map-plates' },
        ropes.filter((rope) => rope.side === id).map(plateOf),
      ),
      el('p', { class: 'rope-map-winch' }, [
        el('strong', {}, [t(`ropemap.winch.${id}`)]),
        ' ',
        t('ropemap.winchNote'),
      ]),
    ]);
  const board = el('div', { class: 'rope-map-board' }, [
    lines as unknown as HTMLElement,
    placeRow,
    foot,
    deckNote,
    el('div', { class: 'rope-map-sides' }, [
      side('port'),
      side('starboard'),
      el('p', { class: 'rope-map-here' }, [t('ropemap.here')]),
    ]),
  ]);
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
    [el('div', { class: 'rope-map-head' }, [head, quizButton, closeButton]), say, board],
  );
  root.hidden = true;
  view.append(root);

  /** The lines, from where the rows stand now, in the units of the style sheet (`--px`). */
  function draw(): void {
    if (!opened) return;
    const box = board.getBoundingClientRect();
    const px = layout.viewport().scale;
    const scale = board.offsetWidth / Math.max(1, box.width) / px;
    const rel = (node: Element) => {
      const r = node.getBoundingClientRect();
      return {
        x: ((r.left + r.right) / 2 - box.left) * scale,
        top: (r.top - box.top) * scale,
        bottom: (r.bottom - box.top) * scale,
      };
    };
    lines.setAttribute('viewBox', `0 0 ${board.offsetWidth / px} ${board.offsetHeight / px}`);
    const pill = foot.firstElementChild as HTMLElement;
    const byFoot = ropes.filter((rope) => rope.mastFoot);
    pill.style.width = css(byFoot.length * LOOK.footGapPx);
    const mast = rel(pill);
    const upper = (rope: MapRope) => {
      const same = ropes.filter((other) => other.place === rope.place);
      const k = same.indexOf(rope) - (same.length - 1) / 2;
      return rel(places.get(rope.place) as HTMLElement).x + k * LOOK.endGapPx;
    };
    const plate = (rope: MapRope) => rel(plates.get(rope.key) as HTMLElement);
    const footX = (rope: MapRope) =>
      mast.x + (byFoot.indexOf(rope) - (byFoot.length - 1) / 2) * LOOK.footGapPx;
    const yPlaces = rel(placeRow).bottom;
    const yPlates = plate(ropes[0] as MapRope).top;

    // The note stands beside the one rope that does not turn at the mast.
    const deck = ropes.find((rope) => !rope.mastFoot);
    deckNote.hidden = !deck;
    if (deck) {
      deckNote.style.left = css(upper(deck) + 12);
      deckNote.style.top = css(yPlaces + 8);
    }

    const below = byFoot.map((rope): Ends => ({ lower: plate(rope).x, upper: footX(rope) }));
    const above = byFoot.map((rope): Ends => ({ lower: footX(rope), upper: upper(rope) }));
    const [low, high] = [crossings(below), crossings(above)];
    const nodes = ropes.map((rope) => {
      const k = byFoot.indexOf(rope);
      const d =
        k < 0
          ? linePath({ lower: plate(rope).x, upper: upper(rope) }, 0.5, yPlates, yPlaces)
          : linePath(below[k] as Ends, low[k] as number, yPlates, mast.bottom) +
            linePath(above[k] as Ends, high[k] as number, mast.top, yPlaces);
      const group = svg('g', {
        'data-deed': rope.deed,
        'data-key': rope.key,
        class: rope.parked ? 'parked' : '',
      });
      group.style.setProperty('--rope', colour(rope));
      group.append(
        svg('path', { d, class: 'halo' }),
        svg('path', { d, class: 'line' }),
        svg('path', { d, class: 'hit' }),
        svg('circle', { cx: upper(rope), cy: yPlaces, r: LOOK.dotPx, class: 'end' }),
      );
      if (k >= 0) {
        const cy = (mast.top + mast.bottom) / 2;
        group.append(svg('circle', { cx: footX(rope), cy, r: LOOK.dotPx, class: 'dot' }));
      }
      return group;
    });
    lines.replaceChildren(...nodes);
    light();
  }

  const lit = (): RopeDeed | null => {
    if (quiz) return quiz.answered ? (quiz.asks[quiz.index] as RopeDeed) : null;
    return pointed ?? kept;
  };

  function light(): void {
    const now = lit();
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
        setText(strong, t('ropemap.quiz.right', { name: nameOf(firstOf(ask)) }));
        setText(text, wayOf(ask));
      } else {
        setText(strong, `${count} ${t(`ropemap.ask.${ask}`)}`);
        const wrong = quiz.wrong;
        setText(
          text,
          wrong
            ? t('ropemap.quiz.wrong', {
                name: nameOf(wrong),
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
    setText(strong, `${nameOf(rope)}: ${t(`ropemap.does.${now}`)}.`);
    const way = rope.three ? `${wayOf(now)}. ${t('ropemap.three')}` : wayOf(now);
    setText(text, rope.parked ? t(`ropemap.parked.${now}` as 'ropemap.parked.mainUp') : way);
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
    if ((state.exercise === null) !== (previous.exercise === null)) syncButtons();
  });
  new ResizeObserver(() => draw()).observe(board);

  return { open, close, isOpen: () => opened, button, element: root };
}
