import {
  chainOutNext,
  linesHere,
  linesInputs,
  nextGear,
  NO_MEMO,
  type GearPart,
  type GuideMemo,
} from '../app/harbourGuide';
import type { AppState, Store } from '../app/store';
import { canTake, type LineCode } from '../model/mooringLines';
import { placeKind } from '../model/places';
import type { ConsoleView } from './console';
import { el } from './dom';
import { createHarbourDrawing } from './harbourDrawing';
import { createHelpPopup } from './helpPopup';
import { t } from './i18n';

export const HARBOUR_CONTENT_ID = 'console-harbour-content';

/**
 * The harbour block (PHASE_CONSOLE_SPEC 10.2 and 15). Folded at every page load: a column with
 * vertical words. Unfolded: the boat from above, and beside it the controls of the one part that is
 * chosen, which are the harbour and anchor sections `panel.ts` puts into the content (the CSS shows
 * the row that `data-chosen` names). The parts the guide suggests glow; until the learner chooses
 * one, the first glowing part is chosen.
 */
export function createConsoleHarbour(store: Store, consoleView: ConsoleView): HTMLElement {
  const slot = consoleView.slot('harbour');
  slot.querySelector('.console-title')?.remove();
  const word = el('span', { class: 'harbour-toggle-text' }, [t('harbour.fold')]);
  const arrow = el('span', { class: 'harbour-toggle-arrow', 'aria-hidden': 'true' }, ['▸']);
  const button = el(
    'button',
    {
      type: 'button',
      class: 'harbour-toggle',
      'data-testid': 'harbour-toggle',
      'aria-expanded': 'false',
      'aria-controls': HARBOUR_CONTENT_ID,
    },
    [word, arrow],
  );
  const content = el('div', { id: HARBOUR_CONTENT_ID, class: 'harbour-content' });
  content.hidden = true;
  button.addEventListener('click', () => consoleView.setHarbourOpen(!consoleView.harbourOpen()));

  let chosen: GearPart = 'anchor';
  /** The learner chose this part: it stays until its line is taken or let go, or the card folds. */
  let picked = false;
  let memo: GuideMemo = NO_MEMO;
  /** A finger is on the card: nothing moves under it. */
  let pressed = false;
  let last: AppState | undefined;

  const drawing = createHarbourDrawing(
    (part) => {
      picked = true;
      chosen = part;
      refresh(store.getState());
    },
    () => {
      store.dispatch({ type: 'setFenders', out: !store.getState().harbour.fendersOut });
    },
  );
  const help = createHelpPopup(t('harbour.help'), () => helpText(store.getState()), 'harbour-help');
  content.append(drawing.element, help.button);

  content.addEventListener('pointerdown', () => {
    pressed = true;
  });
  for (const type of ['pointerup', 'pointercancel', 'blur'] as const) {
    window.addEventListener(type, () => {
      if (!pressed) return;
      pressed = false;
      refresh(store.getState());
    });
  }

  /** What she did by hand since the last state: lines let go, the chain pulled in. */
  const remember = (state: AppState) => {
    const before = last;
    last = state;
    if (!before || before.harbour.place !== state.harbour.place) {
      memo = NO_MEMO;
      picked = false;
      return;
    }
    if (before.lines.lines !== state.lines.lines || memo.letGo.size > 0) {
      const tied = (s: AppState, code: LineCode) => s.lines.lines.some((l) => l.code === code);
      const inputs = linesInputs(state);
      const letGo = new Set<LineCode>();
      for (const code of linesHere(state)) {
        const off = tied(before, code) && !tied(state, code);
        const still = memo.letGo.has(code) && !tied(state, code) && inReach(code, inputs);
        if (off || still) letGo.add(code);
        // The chosen line was taken or let go: the card moves on to the next step.
        if (code === chosen && tied(before, code) !== tied(state, code)) picked = false;
      }
      memo = { ...memo, letGo };
    }
    if (state.lines.crew !== before.lines.crew && state.lines.crew?.code === chosen) picked = false;
    const { windlass } = state.anchor;
    if (windlass !== 'off' && memo.heaving !== (windlass === 'up')) {
      memo = { ...memo, heaving: windlass === 'up' };
    }
  };

  const refresh = (state: AppState) => {
    if (!consoleView.harbourOpen()) return;
    const glow = nextGear(state, memo);
    const here: GearPart[] = [...linesHere(state), 'anchor'];
    const next = glow.find((part) => part !== 'fenders');
    if (!here.includes(chosen)) {
      chosen = next ?? (here[0] as GearPart);
      picked = false;
    } else if (!picked && !pressed && next && !glow.includes(chosen)) chosen = next;
    if (content.dataset.chosen !== chosen) content.dataset.chosen = chosen;
    const words = glow.join(' ');
    if (content.dataset.glow !== words) content.dataset.glow = words;
    const suggested = String(glow.includes(chosen));
    if (content.dataset.next !== suggested) content.dataset.next = suggested;
    const lower = String(chainOutNext(state, glow));
    if (content.dataset.lower !== lower) content.dataset.lower = lower;
    const fouled = String(state.lines.fouled);
    if (content.dataset.fouled !== fouled) content.dataset.fouled = fouled;
    drawing.refresh(state, chosen, glow);
  };

  /** Folded in, the button itself glows while the captain asks for something inside. */
  const glowButton = (state: AppState) =>
    button.toggleAttribute(
      'data-next',
      !consoleView.harbourOpen() && state.goal?.done === false && nextGear(state, memo).length > 0,
    );

  store.subscribe((state) => {
    remember(state);
    refresh(state);
    glowButton(state);
  });

  const sync = (part?: 'anchor') => {
    const open = consoleView.harbourOpen();
    button.setAttribute('aria-expanded', String(open));
    arrow.textContent = open ? '×' : '▸';
    content.hidden = !open;
    glowButton(store.getState());
    if (!open) {
      help.close();
      picked = false;
      return;
    }
    const state = store.getState();
    // It opens on the next step, else on a line that is tied, else on the place's first part.
    const tied = linesHere(state).find((code) => state.lines.lines.some((l) => l.code === code));
    chosen = part ?? tied ?? linesHere(state)[0] ?? 'anchor';
    picked = part !== undefined;
    refresh(state);
  };
  consoleView.onHarbourChange(sync);
  sync();
  slot.append(button, content);
  return slot;
}

