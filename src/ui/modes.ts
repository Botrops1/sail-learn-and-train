import { sailingInPlace } from '../app/activity';
import type { AppMode } from '../app/appMode';
import type { AppState } from '../app/store';
import { boatId, hasFeature, isDinghy } from '../model/boat';
import { exerciseDef, exercisesForBoat } from '../model/exercises';
import type { StringKey } from './i18n';
import type { Viewport } from './layout';
import type { PanelTab } from './panelTabs';

/**
 * The sections of the panel and what each mode does with them (PHASE5_SPEC 4.4). Pure: the table
 * is the data. Since M35 every section starts folded and one opens at a time, so the table has no
 * "open" lists. Adding a mode later (Phases 7, 8) is a row here, its strings and, for a new kind
 * of block, a `SectionId` with its builder.
 */
export const SECTION_IDS = [
  'mode',
  'goal',
  'exercises',
  'ropes',
  'dinghy',
  'helm',
  'sails',
  'autopilot',
  'engine',
  'conditions',
  'learn',
  'place',
  'anchor',
  'harbour',
  'status',
  'settings',
] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export interface ModeLayout {
  /**
   * Every section exactly once, top to bottom (stacked layout; the
   * console's drawers and blocks keep this order).
   */
  order: readonly SectionId[];
}

/**
 * M170 (PHASE_PHONE_SPEC 6.1): the place of the phone each section is shown in. Boat holds the
 * parts, Practise the exercises, Sail everything that is worked while sailing freely; the settings
 * open from the gear. (`mode` first and `settings` last stay in every order; they are shown on a
 * phone only, M52.)
 */
export const TAB_OF: Readonly<Record<SectionId, PanelTab>> = {
  mode: 'sail',
  goal: 'sail',
  exercises: 'practise',
  ropes: 'sail',
  dinghy: 'sail',
  helm: 'sail',
  sails: 'sail',
  autopilot: 'sail',
  engine: 'sail',
  conditions: 'sail',
  learn: 'boat',
  place: 'sail',
  anchor: 'sail',
  harbour: 'sail',
  status: 'sail',
  settings: 'settings',
};

/** The place of a section now: a loaded exercise keeps everything it uses in Practise. */
export function tabOf(id: SectionId, state: Pick<AppState, 'exercise'>): PanelTab {
  return state.exercise !== null && id !== 'settings' ? 'practise' : TAB_OF[id];
}

/** True for a section with its tab to itself: it stays open and has no title to fold it. */
export function aloneOnTab(id: SectionId, state: Pick<AppState, 'exercise'>): boolean {
  const alone = id === 'learn' || id === 'exercises' || id === 'settings';
  return alone && (state.exercise === null || id === 'settings');
}

/** The title of each section (PHASE5_SPEC 8.4). */
export const SECTION_TITLES: Record<SectionId, StringKey> = {
  mode: 'mode.label',
  goal: 'goal.label',
  exercises: 'exercise.label',
  ropes: 'tab.ropes',
  dinghy: 'section.dinghy',
  helm: 'real.station.helm',
  sails: 'trim.label',
  autopilot: 'steering.label',
  engine: 'engine.label',
  conditions: 'section.conditions',
  learn: 'tab.learn',
  place: 'section.location',
  anchor: 'anchor.label',
  harbour: 'harbour.title',
  status: 'status.label',
  settings: 'settings.title',
};

/** The layouts of `src/ui/layoutMode.ts`. */
export type LayoutKind = 'stacked' | 'console';

export function layoutKindOf(viewport: Viewport): LayoutKind {
  return viewport.mode;
}

/** A block of the console's band (PHASE_CONSOLE_SPEC 7.4). */
export type BlockId = 'port' | 'wheel' | 'engine' | 'starboard' | 'harbour' | 'sails';
/** A drawer of the console menu. */
export type DrawerId = 'exercises' | 'goal' | 'learn' | 'sails' | 'conditions' | 'place' | 'status';
export type ConsolePlace =
  { block: BlockId } | { drawer: DrawerId } | { replacedBy: BlockId } | null;

/** Where a section is on the console layout (PHASE_CONSOLE_SPEC 7.4). */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- both ropes modes place alike since M120
export function consolePlace(id: SectionId, _ropes: 'easy' | 'realistic'): ConsolePlace {
  switch (id) {
    // M120: the wheel block and the engine block are drawn by `consoleWheel.ts` and
    // `consoleEngine.ts`; the sections they replace are taken out of the page on the console.
    case 'autopilot':
    case 'helm':
      return { replacedBy: 'wheel' };
    case 'engine':
      return { replacedBy: 'engine' };
    case 'dinghy':
      return { block: 'engine' };
    case 'sails':
      return { drawer: 'sails' };
    // M121: the line blocks (`consoleLines.ts`) replace the Ropes section on the console.
    case 'ropes':
      return { replacedBy: 'port' };
    // M122: the harbour block (`consoleHarbour.ts`) holds the harbour and anchor sections.
    case 'harbour':
    case 'anchor':
      return { block: 'harbour' };
    case 'conditions':
    case 'exercises':
    case 'goal':
    case 'learn':
    case 'place':
    case 'status':
      return { drawer: id };
    case 'mode':
    case 'settings':
      return null;
  }
}

/** The drawer that holds a section on the console, if any. */
export function drawerOf(id: SectionId, ropes: 'easy' | 'realistic'): DrawerId | null {
  const spot = consolePlace(id, ropes);
  return spot && 'drawer' in spot ? spot.drawer : null;
}

