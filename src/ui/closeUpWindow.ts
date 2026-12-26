import {
  anchorLine,
  CLOSE_UP_TOPICS,
  closeUpWanted,
  createCloseUpChooser,
  sternInBerth,
  telltaleLine,
  type CloseUpSubject,
} from '../app/closeUp';
import type { AppState, Store } from '../app/store';
import type { Zones } from '../app/trimZones';
import { onTeachingChange, setTeaching } from '../app/teaching';
import { anchorAboveBottomM } from '../model/anchor';
import { SEABED_ENV } from '../model/harbourForces';
import type { CameraPreset } from '../model/settings';
import type { CloseUpRequest } from '../render3d/closeUp';
import { el } from './dom';
import { t, type StringKey } from './i18n';
import type { LayoutShell } from './layout';
import { shortLineName, stationSay } from './stationSay';
import { setText } from './stepper';
import { sheetNow } from './trimAdvice';

/** A rectangle on the view, px. */
interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Sizes at the smallest text size, CSS px; the window grows with the text on a large screen. */
const SIZE = {
  gap: 8,
  leastW: 240,
  mostW: 400,
  share: 0.27,
  head: 44,
  /** The line under the picture: two lines of text, and three in a window narrower than `slim`. */
  foot: 44,
  slim: 320,
  slimFoot: 64,
  /** The picture: as high as this share of its width, and never lower than this. */
  shape: 0.66,
  leastPicture: 120,
};

/**
 * Pure: where the window stands. At the top right, under or over what else stands in that column
 * (the step card, an open drawer), as large as the room allows; null where there is no room.
 */
export function closeUpPlace(room: {
  view: { w: number; h: number };
  scale: number;
  /** Where the chip row or the panel begins. */
  floor: number;
  taken: readonly Box[];
}): { left: number; top: number; width: number; picture: number; foot: number } | null {
  const { view, scale } = room;
  const px = (value: number) => value * scale;
  const width = Math.round(
    Math.max(px(SIZE.leastW), Math.min(px(SIZE.mostW), view.w * SIZE.share)),
  );
  const left = view.w - width - px(SIZE.gap);
  let top = px(SIZE.gap);
  let bottom = room.floor - px(SIZE.gap);
  for (const box of room.taken) {
    if (box.right <= left - px(SIZE.gap) || box.left >= view.w) continue;
    if ((box.top + box.bottom) / 2 < (top + bottom) / 2) {
      top = Math.max(top, box.bottom + px(SIZE.gap));
    } else bottom = Math.min(bottom, box.top - px(SIZE.gap));
  }
  const foot = px(width < px(SIZE.slim) ? SIZE.slimFoot : SIZE.foot);
  const picture = Math.min(width * SIZE.shape, bottom - top - px(SIZE.head) - foot);
  if (picture < px(SIZE.leastPicture)) return null;
  return {
    left: Math.round(left),
    top: Math.round(top),
    width,
    picture: Math.floor(picture),
    foot,
  };
}

/** How long the window says why it has nothing to show, once asked, milliseconds. */
const WHY_NOTHING_MS = 6000;

/** The room is measured this often, milliseconds: the cards beside the window come and go. */
const PLACE_EVERY_MS = 200;

/** What can stand in the window's column. */
const IN_COLUMN = [
  '.view-top > .step-card',
  '.view-top > .top-right > *',
  '.info-card',
  '.console-drawer',
  '.chip-card',
  '.rope-map',
  '.learned-card',
  '.trip-card',
  '.capsize-card',
].join();

const SVG_NS = 'http://www.w3.org/2000/svg';

function icon(...paths: string[]): SVGSVGElement {
  const node = document.createElementNS(SVG_NS, 'svg');
  const attrs = { viewBox: '0 0 24 24', width: '24', height: '24', 'aria-hidden': 'true' };
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  for (const d of paths) {
    const line = document.createElementNS(SVG_NS, 'path');
    const look = {
      d,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    };
    for (const [name, value] of Object.entries(look)) line.setAttribute(name, value);
    node.append(line);
  }
  return node;
}

export interface CloseUpWindow {
  /** Once a frame: places and fills the window; what the 3D view should draw into it, or null. */
  frame(now: number, state: AppState, free: boolean): CloseUpRequest | null;
  /** The pictures go back to their places (another picture needs the camera). */
  putBack(): void;
  toggle(): void;
}

/**
 * The close-up window (M143, PHASE_PRACTISE_SPEC 6): a small second picture at the top right that
 * shows what matters now, large enough to read, with one line under it; a click changes places with
 * the view. On the console only. The button in the chip row (also V) opens and closes it.
 */
