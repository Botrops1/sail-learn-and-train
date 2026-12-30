import { BUILD_INFO, ISSUES_URL, REPO_URL } from '../app/buildInfo';
import { versionLine } from '../app/buildChannel';
import { areaKey } from '../app/areaStore';
import { removeBoat, saveBoat, setChosenBoat, storedBoats } from '../app/boatStore';
import { makeSetupFile, readSetupFile, setupFileName } from '../app/setupFile';
import type { Store } from '../app/store';
import { serializeUrlState } from '../app/urlState';
import { shareLink } from '../app/urlSync';
import { languageKey, ownLink, remember, rememberLink } from '../app/remembered';
import { onTeachingChange, setTeaching, teachingOn } from '../app/teaching';
import { BUILT_IN_BOATS, HANSE_508, boat, boatId, boatName, builtInBoat } from '../model/boat';
import { area, isAreaId } from '../model/area';
import { checkBoatProfile, makeBoatProfile } from '../model/boatProfile';
import { LANGUAGES, languageName } from '../model/languages';
import type { KeyHelp } from './keyHelp';
import { DETAIL_LEVELS, STEP_SIZES } from '../model/settings';
import { createChipCard, type ChipCard } from './chipCard';
import { readDeviceSettings, writeDeviceSettings } from './deviceSettings';
import { el } from './dom';
import { downloadJson, pickJsonFile } from './files';
import { t, type StringKey } from './i18n';
import type { LayoutShell } from './layout';
import { buildOwnWindowField } from './ownWindowField';
import {
  buttonRow,
  choiceRow,
  createSettingsPages,
  foldRow,
  frontRow,
  groupTitle,
  plainRow,
  switchRow,
  type SettingsPageId,
} from './settingsPages';
import { buildSoundPage, buildSoundRow } from './soundSettings';

/** The guide to making a boat profile (M57). */
const BOAT_GUIDE_URL =
  'https://github.com/Botrops1/sail-learn-and-train/blob/main/docs/BOAT_PROFILE.md';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string>,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  return node;
}

/** The gear: eight teeth round a ring (PHASE5_SPEC 6.4). */
export function gearIcon(): SVGSVGElement {
  const icon = svg('svg', {
    viewBox: '-12 -12 24 24',
    width: '24',
    height: '24',
    'aria-hidden': 'true',
    class: 'gear-icon',
  });
  const teeth = svg('g', { fill: 'currentColor' });
  for (let i = 0; i < 8; i += 1) {
    teeth.append(
      svg('rect', {
        x: '-2',
        y: '-11',
        width: '4',
        height: '5',
        rx: '1',
        transform: `rotate(${i * 45})`,
      }),
    );
  }
  icon.append(
    teeth,
    svg('circle', { r: '6.5', fill: 'none', stroke: 'currentColor', 'stroke-width': '3' }),
    svg('circle', { r: '2.2', fill: 'currentColor' }),
  );
  return icon;
}

/** Set before the page reloads for a new language, so the settings are open again afterwards (M38, M52). */
const OPEN_AFTER_RELOAD_KEY = 'sail.openSectionAfterReload';

/** The section to open at the start because the page reloaded from it (once), or null. */
export function takeOpenAfterReload(): string | null {
  try {
    const id = window.sessionStorage.getItem(OPEN_AFTER_RELOAD_KEY);
    window.sessionStorage.removeItem(OPEN_AFTER_RELOAD_KEY);
    return id;
  } catch {
    return null;
  }
}

/** Opens a section or the settings again once the page has reloaded (`takeOpenAfterReload`). */
export function openAfterReload(id: string): void {
  try {
    window.sessionStorage.setItem(OPEN_AFTER_RELOAD_KEY, id);
  } catch {
    // Private windows may refuse storage: the section simply starts folded.
  }
}

/** Everything the settings hold, and the way to one of its pages. */
export interface SettingsContent {
  readonly element: HTMLElement;
  /** Shows a page, or the front page (null). */
  showPage(page: SettingsPageId | null): void;
  /** Called after each change with the page's title, or null on the front page. */
  onPage(listener: (title: string | null) => void): void;
}

