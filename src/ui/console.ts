import { recipeHidden } from '../app/exerciseRun';
import { barShown } from '../app/exerciseBar';
import { consoleTargets, type ConsoleTarget } from '../app/consoleTargets';
import type { AppState, Store } from '../app/store';
import { NO_ZONES, type TrimZones } from '../app/trimZones';
import { mpsToKn } from '../model/angles';
import { isDinghy } from '../model/boat';
import { exerciseDef } from '../model/exercises';
import { atLineStation, realisticLines } from './consoleLines';
import { el } from './dom';
import { t } from './i18n';
import { sailsStatus } from './sailsPanel';
import { setText } from './stepper';
import { createSpeedingUp } from './trimAdvice';
import type { LayoutShell } from './layout';
import type { BlockId } from './modes';

export type { BlockId } from './modes';

/** The band's blocks, left to right (PHASE_CONSOLE_SPEC 7.5). */
export const BLOCK_IDS: readonly BlockId[] = [
  'port',
  'wheel',
  'engine',
  'sails',
  'starboard',
  'harbour',
];

/**
 * From this window width the station card, the read-only list of the other side, the open Wheel and
 * the open Engine stand side by side (16.3); a low window's Wheel and Engine are a little wider.
 */
export const ENGINE_OPEN_FROM_PX = 1424;
export const ENGINE_OPEN_FROM_LOW_PX = 1446;
/** A window under this height is low (the same limit as in the style sheet). */
export const LOW_WINDOW_PX = 720;
/** From this width a narrow console keeps the whole Wheel beside the station card (16.3). */
export const WHEEL_OPEN_FROM_PX = 864;

/** What stays of Wheel and Engine while the captain is at Port or Starboard (16.3). */
export function helmAtStation(
  width: number,
  height: number,
  console: 'narrow' | 'wide',
): { wheel: 'open' | 'small'; engine: 'open' | 'fold' } {
  if (console === 'narrow') {
    return { wheel: width < WHEEL_OPEN_FROM_PX ? 'small' : 'open', engine: 'fold' };
  }
  const from = height < LOW_WINDOW_PX ? ENGINE_OPEN_FROM_LOW_PX : ENGINE_OPEN_FROM_PX;
  return { wheel: 'open', engine: width < from ? 'fold' : 'open' };
}

/** Under this width the unfolded harbour gear folds the sail ropes to strips (PHASE_CONSOLE_SPEC 15). */
export const HARBOUR_FOLD_BELOW_PX = 2300;

/**
 * How much room the band needs (`data-console-size` on <html>; the CSS gives each its height): the
 * plain rows, the clutches and winches, the unfolded harbour gear, or the dinghy's own blocks.
 */
export type ConsoleSize = 'easy' | 'real' | 'harbour' | 'dinghy';
export function consoleSize(state: AppState, harbourOpen: boolean): ConsoleSize {
  if (isDinghy()) return 'dinghy';
  if (harbourOpen) return 'harbour';
  return realisticLines(state) ? 'real' : 'easy';
}

/** What the sails strip opens: a Learn entry by id, and the Sails drawer. */
export interface ConsoleHooks {
  openLearn?: (id: string) => void;
  openSails?: () => void;
  /** Opens a drawer for an exercise target inside it (M123: the gennaker's steps in Sails). */
  openDrawer?: (id: 'sails') => void;
  /** Fits the sails strip together with the chip beside it (`modeChip.ts`). */
  fitStrip?: (strip: () => boolean) => void;
}

/** The ids a part answers (`data-target`, space-separated); read with getAttribute for SVG too. */
function targetsOf(node: Element): string[] {
  return (node.getAttribute('data-target') ?? '').split(' ').filter((id) => id !== '');
}

/** The parts that are dimmed when nothing inside them is needed (PHASE_CONSOLE_SPEC 11.4). */
const DIM_SELECTOR = '.console-block, [data-testid="conditions-widget"]';

/**
 * Outlines the parts of an exercise step (PHASE_CONSOLE_SPEC 11.4): every element whose
 * `data-target` names one of `targets` gets `data-need`, every block with none inside `data-dim`.
 * An empty list clears both.
 */