export function createCloseUpWindow(
  view: HTMLElement,
  chipRow: HTMLElement,
  store: Store,
  layout: LayoutShell,
  /** The best ranges of the sheets, for the same advice as on the sails strip. */
  zones: () => Zones,
  /** The two pictures have changed places: the view is framed beside the window meanwhile. */
  onSwap: () => void,
): CloseUpWindow {
  const chooser = createCloseUpChooser();
  let swapped = false;
  let presetBefore: CameraPreset = 'side-port';

  const tabs = CLOSE_UP_TOPICS.map((topic) => {
    const tab = el('button', {
      type: 'button',
      class: 'close-up-tab',
      'data-testid': `close-up-${topic}`,
      'aria-pressed': 'false',
    });
    tab.addEventListener('click', () => chooser.pick(topic));
    return [topic, tab] as const;
  });
  const title = el('h2', { class: 'close-up-title' });
  const button = (testId: string, label: string, glyph: SVGSVGElement) => {
    const node = el('button', {
      type: 'button',
      class: 'close-up-button',
      'data-testid': testId,
      'aria-label': label,
      title: label,
    });
    node.append(glyph);
    return node;
  };
  const swapButton = button(
    'close-up-swap',
    t('closeUp.swap'),
    icon('M4 9 H19 L15 5', 'M20 15 H5 L9 19'),
  );
  const closeButton = button(
    'close-up-close',
    t('closeUp.close'),
    icon('M6 6 L18 18', 'M18 6 L6 18'),
  );
  const canvas = el('canvas', {
    class: 'close-up-picture',
    'data-testid': 'close-up-picture',
    title: t('closeUp.swap'),
  });
  const line = el('p', { class: 'close-up-line', 'data-testid': 'close-up-line' });
  const root = el(
    'section',
    {
      class: 'close-up',
      'data-testid': 'close-up',
      'aria-label': t('closeUp.label'),
      hidden: '',
    },
    [
      el('header', { class: 'close-up-head' }, [
        title,
        ...tabs.map(([, tab]) => tab),
        swapButton,
        closeButton,
      ]),
      canvas,
      line,
    ],
  );
  view.append(root);

  const chip = el('button', {
    type: 'button',
    class: 'view-chip close-up-chip',
    'data-testid': 'close-up-chip',
  });
  chip.append(icon('M3 5 H21 V19 H3 Z', 'M12.5 5 V12 H21'));
  chipRow.insertBefore(chip, chipRow.querySelector('[data-testid="console-chip"]'));

  const mark = (on: boolean) => {
    swapped = on;
    root.toggleAttribute('data-swapped', on);
    swapButton.setAttribute('aria-pressed', String(on));
    onSwap();
  };
  const setSwapped = (on: boolean) => {
    if (on === swapped) return;
    const { preset } = store.getState().camera;
    mark(on);
    if (on) presetBefore = preset;
    // The hand has turned the close-up meanwhile: the view from before comes back all the same.
    else if (preset === 'free' && presetBefore !== 'free') {
      store.dispatch({ type: 'setCameraPreset', preset: presetBefore });
    }
  };
  swapButton.setAttribute('aria-pressed', 'false');
  swapButton.addEventListener('click', () => setSwapped(!swapped));
  canvas.addEventListener('click', () => {
    if (!swapButton.hidden) setSwapped(!swapped);
  });

  const wanted = () => closeUpWanted(store.getState());
  const choose = (on: boolean) => {
    if (!on) setSwapped(false);
    setTeaching('closeUp', store.getState().settings.ropesMode, on);
  };
  closeButton.addEventListener('click', () => {
    if (nothing) whyUntil = -Infinity;
    else choose(false);
    chip.focus();
  });
  let nothing = false;
  let asked = false;
  let whyUntil = -Infinity;
  /** The button and the key. With nothing to show the choice stays, and the window says why. */
  const toggle = () => {
    if (chip.hidden) return;
    if (nothing) asked = true;
    else choose(!wanted());
  };
  chip.addEventListener('click', toggle);
  const syncChip = () => {
    const on = wanted();
    const label = nothing
      ? t('closeUp.nothing')
      : `${t(on ? 'closeUp.close' : 'closeUp.open')} (V)`;
    chip.setAttribute('aria-disabled', String(nothing));
    chip.setAttribute('aria-pressed', String(on));
    chip.setAttribute('aria-label', label);
    chip.title = label;
  };
  onTeachingChange(syncChip);
  store.subscribe((state, previous) => {
    if (
      state.settings.ropesMode !== previous.settings.ropesMode ||
      state.exercise !== previous.exercise
    )
      syncChip();
    // Another view was chosen: the close-up gives the camera back.
    // Also the one she had before: the store makes a new camera on every choice.
    if (swapped && state.camera !== previous.camera && state.camera.preset !== 'free') mark(false);
  });
  syncChip();

  let placedAt = -Infinity;
  let place: ReturnType<typeof closeUpPlace> = null;
  let roomAtAll = true;
  const measure = () => {
    const frame = view.getBoundingClientRect();
    const floorOf = (selector: string) => {
      const node = view.querySelector<HTMLElement>(selector);
      return node && node.offsetHeight > 0
        ? node.getBoundingClientRect().top - frame.top
        : frame.height;
    };
    const taken = [...view.querySelectorAll<HTMLElement>(IN_COLUMN)]
      .filter((node) => node.offsetHeight > 0)
      .map((node) => node.getBoundingClientRect())
      .map((box) => ({
        left: box.left - frame.left,
        top: box.top - frame.top,
        right: box.right - frame.left,
        bottom: box.bottom - frame.top,
      }));
    const room = {
      view: { w: frame.width, h: frame.height },
      scale: layout.viewport().scale,
      floor: Math.min(floorOf('.view-bottom'), floorOf('.console')),
    };
    place = closeUpPlace({ ...room, taken });
    // In a low window there is none even beside nothing else: then there is no button either.
    roomAtAll = closeUpPlace({ ...room, taken: [] }) !== null;
  };

  const stand = (at: NonNullable<typeof place>) => {
    root.style.transform = `translate(${at.left}px, ${at.top}px)`;
    root.style.width = `${at.width}px`;
    canvas.style.height = `${at.picture}px`;
    line.style.minHeight = `${at.foot}px`;
  };
  const show = (subject: CloseUpSubject, state: AppState, at: NonNullable<typeof place>) => {
    stand(at);
    const topics = chooser.topics();
    const now = subject.kind === 'telltales' ? subject.sail : subject.kind;
    // Two sails have room for their long names; otherwise one word each.
    const sails = topics.every((topic) => topic === 'jib' || topic === 'main');
    for (const [topic, tab] of tabs) {
      tab.hidden = topics.length < 2 || !topics.includes(topic);
      setText(tab, t(sails ? (`closeUp.${topic}` as StringKey) : `closeUp.tab.${topic}`));
      tab.setAttribute('aria-pressed', String(topic === now));
    }
    title.hidden = topics.length >= 2;
    setText(title, t(`closeUp.${now}`));
    // The large view stays above the water.
    swapButton.hidden = subject.kind === 'anchor';
    if (swapButton.hidden) setSwapped(false);
    canvas.title = swapButton.hidden ? '' : t('closeUp.swap');
    const [says, words] = lineOf(subject, state);
    root.dataset.says = says;
    setText(line, words);
  };

  /** The word for the line's colour and tests, and the line itself. */
  const lineOf = (subject: CloseUpSubject, state: AppState): [says: string, words: string] => {
    if (subject.kind === 'telltales') {
      const said = telltaleLine(state, subject.sail, sheetNow(state, zones(), subject.sail));
      return [said, t(`closeUp.${said}`)];
    }
    if (subject.kind === 'anchor') {
      const said = anchorLine(state);
      const m = anchorAboveBottomM(state.anchor, state.boat, SEABED_ENV).toFixed(1);
      return [said, t(`closeUp.${said}`, { m })];
    }
    if (subject.kind === 'winch') {
      // The same words as on the station's card, so the two never differ.
      const say = stationSay(state, subject.side, subject.tail);
      const turns = Math.abs(state.realistic.winches[subject.winchId]?.turns ?? 0);
      const words = t('closeUp.onDrum', {
        line: shortLineName(subject.tail),
        n: String(turns),
        say: t(say.key, say.params),
      });
      return [`winch-${say.tone}`, words];
    }
    const { outM, acrossM } = sternInBerth(state, subject.berth);
    const inside = Math.abs(acrossM) <= subject.berth.widthM / 2;
    const metres = Math.max(0, inside ? outM : Math.hypot(outM, acrossM));
    const said = inside ? 'quay' : 'way';
    return [said, t(`closeUp.${said}`, { m: metres.toFixed(1) })];
  };

  return {
    toggle,
    putBack: () => setSwapped(false),
    frame(now, state, free) {
      const onConsole = layout.viewport().mode === 'console';
      if (onConsole && now - placedAt >= PLACE_EVERY_MS) {
        placedAt = now;
        measure();
      }
      chip.hidden = !onConsole || !roomAtAll;
      const subject = chooser.now(state, now);
      if ((subject === null) !== nothing) {
        nothing = subject === null;
        syncChip();
      }
      if (asked) whyUntil = now + WHY_NOTHING_MS;
      asked = false;
      const why = nothing && now < whyUntil && onConsole && free && place !== null;
      root.toggleAttribute('data-empty', why);
      if (why && place !== null) {
        setSwapped(false);
        stand(place);
        root.hidden = false;
        for (const [, tab] of tabs) tab.hidden = true;
        title.hidden = false;
        setText(title, t('closeUp.label'));
        root.dataset.says = 'nothing';
        setText(line, t('closeUp.nothing'));
        return null;
      }
      const open = onConsole && free && place !== null && wanted();
      root.hidden = !open || subject === null;
      if (!open || subject === null || place === null) {
        setSwapped(false);
        return null;
      }
      show(subject, state, place);
      return {
        subject,
        canvas,
        widthPx: place.width,
        heightPx: place.picture,
        swapped,
      };
    },
  };
}
