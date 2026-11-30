import { capsized, type AppState, type Store } from '../app/store';
import { boat, hasFeature, type BoatData } from '../model/boat';
import { controlSpec, SHEET_CONTROL_IDS, snapControl, type ControlId } from '../model/controls';
import { entryFor, panelEntries, type PanelEntry } from '../model/panelEntries';
import { leadsShown } from '../model/realistic';
import { el } from './dom';
import { part, t, type StringKey } from './i18n';
import { controlView } from './ropeControls';
import { createRealisticTools, walkText } from './realisticPanel';
import { createStationDrawing, type StationDrawing } from './stationDrawing';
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
  return bank ? `${name} · ${t('lines.bank')} ${bank.key.toUpperCase()}` : name;
}

/** True if the block of this side has anything to show on this boat. */
export function sideHasLines(side: Side): boolean {
  return linesOfSide(side, boat, 4).length > 0;
}

/**
 * What the two blocks share in Realistic ropes: one set of tools (the selected line's strip, the
 * handle, the alerts), which stands in the block of the side the captain works at (9.8a.1), and the
 * one clutch selection the drawings and the tools agree on.
 */
interface Shared {
  tools: ReturnType<typeof createRealisticTools>;
  hosts: Partial<Record<Side, HTMLElement>>;
  /** The side the captain last stood at (port at load). */
  lastSide: Side;
}

const shared = new WeakMap<Store, Shared>();

function sharedFor(store: Store, openEntry: (id: string) => void): Shared {
  let found = shared.get(store);
  if (found) return found;
  const next: Shared = {
    tools: createRealisticTools(store, openEntry),
    hosts: {},
    lastSide: 'port',
  };
  const seat = (state: AppState) => {
    const real = state.realistic;
    if ((real.station === 'port' || real.station === 'starboard') && real.walk === null) {
      next.lastSide = real.station;
    }
    const host = next.hosts[next.lastSide];
    if (host && next.tools.element.parentElement !== host) host.append(next.tools.element);
    next.tools.element.hidden = !realisticLines(state);
  };
  store.subscribe(seat);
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

function createRow(store: Store, entry: PanelEntry, side: Side, twoSided: boolean): Row {
  const id = entry.controlId as ControlId;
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
    part(entry.selectId)?.name ?? label,
  ]);
  name.addEventListener('click', () => store.dispatch({ type: 'select', partId: entry.selectId }));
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
  const element = el('div', { class: 'console-line', 'data-testid': testid, 'data-control': id }, [
    name,
    value,
    el('span', { class: 'console-line-steps' }, [less, more]),
    el('span', { class: 'console-line-bar', 'aria-hidden': 'true' }, [fill]),
  ]);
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

/**
 * The content of the port or starboard block (9.4): in Easy ropes a row for each line on this
 * side; in Realistic ropes the station's drawing, covered by a "walk here" button while the
 * captain is elsewhere, and (in the block he works at) the tools.
 */
export function createConsoleLines(
  store: Store,
  side: Side,
  openEntry: (id: string) => void = () => undefined,
): HTMLElement {
  const list = el('div', { class: 'console-lines-list', 'data-testid': `lines-list-${side}` });
  const easy = el('div', { class: 'console-lines-easy' }, [list]);
  const root = el('div', { class: 'console-lines', 'data-side': side }, [easy]);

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

  // Realistic ropes: the station's drawing, the walk layer and the tools' place.
  let drawing: StationDrawing | null = null;
  let leadsDrawn = leadsShown(store.getState().gennaker.stage);
  const real = el('div', { class: 'console-lines-real' });
  const stage = el('div', { class: 'console-lines-stage' });
  const walkLayer = el(
    'button',
    {
      type: 'button',
      class: 'station-walk',
      'data-testid': `station-walk-${side}`,
      hidden: '',
    },
    [],
  );
  walkLayer.addEventListener('click', () =>
    store.dispatch({ type: 'realistic', action: { type: 'station', station: side } }),
  );
  real.append(stage);
  const wanted = hasFeature('winches');
  let tools: Shared | null = null;
  if (wanted) {
    root.append(real);
    tools = sharedFor(store, openEntry);
    tools.hosts[side] = root;
  }
  const drawIn = () => {
    if (!tools) return;
    const next = createStationDrawing(store, side as 'port' | 'starboard', {
      onSelect: (key) => tools?.tools.select(key),
    });
    if (drawing) drawing.element.replaceWith(next.element);
    else stage.prepend(next.element);
    drawing = next;
  };
  if (wanted) {
    drawIn();
    stage.append(walkLayer);
  }

  const refresh = (state: AppState) => {
    const onReal = wanted && realisticLines(state);
    easy.hidden = onReal;
    real.hidden = !onReal;
    if (!onReal) {
      buildRows(state);
      for (const row of rows) row.refresh(state);
      return;
    }
    // The sheets arrive on the winches' drawings as the sail is rigged (M107).
    if (leadsShown(state.gennaker.stage) !== leadsDrawn) {
      leadsDrawn = !leadsDrawn;
      drawIn();
    }
    const walk = state.realistic.walk;
    const away = state.realistic.station !== side || walk !== null;
    walkLayer.hidden = !away;
    if (away) {
      const text = walk
        ? walkText(walk)
        : t('lines.walkTo', { side: t(`real.station.${side}` as StringKey) });
      setText(walkLayer, text);
      walkLayer.setAttribute('aria-label', text);
    }
    const here = state.realistic.station === side;
    drawing?.refresh(state, here && tools ? tools.tools.selected() : null);
  };
  store.subscribe(refresh);
  refresh(store.getState());

  // The raised tools sit beside the drawing in a wide block, otherwise above the block.
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      root.dataset.beside = String(root.clientWidth >= BESIDE_MIN_PX);
    }).observe(root);
  }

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

/** A block at least this wide holds the tools beside the drawing (CSS px). */
const BESIDE_MIN_PX = 420;
