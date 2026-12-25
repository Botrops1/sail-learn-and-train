import { BUILD_INFO, ISSUES_URL, REPO_URL } from '../app/buildInfo';
import { versionLine } from '../app/buildChannel';
import { areaKey } from '../app/areaStore';
import { removeBoat, saveBoat, setChosenBoat, storedBoats } from '../app/boatStore';
import { makeSetupFile, readSetupFile, setupFileName } from '../app/setupFile';
import type { Store } from '../app/store';
import { serializeUrlState } from '../app/urlState';
import { shareLink } from '../app/urlSync';
import { closeUpWanted } from '../app/closeUp';
import { onTeachingChange, setTeaching, teachingOn } from '../app/teaching';
import {
  BUILT_IN_BOATS,
  HANSE_508,
  boat,
  boatId,
  boatName,
  builtInBoat,
  hasFeature,
} from '../model/boat';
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
import { buildSoundField } from './soundSettings';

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

/** Set before the page reloads for a new language, so the Settings tab or card is open again afterwards (M38, M52). */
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

/**
 * Everything the settings hold (PHASE5_SPEC 6.4): the controls (everything the View tab held
 * except the camera), then About (disclaimer, privacy and maker notes, the report link, version,
 * source). Built once. On a phone it is the
 * body of the Settings section (the Settings tab); elsewhere the body of the settings card the
 * gear opens (`createSettingsMenu`). `panel.ts` moves it.
 */
export function createSettingsContent(
  store: Store,
  showWelcome: () => void,
  keyHelp: KeyHelp,
): HTMLElement {
  const version = versionLine(BUILD_INFO);
  const welcomeAgain = el(
    'button',
    { type: 'button', class: 'about-button', 'data-testid': 'welcome-again' },
    [t('welcome.again')],
  );
  welcomeAgain.addEventListener('click', showWelcome);
  return el('div', { class: 'settings-content', 'data-testid': 'settings-content' }, [
    el('div', { class: 'settings-body' }, buildSettingsBody(store, keyHelp)),
    el('h3', { class: 'settings-about' }, [t('settings.about')]),
    el('footer', { class: 'footer' }, [
      el('p', { class: 'disclaimer', 'data-testid': 'disclaimer' }, [t('footer.disclaimer')]),
      el('p', { class: 'about-note', 'data-testid': 'privacy-note' }, [t('footer.privacy')]),
      el('p', { class: 'about-note', 'data-testid': 'maker-note' }, [t('footer.maker')]),
      ...areaCredits(),
      el(
        'a',
        {
          class: 'report-link',
          href: ISSUES_URL,
          target: '_blank',
          rel: 'noopener',
          'data-testid': 'report-link',
        },
        [t('footer.report')],
      ),
      welcomeAgain,
      el('span', { class: 'version', 'data-testid': 'build-version' }, [
        t(version.key, version.params),
      ]),
      el('a', { href: REPO_URL, target: '_blank', rel: 'noopener' }, [t('footer.source')]),
    ]),
  ]);
}

/**
 * The gear in the chip row and the settings card it opens (PHASE5_SPEC 6.4; M52, PHASE8_SPEC
 * 10.3) on the side and wide layouts; on a phone the gear is hidden (the Settings tab). The card
 * is not modal. `reopen` opens it at the start (the page reloaded for a new language). Returns the
 * card; `panel.ts` puts the settings into its body.
 */