/** The sections a console drawer holds, in the order of `SECTION_IDS`. */
export function drawerSections(drawer: DrawerId): SectionId[] {
  return SECTION_IDS.filter(
    (id) => drawerOf(id, 'easy') === drawer || drawerOf(id, 'realistic') === drawer,
  );
}

export const MODE_LAYOUTS: Readonly<Record<AppMode, ModeLayout>> = {
  easy: {
    order: [
      'mode',
      'goal',
      'ropes',
      'dinghy',
      'helm',
      'sails',
      'autopilot',
      'engine',
      'conditions',
      'learn',
      'place',
      'anchor',
      'harbour',
      'status',
      'exercises',
      'settings',
    ],
  },
  realistic: {
    order: [
      'mode',
      'goal',
      'ropes',
      'dinghy',
      'helm',
      'sails',
      'conditions',
      'learn',
      'autopilot',
      'engine',
      'place',
      'anchor',
      'harbour',
      'status',
      'exercises',
      'settings',
    ],
  },
  learn: {
    order: [
      'mode',
      'goal',
      'learn',
      'ropes',
      'dinghy',
      'helm',
      'sails',
      'autopilot',
      'engine',
      'conditions',
      'place',
      'anchor',
      'harbour',
      'status',
      'exercises',
      'settings',
    ],
  },
  exercise: {
    order: [
      'mode',
      'goal',
      'exercises',
      'ropes',
      'dinghy',
      'helm',
      'sails',
      'autopilot',
      'engine',
      'learn',
      'conditions',
      'place',
      'anchor',
      'harbour',
      'status',
      'settings',
    ],
  },
};

/**
 * Sail freely at the marina or in the bay puts the engine and the harbour gear first (Harbour
 * mode's order until M124, PHASE7_SPEC 7.5; PHASE_CONSOLE_SPEC 12.5).
 */
const IN_PLACE_ORDER: readonly SectionId[] = [
  'mode',
  'goal',
  'engine',
  'helm',
  'harbour',
  'status',
  'anchor',
  'place',
  'conditions',
  'sails',
  'ropes',
  'dinghy',
  'autopilot',
  'learn',
  'exercises',
  'settings',
];

/** The sections' order in this state: the mode's, or the place's while sailing in one (12.5). */
export function layoutOrder(state: Pick<AppState, 'appMode' | 'harbour'>): readonly SectionId[] {
  return sailingInPlace(state) ? IN_PLACE_ORDER : MODE_LAYOUTS[state.appMode].order;
}

/**
 * True if the section is shown at all in this state. The autopilot and the engine have their own
 * sections only in Easy (M53: in Realistic they are in the Helm section, which only Realistic
 * ropes show), the anchor too (M46: the windlass is at the Bow station); the Mode and Settings sections only on a phone (elsewhere the mode chip
 * and the gear open cards). Owner, PR 144: with an
 * exercise loaded only the sections listed in its `sections` stay (besides those three).
 */
export function sectionAvailable(
  id: SectionId,
  state: AppState,
  layout: LayoutKind = 'console',
): boolean {
  // Owner, PR 144: while an exercise is loaded the sections it does not use are hidden. On the
  // console (M123, PHASE_CONSOLE_SPEC 11.5) only drawers follow it: every block stays shown.
  const spot = layout === 'console' ? consolePlace(id, state.settings.ropesMode) : null;
  const inBlock = spot !== null && !('drawer' in spot);
  if (state.exercise && !inBlock && id !== 'mode' && id !== 'exercises' && id !== 'settings') {
    const kept: readonly string[] | undefined = exerciseDef(state.exercise.id)?.sections;
    if (kept && !kept.includes(id)) return false;
  }
  // M174: sailing freely on a phone has its own card (sailCard.ts), no sections.
  if (layout === 'stacked' && state.exercise === null && TAB_OF[id] === 'sail') return false;
  // M113 (PHASE_DINGHY_SPEC 7.5): a section for a thing the boat does not have is not shown. The
  // autopilot section is the Steering section: the steering stays whatever the boat has.
  switch (id) {
    case 'autopilot':
      return state.settings.ropesMode === 'easy';
    case 'engine':
      return state.settings.ropesMode === 'easy' && hasFeature('engine');
    case 'anchor':
      // M122: on the console the harbour block holds the windlass in both ropes modes.
      return (layout === 'console' || state.settings.ropesMode === 'easy') && hasFeature('anchor');
    // The Location section always holds the area; its places need the harbour gear (placePanel.ts).
    case 'place':
      return true;
    case 'harbour':
      return hasFeature('harbour');
    case 'dinghy':
      return isDinghy();
    // The console's wheel block; a phone has simple lines only (M174).
    case 'helm':
      return (
        layout === 'console' && state.settings.ropesMode === 'realistic' && hasFeature('winches')
      );
    // M137: on the console the list is always one click away, whatever the learner is doing and in
    // whichever waters (PHASE_DESKTOP_SPEC 6.2). M170: so is the phone's Practise.
    case 'exercises':
      return state.appMode === 'exercise' || exercisesForBoat(boatId).length > 0;
    // M130: a goal is for sailing freely (PHASE_GOAL_SPEC 6.5).
    case 'goal':
      return !isDinghy() && (state.appMode === 'easy' || state.appMode === 'realistic');
    // The console's mode chip has it; a phone has simple lines only (M174).
    case 'mode':
      return false;
    case 'settings':
      return layout === 'stacked';
    default:
      return true;
  }
}