/**
 * Everything the settings hold (PHASE_LOOK_SPEC 3): six rows on the front page, and the pages
 * behind them. Built once. On a phone it is the body of the Settings section (the gear of its top line);
 * elsewhere the body of the settings card the gear opens (`createSettingsMenu`). `panel.ts` moves
 * it.
 */
export function createSettingsContent(
  store: Store,
  showWelcome: () => void,
  keyHelp: KeyHelp,
): SettingsContent {
  const pages = createSettingsPages(
    (open) => [
      buildSoundRow(() => open('sound')),
      buildLanguageRow(store),
      frontRow('see', 'settings-open-see', t('settings.see'), () => open('see'), {
        hint: t('settings.see.hint'),
      }),
      frontRow('boat', 'settings-open-boat', t('settings.boat'), () => open('boat'), {
        value: el('span', { class: 'settings-value', 'data-testid': 'boat-name' }, [
          builtInBoat(boatId) ? builtInName(boatId) : boatName,
        ]),
      }),
      frontRow('share', 'settings-open-share', t('settings.share'), () => open('share')),
      frontRow('help', 'settings-open-help', t('settings.help'), () => open('help')),
      // M174: where to find what the phone leaves out.
      el('p', { class: 'settings-note phone-only', 'data-testid': 'phone-note' }, [
        t('settings.phoneNote'),
      ]),
    ],
    [
      { id: 'sound', title: t('sound.label'), body: buildSoundPage() },
      { id: 'see', title: t('settings.see'), body: buildSeePage(store) },
      { id: 'boat', title: t('settings.boat'), body: buildBoatPage(store) },
      { id: 'share', title: t('settings.share'), body: buildSharePage(store) },
      { id: 'help', title: t('settings.help'), body: buildHelpPage(store, showWelcome, keyHelp) },
    ],
  );
  return { element: pages.element, showPage: pages.show, onPage: pages.onChange };
}

/** Help and about: the keys, the welcome, the report link, the app's own window and the notes. */
function buildHelpPage(store: Store, showWelcome: () => void, keyHelp: KeyHelp): HTMLElement[] {
  const version = versionLine(BUILD_INFO);
  const debug = switchRow(
    'debug-toggle',
    t('view.debug.label'),
    (on) => store.dispatch({ type: 'setDebug', debug: on }),
    { hint: t('view.debug.hint') },
  );
  const sync = (state = store.getState()) => {
    debug.input.checked = state.settings.debug;
  };
  store.subscribe(sync);
  sync();
  const report = el(
    'a',
    {
      class: 'settings-row',
      href: ISSUES_URL,
      target: '_blank',
      rel: 'noopener',
      'data-testid': 'report-link',
    },
    [
      el('span', { class: 'settings-text' }, [
        el('span', { class: 'settings-name' }, [t('footer.report')]),
      ]),
      el('span', { class: 'settings-arrow', 'aria-hidden': 'true' }, ['›']),
    ],
  );
  return [
    // No keyboard on a phone: CSS hides the row there.
    buttonRow('settings-keys', t('settings.keys.button'), () => keyHelp.open(), {
      class: 'keys-field',
    }),
    buttonRow('welcome-again', t('welcome.again'), showWelcome),
    report,
    buildOwnWindowField(),
    debug.row,
    foldRow('settings-legal', t('settings.legal'), [
      el('p', { class: 'settings-note', 'data-testid': 'privacy-note' }, [t('footer.privacy')]),
      el('p', { class: 'settings-note', 'data-testid': 'maker-note' }, [t('footer.maker')]),
      ...areaCredits(),
      el('a', { class: 'settings-link', href: REPO_URL, target: '_blank', rel: 'noopener' }, [
        t('footer.source'),
      ]),
    ]),
    el('div', { class: 'settings-foot' }, [
      el('p', { 'data-testid': 'disclaimer' }, [t('footer.disclaimer')]),
      el('p', { 'data-testid': 'build-version' }, [t(version.key, version.params)]),
    ]),
  ];
}

