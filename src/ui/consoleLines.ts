import { capsized, type AppState, type Store } from '../app/store';
import { boat, hasFeature, type BoatData } from '../model/boat';
import { controlSpec, SHEET_CONTROL_IDS, snapControl, type ControlId } from '../model/controls';
import { entryFor, panelEntries, type PanelEntry } from '../model/panelEntries';
import { isOpen, leadsShown, shownTailSpecs } from '../model/realistic';
import { el } from './dom';
import { part, t, type StringKey } from './i18n';
import { controlView } from './ropeControls';
import { createRealisticTools, walkText } from './realisticPanel';
import { ropeCss } from './ropeColours';
import { createCompactStation } from './stationCompact';
import type { StationDrawing } from './stationDrawing';
import { setText, stepButton } from './stepper';

/** The two line blocks of the console (PHASE_CONSOLE_SPEC 9.3): left of the helm and right of it. */
export type Side = 'port' | 'starboard';

/** The rigging step (M105) from which each gennaker line is on the boat and so listed. */
export const GENNAKER_ROPE_STAGE: Readonly<Record<string, number>> = {
  rope_gennaker_tack_line: 1,
  ctl_gennaker_sheet: 4,
  ctl_gennaker_sock: 4,
};

/** Where an entry's own rope is held on one side: a clutch slot, the jib roll clutch or a winch lead. */
interface Place {
  side: Side;
  /** 0 = a bank's clutch, 1 = the jib roll clutch, 2 = a winch lead. */
  rank: 0 | 1 | 2;
  slot: number;
}

/** The ropes an entry works on the boat: its own, and the gennaker sheets that run to a winch. */
function ownRopes(entry: PanelEntry, data: BoatData): string[] {
  const leads = data.cockpitHardware.winchLeads?.leads ?? [];
  const ids = new Set<string>([entry.selectId]);
  for (const id of entry.partIds) {
    if (leads.some((lead) => lead.ropeId === id)) ids.add(id);
  }
  return [...ids];
}

function placesOf(entry: PanelEntry, data: BoatData): Place[] {
  const hardware = data.cockpitHardware;
  // The dinghy keeps the Hanse's clutch banks in its merged file but has no clutches or winches.
  if (!data.features.winches || !hardware.clutchBanks) return [];
  const ropes = ownRopes(entry, data);
  const places: Place[] = [];
  for (const bank of hardware.clutchBanks) {
    const slots = bank.clutches
      .filter((clutch) => ropes.includes(clutch.ropeId))
      .map((clutch) => clutch.slot);
    if (slots.length > 0) {
      places.push({ side: bank.side as Side, rank: 0, slot: Math.min(...slots) });
    }
  }
  const roll = hardware.jibRollClutch;
  if (roll && ropes.includes(roll.ropeId)) {
    places.push({ side: roll.z < 0 ? 'port' : 'starboard', rank: 1, slot: 0 });
  }
  for (const lead of hardware.winchLeads?.leads ?? []) {
    if (ropes.includes(lead.ropeId)) {
      places.push({ side: lead.station as Side, rank: 2, slot: lead.slot });
    }
  }
  return places;
}

/** The sides where the entry's own ropes are held by a clutch or led to a winch; [] if none. */
export function sidesOfEntry(entry: PanelEntry, data: BoatData = boat): Side[] {
  const sides: Side[] = [];
  for (const place of placesOf(entry, data)) {
    if (!sides.includes(place.side)) sides.push(place.side);
  }
  return sides;
}

/** The Easy entries on a side, in clutch-slot order (9.3). `gennakerStage` defaults to 0. */
export function linesOfSide(side: Side, data: BoatData = boat, gennakerStage = 0): PanelEntry[] {
  const listed = panelEntries(data)
    .filter((entry) => entry.controlId !== null && entry.controlId !== 'ctl_rudder')
    .filter((entry) => {
      const from = GENNAKER_ROPE_STAGE[entry.key];
      return from === undefined || gennakerStage >= from;
    });
  const keyed = listed.map((entry, index) => {
    const places = placesOf(entry, data);
    const here = places.filter((place) => place.side === side);
    const sides = new Set(places.map((place) => place.side));
    // An entry with no side goes to the port block, after the entries that have one.
    const onSide = here.length > 0 || (sides.size === 0 && side === 'port');
    const best = here.sort((a, b) => a.rank - b.rank || a.slot - b.slot)[0];
    return {
      entry,
      onSide,
      rank: best?.rank ?? 3,
      slot: best?.slot ?? index,
    };
  });
  return keyed
    .filter((item) => item.onSide)
    .sort((a, b) => a.rank - b.rank || a.slot - b.slot)
    .map((item) => item.entry);
}

