import { capsized, type AppState, type Store } from '../app/store';
import { SAIL_CONTROLS, zoneInput, type TrimZones } from '../app/trimZones';
import { boat, hasFeature, type BoatData } from '../model/boat';
import { SHEET_CONTROL_IDS, snapControl, type ControlId } from '../model/controls';
import { entryFor, panelEntries, type PanelEntry } from '../model/panelEntries';
import { isOpen, tailSpecs, winchOf } from '../model/realistic';
import { speedWith, type ZoneSheet } from '../model/trimZone';
import { barFraction, dragBar } from './barDrag';
import { el } from './dom';
import { part, t, type StringKey } from './i18n';
import { controlView } from './ropeControls';
import { alertsFor, walkText } from './realisticPanel';
import { ropeCss } from './ropeColours';
import { createStationCard, type StationCard } from './stationCard';
import { createZoneMark, zoneText } from './zoneMark';
import { shortLineName } from './stationSay';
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

/** So long the mouse rests on − or + before the look ahead shows, ms. */
const REST_MS = 300;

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
 * What the two blocks share: in Realistic ropes the one station card, which stands in the block of
 * the side the captain works at (16.2); on a narrow console the tab that shows (the side the
 * captain is at, otherwise the owner's last choice).
 */
interface Shared {
  card: StationCard;
  hosts: Partial<Record<Side, HTMLElement>>;
  /** The side the captain last stood at (port at load). */
  lastSide: Side;
  /** The tab that shows on a narrow console. */
  tab: Side;
  listeners: Set<() => void>;
}

const shared = new WeakMap<Store, Shared>();

function sharedFor(store: Store, openEntry: (id: string) => void, zones: TrimZones | null): Shared {
  let found = shared.get(store);
  if (found) return found;
  const next: Shared = {
    card: createStationCard(store, openEntry, zones),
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
    if (host && next.card.element.parentElement !== host) host.append(next.card.element);
    next.card.setSide(next.lastSide);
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
  buttons: HTMLButtonElement[];
  refresh(state: AppState): void;
  /** Shows the line's short name where the whole one has no room, and the whole one again. */
  fitName(): void;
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

function createRow(
  store: Store,
  entry: PanelEntry,
  side: Side,
  twoSided: boolean,
  zones: TrimZones | null,
): Row {
  const id = entry.controlId as ControlId;
  const rope = ropeOnSide(entry, side);
  const view = controlView(id);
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
  const full = part(rope)?.name ?? label;
  const name = el('button', { type: 'button', class: 'console-line-name' }, [full]);
  name.addEventListener('click', () => store.dispatch({ type: 'select', partId: rope }));
  const value = el('span');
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
  // The bar is dragged with the mouse or a finger; − and + do the same from the keyboard.
  const track = el('span', { class: 'console-line-track' }, [
    el('span', { class: 'console-line-fill' }),
  ]);
  // A mouse resting on − or + shows where the press leads: the knob's next place and the speed (M139).
  const ghost = el('span', { class: 'console-line-ghost', hidden: '' });
  const ahead = el('span', { class: 'console-line-ahead' });
  let resting: 1 | -1 | null = null;
  let aheadFor = '';
  const lookAhead = (state: AppState) => {
    const next =
      resting === null
        ? null
        : snapControl(id, state.controls[id] + resting * state.settings.step, state.settings.step);
    const input =
      next === null || next === state.controls[id] || (zones?.now().possibleKn ?? null) === null
        ? null
        : zoneInput(state);
    ghost.hidden = input === null;
    if (next === null || input === null) {
      setText(ahead, '');
      aheadFor = '';
      return;
    }
    // Worked out again for another setting of any rope, wind or course, not for every wave.
    const key = [
      next,
      Math.round(input.twsKn),
      Math.round(input.windDirDeg - input.headingDeg),
      ...SAIL_CONTROLS.map((rope) => Math.round(input.controls[rope])),
    ];
    if (key.join() === aheadFor) return;
    aheadFor = key.join();
    ghost.style.setProperty('--at', barFraction(id, next).toFixed(3));
    setText(ahead, t('trim.ahead', { kn: speedWith(input, id as ZoneSheet, next).toFixed(1) }));
  };
  if (id === 'ctl_mainsheet' || id === 'ctl_jib_sheet') {
    for (const [button, direction] of [
      [less, -1],
      [more, 1],
    ] as const) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      button.addEventListener('pointerenter', (event) => {
        if (event.pointerType !== 'mouse') return;
        timer = setTimeout(() => {
          resting = direction;
          lookAhead(store.getState());
        }, REST_MS);
      });
      button.addEventListener('pointerleave', () => {
        clearTimeout(timer);
        resting = null;
        lookAhead(store.getState());
      });
    }
  }
  // The green zone of a sheet (M138), behind the bar, and the same in words.
  const zone = createZoneMark(zones, id);
  const zoneWords = el('span', { class: 'visually-hidden' });
  const bar = el('span', { class: 'console-line-bar', 'aria-hidden': 'true' }, [
    zone.element,
    track,
    ghost,
    el('span', { class: 'console-line-knob' }),
  ]);
  const element = el(
    'div',
    {
      class: 'console-line',
      'data-testid': testid,
      'data-control': id,
      'data-target': `control:${id}`,
      'data-rope-line': rope,
    },
    [
      ropeTick(rope),
      name,
      el('span', { class: 'console-line-value' }, [value, ahead]),
      el('span', { class: 'console-line-steps' }, [less, more]),
      bar,
      zoneWords,
    ],
  );
  // The Learn mode with Realistic ropes shows the values but moves nothing (6.3); a boat over
  // cannot be trimmed.
  const lockedIn = (state: AppState) =>
    capsized(state) || (state.settings.ropesMode === 'realistic' && state.appMode === 'learn');
  dragBar(bar, track, id, {
    locked: () => lockedIn(store.getState()),
    value: () => store.getState().controls[id],
    set: (next) => store.dispatch({ type: 'setControls', values: { [id]: next } }),
    tap: () => name.click(),
  });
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
    bar.style.setProperty('--at', barFraction(id, now).toFixed(3));
    const green = zone.refresh(element, now);
    setText(zoneWords, green ? zoneText(green) : '');
    if (resting !== null) lookAhead(state);
    const selected = entryFor(state.selection)?.key === entry.key;
    element.classList.toggle('is-selected', selected);
    name.setAttribute('aria-pressed', String(selected));
    const locked = lockedIn(state);
    less.disabled = locked;
    more.disabled = locked;
    bar.classList.toggle('is-locked', locked);
  };
  const fitName = () => {
    if (name.clientWidth === 0) return;
    const short = shortNameOf(entry, side);
    const cut = () => name.scrollWidth > name.clientWidth;
    name.classList.remove('is-tight');
    setText(name, full);
    name.removeAttribute('aria-label');
    name.removeAttribute('title');
    if (!cut()) return;
    setText(name, short);
    name.setAttribute('aria-label', full);
    name.title = full;
    // The longest Russian ones, in the narrowest wide window: a size smaller.
    if (cut()) name.classList.add('is-tight');
  };
  return { entry, element, name, value, buttons: [less, more], refresh, fitName };
}

/** The tick in the rope's own colour, the same as in the 3D view. */
function ropeTick(rope: string): HTMLElement {
  const tick = el('span', { class: 'rope-tick', 'aria-hidden': 'true' });
  tick.style.background = ropeCss(rope) ?? 'var(--console-muted)';
  return tick;
}

/** The short name of an entry's line on a side; the whole one if it has none. */
function shortNameOf(entry: PanelEntry, side: Side): string {
  const id = entry.controlId as ControlId;
  if (id === 'ctl_main_furl') return t('lines.short.mainFurl');
  const tail = hasFeature('winches')
    ? tailSpecs().find((spec) => spec.station === side && spec.controlId === id)
    : undefined;
  if (tail) return shortLineName(tail.key);
  return part(ropeOnSide(entry, side))?.name ?? t(controlView(id).name);
}

/**
 * One read-only row of the list a side shows while the captain is away: the short name (the list can
 * be 176 px wide), whether the line is on the winch or its clutch is open, and the value.
 */
function createAwayRow(entry: PanelEntry, side: Side) {
  const id = entry.controlId as ControlId;
  const tails = tailSpecs().filter((spec) => spec.station === side && spec.controlId === id);
  const name = el('span', { class: 'console-away-name' }, [shortNameOf(entry, side)]);
  const held = el('span', { class: 'console-away-held' });
  const value = el('span', { class: 'console-away-value' });
  const element = el(
    'div',
    {
      class: 'console-away-row',
      'data-control': id,
      'data-rope-line': ropeOnSide(entry, side),
    },
    [ropeTick(ropeOnSide(entry, side)), name, held, value],
  );
  return {
    element,
    refresh: (state: AppState) => {
      const real = state.realistic;
      const onWinch = tails.some((spec) => winchOf(real, spec.key) !== null);
      const open = tails.some((spec) => spec.clutch && isOpen(real, spec));
      setText(held, onWinch ? t('lines.onWinch') : open ? t('lines.open') : '');
      setText(value, `${Math.round(state.controls[id])} %`);
    },
  };
}

/**
 * The content of the port or starboard block (9.4, 16.2). Easy ropes: a row for each line on this
 * side. Realistic ropes: where the captain is, the station card (`stationCard.ts`); anywhere else
 * a read-only list and a "Walk to {side}" button. On a narrow console the two sides share the
 * block through tabs (9.4a).
 */
export function createConsoleLines(
  store: Store,
  side: Side,
  openEntry: (id: string) => void = () => undefined,
  zones: TrimZones | null = null,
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
    rows = entries.map((entry) =>
      createRow(store, entry, side, sidesOfEntry(entry).length > 1, zones),
    );
    list.replaceChildren(...rows.map((row) => row.element));
    fitNames();
  };
  // A name is measured again when the block's width changes.
  const fitNames = () => {
    for (const row of rows) row.fitName();
  };
  if (typeof ResizeObserver !== 'undefined') {
    let width = -1;
    new ResizeObserver(() => {
      if (list.clientWidth === width) return;
      width = list.clientWidth;
      fitNames();
    }).observe(list);
  }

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

  // Realistic ropes, here: the station card.
  const station = el('div', {
    class: 'console-station',
    role: 'group',
    'data-testid': `station-card-${side}`,
  });
  root.append(away, station);
  const wanted = hasFeature('winches');
  let both: Shared | null = null;
  if (wanted) {
    both = sharedFor(store, openEntry, zones);
    both.hosts[side] = station;
    if (both.lastSide === side) station.append(both.card.element);
  }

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
    const shown = both ? both.tab : 'port';
    root.dataset.tabOff = String(shown !== side);
    const stationNow = atLineStation(state);
    const alerts = real ? alertsFor(state) : [];
    for (const key of ['port', 'starboard'] as const) {
      const text = t(`real.station.${key}`);
      const label = real && stationNow === key ? t('lines.here', { side: text }) : text;
      // A line that runs out on the side that does not show: the tab says so.
      const alert = alerts.find((candidate) => candidate.station === key);
      setText(tabButtons[key], alert ? `${label} !` : label);
      if (alert) tabButtons[key].setAttribute('aria-label', `${label} ! ${alert.text}`);
      else tabButtons[key].removeAttribute('aria-label');
      tabButtons[key].classList.toggle('is-alert', alert !== undefined);
      tabButtons[key].setAttribute('aria-selected', String(shown === key));
      tabButtons[key].tabIndex = shown === key ? 0 : -1;
    }
    if (!real) {
      buildRows(state);
      for (const row of rows) row.refresh(state);
      return;
    }
    if (here) {
      station.setAttribute('aria-label', linesTitle(side, state));
      return;
    }
    buildAway(state);
    for (const row of awayRows) row.refresh(state);
    const moving = state.realistic.walk;
    const name = t(`real.station.${side}`);
    const alert = !moving && alerts.some((candidate) => candidate.station === side);
    const text = moving
      ? walkText(moving)
      : t(alert ? 'real.walkAlert' : 'lines.walkTo', { side: name });
    setText(walk, text);
    walk.classList.toggle('is-alert', alert);
    walk.setAttribute('aria-label', text);
  };
  const showTab = (key: Side) => {
    if (!both) return;
    both.tab = key;
    for (const listener of both.listeners) listener();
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
  both?.listeners.add(again);
  store.subscribe(refresh);
  zones?.onChange(again);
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