/**
 * The gear in the chip row and the settings card it opens (PHASE5_SPEC 6.4; M52, PHASE8_SPEC
 * 10.3) on the side and wide layouts; on a phone this gear is hidden (its top line has one). The card
 * is not modal. It opens on the front page; on another page its head shows that page's title and a
 * way back. `reopen` opens it at the start (the page reloaded for a new language or boat). Returns
 * the card; `panel.ts` puts the settings into its body.
 */
export function createSettingsMenu(
  row: HTMLElement,
  layout: LayoutShell,
  reopen: boolean,
  content: SettingsContent,
): ChipCard {
  const gear = el(
    'button',
    {
      type: 'button',
      class: 'view-chip settings-button',
      'data-testid': 'settings-button',
      'aria-label': t('settings.button'),
    },
    [],
  );
  gear.append(gearIcon());
  row.append(gear);
  const card = createChipCard(gear, t('settings.title'), 'settings-card', 'settings-title', () =>
    content.showPage(null),
  );
  content.onPage((title) =>
    card.setHead(
      title ?? t('settings.title'),
      title === null
        ? undefined
        : { label: t('settings.back'), onPress: () => content.showPage(null) },
    ),
  );

  // A layout change closes the card.
  let kind = `${layout.viewport().mode}${layout.viewport().console}`;
  layout.onChange((viewport) => {
    const now = `${viewport.mode}${viewport.console}`;
    if (now !== kind) card.close(false);
    kind = now;
  });
  if (reopen && layout.viewport().mode !== 'stacked') card.open();
  return card;
}

/**
 * Language (M23, PHASE4_SPEC 9.4): one button that shows the current language and opens a small
 * dialog with all of them, so the Settings stay short however many languages there are. Choosing
 * one reloads the page on the same link with `lang` changed; every text is built once with t().
 */
function buildLanguageRow(store: Store): HTMLElement {
  const value = el('span', { class: 'settings-value', 'data-testid': 'language-now' });
  const open = frontRow('language', 'language-open', t('view.language.label'), () => show(), {
    value,
  });
  open.setAttribute('aria-haspopup', 'dialog');
  const showCurrent = () => {
    const name = languageName(store.getState().settings.language);
    value.textContent = name;
    // A screen reader hears the setting's name too; the visible text is part of the name.
    open.setAttribute('aria-label', `${t('view.language.label')}: ${name}`);
  };
  showCurrent();
  store.subscribe((state, previous) => {
    if (!previous || state.settings.language !== previous.settings.language) showCurrent();
  });

  let backdrop: HTMLElement | null = null;
  const inerted: HTMLElement[] = [];

  function close(): void {
    if (!backdrop) return;
    document.removeEventListener('keydown', onKey, true);
    backdrop.remove();
    backdrop = null;
    for (const node of inerted.splice(0)) node.removeAttribute('inert');
    open.focus();
  }
  function onKey(event: KeyboardEvent): void {
    if (event.key !== 'Escape') return;
    event.stopImmediatePropagation();
    event.preventDefault();
    close();
  }

  function choose(code: string, inSettings: boolean): void {
    const state = store.getState();
    remember({ language: code });
    if (code === state.settings.language) {
      close();
      return;
    }
    const settings = { ...state.settings, language: code };
    const link = ownLink(serializeUrlState({ ...state, settings }), settings);
    // In the Settings section or the card the page comes back with it open (M38, M52).
    if (inSettings) openAfterReload('settings');
    window.location.replace(`${window.location.pathname}${link}${window.location.hash}`);
  }

  function show(): void {
    if (backdrop) return;
    const inSettings = open.closest('[data-section="settings"], .chip-card') !== null;
    const current = store.getState().settings.language;
    const list = el('div', {
      class: 'language-list',
      role: 'radiogroup',
      'aria-labelledby': 'language-title',
    });
    let focusTarget: HTMLInputElement | null = null;
    for (const code of LANGUAGES) {
      const input = el('input', {
        type: 'radio',
        name: 'language',
        value: code,
        'data-testid': `language-${code}`,
      });
      input.checked = code === current;
      input.addEventListener('change', () => {
        if (input.checked) choose(code, inSettings);
      });
      if (code === current || !focusTarget) focusTarget = input;
      list.append(el('label', { class: 'segment' }, [input, el('span', {}, [languageName(code)])]));
    }
    const closeButton = el(
      'button',
      { type: 'button', class: 'exercise-button', 'data-testid': 'language-close' },
      [t('settings.close')],
    );
    closeButton.addEventListener('click', close);
    const card = el(
      'div',
      {
        class: 'welcome-card language-card',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'language-title',
        'data-testid': 'language-dialog',
      },
      [
        el('h2', { class: 'welcome-title', id: 'language-title' }, [t('view.language.label')]),
        el('p', { class: 'welcome-body' }, [t('view.language.hint')]),
        list,
        closeButton,
      ],
    );
    const overlay = el('div', { class: 'welcome-backdrop', 'data-testid': 'language-backdrop' }, [
      card,
    ]);
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) close();
    });
    backdrop = overlay;
    document.body.append(overlay);
    for (const node of Array.from(document.body.children)) {
      if (node !== overlay && node instanceof HTMLElement && !node.hasAttribute('inert')) {
        node.setAttribute('inert', '');
        inerted.push(node);
      }
    }
    document.addEventListener('keydown', onKey, true);
    focusTarget?.focus();
  }

  return open;
}