/** Keys of the sheets (W S: main sheet, R F: jib sheet), shown as key caps (2.3). */
const KEY_CAPS: Readonly<Record<string, readonly [string, string]>> = {
  ctl_mainsheet: ['W', 'S'],
  ctl_jib_sheet: ['R', 'F'],
};

/** A wheel notch moves a row when it is at least this far (CSS px). */
const WHEEL_MIN_DELTA = 4;

/** True while the lines show the clutch banks and winches: Realistic ropes, outside Learn. */
export function realisticLines(state: AppState): boolean {
  return (
    state.settings.ropesMode === 'realistic' && state.appMode !== 'learn' && hasFeature('winches')
  );
}

/** The title of a line block (9.4): the side, and in Realistic ropes its clutch bank. */
export function linesTitle(side: Side, state: AppState): string {
  const name = t(side === 'port' ? 'lines.port' : 'lines.starboard');
  if (!realisticLines(state)) return name;
  const bank = boat.cockpitHardware.clutchBanks?.find((candidate) => candidate.side === side);
  // One line: the side's own name and the bank ("Port · clutch bank B").
  return bank
    ? `${t(`real.station.${side}` as StringKey)} · ${t('lines.bank')} ${bank.key.toUpperCase()}`
    : name;
}

/** True if the block of this side has anything to show on this boat. */
export function sideHasLines(side: Side): boolean {
  return linesOfSide(side, boat, 4).length > 0;
}

/** True while the captain works at Port or Starboard (not walking) with Realistic ropes on the console. */
export function atLineStation(state: AppState): Side | null {
  const real = state.realistic;
  if (!realisticLines(state) || real.walk !== null) return null;
  return real.station === 'port' || real.station === 'starboard' ? real.station : null;
}

/**
 * What the two blocks share: in Realistic ropes one set of tools (the selected line's strip, the
 * handle, the alerts), which stands beside the drawing of the side the captain works at (9.4a), and
 * the one clutch selection the drawings and the tools agree on; on a narrow console the tab that
 * shows (the side the captain is at, otherwise the owner's last choice).
 */
interface Shared {
  tools: ReturnType<typeof createRealisticTools>;
  hosts: Partial<Record<Side, HTMLElement>>;
  /** The side the captain last stood at (port at load). */
  lastSide: Side;
  /** The tab that shows on a narrow console. */
  tab: Side;
  listeners: Set<() => void>;
}

const shared = new WeakMap<Store, Shared>();

function sharedFor(store: Store, openEntry: (id: string) => void): Shared {
  let found = shared.get(store);
  if (found) return found;
  const next: Shared = {
    tools: createRealisticTools(store, openEntry),
    hosts: {},
    lastSide: 'port',
    tab: 'port',
    listeners: new Set(),
  };
  let station: Side | null = null;
  const seat = (state: AppState) => {
    const real = state.realistic;
    if ((real.station === 'port' || real.station === 'starboard') && real.walk === null) {
      next.lastSide = real.station;
    }
    // A new station brings its tab to the front.
    const here = atLineStation(state);
    if (here && here !== station) next.tab = here;
    station = here;
    const host = next.hosts[next.lastSide];
    if (host && next.tools.element.parentElement !== host) host.append(next.tools.element);
    next.tools.element.hidden = here === null;
  };
  store.subscribe(seat);
  seat(store.getState());
  found = next;
  shared.set(store, found);
  return found;
}

/** The − or + of a row: a stepper with its key cap, as a console button. */
function rowButton(glyph: string, cap: string | undefined, label: string, act: () => void) {
  const button = stepButton(glyph, label, act);
  button.classList.remove('step-button');
  button.classList.add('console-button', 'console-line-step');
  if (cap) button.append(el('kbd', { class: 'key-cap', 'aria-hidden': 'true' }, [cap]));
  return button;
}

interface Row {
  entry: PanelEntry;
  element: HTMLElement;
  name: HTMLButtonElement;
  value: HTMLElement;
  fill: HTMLElement;
  buttons: HTMLButtonElement[];
  refresh(state: AppState): void;
}

/** The rope an entry's row names and selects on a side: the gennaker sheet led to that side's winch. */
export function ropeOnSide(entry: PanelEntry, side: Side, data: BoatData = boat): string {
  const leads = data.cockpitHardware.winchLeads?.leads ?? [];
  const own = ownRopes(entry, data);
  return (
    leads.find((lead) => lead.station === side && own.includes(lead.ropeId))?.ropeId ??
    entry.selectId
  );
}

