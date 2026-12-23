import type { Advice } from '../app/captainAdvice';
import type { GoalState } from '../app/goal';
import type { AppState, Store } from '../app/store';
import type { ScreenBox } from '../model/labels3d';
import type { SceneView } from '../render3d/scene';
import { placeBubble, type BubbleKind, type BubblePlace } from './bubblePlace';
import type { ConsoleView } from './console';
import { el } from './dom';
import { goalDistance, goalName } from './goalPanel';
import { t, type StringKey } from './i18n';
import { BLOCKING, measureBoxes } from './labels3d';
import { setText } from './stepper';

/**
 * The captain's speech bubble (PHASE_GOAL_SPEC 7.5): the advice of `goal.advice` in words, beside
 * the captain with its tail to him, or docked at the top of the view when he is out of sight or
 * there is no room. A tap folds it to the instruction alone. Where it would lie under a button it
 * gets narrower, then shows the instruction alone.
 */
export interface CaptainBubble {
  /** One frame; `scene` undefined: there is no 3D view (or the map shows), so it is docked. */
  update(now: number, scene: SceneView | undefined): void;
}

/** A text stays this long before the next one takes its place, ms. */
const TEXT_MS = 2500;
/** How often the rest of the view is measured, ms. */
const MEASURE_MS = 300;
/** The head moves this far before the bubble is placed anew, CSS px. */
const HEAD_MOVED_PX = 6;
/** Time constant of its move to a new place, seconds. */
const MOVE_TAU_S = 0.12;

/** The bubble's sizes, tried in this order until one finds a free place (`data-size` in the CSS). */
const SIZES = ['wide', 'narrow', 'short'] as const;

/** What else the bubble must not cover, besides what the labels keep clear of. */
const BUBBLE_BLOCKING = `${BLOCKING}, .step-card:not([hidden]), .console-drawer:not([hidden]), .console-menu, .map-wind-box, .map-orient-group, .map-pick, .map-zoom, .map-hint, .map-recentre, .helm-views, .instrument-strip, .conditions-widget, .top-right`;

const SAIL_OUT: ReadonlySet<string> = new Set(['reefMain', 'reefJib', 'mainOut', 'jibOut']);
const SHEET_SET: ReadonlySet<string> = new Set([
  'gybePrepare',
  'easeMain',
  'trimMain',
  'easeJib',
  'trimJib',
]);
const BY_AUTOPILOT: ReadonlySet<string> = new Set(['steer', 'steerLand', 'gainSpeed']);

/** The instruction and its reason in the language in use (PHASE_GOAL_SPEC 7.6). */
export function adviceText(
  advice: Advice,
  state: Pick<AppState, 'settings' | 'autopilot'>,
): { text: string; why: string } {
  const { id, params } = advice;
  const words =
    params.side === undefined
      ? params
      : { ...params, side: t(`captain.side.${params.side}` as StringKey) };
  let text = t(`captain.${id}`, words);
  if (state.settings.ropesMode === 'easy') {
    if (SAIL_OUT.has(id)) text += t('captain.setOut', words);
    if (SHEET_SET.has(id)) text += t('captain.setSheet', words);
  }
  if (BY_AUTOPILOT.has(id) && state.autopilot.mode !== 'off') text += t('captain.byAutopilot');
  const why =
    id !== 'good'
      ? t(`captain.${id}.why` as StringKey, words)
      : t(`captain.good.${params.min === 0 ? 'soon.' : ''}${params.turn}` as StringKey, words);
  return { text, why };
}

/** Whether the captain speaks in this state. */
export function captainSpeaks(s: AppState): boolean {
  return s.goal !== null && s.settings.captain && s.exercise === null && s.boat.mode === 'sailing';
}