/** What you see: the picture's quality, the names and helps in it, and what stands over it. */
function buildSeePage(store: Store): HTMLElement[] {
  const ropes = () => store.getState().settings.ropesMode;
  const detail = choiceRow(
    'detail',
    t('view.detail.label'),
    DETAIL_LEVELS.map((level) => ({
      value: level,
      text: t(`view.detail.${level}` as StringKey),
    })),
    (level) => {
      remember({ detail: level });
      store.dispatch({ type: 'setDetail', detail: level });
    },
    t('view.detail.hint'),
  );
  const labels = switchRow('labels-toggle', t('view.labels.label'), (on) => {
    remember({ labels: on });
    store.dispatch({ type: 'setLabels', labels: on });
  });
  // Two helps of the console, each with one choice for Easy and one for Realistic (M138, M140).
  const rose = switchRow(
    'rose-toggle',
    t('rose.setting'),
    (on) => setTeaching('rose', ropes(), on),
    { class: 'console-only' },
  );
  const zones = switchRow(
    'zones-toggle',
    t('zones.setting'),
    (on) => setTeaching('zones', ropes(), on),
    { class: 'console-only', hint: t('zones.settingHint') },
  );
  const miniMap = switchRow(
    'mini-map-toggle',
    t('settings.miniMap.label'),
    (on) => {
      remember({ miniMap: on });
      store.dispatch({ type: 'setMiniMap', miniMap: on });
    },
    { testId: 'mini-map-switch', class: 'console-only' },
  );
  const clock = switchRow(
    'clock-toggle',
    t('view.clock.label'),
    (on) => {
      remember({ clock: on });
      store.dispatch({ type: 'setClockShown', shown: on });
    },
    { testId: 'clock-switch', class: 'console-only' },
  );
  const timeBar = switchRow('time-bar-toggle', t('view.timeBar.label'), (on) => {
    remember({ timeBar: on });
    store.dispatch({ type: 'setTimeBar', timeBar: on });
  });

  const sync = (state = store.getState(), previous?: typeof state) => {
    if (previous && state.settings === previous.settings) return;
    const { settings } = state;
    detail.sync(settings.detail);
    labels.input.checked = settings.labels;
    timeBar.input.checked = settings.timeBar;
    clock.input.checked = settings.clock;
    miniMap.input.checked = settings.miniMap;
    zones.input.checked = teachingOn('zones', settings.ropesMode);
    rose.input.checked = teachingOn('rose', settings.ropesMode);
  };
  store.subscribe(sync);
  onTeachingChange(() => sync());
  sync();

  return [
    detail.row,
    groupTitle(t('settings.group.boat')),
    labels.row,
    rose.row,
    zones.row,
    groupTitle(t('settings.group.screen')),
    miniMap.row,
    clock.row,
    timeBar.row,
  ];
}