export function markTargets(root: ParentNode, targets: readonly ConsoleTarget[]): void {
  const wanted = new Set(targets);
  for (const node of root.querySelectorAll('[data-target]')) {
    const need = wanted.size > 0 && targetsOf(node).some((id) => wanted.has(id));
    if (need) {
      if (node.getAttribute('data-need') !== 'true') node.setAttribute('data-need', 'true');
    } else if (node.hasAttribute('data-need')) node.removeAttribute('data-need');
  }
  for (const node of root.querySelectorAll(DIM_SELECTOR)) {
    const dim =
      wanted.size > 0 &&
      node.getAttribute('data-need') !== 'true' &&
      node.querySelector('[data-need="true"]') === null;
    if (dim) {
      if (node.getAttribute('data-dim') !== 'true') node.setAttribute('data-dim', 'true');
    } else if (node.hasAttribute('data-dim')) node.removeAttribute('data-dim');
  }
}

/** The word on each block's strip while it is folded. */
const FOLD_NAMES = {
  port: 'lines.port',
  engine: 'engine.title',
  starboard: 'lines.starboard',
} as const;

/** The harbour block's targets (11.4: a folded block unfolds for them). */
const HARBOUR_TARGET = /^(fenders|windlass|line:.+)$/;
/** The station a clutch or winch target is at, or null. */
function stationOfTarget(target: ConsoleTarget): 'port' | 'starboard' | null {
  const match = /^(?:clutch|winch):(port|starboard):/.exec(target);
  return match ? (match[1] as 'port' | 'starboard') : null;
}

export interface ConsoleView {
  root: HTMLElement;
  /** The block's element: a title row (`.console-title`), then the sections placed in it. */
  slot(id: BlockId): HTMLElement;
  /** The top of the band, for the camera (CSS px, window). The sails strip stands in the chip row. */
  top(): number;
  /** The harbour block (M122): unfolded or folded; not stored, folded at every page load. */
  /** `part`: the anchor's controls first (a link to the Anchor section). */
  setHarbourOpen(open: boolean, part?: 'anchor'): void;
  harbourOpen(): boolean;
  /** The band in sight or hidden, for a view of the yacht in the whole window; not stored. */
  setShown(on: boolean): void;
  shown(): boolean;
  onShownChange(fn: () => void): void;
  /** Called after every fold or unfold. */
  onHarbourChange(fn: (part?: 'anchor') => void): void;
}

/**
 * The console (PHASE_CONSOLE_SPEC 7.5): a band along the bottom of the view with one slot per
 * block. The slots start empty; `panel.ts` moves each section's element into its slot and
 * sets the block's title. Built once on every layout and `hidden` on the phone layout.
 */
