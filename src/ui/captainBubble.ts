import type { Advice } from '../app/captainAdvice';
import type { GoalState } from '../app/goal';
import type { AppState, Store } from '../app/store';
import type { ScreenBox } from '../model/labels3d';
import type { SceneView } from '../render3d/scene';
import { createBubblePlacer, type BubblePlace, type BubbleSize } from './bubblePlace';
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
 * gets narrower, then shows the instruction alone; a tap then shows the reason in its place.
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
/** The other goal's button stands this far inside the bubble, CSS px. */
const OFFER_IN_PX = 12;
/** Time constant of its move to a new place, seconds. */
const MOVE_TAU_S = 0.12;

/** What else the bubble must not cover, besides what the labels keep clear of. */
const BUBBLE_BLOCKING = `${BLOCKING}, .close-up:not([hidden]), .harbour-content:not([hidden]), .calm-card:not([hidden]), .rope-map:not([hidden]), .step-card:not([hidden]), .trip-card:not([hidden]), .console-drawer:not([hidden]), .console-menu, .map-wind-box, .map-orient-group, .map-pick, .map-zoom, .map-hint, .map-recentre, .helm-views, .instrument-strip, .conditions-widget, .top-right`;

const SAIL_OUT: ReadonlySet<string> = new Set(['reefMain', 'reefJib', 'mainOut', 'jibOut']);
const SHEET_SET: ReadonlySet<string> = new Set([
  'gybePrepare',
  'easeMain',
  'trimMain',
  'easeJib',
  'trimJib',
]);
/** Done at the windlass buttons, which stand elsewhere in Realistic ropes. */
const AT_WINDLASS: ReadonlySet<string> = new Set(['anchorDown', 'payOut', 'weigh']);
/** They name a course, which the autopilot's buttons set while it steers. */
const BY_AUTOPILOT: ReadonlySet<string> = new Set([
  'steer',
  'steerLand',
  'gainSpeed',
  'motorOut',
  'motorOn',
  'motorIn',
  'headUp',
  'toGate',
  'approach',
  'wayOn',
]);

/** Beside the lever or the wait they may ask for a short push on one thruster. */
const WITH_PUSH: ReadonlySet<string> = new Set(['backIn', 'lazyWalk']);
/** Their reason depends on the variant too. */
const WHY_BY_HOW: ReadonlySet<string> = new Set(['sternToBerth', 'outAgain']);

