import { modeFor, sailingInPlace } from '../app/activity';
import type { PhoneLimits } from '../app/phoneLimits';
import type { RunRecorder } from '../app/runRecorder';
import type { AppState, Store } from '../app/store';
import { modesForBoat } from '../app/appMode';
import { boat, boatId, hasFeature, isDinghy } from '../model/boat';
import { entryFor } from '../model/panelEntries';
import { createAnchorPanel } from './anchorPanel';
import { createSteeringPanel } from './autopilotPanel';
import { BLOCK_IDS, type ConsoleView } from './console';
import { conditionsSetupOn, onConditionsSetupChange } from './conditionsWidget';
import { linesTitle, sideHasLines } from './consoleLines';
import type { ConsoleMenu } from './consoleMenu';
import { el } from './dom';
import { t } from './i18n';
import type { LayoutShell } from './layout';
import { createLearnTab } from './learnTab';
import {
  layoutOrder,
  SECTION_IDS,
  SECTION_TITLES,
  aloneOnTab,
  consolePlace,
  layoutKindOf,
  sectionAvailable,
  tabOf,
  type BlockId,
  type LayoutKind,
  type SectionId,
} from './modes';
import type { ChipCard } from './chipCard';
import { createPanelTabs, placeOf, type PanelTab, type PlaceTab } from './panelTabs';
import { createExercisePanel } from './exercisePanel';
import { createGoalPanel } from './goalPanel';
import { createDinghyPanel } from './dinghyPanel';
import { createEnginePanel } from './enginePanel';
import { createHarbourPanel } from './harbourPanel';
import { createPlacePanel } from './placePanel';
import { createQuickRow } from './quickRow';
import { createRopesTab, revealRopeStrip } from './ropesTab';
import { createSailCard } from './sailCard';
import { createSailsPanel } from './sailsPanel';
import { createStatusPanel } from './statusPanel';
import { createSection, type SectionView } from './sections';
import { createThrusterPanel } from './thrusterPanel';
import type { Sheet } from './sheet';
import type { SheetHeight } from './sheetGeometry';
import { createWindPanel } from './windPanel';

/**
 * The panel (the sheet on a phone, PHASE5_SPEC 7.5, 8.5): a list of sections that fold: Mode
 * (first), Ropes, Sails, Autopilot, Engine, Conditions (the old Wind tab), Learn, (M42) Place,
 * (M46) Anchor, (M33) Harbour gear and Settings (last). Mode and Settings are on the phone only
 * (M51, M52); elsewhere their chips open cards. The mode (modes.ts) decides their order. On a
 * phone (M170) the three places at the sheet's foot (panelTabs.ts) decide which sections show
 * (`tabOf` in modes.ts). Since M35 all
 * start folded (so every title is on screen) and one opens at a time per column: the headers
 * stay above and below the open section, whose body scrolls on its own. Each section is built
 * once and never copied. Elsewhere the mode, the settings and the camera are in the chip row
 * (PHASE5_SPEC 6.4).
 * Selecting a rope or the wheel anywhere (3D view, link) shows it in the Ropes section.
 */
export interface Panel {
  /** Opens a section, raises a peek sheet to half, and scrolls the section to the top of the panel body. */
  showSection(id: SectionId): void;
  /** True if the section is open, available, and not at peek (PHASE5_SPEC 3.1). */
  shows(id: SectionId): boolean;
  /** setAppMode('learn'), openLearn(id), then showSection('learn'). */
  openLearnEntry(id: string): void;
  /** openLearn(id), then showSection('learn'): the mode and the places of the sections stay as they are (M36: the alert history's "?"). */
  showLearnEntry(id: string): void;
  /** The phone's Boat is the place shown (M171). */
  onBoat(): boolean;
  /** The phone's gear (M170), for the top line. */
  readonly gear: HTMLElement;
  /** Runs after a section opens or folds, the mode changes, the sheet changes height, or the layout changes. */
  onChange(listener: () => void): void;
}

/**
 * M53: the wheel (the rudder, or one of its two fittings) is selected; the section that shows it:
 * the Helm section with Realistic ropes, the Steering section (owner, PR 144) with Easy ropes.
 */