/** How long a two-tap button waits for the second tap, ms. */
const RESET_ARM_MS = 4000;

/**
 * A button that asks for a second tap (M54: Reset, Reset layout; later M58's Remove): the first
 * tap shows the confirm label and sets `data-armed="true"`, the second runs `onConfirm`; after
 * `RESET_ARM_MS` without one the idle label comes back.
 */
export function createConfirmButton(
  button: HTMLButtonElement,
  labels: { idle: string; confirm: string },
  onConfirm: () => void,
): void {
  let armed: number | undefined;
  const disarm = () => {
    window.clearTimeout(armed);
    armed = undefined;
    button.textContent = labels.idle;
    button.removeAttribute('data-armed');
  };
  button.addEventListener('click', () => {
    if (armed === undefined) {
      button.textContent = labels.confirm;
      button.setAttribute('data-armed', 'true');
      armed = window.setTimeout(disarm, RESET_ARM_MS);
      return;
    }
    disarm();
    onConfirm();
  });
}

/** The name of a built-in boat on the screen (M113: the dinghy's name is a string). */
function builtInName(id: string): string {
  return id === 'dinghy' ? t('boat.name.dinghy') : (builtInBoat(id)?.name ?? id);
}

/** How many problems of a bad profile the Boat field lists. */
const BOAT_PROBLEMS_SHOWN = 5;

/** Starts the app fresh on another boat: nothing of the old boat's state carries over, only the language (PHASE8_SPEC 16.5). */
function startOnBoat(store: Store, id: string): void {
  openAfterReload('settings/boat');
  const { language } = store.getState().settings;
  const boatKey = id === HANSE_508.meta.id ? '' : `&boat=${encodeURIComponent(id)}`;
  const ar = isAreaId(area.id) ? areaKey(area.id) : '';
  window.location.assign(`${window.location.pathname}?v=1${ar}${boatKey}${languageKey(language)}`);
}

/** The real area's map credits and the not-for-navigation note, in About (PHASE_REAL_AREA_SPEC 6.5). */
function areaCredits(): HTMLElement[] {
  const real = area.real;
  if (!real) return [];
  return [
    el('p', { class: 'settings-note', 'data-testid': 'area-credits' }, [
      `${t('area.credits', { credits: real.credits.join('; ') })} ${t('area.notForNavigation')}`,
    ]),
  ];
}

/**
 * Boat and controls: the boat chooser (the built-in boats and the boats imported on this device)
 * and the step of one tap. Folded below: the boat files (M57, M58; PHASE8_SPEC 15.4, 16.5), with
 * the download of this boat's profile, the import, "Remove this boat" for an imported boat in use,
 * and the guide. The file input has one permanent `change` listener; the Import button only opens
 * the file chooser.
 */