export function createSettingsMenu(
  row: HTMLElement,
  layout: LayoutShell,
  reopen: boolean,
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
  const card = createChipCard(gear, t('settings.title'), 'settings-card', 'settings-title');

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
function buildLanguageField(store: Store): HTMLElement {
  const open = el(
    'button',
    {
      type: 'button',
      class: 'language-open',
      'aria-haspopup': 'dialog',
      'data-testid': 'language-open',
    },
    [],
  );
  const showCurrent = () => {
    const name = languageName(store.getState().settings.language);
    open.textContent = name;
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
    if (code === state.settings.language) {
      close();
      return;
    }
    const link = serializeUrlState({ ...state, settings: { ...state.settings, language: code } });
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
  open.addEventListener('click', show);

  return el('div', { class: 'field', 'data-testid': 'language-setting' }, [
    el('p', { class: 'field-title' }, [t('view.language.label')]),
    open,
  ]);
}

/** Keyboard (M101): a button that opens the key list. Hidden on a phone layout by CSS. */
function buildKeysField(keyHelp: KeyHelp): HTMLElement {
  const open = el(
    'button',
    { type: 'button', class: 'exercise-button', 'data-testid': 'settings-keys' },
    [t('settings.keys.button')],
  );
  open.addEventListener('click', () => keyHelp.open());
  return el('div', { class: 'field keys-field', 'data-testid': 'settings-keys-field' }, [
    el('p', { class: 'field-title' }, [t('settings.keys.label')]),
    el('p', { class: 'hint' }, [t('settings.keys.hint')]),
    open,
  ]);
}

function buildSettingsBody(store: Store, keyHelp: KeyHelp): HTMLElement[] {
  const languageGroup = buildLanguageField(store);

  const stepGroup = el('fieldset', { class: 'field segmented' }, [
    el('legend', {}, [t('view.step.label')]),
    el('p', { class: 'hint' }, [t('view.step.hint')]),
  ]);
  const stepOptions = el('div', { class: 'segments' });
  const stepInputs = STEP_SIZES.map((step) => {
    const input = el('input', { type: 'radio', name: 'step', value: String(step) });
    input.addEventListener('change', () => {
      if (input.checked) store.dispatch({ type: 'setStep', step });
    });
    stepOptions.append(
      el('label', { class: 'segment' }, [
        input,
        el('span', {}, [t('view.step.option', { value: step })]),
      ]),
    );
    return { step, input };
  });
  stepGroup.append(stepOptions);

  const detailGroup = el('fieldset', { class: 'field segmented' }, [
    el('legend', {}, [t('view.detail.label')]),
    el('p', { class: 'hint' }, [t('view.detail.hint')]),
  ]);
  const detailOptions = el('div', { class: 'segments' });
  const detailInputs = DETAIL_LEVELS.map((detail) => {
    const input = el('input', { type: 'radio', name: 'detail', value: detail });
    input.addEventListener('change', () => {
      if (input.checked) store.dispatch({ type: 'setDetail', detail });
    });
    detailOptions.append(
      el('label', { class: 'segment' }, [
        input,
        el('span', {}, [t(`view.detail.${detail}` as StringKey)]),
      ]),
    );
    return { detail, input };
  });
  detailGroup.append(detailOptions);

  const debugInput = el('input', { type: 'checkbox', id: 'debug-toggle' });
  debugInput.addEventListener('change', () =>
    store.dispatch({ type: 'setDebug', debug: debugInput.checked }),
  );
  const debugField = el('div', { class: 'field' }, [
    el('label', { class: 'toggle', for: 'debug-toggle' }, [
      debugInput,
      el('span', {}, [t('view.debug.label')]),
    ]),
    el('p', { class: 'hint' }, [t('view.debug.hint')]),
  ]);

  const labelsInput = el('input', { type: 'checkbox', id: 'labels-toggle' });
  labelsInput.addEventListener('change', () =>
    store.dispatch({ type: 'setLabels', labels: labelsInput.checked }),
  );
  const labelsField = el('div', { class: 'field' }, [
    el('label', { class: 'toggle', for: 'labels-toggle' }, [
      labelsInput,
      el('span', {}, [t('view.labels.label')]),
    ]),
    el('p', { class: 'hint' }, [t('view.labels.hint')]),
  ]);

  // M138: the green stretch on the sheets, one switch for the ropes in use (console only, CSS).
  const zonesInput = el('input', { type: 'checkbox', id: 'zones-toggle' });
  zonesInput.addEventListener('change', () =>
    setTeaching('zones', store.getState().settings.ropesMode, zonesInput.checked),
  );
  const zonesField = el('div', { class: 'field console-only' }, [
    el('label', { class: 'toggle', for: 'zones-toggle' }, [
      zonesInput,
      el('span', {}, [t('zones.setting')]),
    ]),
    el('p', { class: 'hint' }, [t('zones.settingHint')]),
  ]);

  // M140: the ring of courses on the water, the same way.
  const roseInput = el('input', { type: 'checkbox', id: 'rose-toggle' });
  roseInput.addEventListener('change', () =>
    setTeaching('rose', store.getState().settings.ropesMode, roseInput.checked),
  );
  const roseField = el('div', { class: 'field console-only' }, [
    el('label', { class: 'toggle', for: 'rose-toggle' }, [
      roseInput,
      el('span', {}, [t('rose.setting')]),
    ]),
    el('p', { class: 'hint' }, [t('rose.settingHint')]),
  ]);

  // M143: the close-up window, the same way; an exercise opens it in Realistic too.
  const closeUpInput = el('input', { type: 'checkbox', id: 'close-up-toggle' });
  closeUpInput.addEventListener('change', () =>
    setTeaching('closeUp', store.getState().settings.ropesMode, closeUpInput.checked),
  );
  const closeUpField = el('div', { class: 'field console-only' }, [
    el('label', { class: 'toggle', for: 'close-up-toggle' }, [
      closeUpInput,
      el('span', {}, [t('closeUp.setting')]),
    ]),
    el('p', { class: 'hint' }, [t('closeUp.settingHint')]),
  ]);

  const timeBarInput = el('input', { type: 'checkbox', id: 'time-bar-toggle' });
  timeBarInput.addEventListener('change', () =>
    store.dispatch({ type: 'setTimeBar', timeBar: timeBarInput.checked }),
  );
  const timeBarField = el('div', { class: 'field' }, [
    el('label', { class: 'toggle', for: 'time-bar-toggle' }, [
      timeBarInput,
      el('span', {}, [t('view.timeBar.label')]),
    ]),
    el('p', { class: 'hint' }, [t('view.timeBar.hint')]),
  ]);

  const clockInput = el('input', {
    type: 'checkbox',
    id: 'clock-toggle',
    'data-testid': 'clock-switch',
  });
  clockInput.addEventListener('change', () =>
    store.dispatch({ type: 'setClockShown', shown: clockInput.checked }),
  );
  const clockField = el('div', { class: 'field' }, [
    el('label', { class: 'toggle', for: 'clock-toggle' }, [
      clockInput,
      el('span', {}, [t('view.clock.label')]),
    ]),
    el('p', { class: 'hint' }, [t('view.clock.hint')]),
  ]);

  const miniMapInput = el('input', {
    type: 'checkbox',
    id: 'mini-map-toggle',
    'data-testid': 'mini-map-switch',
  });
  miniMapInput.addEventListener('change', () =>
    store.dispatch({ type: 'setMiniMap', miniMap: miniMapInput.checked }),
  );
  const miniMapField = el('div', { class: 'field' }, [
    el('label', { class: 'toggle', for: 'mini-map-toggle' }, [
      miniMapInput,
      el('span', {}, [t('settings.miniMap.label')]),
    ]),
    el('p', { class: 'hint' }, [t('settings.miniMap.hint')]),
  ]);

  // M105: the optional gennaker, stowed or rigged (the Sails section lists the steps).
  const gennakerStowed = el(
    'button',
    { type: 'button', class: 'segment', 'data-testid': 'gennaker-stowed' },
    [t('settings.gennaker.stowed')],
  );
  const gennakerRigged = el(
    'button',
    { type: 'button', class: 'segment', 'data-testid': 'gennaker-rigged' },
    [t('settings.gennaker.rigged')],
  );
  gennakerStowed.addEventListener('click', () =>
    store.dispatch({ type: 'gennaker', command: 'stow' }),
  );
  gennakerRigged.addEventListener('click', () =>
    store.dispatch({ type: 'gennaker', command: 'rig' }),
  );
  const gennakerField = el(
    'fieldset',
    { class: 'field segmented', 'data-testid': 'gennaker-setting' },
    [
      el('legend', {}, [t('settings.gennaker.label')]),
      el('p', { class: 'hint' }, [t('settings.gennaker.hint')]),
      el('div', { class: 'segments' }, [gennakerStowed, gennakerRigged]),
    ],
  );
  const syncGennaker = (state = store.getState(), previous?: typeof state) => {
    if (previous && state.gennaker.stage === previous.gennaker.stage) return;
    const rigged = state.gennaker.stage > 0;
    gennakerStowed.setAttribute('aria-pressed', String(!rigged));
    gennakerRigged.setAttribute('aria-pressed', String(rigged));
  };
  store.subscribe(syncGennaker);
  syncGennaker();

  const sync = (state = store.getState(), previous?: typeof state) => {
    if (
      previous &&
      state.settings === previous.settings &&
      (state.exercise === null) === (previous.exercise === null)
    )
      return;
    const { settings } = state;
    for (const { step, input } of stepInputs) input.checked = step === settings.step;
    for (const { detail, input } of detailInputs) input.checked = detail === settings.detail;
    debugInput.checked = settings.debug;
    labelsInput.checked = settings.labels;
    timeBarInput.checked = settings.timeBar;
    clockInput.checked = settings.clock;
    miniMapInput.checked = settings.miniMap;
    zonesInput.checked = teachingOn('zones', settings.ropesMode);
    roseInput.checked = teachingOn('rose', settings.ropesMode);
    closeUpInput.checked = closeUpWanted(state);
  };
  store.subscribe(sync);
  onTeachingChange(() => sync());
  sync();

  return [
    languageGroup,
    buildKeysField(keyHelp),
    buildSoundField(),
    buildOwnWindowField(),
    buildBoatField(store),
    ...(hasFeature('gennaker') ? [gennakerField] : []),
    labelsField,
    zonesField,
    roseField,
    closeUpField,
    timeBarField,
    clockField,
    miniMapField,
    stepGroup,
    detailGroup,
    buildSetupFile(store),
    ...buildShareAndReset(store),
    debugField,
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
  openAfterReload('settings');
  const { language } = store.getState().settings;
  const boatKey = id === HANSE_508.meta.id ? '' : `&boat=${encodeURIComponent(id)}`;
  const langKey = language === 'en' ? '' : `&lang=${encodeURIComponent(language)}`;
  const ar = isAreaId(area.id) ? areaKey(area.id) : '';
  window.location.assign(`${window.location.pathname}?v=1${ar}${boatKey}${langKey}`);
}

/** The real area's map credits and the not-for-navigation note, in About (PHASE_REAL_AREA_SPEC 6.5). */
function areaCredits(): HTMLElement[] {
  const real = area.real;
  if (!real) return [];
  return [
    el('p', { class: 'about-note', 'data-testid': 'area-credits' }, [
      `${t('area.credits', { credits: real.credits.join('; ') })} ${t('area.notForNavigation')}`,
    ]),
  ];
}

/**
 * M57, M58 (PHASE8_SPEC 15.4, 16.5): Boat. The boat chooser (the Hanse 508 and the boats imported
 * on this device), the boat's name, a button that downloads its profile (every number of the boat
 * in one file), "Import a boat profile", "Remove this boat" for an imported boat in use, and a
 * link to the guide for making a similar boat. The file input has one permanent `change`
 * listener; the Import button only opens the file chooser.
 */
function buildBoatField(store: Store): HTMLElement {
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
        openAfterReload('settings');
        window.location.reload();
      }
    })();
  });

  const field = el('div', { class: 'field', 'data-testid': 'boat-field' }, [
    el('p', { class: 'field-title' }, [t('boat.label')]),
    select,
    el('p', { class: 'boat-name', 'data-testid': 'boat-name' }, [
      builtInBoat(boatId) ? builtInName(boatId) : boatName,
    ]),
    el('div', { class: 'actions' }, [
      // A built-in boat other than the Hanse 508 has no downloadable profile (M113).
      ...(boatId === 'dinghy' ? [] : [download]),
      importButton,
    ]),
    input,
    status,
    problems,
  ]);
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
    field.append(el('div', { class: 'actions' }, [remove]));
  }
  field.append(
    // The profile hint goes with the download: the dinghy has no profile to download (M113).
    ...(boatId === 'dinghy' ? [] : [el('p', { class: 'hint' }, [t('boat.hint')])]),
    el(
      'a',
      {
        class: 'boat-guide',
        href: BOAT_GUIDE_URL,
        target: '_blank',
        rel: 'noopener',
        'data-testid': 'boat-guide',
      },
      [t('boat.guide')],
    ),
  );
  return field;
}