/** Whether the boat still lies where the line could be taken (its speed aside). */
function inReach(code: LineCode, inputs: ReturnType<typeof linesInputs>): boolean {
  const can = canTake(code, inputs);
  return can.ok || can.reason === 'lines.reason.fast' || can.reason === 'lines.reason.sternFirst';
}

/** The explaining texts of the place, for the "?" button. */
function helpText(state: AppState): HTMLElement[] {
  const part = (title: string, ...texts: string[]) => [
    el('h3', {}, [title]),
    ...texts.map((text) => el('p', {}, [text])),
  ];
  const { place } = state.harbour;
  const bay = place === 'bay';
  const lines =
    bay || placeKind(place) === 'marina'
      ? part(t('lines.title'), t(bay ? 'lines.hint.bay' : 'lines.hint'))
      : part(t('lines.title'), t('lines.reason.place'));
  const onBottom = state.anchor.phase === 'bottom' || state.anchor.phase === 'set';
  const has = (...codes: string[]) => state.lines.lines.some((line) => codes.includes(line.code));
  const both =
    onBottom && !bay && has('sp', 'ss')
      ? [t('mooring.sternToAnchor')]
      : onBottom && bay && has('sl')
        ? [t('mooring.anchorShore')]
        : [];
  return [
    ...lines,
    ...part(t('anchor.label'), ...both, t('anchor.hint')),
    ...part(t('harbour.fenders'), t('harbour.fenders.explain')),
  ];
}