export function createCaptainBubble(
  view: HTMLElement,
  store: Store,
  console: Pick<ConsoleView, 'root' | 'shown'>,
): CaptainBubble {
  const text = el('span', { class: 'captain-text', 'data-testid': 'captain-text' });
  const why = el('span', { class: 'captain-why', 'data-testid': 'captain-why' });
  const goalLine = el('span', { class: 'captain-goal', 'data-testid': 'captain-goal' });
  const tail = el('span', { class: 'captain-tail', 'aria-hidden': 'true' });
  const bubble = el(
    'button',
    {
      type: 'button',
      class: 'captain-bubble',
      'data-testid': 'captain-bubble',
      'aria-expanded': 'true',
      hidden: '',
    },
    [text, why, goalLine, tail],
  );
  // A copy of the instruction for screen readers, who hear each new one once.
  const live = el('span', { class: 'visually-hidden', 'aria-live': 'polite' });
  view.append(bubble, live);

  let folded = false;
  let shownAt = -Infinity;
  let shown: { id: string; text: string; why: string } | null = null;
  let last: BubbleKind | null = null;
  let place: BubblePlace | null = null;
  let headAt: { x: number; y: number } | null = null;
  let at: { x: number; y: number } | null = null;
  let lastNow = 0;
  let measuredAt = -Infinity;
  let room = { key: '', top: 0, bottom: 0, blocked: [] as ScreenBox[] };
  let placedKey = '';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  const setFolded = (on: boolean) => {
    folded = on;
    why.hidden = on;
    goalLine.hidden = on;
    bubble.setAttribute('aria-expanded', String(!on));
    measuredAt = -Infinity;
  };
  bubble.addEventListener('click', () => setFolded(!folded));

  /** The free height and the blocked rectangles; `key` also changes with the bubble's own text. */
  const measure = () => {
    const origin = view.getBoundingClientRect();
    const edge = (selector: string, side: 'top' | 'bottom') => {
      const box = view.querySelector(selector)?.getBoundingClientRect();
      return box && box.height > 0 ? box[side] - origin.top : null;
    };
    const onConsole = !console.root.hidden;
    const chips = parseFloat(view.style.getPropertyValue('--top-chips-bottom'));
    const top = 8 + ((onConsole ? chips || null : edge('.view-top', 'bottom')) ?? 0);
    const floor =
      (onConsole && console.shown()
        ? console.root.getBoundingClientRect().top - origin.top
        : edge('.view-bottom', 'top')) ?? origin.height;
    const bottom = floor - 8;
    const blocked = measureBoxes(view, BUBBLE_BLOCKING);
    const own = [text.textContent, why.textContent, folded, goalLine.offsetHeight];
    const key = JSON.stringify([top, bottom, blocked, own, origin.width]);
    room = { key, top, bottom, blocked };
  };

  /** The first size that finds a free place, there; the smallest at the top when none does. */
  const choosePlace = (head: ReturnType<SceneView['captainPoint']>): BubblePlace => {
    const at = (size: (typeof SIZES)[number]) => {
      bubble.dataset.size = size;
      return placeBubble({
        last,
        size: { width: bubble.offsetWidth, height: bubble.offsetHeight },
        view: { width: view.clientWidth, height: view.clientHeight },
        blocked: room.blocked,
        top: room.top,
        bottom: room.bottom,
        head,
      });
    };
    let found = at(SIZES[0]);
    for (const size of SIZES.slice(1)) {
      if (found.fits) break;
      found = at(size);
    }
    return found;
  };

  const hide = () => {
    bubble.hidden = true;
    live.textContent = '';
    shown = null;
    at = null;
    last = null;
    headAt = null;
    placedKey = '';
  };

  const say = (state: AppState, goal: GoalState, advice: Advice, now: number) => {
    const next = { id: advice.id, ...adviceText(advice, state) };
    const changed = shown === null || shown.text !== next.text || shown.why !== next.why;
    if (
      changed &&
      (shown === null || advice.urgent || shown.id === 'good' || now - shownAt >= TEXT_MS)
    ) {
      if (shown?.text !== next.text) {
        live.textContent = next.text;
        bubble.setAttribute('aria-label', `${t('captain.label')}: ${next.text}`);
      }
      setText(text, next.text);
      setText(why, next.why);
      shown = next;
      shownAt = now;
      measuredAt = -Infinity;
    }
    const metres = Math.hypot(
      goal.target.eastM - state.boat.eastM,
      goal.target.northM - state.boat.northM,
    );
    setText(goalLine, `${goalName(goal.target)} · ${goalDistance(metres)}`);
  };

  return {
    update(now, scene) {
      const state = store.getState();
      const dt = Math.max(0, now - lastNow) / 1000;
      lastNow = now;
      const { goal } = state;
      if (!goal?.advice || !captainSpeaks(state)) {
        if (!bubble.hidden) hide();
        return;
      }
      bubble.hidden = false;
      say(state, goal, goal.advice, now);
      if (now - measuredAt >= MEASURE_MS) {
        measuredAt = now;
        measure();
      }
      const head = scene?.captainPoint() ?? null;
      const moved =
        (head === null) !== (headAt === null) ||
        (head !== null &&
          headAt !== null &&
          Math.hypot(head.x - headAt.x, head.y - headAt.y) >= HEAD_MOVED_PX);
      if (place === null || moved || room.key !== placedKey) {
        place = choosePlace(head);
        last = place.kind;
        headAt = head;
        placedKey = room.key;
        if (place.tail === null) delete bubble.dataset.tail;
        else bubble.dataset.tail = place.tail;
        bubble.style.setProperty('--tail-at', `${Math.round(place.tailAt)}px`);
      }
      const k = at === null || reduced.matches ? 1 : 1 - Math.exp(-dt / MOVE_TAU_S);
      const from = at ?? place;
      at = { x: from.x + (place.x - from.x) * k, y: from.y + (place.y - from.y) * k };
      const transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)`;
      if (bubble.style.transform !== transform) bubble.style.transform = transform;
    },
  };
}