function createRow(store: Store, entry: PanelEntry, side: Side, twoSided: boolean): Row {
  const id = entry.controlId as ControlId;
  const rope = ropeOnSide(entry, side);
  const view = controlView(id);
  const spec = controlSpec(id);
  const label = t(view.name);
  const testid = `line-row-${id}${twoSided && side === 'port' ? '-port' : ''}`;
  const sheet = SHEET_CONTROL_IDS.has(id);
  const step = (direction: 1 | -1) => {
    const state = store.getState();
    if (capsized(state)) return;
    store.dispatch({
      type: 'setControls',
      values: {
        [id]: snapControl(
          id,
          state.controls[id] + direction * state.settings.step,
          state.settings.step,
        ),
      },
    });
  };
  const caps = KEY_CAPS[id];
  const name = el('button', { type: 'button', class: 'console-line-name' }, [
    part(rope)?.name ?? label,
  ]);
  name.addEventListener('click', () => store.dispatch({ type: 'select', partId: rope }));
  const value = el('span', { class: 'console-line-value' });
  const less = rowButton(
    '−',
    caps?.[0],
    t(sheet ? 'control.trim' : 'control.less', { name: label }),
    () => step(-1),
  );
  const more = rowButton(
    '+',
    caps?.[1],
    t(sheet ? 'control.ease' : 'control.more', { name: label }),
    () => step(1),
  );
  const fill = el('span', { class: 'console-line-fill' });
  const element = el(
    'div',
    {
      class: 'console-line',
      'data-testid': testid,
      'data-control': id,
      'data-target': `control:${id}`,
    },
    [
      ropeTick(rope),
      name,
      value,
      el('span', { class: 'console-line-steps' }, [less, more]),
      el('span', { class: 'console-line-bar', 'aria-hidden': 'true' }, [fill]),
    ],
  );
  // The mouse wheel: down is the + direction, one step per wheel event.
  element.addEventListener(
    'wheel',
    (event) => {
      if (Math.abs(event.deltaY) < WHEEL_MIN_DELTA) return;
      event.preventDefault();
      if (!more.disabled) step(event.deltaY > 0 ? 1 : -1);
    },
    { passive: false },
  );
  const refresh = (state: AppState) => {
    const now = state.controls[id];
    setText(value, `${Math.round(now)} %`);
    fill.style.width = `${Math.round(((now - spec.min) / (spec.max - spec.min)) * 100)}%`;
    const selected = entryFor(state.selection)?.key === entry.key;
    element.classList.toggle('is-selected', selected);
    name.setAttribute('aria-pressed', String(selected));
    // The Learn mode with Realistic ropes shows the values but moves nothing (6.3); a boat over
    // cannot be trimmed.
    const locked =
      capsized(state) || (state.settings.ropesMode === 'realistic' && state.appMode === 'learn');
    less.disabled = locked;
    more.disabled = locked;
  };
  return { entry, element, name, value, fill, buttons: [less, more], refresh };
}

/** The tick in the rope's own colour, the same as in the 3D view. */
function ropeTick(rope: string): HTMLElement {
  const tick = el('span', { class: 'rope-tick', 'aria-hidden': 'true' });
  tick.style.background = ropeCss(rope) ?? 'var(--console-muted)';
  return tick;
}

/** One read-only row of the list a side shows while the captain is away (name and value). */
function createAwayRow(entry: PanelEntry, side: Side) {
  const id = entry.controlId as ControlId;
  const name = el('span', { class: 'console-away-name' }, [
    part(ropeOnSide(entry, side))?.name ?? t(controlView(id).name),
  ]);
  const value = el('span', { class: 'console-away-value' });
  const element = el('div', { class: 'console-away-row', 'data-control': id }, [
    ropeTick(ropeOnSide(entry, side)),
    name,
    value,
  ]);
  return {
    element,
    refresh: (state: AppState) => setText(value, `${Math.round(state.controls[id])} %`),
  };
}

/**
 * What stands beside the clutches until one is chosen: every line of this side that is led to a
 * clutch or the winch, with how far it is out and whether it is held. A tap chooses it.
 */