function buildBoatPage(store: Store): HTMLElement[] {
  const select = el('select', {
    class: 'boat-select',
    'aria-label': t('boat.label'),
    'data-testid': 'boat-select',
  });
  const fillSelect = () => {
    select.replaceChildren(
      ...BUILT_IN_BOATS.map((built) =>
        el('option', { value: built.id }, [t('boat.builtIn', { name: builtInName(built.id) })]),
      ),
      ...storedBoats().map((profile) => el('option', { value: profile.id }, [profile.name])),
    );
    select.value = boatId;
  };
  fillSelect();
  select.addEventListener('change', () => {
    setChosenBoat(select.value);
    startOnBoat(store, select.value);
  });

  const download = el(
    'button',
    { type: 'button', class: 'action-button', 'data-testid': 'boat-download' },
    [t('boat.download')],
  );
  download.addEventListener('click', () => {
    downloadJson(`${boatId}.boat.json`, makeBoatProfile(boatId, boatName, boat));
  });

  const status = el('p', {
    class: 'hint',
    role: 'status',
    'aria-live': 'polite',
    'data-testid': 'boat-status',
  });
  const problems = el('ul', { class: 'boat-problems', 'data-testid': 'boat-problems', hidden: '' });
  const importButton = el(
    'button',
    { type: 'button', class: 'action-button', 'data-testid': 'boat-import' },
    [t('boat.import')],
  );
  const input = el('input', {
    type: 'file',
    accept: '.json,application/json',
    hidden: '',
    tabindex: '-1',
    'aria-hidden': 'true',
    'data-testid': 'boat-file',
  });
  const say = (text: string, list: string[] = []) => {
    status.textContent = text;
    problems.replaceChildren(...list.map((line) => el('li', {}, [line])));
    problems.hidden = list.length === 0;
  };
  importButton.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    void (async () => {
      const text = await pickJsonFile(input);
      if (text === null) return;
      if (text === 'tooBig') {
        say(t('boat.problem.tooBig'));
        return;
      }
      let raw: unknown;
      try {
        raw = JSON.parse(text);
      } catch {
        say(t('boat.problem.notJson'));
        return;
      }
      const check = checkBoatProfile(raw);
      if (!check.ok) {
        say(
          t('boat.problem.check', { count: check.problems.length }),
          check.problems
            .slice(0, BOAT_PROBLEMS_SHOWN)
            .map((problem) =>
              problem.kind === 'notInProfile'
                ? t('boat.problem.notInProfile', { key: problem.path })
                : `${problem.path}: ${problem.detail}`,
            ),
        );
        return;
      }
      const saved = saveBoat(check.profile);
      if (saved !== 'ok') {
        say(t(`boat.problem.${saved}` as StringKey));
        return;
      }
      say(t('boat.imported', { name: check.profile.name }));
      fillSelect();
      // A boat edited and imported again while in use: start again on it, so its numbers are used.
      if (check.profile.id === boatId) {
        openAfterReload('settings/boat');
        window.location.reload();
      }
    })();
  });

  const files: HTMLElement[] = [
    // A built-in boat other than the Hanse 508 has no profile to download (M113).
    ...(boatId === 'dinghy' ? [] : [el('p', { class: 'settings-note' }, [t('boat.hint')])]),
    el('div', { class: 'actions' }, [...(boatId === 'dinghy' ? [] : [download]), importButton]),
    input,
    status,
    problems,
  ];
  if (!builtInBoat(boatId)) {
    const remove = el(
      'button',
      {
        type: 'button',
        class: 'action-button action-reset',
        'data-testid': 'boat-remove',
      },
      [t('boat.remove')],
    );
    createConfirmButton(
      remove,
      { idle: t('boat.remove'), confirm: t('boat.removeConfirm') },
      () => {
        removeBoat(boatId);
        setChosenBoat(HANSE_508.meta.id);
        startOnBoat(store, HANSE_508.meta.id);
      },
    );
    files.push(el('div', { class: 'actions' }, [remove]));
  }
  files.push(
    el(
      'a',
      {
        class: 'settings-link',
        href: BOAT_GUIDE_URL,
        target: '_blank',
        rel: 'noopener',
        'data-testid': 'boat-guide',
      },
      [t('boat.guide')],
    ),
  );

  const step = choiceRow(
    'step',
    t('view.step.label'),
    STEP_SIZES.map((size) => ({ value: size, text: t('view.step.option', { value: size }) })),
    (size) => {
      remember({ step: size });
      store.dispatch({ type: 'setStep', step: size });
    },
  );
  const sync = (state = store.getState()) => step.sync(state.settings.step);
  store.subscribe(sync);
  sync();

  return [
    plainRow(t('boat.label'), [select]),
    step.row,
    foldRow('boat-files', t('boat.files'), files),
  ];
}