/** The instruction and its reason in the language in use (PHASE_GOAL_SPEC 7.6). */
export function adviceText(
  advice: Advice,
  state: Pick<AppState, 'settings' | 'autopilot'>,
): { text: string; why: string } {
  const { id, params } = advice;
  // The sides in words: where she turns, and where each end goes.
  const words = { ...params };
  for (const key of ['side', 'other', 'bow', 'stern'] as const) {
    const side = params[key];
    if (side === 'port' || side === 'starboard')
      words[key] = t(`captain.side.${side}` as StringKey);
  }
  // Some instructions have variants (`how`): with the lever ahead or astern, at anchor or on a buoy.
  const how = params.how === undefined ? '' : `.${params.how}`;
  let text = t(`captain.${id}${how}` as StringKey, words);
  if (id === 'stop' && params.bow !== 0) text += t('captain.stop.bow');
  if (id === 'berthWind' && params.hold !== undefined) {
    text += t(`captain.berthWind.${params.hold}` as StringKey, words);
    if (params.also) text += t(`captain.berthWind.also.${params.also}` as StringKey, words);
  }
  if (id === 'motorOut' && params.help) text += t('captain.motorOut.help');
  if (id === 'turnRound' && params.lever) {
    text += t(`captain.turnRound.lever.${params.lever}` as StringKey);
  }
  if (WITH_PUSH.has(id) && Number(params.push) > 0) {
    text += t(`captain.push.${params.kind}` as StringKey, words);
  }
  if (state.settings.ropesMode === 'realistic' && AT_WINDLASS.has(id) && params.how !== 'tight') {
    text = t('captain.atWindlass') + text;
  }
  if (state.settings.ropesMode === 'easy') {
    if (SAIL_OUT.has(id)) text += t('captain.setOut', words);
    if (SHEET_SET.has(id)) text += t('captain.setSheet', words);
  }
  // "A little astern: she is too fast" names no course.
  if (BY_AUTOPILOT.has(id) && params.how !== 'astern' && state.autopilot.mode !== 'off') {
    text += t('captain.byAutopilot');
  }
  const why =
    id !== 'good'
      ? t(
          `captain.${id}${WHY_BY_HOW.has(id) ? how : ''}.why${params.why === undefined ? '' : `.${params.why}`}` as StringKey,
          words,
        )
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
  // Where he will not help on, another goal with one tap: it stands on the bubble's lower edge.
  const offer = el('button', {
    type: 'button',
    class: 'captain-offer',
    'data-testid': 'captain-offer',
    hidden: '',
  });
  offer.addEventListener('click', () => {
    const id = store.getState().goal?.advice?.params.goal;
    if (typeof id !== 'string') return;
    // The button goes away with the click: the keyboard stays with the captain.
    bubble.focus();
    store.dispatch({ type: 'setGoal', target: { id } });
  });
  view.append(bubble, offer, live);

  let folded = false;
  /** In the smallest size: the reason stands in the instruction's place. */
  let whyInstead = false;
  let shownAt = -Infinity;
  let shown: { id: string; text: string; why: string } | null = null;
  const placer = createBubblePlacer();
  let preset = '';
  let place: BubblePlace | null = null;
  let headAt: { x: number; y: number } | null = null;
  let at: { x: number; y: number } | null = null;
  let lastNow = 0;
  let measuredAt = -Infinity;
  let room = { key: '', top: 0, bottom: 0, blocked: [] as ScreenBox[] };
  let placedKey = '';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  const isShort = () => bubble.dataset.size === 'short';
  /** `aria-expanded` tells whether the reason can be read. */
  const syncExpanded = () => {
    const open = String(isShort() ? whyInstead : !folded);
    if (bubble.getAttribute('aria-expanded') !== open) bubble.setAttribute('aria-expanded', open);
  };
  const setWhyInstead = (on: boolean) => {
    whyInstead = on;
    bubble.toggleAttribute('data-why', on);
  };
  const setFolded = (on: boolean) => {
    folded = on;
    why.hidden = on;
    goalLine.hidden = on;
  };
  bubble.addEventListener('click', () => {
    if (isShort()) {
      setFolded(false);
      setWhyInstead(!whyInstead);
    } else {
      setFolded(!folded);
      setWhyInstead(false);
    }
    syncExpanded();
    placer.reset();
    measuredAt = -Infinity;
  });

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
    const own = [
      text.textContent,
      why.textContent,
      folded,
      whyInstead,
      goalLine.offsetHeight,
      offer.hidden,
    ];
    const key = JSON.stringify([top, bottom, blocked, own, origin.width]);
    room = { key, top, bottom, blocked };
  };

  /** The other goal's button as wide as the bubble, which leaves room for its one or two lines. */
  const fitOffer = () => {
    if (offer.hidden) return;
    offer.style.width = `${bubble.offsetWidth - 2 * OFFER_IN_PX}px`;
    bubble.style.setProperty('--offer-height', `${offer.offsetHeight}px`);
  };

  const measureSize = (size: BubbleSize) => {
    bubble.dataset.size = size;
    fitOffer();
    return { width: bubble.offsetWidth, height: bubble.offsetHeight };
  };

  const hide = () => {
    bubble.hidden = true;
    offer.hidden = true;
    live.textContent = '';
    shown = null;
    at = null;
    placer.reset();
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
        setWhyInstead(false);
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
    // With the words it belongs to, which stay a moment longer than the advice.
    const other = shown?.id === advice.id ? advice.params.goal : undefined;
    offer.hidden = typeof other !== 'string';
    if (typeof other === 'string') {
      setText(offer, t('captain.offer', { goal: goalName({ id: other }) }));
    }
    if (bubble.hasAttribute('data-offer') === offer.hidden) {
      bubble.toggleAttribute('data-offer', !offer.hidden);
      measuredAt = -Infinity;
    }
  };

  return {
    update(now, scene) {
      const state = store.getState();
      const dt = Math.max(0, now - lastNow) / 1000;
      lastNow = now;
      const { goal } = state;
      // Sail to, and with it the captain, is on the console only (PHASE_PHONE_SPEC 10.3).
      if (console.root.hidden || !goal?.advice || !captainSpeaks(state)) {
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
      if (state.camera.preset !== preset) {
        preset = state.camera.preset;
        placer.reset();
        placedKey = '';
      }
      if (place === null || moved || room.key !== placedKey || placer.due(now)) {
        const steady = placer.place(now, measureSize, {
          view: { width: view.clientWidth, height: view.clientHeight },
          blocked: room.blocked,
          top: room.top,
          bottom: room.bottom,
          head,
        });
        place = steady;
        bubble.dataset.size = steady.size;
        fitOffer();
        syncExpanded();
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
      if (!offer.hidden) {
        const down = at.y + bubble.offsetHeight - offer.offsetHeight - OFFER_IN_PX;
        offer.style.transform = `translate(${Math.round(at.x) + OFFER_IN_PX}px, ${Math.round(down)}px)`;
      }
    },
  };
}