function createOverview(side: Side, choose: (key: string) => void) {
  const element = el('div', {
    class: 'station-overview',
    'data-testid': `station-overview-${side}`,
  });
  let stage = -1;
  let tiles: { refresh(state: AppState): void }[] = [];
  const build = (state: AppState) => {
    stage = state.gennaker.stage;
    const specs = shownTailSpecs(state.gennaker.stage).filter(
      (spec) => spec.station === side && spec.controlId !== null,
    );
    tiles = [];
    element.replaceChildren(
      ...specs.map((spec) => {
        const id = spec.controlId as ControlId;
        const range = controlSpec(id);
        const value = el('span', { class: 'overview-value' });
        const held = el('span', { class: 'overview-held' });
        const fill = el('span', { class: 'console-line-fill' });
        const tile = el(
          'button',
          { type: 'button', class: 'overview-tile', 'data-line': spec.key },
          [
            ropeTick(spec.ropeId),
            el('span', { class: 'overview-name' }, [part(spec.ropeId)?.name ?? spec.label]),
            value,
            held,
            el('span', { class: 'console-line-bar', 'aria-hidden': 'true' }, [fill]),
          ],
        );
        tile.addEventListener('click', () => choose(spec.key));
        tiles.push({
          refresh: (now) => {
            const at = now.controls[id];
            const open = isOpen(now.realistic, spec);
            setText(value, `${Math.round(at)} %`);
            setText(held, spec.clutch ? t(open ? 'real.clutch.open' : 'real.clutch.closed') : '');
            fill.style.width = `${Math.round(((at - range.min) / (range.max - range.min)) * 100)}%`;
          },
        });
        return tile;
      }),
    );
  };
  return {
    element,
    refresh(state: AppState, shown: boolean) {
      element.hidden = !shown;
      if (!shown) return;
      if (state.gennaker.stage !== stage) build(state);
      for (const tile of tiles) tile.refresh(state);
    },
  };
}

/**
 * The content of the port or starboard block (9.4, 9.4a). Easy ropes: a row for each line on this
 * side. Realistic ropes: where the captain is, the station card (the compact drawing and, beside
 * it, the tools); anywhere else a read-only list and a "Walk to {side}" button. On a narrow
 * console the two sides share the block through tabs (9.4a).
 */