/**
 * M56 (PHASE8_SPEC 14.4): Your setup. Save writes the link and what this device remembers into a
 * file; Load reads one back, writes the device part to storage and loads the page again on the
 * file's link (a full load, no history entry: the device settings are read at the start). The
 * file input has one permanent `change` listener; the Load button only opens the file chooser.
 */
function buildSetupFile(store: Store): HTMLElement[] {
  const status = el('p', {
    class: 'hint',
    role: 'status',
    'aria-live': 'polite',
    'data-testid': 'setup-status',
  });
  const load = buttonRow('setup-load', t('setup.load'), () => input.click());
  const input = el('input', {
    type: 'file',
    accept: '.json,application/json',
    hidden: '',
    tabindex: '-1',
    'aria-hidden': 'true',
    'data-testid': 'setup-file',
  });

  const saveFile = () => {
    const now = new Date();
    const name = setupFileName(now);
    // The address bar can lag the store by 300 ms, so the link is built from the store.
    const link = serializeUrlState(store.getState());
    const profile = builtInBoat(boatId) ? undefined : storedBoats().find((p) => p.id === boatId);
    downloadJson(name, makeSetupFile(link, readDeviceSettings(), now.toISOString(), profile));
    status.textContent = t('setup.saved', { name });
  };
  input.addEventListener('change', () => {
    void (async () => {
      const text = await pickJsonFile(input);
      if (text === null) return;
      if (text === 'tooBig') {
        status.textContent = t('setup.problem.tooBig');
        return;
      }
      const read = readSetupFile(text);
      if (!read.ok) {
        status.textContent = t(`setup.problem.${read.problem}` as StringKey);
        return;
      }
      // A setup with an imported boat puts the boat on this device first (M58, PHASE8_SPEC 16.6).
      if (read.boatProfile) {
        const saved = saveBoat(read.boatProfile);
        if (saved !== 'ok') {
          status.textContent = t(`boat.problem.${saved}` as StringKey);
          return;
        }
        setChosenBoat(read.boatProfile.id);
      }
      writeDeviceSettings(read.device);
      rememberLink(read.link);
      window.location.replace(`${window.location.pathname}${read.link}`);
    })();
  });

  const save = buttonRow('setup-save', t('setup.save'), saveFile, { hint: t('setup.hint') });
  return [save, load, input, status];
}

/**
 * Share copies a link to exactly what is shown (PHASE1_SPEC 9.2); if the browser does not allow
 * copying, the link is shown selected so it can be copied by hand. Reset asks for a second tap,
 * so a stray tap does not lose the settings.
 */
function buildSharePage(store: Store): HTMLElement[] {
  const status = el('p', { class: 'hint action-status', 'aria-live': 'polite' });
  const linkField = el('input', {
    type: 'text',
    readonly: '',
    class: 'share-link',
    'aria-label': t('view.share.fieldLabel'),
    'data-testid': 'share-link',
    hidden: '',
  });
  const share = () => {
    const link = shareLink(store.getState());
    linkField.value = link;
    const manual = () => {
      linkField.hidden = false;
      linkField.focus();
      linkField.select();
      status.textContent = t('view.share.manual');
    };
    if (!navigator.clipboard?.writeText) {
      manual();
      return;
    }
    navigator.clipboard.writeText(link).then(() => {
      linkField.hidden = true;
      status.textContent = t('view.share.copied');
    }, manual);
  };

  const reset = el(
    'button',
    { type: 'button', class: 'action-button action-reset', 'data-testid': 'reset-button' },
    [t('view.reset.button')],
  );
  createConfirmButton(
    reset,
    { idle: t('view.reset.button'), confirm: t('view.reset.confirm') },
    () => {
      store.dispatch({ type: 'reset' });
      linkField.hidden = true;
      status.textContent = t('view.reset.done');
    },
  );

  return [
    buttonRow('share-button', t('view.share.button'), share, { hint: t('view.share.hint') }),
    linkField,
    ...buildSetupFile(store),
    plainRow(t('view.reset.label'), [reset], t('view.reset.hint')),
    status,
  ];
}