export function createConsole(
  view: HTMLElement,
  store: Store,
  layout: LayoutShell,
  hooks: ConsoleHooks = {},
  zones: TrimZones | null = null,
  why: HTMLElement | null = null,
): ConsoleView {
  const slots = new Map<BlockId, HTMLElement>();
  const hiddenAtStart: readonly BlockId[] = ['harbour'];
  for (const id of BLOCK_IDS) {
    const slot = el(
      'div',
      {
        class:
          id === 'sails'
            ? 'console-block console-sails console-slot'
            : 'console-block console-slot',
        'data-testid': `console-block-${id}`,
        'data-block': id,
      },
      id === 'sails' ? [] : [el('div', { class: 'console-title' })],
    );
    if (hiddenAtStart.includes(id)) slot.hidden = true;
    slots.set(id, slot);
  }
  // The sails slot is a strip in the chip row over the band (with the mini-map and the mode,
  // camera and sound chips), not a block of the band.
  const strip = slots.get('sails') as HTMLElement;
  const band = el(
    'div',
    { class: 'console-band' },
    BLOCK_IDS.filter((id) => id !== 'sails').map((id) => slots.get(id) as HTMLElement),
  );
  const root = el(
    'section',
    { class: 'console', 'data-testid': 'console', 'aria-label': t('console.label') },
    [band],
  );
  view.append(root);
  // The strip stands first in the chip row: free room between the mini-map and the chips is its.
  const chipRow = view.querySelector('.view-bottom');
  if (chipRow) chipRow.prepend(strip);
  else view.append(strip);

  // The strip: one button per sail with its state in words, and More (the Sails drawer).
  const sailButtons = new Map<string, HTMLButtonElement>();
  const more = el(
    'button',
    { type: 'button', class: 'sails-more', 'data-testid': 'sails-strip-more' },
    [t('sails.more')],
  );
  more.addEventListener('click', () => hooks.openSails?.());
  strip.append(more);
  // M142: "Why?" stands before it, on a boat that has the picture.
  if (why) strip.insertBefore(why, more);
  // Her speed of the speed she could make (M139), while that is known.
  const speed = el('span', {
    class: 'sails-speed',
    'data-testid': 'sails-speed',
    title: t('trim.speedHint'),
    hidden: '',
  });
  strip.prepend(speed);
  const speedingUp = createSpeedingUp();
  const speedText = (state: AppState): string => {
    const { possibleKn: possible, settledKn } = zones?.now() ?? NO_ZONES;
    const now = mpsToKn(state.boat.speedMps);
    const rising = speedingUp(now, settledKn, state.rig.timeS);
    // An exercise may want her slower: no race for the last knot beside it.
    if (possible === null || state.exercise !== null || state.boat.speedMps < 0) return '';
    // A wave or a gust just gone can carry her past what she settles at.
    const text = t('trim.speedOf', {
      now: now.toFixed(1),
      possible: Math.max(now, possible).toFixed(1),
    });
    return rising ? `${text}, ${t('trim.speedingUp')}` : text;
  };
  /**
   * A strip with no room leaves out the sails' names, the speed, then the sail that can wait; it
   * had room when no more than the names had to go.
   */
  const cut = (node: Element) => node.scrollWidth > node.clientWidth + 1;
  const fitStrip = (): boolean => {
    delete strip.dataset.compact;
    if (strip.hidden) return true;
    for (const level of ['names', 'speed', 'waiting']) {
      if (!cut(strip) && ![...strip.querySelectorAll('.sails-item, .sails-word')].some(cut)) break;
      strip.dataset.compact = level;
    }
    return strip.dataset.compact === undefined || strip.dataset.compact === 'names';
  };
  const fit = () => (hooks.fitStrip ? hooks.fitStrip(fitStrip) : void fitStrip());
  let changed = false;
  const refreshStrip = (state: AppState) => {
    changed = false;
    const list = sailsStatus(state, zones?.now());
    const speedNow = speedText(state);
    if (speed.textContent !== speedNow) {
      // The figures are all as wide, so only a longer or shorter text needs a new fit.
      changed = speed.textContent?.length !== speedNow.length;
      speed.textContent = speedNow;
      speed.hidden = speedNow === '';
    }
    for (const [key, button] of sailButtons) {
      if (!list.some((entry) => entry.sail === key)) {
        button.remove();
        sailButtons.delete(key);
      }
    }
    for (const entry of list) {
      let button = sailButtons.get(entry.sail);
      if (!button) {
        button = el('button', {
          type: 'button',
          class: 'sails-item',
          'data-testid': `sails-strip-${entry.sail}`,
          'data-target': `sail:${entry.sail}`,
        });
        const partId = entry.partId;
        button.addEventListener('click', () => hooks.openLearn?.(partId));
        button.append(
          el('span', { class: 'sails-dot', 'aria-hidden': 'true' }),
          el('span', { class: 'sails-name' }),
          el('span', { class: 'sails-word' }),
          el('kbd', { class: 'key-cap', 'aria-hidden': 'true', hidden: '' }),
        );
        sailButtons.set(entry.sail, button);
        strip.insertBefore(button, why ?? more);
      }
      button.dataset.tone = entry.tone;
      button.dataset.waits = String(entry.waits ?? false);
      const [, nameNode, wordNode, keyNode] = Array.from(button.children) as HTMLElement[];
      if (nameNode && nameNode.textContent !== entry.name) {
        nameNode.textContent = entry.name;
        changed = true;
      }
      if (wordNode && wordNode.textContent !== entry.word) {
        wordNode.textContent = entry.word;
        changed = true;
      }
      if (keyNode && keyNode.textContent !== (entry.key ?? '')) {
        keyNode.textContent = entry.key ?? '';
        keyNode.hidden = entry.key === undefined;
        changed = true;
      }
      button.setAttribute('aria-label', `${entry.name}: ${entry.word}`);
    }
    // A button list in order of the sails; moved only when it is not, because this runs every frame.
    let next: Element = why ?? more;
    for (const entry of [...list].reverse()) {
      const button = sailButtons.get(entry.sail) as HTMLElement;
      if (button.nextElementSibling !== next) strip.insertBefore(button, next);
      next = button;
    }
    // Only a new word can change the width (the check reads the layout).
    if (changed) fit();
  };
  store.subscribe(refreshStrip);
  zones?.onChange(() => refreshStrip(store.getState()));
  refreshStrip(store.getState());

  // The harbour block: folded at every load. The band's `data-harbour` (none, folded, open) is what
  // the CSS reads for the column's width; a hidden slot (no harbour on the boat) is `none`.
  const harbourSlot = slots.get('harbour') as HTMLElement;
  let harbourIsOpen = false;
  const harbourListeners: ((part?: 'anchor') => void)[] = [];
  const setHarbourOpen = (open: boolean, part?: 'anchor') => {
    if (harbourIsOpen === open && !part) return;
    harbourIsOpen = open;
    syncHarbour();
    for (const fn of harbourListeners) fn(part);
  };

  // Strips. The Engine folds while the captain is at Port or Starboard in Realistic and the window
  // has no room for it beside the station card (16.3); a tap walks back to the helm. The unfolded
  // harbour gear folds the sail ropes instead (PHASE_CONSOLE_SPEC 15), under
  // HARBOUR_FOLD_BELOW_PX: the wheel, the engine and the thrusters are what she is parked with. A
  // tap on a strip folds the harbour gear again.
  const folds: { id: BlockId; slot: HTMLElement; button: HTMLButtonElement }[] = [];
  for (const id of ['port', 'engine', 'starboard'] as const) {
    const slot = slots.get(id) as HTMLElement;
    const name = t(FOLD_NAMES[id]);
    const button = el(
      'button',
      { type: 'button', class: 'console-fold', 'data-testid': `${id}-fold`, hidden: '' },
      [name],
    );
    button.addEventListener('click', () => {
      if (harbourIsOpen) setHarbourOpen(false);
      if (id === 'engine' && atLineStation(store.getState())) {
        store.dispatch({ type: 'realistic', action: { type: 'station', station: 'helm' } });
      }
    });
    slot.append(button);
    folds.push({ id, slot, button });
  }
  const syncFold = (state: AppState) => {
    const size = consoleSize(state, harbourIsOpen && !harbourSlot.hidden);
    const html = document.documentElement;
    if (html.dataset.consoleSize !== size) html.dataset.consoleSize = size;
    const here = atLineStation(state);
    const viewport = layout.viewport();
    const onConsole = viewport.mode === 'console';
    const squeezed =
      onConsole &&
      harbourIsOpen &&
      !harbourSlot.hidden &&
      (viewport.console === 'narrow' ||
        viewport.width / viewport.bandScale < HARBOUR_FOLD_BELOW_PX);
    const narrow = viewport.console === 'narrow';
    // The unfolded harbour gear wins over the station's columns (section 15).
    const station = onConsole && !squeezed ? here : null;
    const helm =
      station && viewport.console
        ? helmAtStation(viewport.width, viewport.height, viewport.console)
        : null;
    root.dataset.squeezed = String(squeezed);
    if (station) root.dataset.station = station;
    else delete root.dataset.station;
    if (helm) {
      root.dataset.wheel = helm.wheel;
      root.dataset.engine = helm.engine;
    } else {
      delete root.dataset.wheel;
      delete root.dataset.engine;
    }
    for (const { id, slot, button } of folds) {
      const ropes = id === 'port' || id === 'starboard';
      const on = ropes ? squeezed : helm?.engine === 'fold';
      // On a narrow console one card holds the ropes of both sides.
      if (id === 'port') setText(button, t(narrow ? 'console.lines' : FOLD_NAMES.port));
      slot.dataset.folded = String(on);
      button.hidden = !on;
      const name = button.textContent ?? '';
      button.setAttribute(
        'aria-label',
        squeezed ? t('console.foldHarbour', { name }) : t('console.fold', { name }),
      );
    }
  };
  store.subscribe(syncFold);

  const syncHarbour = () => {
    const state = harbourSlot.hidden ? 'none' : harbourIsOpen ? 'open' : 'folded';
    if (band.dataset.harbour !== state) band.dataset.harbour = state;
    harbourSlot.dataset.open = String(harbourIsOpen && !harbourSlot.hidden);
    syncFold(store.getState());
  };
  syncHarbour();
  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver(syncHarbour).observe(harbourSlot, {
      attributes: true,
      attributeFilter: ['hidden'],
    });
  }

  // The band can be put away. The attribute on <html> takes its height out of every inset (CSS);
  // the camera is framed again because the band's size changes.
  let isShown = true;
  const shownListeners: (() => void)[] = [];
  const setShown = (on: boolean) => {
    if (isShown === on) return;
    isShown = on;
    document.documentElement.toggleAttribute('data-console-off', !on);
    fit();
    for (const fn of shownListeners) fn();
  };

  const apply = () => {
    syncFold(store.getState());
    const onConsole = layout.viewport().mode === 'console';
    root.hidden = !onConsole;
    strip.hidden = !onConsole;
    fit();
  };
  layout.onChange(apply);
  apply();

  // ---- exercise outlines (M123, PHASE_CONSOLE_SPEC 11.4) ----------------------------------------
  // While a run is running or waiting on a mistake, the step's parts are outlined and the other
  // blocks dimmed. A target the learner cannot see yet is brought into view once per step.
  let revealed = '';
  let marked = false;
  const syncMarks = (state: AppState) => {
    const run = state.exercise;
    const def = run ? exerciseDef(run.id) : undefined;
    // An own try outlines nothing until Help (M163).
    const on = layout.viewport().mode === 'console' && barShown(state) && !recipeHidden(state);
    if (!on || !run || !def) {
      if (marked) markTargets(view, []);
      marked = false;
      // Leaving `mistake` for `running` (or a new step) brings the targets into view again.
      if (run?.status !== 'mistake') revealed = '';
      return;
    }
    const targets = consoleTargets(def, run.step, state.settings.ropesMode);
    // M161: a first lesson also dims the lines beside the one it needs.
    root.dataset.lesson = String(def.stopsBetween === true);
    // A clutch or winch at a station the captain is not at: walking there is the first move.
    const here = atLineStation(state);
    const extra: ConsoleTarget[] = [];
    for (const target of targets) {
      const station = stationOfTarget(target);
      if (station && station !== here && !extra.includes(`walk:${station}`)) {
        extra.push(`walk:${station}`);
      }
    }
    const all = [...targets, ...extra];
    const key = `${run.id}|${run.step}|${state.settings.ropesMode}`;
    if (run.status === 'running' && key !== revealed) {
      revealed = key;
      // A new step needs its controls.
      if (targets.length > 0 && run.demo === null) setShown(true);
      if (!harbourSlot.hidden && targets.some((target) => HARBOUR_TARGET.test(target))) {
        setHarbourOpen(true);
      }
      if (targets.some((target) => target.startsWith('gennaker:'))) hooks.openDrawer?.('sails');
      markTargets(view, all);
      marked = true;
      // A narrow console shows Port or Starboard in one tabbed block: a needed line (or walk
      // button) only on the hidden tab brings that tab forward (review of M123).
      const lineNeeds = [
        ...root.querySelectorAll<HTMLElement>('.console-lines [data-need="true"]'),
      ];
      if (lineNeeds.length > 0 && !lineNeeds.some((node) => node.offsetParent !== null)) {
        const side = lineNeeds[0]?.closest<HTMLElement>('.console-lines')?.dataset.side;
        root
          .querySelector<HTMLElement>(
            `.console-lines[data-tab-off="false"] [data-testid="lines-tab-${side}"]`,
          )
          ?.click();
      }
      // A row in a block that scrolls: the first needed one comes into view.
      for (const node of root.querySelectorAll<HTMLElement>('[data-need="true"]')) {
        if (node.offsetParent !== null) {
          node.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
          break;
        }
      }
      return;
    }
    if (run.status === 'mistake') revealed = '';
    markTargets(view, all);
    marked = true;
  };
  store.subscribe(syncMarks);
  layout.onChange(() => syncMarks(store.getState()));
  syncMarks(store.getState());
  window.addEventListener('resize', fit);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(fit).observe(view);
  }

  return {
    root,
    slot: (id) => slots.get(id) as HTMLElement,
    top: () => (isShown ? band.getBoundingClientRect().top : Infinity),
    setShown,
    shown: () => isShown,
    onShownChange: (fn) => shownListeners.push(fn),
    setHarbourOpen,
    harbourOpen: () => harbourIsOpen,
    onHarbourChange: (fn) => harbourListeners.push(fn),
  };
}