export function createConsoleLines(
  store: Store,
  side: Side,
  openEntry: (id: string) => void = () => undefined,
): HTMLElement {
  const tabs = el('div', { class: 'console-tabs', role: 'tablist' });
  const tabButtons = {
    port: el('button', {
      type: 'button',
      role: 'tab',
      class: 'console-tab',
      'data-testid': 'lines-tab-port',
    }),
    starboard: el('button', {
      type: 'button',
      role: 'tab',
      class: 'console-tab',
      'data-testid': 'lines-tab-starboard',
    }),
  } as const;
  tabs.append(tabButtons.port, tabButtons.starboard);

  const list = el('div', { class: 'console-lines-list', 'data-testid': `lines-list-${side}` });
  const easy = el('div', { class: 'console-lines-easy' }, [list]);
  const root = el('div', { class: 'console-lines', 'data-side': side }, [tabs, easy]);

  // Easy ropes: the rows follow the gennaker's rigging stage.
  let rows: Row[] = [];
  let rowKeys = '';
  const buildRows = (state: AppState) => {
    const entries = linesOfSide(side, boat, state.gennaker.stage);
    const keys = entries.map((entry) => entry.key).join(',');
    if (keys === rowKeys) return;
    rowKeys = keys;
    rows = entries.map((entry) => createRow(store, entry, side, sidesOfEntry(entry).length > 1));
    list.replaceChildren(...rows.map((row) => row.element));
  };

  // Realistic ropes, away: the read-only list and the walk button.
  const awayList = el('div', { class: 'console-away-list', 'data-testid': `away-list-${side}` });
  const walk = el('button', {
    type: 'button',
    class: 'station-walk',
    'data-testid': `station-walk-${side}`,
    // Outlined when a clutch or winch of this side is needed and the captain is elsewhere (11.4).
    'data-target': `walk:${side}`,
  });
  walk.addEventListener('click', () =>
    store.dispatch({ type: 'realistic', action: { type: 'station', station: side } }),
  );
  const away = el('div', { class: 'console-lines-away' }, [awayList, walk]);
  let awayRows: ReturnType<typeof createAwayRow>[] = [];
  let awayKeys = '';
  const buildAway = (state: AppState) => {
    const entries = linesOfSide(side, boat, state.gennaker.stage);
    const keys = entries.map((entry) => entry.key).join(',');
    if (keys === awayKeys) return;
    awayKeys = keys;
    awayRows = entries.map((entry) => createAwayRow(entry, side));
    awayList.replaceChildren(...awayRows.map((row) => row.element));
  };

  // Realistic ropes, here: the compact drawing and the tools beside it.
  const stage = el('div', { class: 'console-station-stage' });
  const toolsHost = el('div', { class: 'console-station-tools' });
  const station = el('div', { class: 'console-station', 'data-testid': `station-card-${side}` }, [
    stage,
    toolsHost,
  ]);
  root.append(away, station);
  const wanted = hasFeature('winches');
  let tools: Shared | null = null;
  if (wanted) {
    tools = sharedFor(store, openEntry);
    tools.hosts[side] = toolsHost;
    if (tools.lastSide === side) toolsHost.append(tools.tools.element);
  }
  const overview = createOverview(side, (key) => tools?.tools.select(key));
  if (wanted) toolsHost.append(overview.element);
  let drawing: StationDrawing | null = null;
  let leadsDrawn = leadsShown(store.getState().gennaker.stage);
  const drawIn = () => {
    if (!tools) return;
    const next = createCompactStation(store, side, {
      onSelect: (key) => tools?.tools.select(key),
    });
    if (drawing) drawing.element.replaceWith(next.element);
    else stage.append(next.element);
    drawing = next;
  };
  if (wanted) drawIn();

  const sides = (state: AppState) => ({
    here: atLineStation(state) === side,
    real: wanted && realisticLines(state),
  });
  const refresh = (state: AppState) => {
    const { here, real } = sides(state);
    easy.hidden = real;
    away.hidden = !real || here;
    station.hidden = !real || !here;
    root.dataset.mode = !real ? 'easy' : here ? 'station' : 'away';

    // The tabs of a narrow console: the one that shows is the side the captain is at (9.4a).
    const shown = tools ? tools.tab : 'port';
    root.dataset.tabOff = String(shown !== side);
    const stationNow = atLineStation(state);
    for (const key of ['port', 'starboard'] as const) {
      const text = t(`real.station.${key}` as StringKey);
      const label = real && stationNow === key ? t('lines.here', { side: text }) : text;
      setText(tabButtons[key], label);
      tabButtons[key].setAttribute('aria-selected', String(shown === key));
      tabButtons[key].tabIndex = shown === key ? 0 : -1;
    }
    if (!real) {
      buildRows(state);
      for (const row of rows) row.refresh(state);
      return;
    }
    // The sheets arrive on the winches' drawings as the sail is rigged (M107).
    if (leadsShown(state.gennaker.stage) !== leadsDrawn) {
      leadsDrawn = !leadsDrawn;
      drawIn();
    }
    if (here) {
      const chosen = tools ? tools.tools.selected() : null;
      drawing?.refresh(state, chosen);
      const none = chosen === null;
      station.dataset.empty = String(none);
      overview.refresh(state, none);
      return;
    }
    buildAway(state);
    for (const row of awayRows) row.refresh(state);
    const moving = state.realistic.walk;
    const text = moving
      ? walkText(moving)
      : t('lines.walkTo', { side: t(`real.station.${side}` as StringKey) });
    setText(walk, text);
    walk.setAttribute('aria-label', text);
  };
  const showTab = (key: Side) => {
    if (!tools) return;
    tools.tab = key;
    for (const listener of tools.listeners) listener();
  };
  for (const key of ['port', 'starboard'] as const) {
    tabButtons[key].addEventListener('click', () => showTab(key));
    // The tabs pattern: arrows (and Home, End) move to the other tab and focus it.
    tabButtons[key].addEventListener('keydown', (event) => {
      const target =
        event.key === 'ArrowLeft' || event.key === 'Home'
          ? 'port'
          : event.key === 'ArrowRight' || event.key === 'End'
            ? 'starboard'
            : null;
      if (!target) return;
      event.preventDefault();
      showTab(target);
      root.ownerDocument
        .querySelector<HTMLElement>(`[data-tab-off="false"] [data-testid="lines-tab-${target}"]`)
        ?.focus();
    });
  }
  const again = () => refresh(store.getState());
  tools?.listeners.add(again);
  store.subscribe(refresh);
  refresh(store.getState());

  // Keep the selected row in view in a block that scrolls.
  let lastSelection = store.getState().selection;
  store.subscribe((state) => {
    if (state.selection === lastSelection) return;
    lastSelection = state.selection;
    rows
      .find((row) => row.element.classList.contains('is-selected'))
      ?.element.scrollIntoView?.({
        block: 'nearest',
      });
  });
  return root;
}