function wheelSection(state: AppState): 'helm' | 'autopilot' | null {
  if (entryFor(state.selection)?.controlId !== 'ctl_rudder') return null;
  return state.settings.ropesMode === 'realistic' ? 'helm' : 'autopilot';
}

/** Scrolls the section's body to its top (the open section is the only part of a column that scrolls). */
export function scrollToSection(element: HTMLElement): void {
  const content = element.querySelector<HTMLElement>('.section-body');
  if (content && element.offsetParent !== null) content.scrollTop = 0;
}

export function createPanel(
  host: HTMLElement,
  store: Store,
  sheet: Sheet,
  layout: LayoutShell,
  settingsContent: HTMLElement,
  modePicker: HTMLElement,
  cards: { mode: ChipCard; settings: ChipCard },
  /** What opens again after a reload: Settings (a new language) or Location (a new area). */
  reopen: 'settings' | 'place' | null,
  consoleParts: { console: ConsoleView; menu: ConsoleMenu },
  /** M164, M165: the finished run's picture, and the speed picture in the Sails section. */
  pictures: { recorder: RunRecorder; speedPicture: HTMLElement },
  /** Sail to, Choose on the map: opens the map and starts picking (M130). */
  onPickOnMap: () => void,
  /** M171: the part's card and the quiz, both built after the panel. */
  boatParts: { pick(id: string): void; drawn(id: string): boolean; quiz(): void },
  /** M174: what the phone switched off, for a line in its Sail card. */
  limits: PhoneLimits,
): Panel {
  const body = el('div', { class: 'panel-body panel-scroll' });
  const tabs = createPanelTabs(store);
  sheet.tabs.append(tabs.element);
  /** M51, M170: the section of the Sail place (or of a loaded exercise) that was open last. */
  let lastOpen: SectionId | null = null;
  const listeners: (() => void)[] = [];
  const changed = () => listeners.forEach((listener) => listener());

  const openLearnEntry = (id: string) => {
    store.dispatch({ type: 'setAppMode', mode: 'learn' });
    store.dispatch({ type: 'openLearn', id });
    showSection('learn');
  };

  const showLearnEntry = (id: string) => {
    store.dispatch({ type: 'openLearn', id });
    showSection('learn');
  };

  const built: Record<SectionId, { content: HTMLElement[]; explain: boolean }> = {
    mode: { content: [modePicker], explain: false },
    goal: { content: createGoalPanel(store, onPickOnMap), explain: false },
    exercises: {
      content: createExercisePanel(
        store,
        { showSection },
        () => layoutKindOf(layout.viewport()),
        sheet,
        pictures.recorder,
      ),
      explain: true,
    },
    ropes: { content: createRopesTab(store, openLearnEntry), explain: true },
    dinghy: { content: createDinghyPanel(store), explain: true },
    // The console's wheel block is the helm; a phone has no Realistic lines (M174).
    helm: { content: [], explain: false },
    sails: { content: [createSailsPanel(store), pictures.speedPicture], explain: true },
    autopilot: { content: createSteeringPanel(store), explain: false },
    engine: { content: [createEnginePanel(store), createThrusterPanel(store)], explain: true },
    conditions: { content: createWindPanel(store), explain: true },
    learn: {
      content: createLearnTab(store, () => showSection('ropes'), sheet, {
        ...boatParts,
        onPhone: () => layoutKindOf(layout.viewport()) === 'stacked',
      }),
      explain: false,
    },
    place: { content: createPlacePanel(store), explain: true },
    anchor: { content: createAnchorPanel(store), explain: true },
    harbour: { content: createHarbourPanel(store), explain: true },
    status: { content: createStatusPanel(store, showLearnEntry), explain: true },
    settings: { content: [settingsContent], explain: false },
  };
  const sections = new Map<SectionId, SectionView>();
  for (const id of SECTION_IDS) {
    const { content, explain } = built[id];
    const section = createSection(id, t(SECTION_TITLES[id]), content, explain);
    // After the section's own handler has folded or opened it.
    section.element.querySelector('.section-toggle')?.addEventListener('click', () => {
      if (!section.isOpen() && lastOpen === id) lastOpen = null;
      if (section.isOpen()) {
        openOnly(id);
        // M53: opening the Helm section by its title walks to the helm (code that shows it does not).
        if (id === 'helm' && store.getState().realistic.station !== 'helm') {
          store.dispatch({ type: 'realistic', action: { type: 'station', station: 'helm' } });
        }
        // At half height the folded titles leave an open section about 100 px: a tapped title
        // raises the sheet (selections and links keep the height, so the 3D view stays in sight).
        if (layoutKind === 'stacked' && sheet.height() === 'half') sheet.setHeight('full');
      }
      changed();
    });
    sections.set(id, section);
  }

  createQuickRow(sheet.head, store, sheet);
  host.append(body);
  // The bar with the places stands at the sheet's foot, under what they show.
  host.append(sheet.tabs);
  const { console: consoleView, menu } = consoleParts;
  menu.onChange(() => changed());
  // For the browser checks: where a section is on the console layout (read-only).
  (window as unknown as Record<string, unknown>).__sailPanel = {
    placeOf: (id: SectionId) => consolePlace(id, store.getState().settings.ropesMode),
  };

  // M174: Sail has a card of its own, as tall as what it shows.
  const sailCard = createSailCard(store, sheet, limits);
  host.insertBefore(sailCard.element, sheet.tabs);
  const syncSail = () =>
    sailCard.setShown(
      layoutKind === 'stacked' && tabs.current() === 'sail' && store.getState().exercise === null,
    );

  /** The heights the places open at: the boat in view, the list as tall as it goes. */
  const OPENS_AT: Record<PlaceTab, SheetHeight> = { boat: 'peek', practise: 'full', sail: 'half' };
  let beforeSettings: SheetHeight = 'half';

  /** M171: with Boat open and no entry read, the head of its list shows at the lowest height. */
  const syncList = () =>
    sheet.setList(tabs.current() === 'boat' && store.getState().learn === null);
  listeners.push(syncList);
  listeners.push(syncSail);

  const layoutKindNow = (): LayoutKind => layoutKindOf(layout.viewport());
  let layoutKind = layoutKindNow();

  /** M51: the tab state of the body (`data-tab`, which CSS reads, and the tabpanel's label). */
  function syncBody(tab: PanelTab): void {
    body.dataset.tab = tab;
    if (layoutKind === 'stacked') {
      body.setAttribute('role', 'tabpanel');
      body.setAttribute('aria-labelledby', `panel-tab-${tab}`);
    } else {
      body.removeAttribute('role');
      body.removeAttribute('aria-labelledby');
    }
  }
  body.id = 'panel-body';
  syncBody(tabs.current());

  /**
   * Puts each section where the layout says. On the console layout (PHASE_CONSOLE_SPEC 7.4) a
   * section goes into its block of the band or its drawer's pane (`consolePlace`), in the mode's
   * order, and stays open; a section with no place there is taken out of the page. On a phone
   * everything is in one list, in the mode's order. Moves the elements, never rebuilds them, and
   * keeps the focus where it was.
   */
  function place(state: AppState): void {
    const order = layoutOrder(state);
    const onConsole = layoutKind === 'console';
    const elementOf = (id: SectionId) => sections.get(id)?.element as HTMLElement;
    const focused = document.activeElement;
    const focusedInside =
      focused instanceof HTMLElement &&
      focused !== document.body &&
      SECTION_IDS.some((id) => elementOf(id).contains(focused));

    // M52: the mode picker and the settings are built once. A phone shows them in the Mode and
    // Settings sections (its tabs); elsewhere the cards of the mode chip and the gear hold them.
    const stacked = layoutKind === 'stacked';
    const home = (id: 'mode' | 'settings', card: ChipCard) =>
      stacked ? elementOf(id).querySelector<HTMLElement>('.section-body') : card.body;
    for (const [content, target] of [
      [modePicker, home('mode', cards.mode)],
      [settingsContent, home('settings', cards.settings)],
    ] as const) {
      if (target && content.parentElement !== target) target.append(content);
    }
    if (onConsole) {
      const ropes = state.settings.ropesMode;
      const inBlock = new Map<BlockId, SectionId[]>();
      for (const id of order) {
        const spot = consolePlace(id, ropes);
        if (spot && 'block' in spot)
          inBlock.set(spot.block, [...(inBlock.get(spot.block) ?? []), id]);
        else if (spot && 'drawer' in spot) menu.pane(spot.drawer).append(elementOf(id));
        // M120: a block of its own (wheel, engine) shows what the section showed.
        else elementOf(id).remove();
        if (spot) sections.get(id)?.setOpen(true);
      }
      for (const block of BLOCK_IDS) {
        const ids = inBlock.get(block) ?? [];
        const slot = consoleView.slot(block);
        // M122: the harbour block holds the harbour section, then the anchor (10.8a, item 3).
        const ordered =
          block === 'harbour'
            ? [...ids].sort((a, b) => Number(a === 'anchor') - Number(b === 'anchor'))
            : ids;
        const host = slot.querySelector<HTMLElement>('.harbour-content') ?? slot;
        host.append(...ordered.map(elementOf));
        placed.set(block, ids);
      }
    } else {
      body.append(...order.map(elementOf));
    }
    syncBlocks();
    if (focusedInside && document.activeElement !== focused) {
      (focused as HTMLElement).focus({ preventScroll: true });
    }
  }
  /** The sections of each block of the console, in order (for hiding an empty block). */
  const placed = new Map<BlockId, SectionId[]>();

  /** Opens `id` and folds the other sections of its column (M35: one open at a time). */
  let openCount = 0;
  const openedAt = new Map<SectionId, number>();
  function openOnly(id: SectionId): void {
    const section = sections.get(id);
    if (!section) return;
    section.setOpen(true);
    openedAt.set(id, (openCount += 1));
    const state = store.getState();
    if (!aloneOnTab(id, state)) lastOpen = id;
    // M51: the tab and the open section stay in step; the sheet does not move.
    if (layoutKind === 'stacked') {
      const tab = tabOf(id, state);
      syncBody(tab);
      tabs.select(tab, false);
    }
    if (layoutKind === 'console') return;
    for (const other of SECTION_IDS) {
      const view = sections.get(other);
      if (other !== id && view && view.element.parentElement === section.element.parentElement) {
        view.setOpen(false);
      }
    }
  }

  /** After the layout changed: on a phone only the latest opened section stays open. */
  function keepOneOpenPerColumn(): void {
    if (layoutKind !== 'stacked') return;
    const open = SECTION_IDS.filter((id) => sections.get(id)?.isOpen()).sort(
      (a, b) => (openedAt.get(b) ?? 0) - (openedAt.get(a) ?? 0),
    );
    for (const id of open.slice(1)) sections.get(id)?.setOpen(false);
  }

  /**
   * Folds every section at the start (M35); a link that names something to look at opens the
   * section that shows it: a Learn entry in Learn mode, a selected rope or the wheel otherwise.
   */
  function linkTarget(state: AppState): SectionId | null {
    if (state.appMode === 'exercise') return 'exercises';
    if (state.appMode === 'learn') return state.learn !== null ? 'learn' : null;
    if (sailingInPlace(state)) return sectionAvailable('engine', state) ? 'engine' : 'helm';
    const wheel = wheelSection(state);
    if (wheel) return wheel;
    if (entryFor(state.selection)) return 'ropes';
    if (state.settings.ropesMode === 'realistic' && state.realistic.station === 'helm')
      return 'helm';
    return null;
  }

  function applyOpen(state: AppState, fromLink = false): void {
    if (layoutKind === 'console') {
      // The blocks are always open; a link that names something opens its drawer.
      // After a change of area (the app's own reload) the Location drawer opens again.
      const target = fromLink ? (reopen === 'place' ? 'place' : linkTarget(state)) : null;
      if (target) showSection(target);
      return;
    }
    for (const id of SECTION_IDS) sections.get(id)?.setOpen(false);
    const target = fromLink ? linkTarget(state) : null;
    if (target) openOnly(target);
    // A new language reloads the page: the settings it was chosen in are open again (M38, M52;
    // on the console the settings card reopens, settingsMenu.ts).
    if (fromLink && reopen === 'settings' && layoutKind === 'stacked') {
      openOnly('settings');
      beforeSettings = OPENS_AT[tabs.place()];
      sheet.setHeight('full');
    }
    // A new area reloads the page (the app's own link, whose place would open the Engine first):
    // the Location section it was chosen in is open again.
    if (fromLink && reopen === 'place') showSection('place');
  }

  /**
   * Sail freely in a place (Harbour mode until M124) puts the engine and thrusters first (PHASE7_SPEC 7.5): the Engine section, which
   * holds the thrusters under the lever (owner, PR #99), opens; with Realistic ropes, where the
   * engine and thrusters are in the Helm section (M53), that opens in its place.
   */
  function openHarbourFirst(state: AppState): void {
    if (layoutKind === 'console') return;
    openOnly(sectionAvailable('engine', state) ? 'engine' : 'helm');
  }

  /**
   * Puts the sections in place for the mode. At the start every section is folded (M35); a mode
   * chosen later keeps the open section, which moves with its place in the new order.
   */
  function applyMode(state: AppState, atStart = false): void {
    place(state);
    for (const id of SECTION_IDS) sections.get(id)?.resetExplain();
    if (atStart) applyOpen(state, true);
    else if (sailingInPlace(state)) openHarbourFirst(state);
    else keepOneOpenPerColumn();
    body.scrollTop = 0;
  }

  /** A block with no available section is hidden. */
  function syncBlocks(): void {
    for (const block of BLOCK_IDS) {
      // The sails strip is not a block of the band: console.ts fills it.
      if (block === 'sails') continue;
      const ids = placed.get(block) ?? [];
      const slot = consoleView.slot(block);
      const title = slot.querySelector<HTMLElement>('.console-title');
      // M120: the wheel block always stands (the tiller on the dinghy); the engine block stands
      // where the boat has an engine, or holds the dinghy's Balance section.
      if (block === 'wheel') {
        slot.hidden = false;
        if (title) title.textContent = t(isDinghy() ? 'control.tiller' : 'wheel.title');
        continue;
      }
      // M121: the line blocks (`consoleLines.ts`) stand where the boat has lines for the side; the
      // Ropes section they replace is not shown while an exercise leaves it out.
      if (block === 'port' || block === 'starboard') {
        const state = store.getState();
        slot.hidden = !sectionAvailable('ropes', state, 'console') || !sideHasLines(block);
        if (title) title.textContent = linesTitle(block, state);
        continue;
      }
      // The title is the first section that is shown (the dinghy's comes before the engine's).
      const first = ids.find((id) => !sections.get(id)?.element.hidden);
      if (block === 'engine') {
        slot.hidden = !hasFeature('engine') && first === undefined;
        if (title) {
          title.textContent = hasFeature('engine')
            ? t('engine.title')
            : first
              ? t(SECTION_TITLES[first])
              : '';
        }
        continue;
      }
      slot.hidden = first === undefined;
      if (title) title.textContent = first ? t(SECTION_TITLES[first]) : '';
    }
  }

  function applyAvailable(state: AppState): void {
    for (const id of SECTION_IDS) {
      const section = sections.get(id);
      if (!section) continue;
      section.element.hidden = !sectionAvailable(id, state, layoutKind);
      section.element.dataset.tabOf = tabOf(id, state);
      section.element.toggleAttribute('data-alone', aloneOnTab(id, state));
    }
    // M172: before the start a phone shows the exercise's card alone.
    body.toggleAttribute('data-setup', state.exercise?.status === 'setup');
    syncBlocks();
    menu.update();
  }

  /** A run locks the wind and the place: their bodies are inert under a note (PHASE10_SPEC 6.5). */
  const lockNotes = new Map<SectionId, HTMLElement>();
  let setupNote: HTMLElement | undefined;
  function applyLocked(state: AppState): void {
    const locked = state.exercise !== null;
    for (const id of ['conditions', 'place'] as const) {
      const body = sections.get(id)?.element.querySelector<HTMLElement>('.section-body');
      if (!body) continue;
      let note = lockNotes.get(id);
      if (!note) {
        note = el('p', { class: 'hint', 'data-testid': `exercise-locked-${id}`, hidden: '' }, [
          t('exercise.locked'),
        ]);
        lockNotes.set(id, note);
        body.prepend(note);
      }
      note.hidden = !locked;
      // M122: on the console the Conditions controls work only while Set up is on (10.4); an
      // exercise's lock wins over it.
      const off = id === 'conditions' && layoutKind === 'console' && !conditionsSetupOn();
      if (id === 'conditions') {
        if (!setupNote) {
          setupNote = el(
            'p',
            { class: 'hint', 'data-testid': 'conditions-setup-note', hidden: '' },
            [t('conditions.setupNote')],
          );
          body.prepend(setupNote);
        }
        setupNote.hidden = !off || locked;
        body.style.opacity = off && !locked ? '0.85' : '';
      }
      body.toggleAttribute('inert', locked || off);
    }
  }
  onConditionsSetupChange(() => applyLocked(store.getState()));

  /** The Mode section's title names the kind of controls ("Controls: Easy"), so it shows folded too. */
  function applyModeTitle(state: AppState): void {
    const name = t(`controls.${state.settings.ropesMode}`);
    sections.get('mode')?.setTitle(t('mode.controlsNow', { name }));
  }

  /** The section's top at the top of its column (once the sheet has its new height). */
  let scrollTarget: SectionId | null = null;
  function scrollToId(id: SectionId): void {
    const section = sections.get(id);
    if (section) scrollToSection(section.element);
  }

  /**
   * Shows a tab: its one section, or the section of Sail (of the loaded exercise) open there last.
   * The sheet does not move.
   */
  function showTab(tab: PanelTab): void {
    const state = store.getState();
    tabs.select(tab, false);
    syncBody(tab);
    const alone =
      // Before the start the exercise's card stands alone (M172).
      (tab === 'practise' && state.exercise?.status === 'setup' ? 'exercises' : undefined) ??
      SECTION_IDS.find((id) => tabOf(id, state) === tab && aloneOnTab(id, state));
    const last =
      lastOpen && tabOf(lastOpen, state) === tab && sectionAvailable(lastOpen, state, layoutKind)
        ? lastOpen
        : null;
    const open = alone ?? last ?? (tab === 'practise' ? 'exercises' : null);
    if (open) openOnly(open);
    else for (const id of SECTION_IDS) sections.get(id)?.setOpen(false);
    body.scrollTop = 0;
    if (open) scrollToId(open);
  }

  /** M51: code that means "go there" (`showSection`): a sheet at its lowest height goes to half. */
  function onTab(tab: PanelTab): void {
    if (layoutKind !== 'stacked') return;
    showTab(tab);
    if (sheet.atPeek()) sheet.setHeight('half');
    changed();
  }
  tabs.onSelect(onTab);

  /** M170: the learner tapped a place (it brings its app mode) or the gear (again: back). */
  tabs.onTap((tab, previous) => {
    if (layoutKind !== 'stacked') return;
    const { appMode, settings } = store.getState();
    const activity = tab === 'boat' ? 'learn' : tab === 'practise' ? 'exercise' : 'sail';
    const mode = modeFor(activity, settings.ropesMode);
    // In the real waters there is no Exercises mode: the list shows, and choosing one moves her.
    const brings =
      tab !== 'settings' && placeOf(appMode) !== tab && modesForBoat(boat, boatId).includes(mode);
    if (tab === 'settings') {
      if (previous === 'settings') {
        showTab(tabs.place());
        sheet.setHeight(beforeSettings);
      } else {
        beforeSettings = sheet.height();
        showTab('settings');
        sheet.setHeight('full');
      }
    } else if (tab === previous && !brings) {
      // The place shown now: up for its list, down for the boat.
      sheet.setHeight(sheet.atPeek() ? (tab === 'practise' ? 'full' : 'half') : 'peek');
    } else {
      if (brings) store.dispatch({ type: 'setAppMode', mode });
      showTab(tab);
      sheet.setHeight(OPENS_AT[tab]);
    }
    changed();
  });

  function showSection(id: SectionId): void {
    const section = sections.get(id);
    if (!section) return;
    if (layoutKind === 'console') {
      const spot = consolePlace(id, store.getState().settings.ropesMode);
      if (spot && 'drawer' in spot) {
        menu.open(spot.drawer);
        section.element.scrollIntoView?.({ block: 'nearest' });
      } else if (spot && 'block' in spot && spot.block === 'harbour') {
        // M122: a link to the harbour gear or the anchor unfolds the block.
        consoleView.setHarbourOpen(true, id === 'anchor' ? 'anchor' : undefined);
      } else if (spot) {
        // Another block of the band: the harbour gear folds, so the block is not a strip.
        consoleView.setHarbourOpen(false);
        const block = 'replacedBy' in spot ? spot.replacedBy : spot.block;
        consoleView.slot(block).scrollIntoView?.({ block: 'nearest' });
      }
      changed();
      return;
    }
    const raise = sheet.atPeek();
    // M51: on a phone the section's tab is shown first.
    if (layoutKind === 'stacked') tabs.select(tabOf(id, store.getState()), true);
    // M174: Sail has no sections; the wind and the lines are in its card.
    if (tabs.current() === 'sail') {
      if (id === 'conditions') sailCard.choose('wind');
      changed();
      return;
    }
    openOnly(id);
    if (raise) sheet.setHeight('half');
    scrollToId(id);
    // The sheet may still be growing: scroll again when it has finished.
    scrollTarget = raise ? id : null;
    changed();
  }

  applyAvailable(store.getState());
  applyLocked(store.getState());
  applyModeTitle(store.getState());
  applyMode(store.getState(), true);
  // M170: at the start the place of the app's mode shows.
  if (layoutKind === 'stacked' && !SECTION_IDS.some((id) => sections.get(id)?.isOpen())) {
    const start = placeOf(store.getState().appMode);
    showTab(start);
    // The boat herself is what Boat shows first.
    if (start === 'boat') sheet.setHeight(OPENS_AT.boat);
  }
  // M172: Practise opens as tall as its list or the exercise's card.
  if (layoutKind === 'stacked' && tabs.current() === 'practise') {
    if (store.getState().exercise?.status !== 'running') sheet.setHeight(OPENS_AT.practise);
  }

  store.subscribe((state, previous) => {
    if (state.settings.ropesMode !== previous.settings.ropesMode) {
      // The console puts the wheel or the Helm station in its block by the ropes mode.
      if (layoutKind === 'console') place(state);
      applyAvailable(state);
      applyModeTitle(state);
      changed();
    }
    // An exercise loaded or ended hides or brings back the sections it does not use.
    if (
      state.exercise?.id !== previous.exercise?.id ||
      state.exercise?.status !== previous.exercise?.status
    ) {
      applyAvailable(state);
      changed();
    }
    // M124 (12.10a item 4): entering or leaving a place re-orders, as a mode change does.
    if (state.appMode !== previous.appMode || sailingInPlace(state) !== sailingInPlace(previous)) {
      applyAvailable(state);
      applyModeTitle(state);
      applyMode(state);
      // Exercises mode opens its own section (PHASE10_SPEC 6.5).
      if (state.appMode === 'exercise') showSection('exercises');
      // M170: the place follows the mode, whatever changed it.
      else if (layoutKind === 'stacked' && state.appMode !== previous.appMode) {
        showTab(placeOf(state.appMode));
      }
      changed();
    }
    // An exercise link or a Try again loads a run in setup: show its card.
    if (
      state.appMode === 'exercise' &&
      state.exercise?.status === 'setup' &&
      previous.exercise?.status !== 'setup'
    ) {
      showSection('exercises');
      // M172: the exercise's card, chosen in the list, has the height of the list.
      if (layoutKind === 'stacked' && previous.exercise === null) sheet.setHeight('full');
    }
    applyLocked(state);
    // M53 (owner, PR 124): with Realistic ropes the Helm camera also walks you to the helm, so the
    // view and the controls agree; the other camera views leave the station alone.
    if (
      state.camera.preset === 'helm' &&
      previous.camera.preset !== 'helm' &&
      state.settings.ropesMode === 'realistic' &&
      state.realistic.station !== 'helm'
    ) {
      store.dispatch({ type: 'realistic', action: { type: 'station', station: 'helm' } });
    }
    if (state.learn !== previous.learn) syncList();
    // An entry was opened (also while the Learn section is open: this scrolls it to the top).
    if (state.learn !== previous.learn && state.learn !== null && sections.get('learn')?.isOpen()) {
      scrollToId('learn');
    }
    // A rope selected shows it in the Ropes section, the wheel (Realistic ropes) in the Helm
    // section (M53). Easy and Realistic mode only; in Learn mode "Show on the boat" lights the
    // part up and nothing moves. At peek the quick row
    // shows it; Ropes still opens (M35: it is what the sheet shows when it is pulled up).
    if (
      state.selection !== previous.selection &&
      entryFor(state.selection) &&
      state.appMode !== 'learn' &&
      // The phone's list of exercises, and an exercise's card before the start, stay (M170, M172).
      !(
        layoutKind === 'stacked' &&
        state.appMode === 'exercise' &&
        (state.exercise === null || state.exercise.status === 'setup')
      ) &&
      !sailingInPlace(state)
    ) {
      const wheel = wheelSection(state);
      if (layoutKind === 'console') {
        if (!wheel) {
          showSection('ropes');
          revealRopeStrip();
        }
      } else if (wheel) openOnly(wheel);
      else {
        openOnly('ropes');
        if (!sheet.atPeek()) revealRopeStrip();
      }
      changed();
    }
  });

  sheet.onChange(() => {
    if (scrollTarget) {
      scrollToId(scrollTarget);
      scrollTarget = null;
    }
    changed();
  });
  syncList();
  syncSail();
  menu.setActive(layoutKind === 'console');
  layout.onChange(() => {
    const before = layoutKind;
    const now = layoutKindNow();
    if (now === before) return;
    layoutKind = now;
    menu.setActive(now === 'console');
    place(store.getState());
    applyAvailable(store.getState());
    applyLocked(store.getState());
    if (now === 'stacked') {
      // Leaving the console: every section folds, the one open last opens again.
      for (const id of SECTION_IDS) sections.get(id)?.setOpen(false);
      // M170: the place of the app's mode.
      showTab(placeOf(store.getState().appMode));
    } else {
      syncBody(tabs.current());
    }
    changed();
  });

  return {
    showSection,
    shows: (id) => {
      const section = sections.get(id);
      if (!section) return false;
      if (layoutKind === 'console') {
        const spot = consolePlace(id, store.getState().settings.ropesMode);
        // A block the unfolded harbour gear folded to a strip is not shown.
        const strip = (block: BlockId) =>
          consoleView.harbourOpen() && consoleView.slot(block).dataset.folded === 'true';
        if (spot && 'replacedBy' in spot) {
          return !consoleView.slot(spot.replacedBy).hidden && !strip(spot.replacedBy);
        }
        if (spot && 'block' in spot && spot.block !== 'harbour' && strip(spot.block)) return false;
        if (!spot || !section.element.isConnected || section.element.hidden) return false;
        if ('block' in spot && spot.block === 'harbour') return consoleView.harbourOpen();
        return 'drawer' in spot ? menu.openId() === spot.drawer : true;
      }
      return Boolean(
        section.isOpen() &&
        !section.element.hidden &&
        !sheet.atPeek() &&
        (layoutKind !== 'stacked' || tabs.current() === tabOf(id, store.getState())),
      );
    },
    openLearnEntry,
    showLearnEntry,
    onBoat: () => tabs.current() === 'boat',
    gear: tabs.gear,
    onChange: (listener) => listeners.push(listener),
  };
}