/**
 * M56 (PHASE8_SPEC 14.4): Your setup. Save writes the link and what this device remembers into a
 * file; Load reads one back, writes the device part to storage and loads the page again on the
 * file's link (a full load, no history entry: the device settings are read at the start). The
 * file input has one permanent `change` listener; the Load button only opens the file chooser.
 */
function buildSetupFile(store: Store): HTMLElement {
  const status = el('p', {
    class: 'hint',
    role: 'status',
    'aria-live': 'polite',
    'data-testid': 'setup-status',
  });
  const save = el(
    'button',
    { type: 'button', class: 'action-button', 'data-testid': 'setup-save' },
    [t('setup.save')],
  );
  const load = el(
    'button',
    { type: 'button', class: 'action-button', 'data-testid': 'setup-load' },
    [t('setup.load')],
  );
  const input = el('input', {
    type: 'file',
    accept: '.json,application/json',
    hidden: '',
    tabindex: '-1',
    'aria-hidden': 'true',
    'data-testid': 'setup-file',
  });

  save.addEventListener('click', () => {
    const now = new Date();
    const name = setupFileName(now);
    // The address bar can lag the store by 300 ms, so the link is built from the store.
    const link = serializeUrlState(store.getState());
    const profile = builtInBoat(boatId) ? undefined : storedBoats().find((p) => p.id === boatId);
    downloadJson(name, makeSetupFile(link, readDeviceSettings(), now.toISOString(), profile));
    status.textContent = t('setup.saved', { name });
  });
  load.addEventListener('click', () => input.click());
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
      window.location.replace(`${window.location.pathname}${read.link}`);
    })();
  });

  return el('div', { class: 'field', 'data-testid': 'setup-field' }, [
    el('p', { class: 'field-title' }, [t('setup.label')]),
    el('div', { class: 'actions' }, [save, load]),
    input,
    el('p', { class: 'hint' }, [t('setup.hint')]),
    status,
  ]);
}

/**
 * Share copies a link to exactly what is shown (PHASE1_SPEC 9.2); if the browser does not allow
 * copying, the link is shown selected so it can be copied by hand. Reset asks for a second tap,
 * so a stray tap does not lose the settings.
 */
function buildShareAndReset(store: Store): HTMLElement[] {
  const status = el('p', { class: 'hint action-status', 'aria-live': 'polite' });
  const linkField = el('input', {
    type: 'text',
    readonly: '',
    class: 'share-link',
    'aria-label': t('view.share.fieldLabel'),
    'data-testid': 'share-link',
    hidden: '',
  });
  const share = el(
    'button',
    { type: 'button', class: 'action-button', 'data-testid': 'share-button' },
    [t('view.share.button')],
  );
  share.addEventListener('click', () => {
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
  });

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
    el('div', { class: 'field' }, [
      el('div', { class: 'actions' }, [share, reset]),
      el('p', { class: 'hint' }, [t('view.share.hint')]),
      linkField,
      status,
    ]),
  ];
}
