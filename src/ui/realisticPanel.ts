import type { AppState, Store } from '../app/store';
import { parseUrlState } from '../app/urlState';
import { boat } from '../model/boat';
import { entryFor } from '../model/panelEntries';
import { walkSecondsLeft, type WalkState } from '../model/people';
import {
  STATION_IDS,
  isOpen,
  leadsShown,
  runningTails,
  shownTailSpecs,
  socketAt,
  stationWinch,
  tailSpecs,
  winchOf,
  type HandleReport,
  type RealisticAction,
  type StationId,
  type TailReport,
  type TailSpec,
} from '../model/realistic';
import { createAnchorPanel } from './anchorPanel';
import { createAutopilotPanel } from './autopilotPanel';
import { createEngineLever } from './enginePanel';
import { createHelpPopup } from './helpPopup';
import { createLineRow } from './harbourPanel';
import { createThrusterPair, hasAnyThruster } from './thrusterPanel';
import { el } from './dom';
import { part, quoted, t, type StringKey } from './i18n';
import {
  CONTROL_VIEWS,
  controlView,
  createControl,
  loadText,
  stateText,
  valueText,
} from './ropeControls';
import { createSlotView, slotMode, tapSlot } from './handleDrawing';
import { createMastDrawing } from './mastDrawing';
import { createStationDrawing, noticeText, type StationDrawing } from './stationDrawing';
import { setText, stepButton } from './stepper';

/**
 * Realistic mode of the Ropes tab (PHASE1_SPEC 7.2.2, M4b): one station at a time (Port,
 * Starboard, Helm), alerts from the others, the station drawing, and a strip for the selected
 * clutch with a button for every gesture (open / close, onto the winch, turns, self-tailer,
 * ease, winch button, pull by hand) and what the rope is doing.
 *
 * M4c: the Mast station (the furling gearbox), the strain while a winch works, the winch handle
 * (a bar with where it is and a button for every handle gesture) and a practice scenario.
 */

function kn(newtons: number): string {
  return (newtons / 1000).toFixed(1);
}

/** "Genoa sheet (jib sheet)": the label on the boat and our name where it differs. */
export function tailName(spec: TailSpec): string {
  const name = part(spec.ropeId)?.name ?? spec.ropeId;
  const tail = spec.tail ? t(`real.tailShort.${spec.tail}` as StringKey) : '';
  const plain = (text: string) => text.toLowerCase().replace(/\s+/g, '');
  const ours = plain(name) === plain(spec.label) ? '' : name.toLowerCase();
  const extra = [ours, tail].filter(Boolean).join(', ');
  return extra ? `${quoted(spec.label)} (${extra})` : quoted(spec.label);
}

/** The motor's load against its cut-out (the strain bar, M4c). */
function strainText(strain: number): string {
  const cutOut = boat.realisticMode.electricWinch.cutOutLoadN;
  return t('real.strain.motor', { kn: kn(strain * cutOut), max: kn(cutOut) });
}

/**
 * The console's one-line status of a line (owner, after M121): its name, how far it is moved and
 * what the rope is doing, e.g. "Vang – 50 % eased, slack, 0.3 m spare".
 */
function lineSummary(state: AppState, spec: TailSpec): string {
  const name = tailName(spec);
  const view = spec.controlId
    ? CONTROL_VIEWS.find((candidate) => candidate.id === spec.controlId)
    : undefined;
  if (!view) return name;
  const status = view.status?.(state);
  const value = valueText(view, state.controls[view.id]);
  return `${name} – ${status ? `${value}, ${stateText(status)}` : value}`;
}

/** Lines describing a rope end now: clutch, winch, load and what it is doing. */
function statusLines(
  state: AppState,
  spec: TailSpec,
  forConsole = false,
): { lines: string[]; alert: string | null } {
  const real = state.realistic;
  const open = isOpen(real, spec);
  const winchId = winchOf(real, spec.key);
  const winch = winchId ? real.winches[winchId] : undefined;
  const report: TailReport | undefined = real.reports[spec.key];
  const lines: string[] = [];
  lines.push(
    t(
      !spec.clutch
        ? 'real.status.noClutch'
        : open
          ? 'real.status.clutchOpen'
          : 'real.status.clutchClosed',
    ),
  );
  if (winch) {
    const turns = Math.abs(winch.turns);
    const wrap =
      winch.turns === 0
        ? t('real.status.noTurns')
        : t(winch.turns > 0 ? 'real.status.turnsCw' : 'real.status.turnsCcw', { n: turns });
    lines.push(
      t(winch.selfTailer ? 'real.status.onWinchJaw' : 'real.status.onWinchHand', { wrap }),
    );
  } else {
    lines.push(t('real.status.offWinch'));
  }
  if (report) {
    const load = report.loadN;
    if (load >= boat.realisticMode.loads.fightingN) lines.push(t('real.status.loadFighting'));
    else if (load > 0) {
      // The two sheets show the same line as the Easy strip (M8).
      const sheet = spec.ropeId === 'rope_mainsheet' || spec.ropeId === 'rope_jib_sheet';
      lines.push(sheet ? loadText(load) : t('real.status.load', { kn: kn(load) }));
    } else lines.push(t('real.status.noPull'));
    // Hauling in can take more than the pull out (the out tail, the outhaul, a loaded main's
    // "in" furling tail, M4c).
    const haul = report.haulLoadN;
    if (haul < boat.realisticMode.loads.fightingN && haul > load + 1) {
      lines.push(t('real.status.haulLoad', { kn: kn(haul) }));
    }
    // While the motor works: its load against the cut-out (the strain bar, M4c).
    // (The console's strip shows it on a line of its own while the motor works.)
    if (!forConsole && winch?.button && winch.strain !== null) lines.push(strainText(winch.strain));
    if (open && Number.isFinite(report.holdN) && report.holdN > 0) {
      lines.push(t('real.status.hold', { kn: kn(report.holdN) }));
    }
  }
  if (spec.controlId) {
    const view = CONTROL_VIEWS.find((candidate) => candidate.id === spec.controlId);
    if (view) {
      const value = valueText(view, state.controls[view.id]);
      const status = view.status?.(state);
      lines.push(
        status ? `${t(view.name)}: ${value} · ${stateText(status)}` : `${t(view.name)}: ${value}`,
      );
    }
  }
  return { lines, alert: report ? motionText(report, state.paused) : null };
}

/** “Main outhaul” (Port), …: the clutches that block a furl, and where they are. */
function blockerLabels(keys: string[]): string {
  return keys
    .map((key) => tailSpecs().find((spec) => spec.key === key))
    .map((spec) =>
      spec ? `${quoted(spec.label)} (${t(`real.station.${spec.station}` as StringKey)})` : '',
    )
    .join(', ');
}

/** What the rope is doing, as one line (null when it is simply held). */
function motionText(report: TailReport, paused: boolean): string | null {
  const note = report.note;
  if (note === 'cutOutBlocked' || note === 'stuckBlocked') {
    return t(`real.note.${note}`, { clutches: blockerLabels(report.blockers) });
  }
  if (note) return t(`real.note.${note}` as StringKey);
  if (report.motion === 'running')
    return t(paused ? 'real.motion.runningPaused' : 'real.motion.running');
  if (report.motion === 'hauling') return t('real.motion.hauling');
  if (report.motion === 'easing') return t('real.motion.easing');
  return null;
}

/** Why the cranked handle does not turn, or null while it turns (M4c). */
function handleNoteText(report: HandleReport): string | null {
  const note = report.note;
  if (note === null) return null;
  if (note === 'stuckBlocked') {
    return t('real.note.stuckBlocked', { clutches: blockerLabels(report.blockers) });
  }
  if (note === 'stallGearbox' || note === 'gearboxIn' || note === 'gearboxOut' || note === 'noRope')
    return t(`real.handleNote.${note}`);
  return t(`real.note.${note}`);
}

interface Alert {
  station: StationId;
  text: string;
}

/** Things happening at the other stations (a rope running, a winch cut out). */
function alertsFor(state: AppState): Alert[] {
  const real = state.realistic;
  const alerts: Alert[] = [];
  for (const spec of runningTails(real)) {
    if (spec.station === real.station) continue;
    alerts.push({
      station: spec.station,
      text: t('real.alert.running', {
        label: spec.label,
        station: t(`real.station.${spec.station}` as StringKey),
      }),
    });
  }
  for (const station of STATION_IDS) {
    if (station === real.station) continue;
    const winch = real.winches[stationWinch(station) ?? ''];
    if (winch?.cutOut) {
      alerts.push({
        station,
        text: t('real.alert.cutOut', { station: t(`real.station.${station}` as StringKey) }),
      });
    }
  }
  return alerts;
}

/** The line under the station bar while the captain walks (M112). */
export function walkText(walk: WalkState): string {
  return t('real.walking', {
    station: t(`real.station.${walk.to}` as StringKey),
    s: walkSecondsLeft(walk),
  });
}

/** The Helm section's block (M53): where you stand, and at the helm the wheel and what the helmsman works. */
export function createHelmStation(store: Store): HTMLElement {
  const dispatch = (action: RealisticAction) => store.dispatch({ type: 'realistic', action });
  const wheel = createControl(store, controlView('ctl_rudder'));
  // The helm has no socket, but the handle can be laid down there: it has a slot like the rest.
  const helmSlot = createSlotView(() => {
    const to = tapSlot(slotMode(store.getState().realistic.handle, 'helm'));
    if (to) dispatch({ type: 'handle', to });
  });
  // One person, one place: the helm's controls work only when you stand there.
  const away = el('p', { class: 'hint', 'data-testid': 'helm-away' });
  const go = el('button', { type: 'button', class: 'action-button', 'data-testid': 'helm-go' }, [
    t('real.helm.go'),
  ]);
  go.addEventListener('click', () => dispatch({ type: 'station', station: 'helm' }));
  const thrusterHelm = el('div', { class: 'thruster-helm', 'data-testid': 'thruster-helm' }, [
    createThrusterPair(store, 'helm'),
  ]);
  // A boat without thrusters has no thruster block at the Helm (M57).
  thrusterHelm.hidden = !hasAnyThruster();
  const controls = el('div', { class: 'helm-controls', 'data-testid': 'helm-controls' }, [
    el('p', { class: 'hint explain' }, [t('real.helm.hint')]),
    helmSlot.element,
    el('p', { class: 'hint explain' }, [t('real.helm.slot')]),
    wheel.element,
    createAutopilotPanel(store),
    createEngineLever(store),
    thrusterHelm,
    // The windlass remote (M46): the helmsman lets the chain out without going forward.
    el(
      'div',
      { class: 'helm-windlass', 'data-testid': 'windlass-helm' },
      createAnchorPanel(store, '-helm', true),
    ),
  ]);
  const helm = el('div', { class: 'helm-station', 'data-testid': 'helm-station' }, [
    away,
    go,
    controls,
  ]);
  const refresh = (state: AppState) => {
    const real = state.realistic;
    const here = real.station === 'helm';
    // While he walks the wheel is out of reach, even when he is walking to it (M112).
    const walking = real.walk !== null;
    const atWheel = here && !walking;
    away.hidden = atWheel;
    go.hidden = here;
    controls.hidden = !atWheel;
    if (atWheel) wheel.refresh(state);
    else if (real.walk) setText(away, walkText(real.walk));
    else {
      const where = t(`real.station.${real.station}` as StringKey);
      setText(away, t('real.helm.away', { station: where }));
    }
    helmSlot.update(slotMode(real.handle, 'helm'));
  };
  store.subscribe(refresh);
  refresh(store.getState());
  return helm;
}

/** What `buildRealistic` hands back: the phone's section parts, or the console's tools. */
interface RealisticParts {
  /** The stations section of the phone (the drawings, the strip, the handle bar, the how-to). */
  panel: HTMLElement[];
  /** The tools of the console blocks (M121): what is worked at the station the captain is at. */
  tools: HTMLElement[];
  /** A clutch was chosen on a drawing (the key of its tail). */
  select(key: string): void;
  /** The key of the selected clutch at the captain's station. */
  selected(): string | null;
  update(): void;
}

/** `showSection` shows another section of the panel (M53: the Helm section for the wheel). */
export function createRealisticPanel(
  store: Store,
  openEntry: (id: string) => void = () => undefined,
  showSection: (id: 'helm') => void = () => undefined,
): HTMLElement[] {
  return buildRealistic(store, openEntry, showSection, false).panel;
}

/**
 * M121 (PHASE_CONSOLE_SPEC 9.4): the parts of the stations section that are not a drawing, for the
 * console's line blocks: the selected line's strip, the handle bar, the station's alerts, the walk
 * status, the paused line and the practice. The blocks draw the stations themselves
 * (`createStationDrawing`) and tell the tools which clutch was chosen.
 */
export function createRealisticTools(
  store: Store,
  openEntry: (id: string) => void = () => undefined,
  showSection: (id: 'helm') => void = () => undefined,
): {
  element: HTMLElement;
  update(): void;
  select(key: string): void;
  selected(): string | null;
} {
  const parts = buildRealistic(store, openEntry, showSection, true);
  const element = el(
    'div',
    { class: 'console-tools', 'data-testid': 'console-tools' },
    parts.tools,
  );
  return { element, update: parts.update, select: parts.select, selected: parts.selected };
}

function buildRealistic(
  store: Store,
  openEntry: (id: string) => void,
  showSection: (id: 'helm') => void,
  forConsole: boolean,
): RealisticParts {
  const dispatch = (action: RealisticAction) => store.dispatch({ type: 'realistic', action });
  let selected: string | null = null;

  // Station buttons (one place at a time).
  const stationBar = el('div', {
    class: 'segments station-bar',
    role: 'group',
    'aria-label': t('real.stations.label'),
    'data-testid': 'station-bar',
  });
  // M53: the helm has its own section; the bar has the four places where ropes and the windlass are.
  const stationButtons = STATION_IDS.filter((station) => station !== 'helm').map((station) => {
    const badge = el('span', { class: 'station-badge', hidden: '', 'aria-hidden': 'true' }, ['!']);
    const button = el(
      'button',
      { type: 'button', class: 'station-button', 'data-station': station, 'aria-pressed': 'false' },
      [t(`real.station.${station}` as StringKey), badge],
    );
    button.addEventListener('click', () => dispatch({ type: 'station', station }));
    stationBar.append(button);
    return { station, button, badge };
  });

  const walkStatus = el('p', { class: 'hint', hidden: '', 'data-testid': 'walk-status' });
  const atHelm = el('p', { class: 'hint', hidden: '', 'data-testid': 'real-at-helm' }, [
    t('real.atHelm'),
  ]);
  const alerts = el('div', {
    class: 'station-alerts',
    'aria-live': 'polite',
    'data-testid': 'station-alerts',
  });
  const pausedLine = el('p', { class: 'paused-line', hidden: '' }, [t('real.paused')]);

  // The two drawings (the helm has the wheel instead).
  const select = (key: string) => {
    const spec = tailSpecs().find((s) => s.key === key);
    if (!spec) return;
    selected = key;
    store.dispatch({ type: 'select', partId: spec.ropeId });
    refresh(store.getState());
  };
  const drawings = new Map<StationId, StationDrawing>();
  /** Were the gennaker's sheets led to the winches when the drawings were built (M107)? */
  let leadsDrawn = leadsShown(store.getState().gennaker.stage);
  // The console draws the stations in its own blocks and has no Mast or Bow station (M121).
  if (!forConsole) {
    for (const station of ['port', 'starboard'] as const) {
      drawings.set(station, createStationDrawing(store, station, { onSelect: select }));
    }
  }
  const mast = forConsole ? null : createMastDrawing(store);
  // The Bow station (M46): the windlass and, in the bay, the bow line to a buoy. It has no slot for the winch handle.
  const bow = forConsole
    ? null
    : el('div', { class: 'bow-station', 'data-testid': 'bow-station' }, [
        el('p', { class: 'hint explain' }, [t('real.bow.hint')]),
        ...createAnchorPanel(store, '-bow', false),
        createLineRow(store, 'bl', '-bow'),
      ]);

  // The strip for the selected clutch.
  const stripTitle = el('div', { class: 'control-head' }, [el('span', { class: 'control-name' })]);
  // The console reads the line's state in its title; the lines stay for a screen reader only.
  const stripStatus = el('div', {
    class: forConsole ? 'control-meta real-status visually-hidden' : 'control-meta real-status',
  });
  const stripStrain = el('p', { class: 'real-strain', hidden: '' });
  const stripAlert = el('p', { class: 'real-alert', 'aria-live': 'polite', hidden: '' });
  const stripOther = el('p', { class: 'hint', hidden: '' });
  const goThere = el('button', { type: 'button', class: 'action-button', hidden: '' });

  const action = (label: StringKey, run: () => void, testid: string) => {
    const button = el('button', { type: 'button', class: 'real-action', 'data-testid': testid }, [
      t(label),
    ]);
    button.addEventListener('click', run);
    return button;
  };
  const winchHere = () => stationWinch(store.getState().realistic.station) ?? '';
  const clutchButton = action(
    'real.action.open',
    () => {
      if (!selected) return;
      dispatch({
        type: 'clutch',
        key: selected,
        open: store.getState().realistic.open[selected] !== true,
      });
    },
    'act-clutch',
  );
  const winchButton = action(
    'real.action.onWinch',
    () => {
      if (!selected) return;
      const real = store.getState().realistic;
      if (winchOf(real, selected)) dispatch({ type: 'offWinch', winch: winchHere() });
      else dispatch({ type: 'onWinch', key: selected });
    },
    'act-winch',
  );
  const addTurn = action(
    'real.action.addTurn',
    () => dispatch({ type: 'turn', winch: winchHere(), delta: 1 }),
    'act-add-turn',
  );
  const removeTurn = action(
    'real.action.removeTurn',
    () => dispatch({ type: 'turn', winch: winchHere(), delta: -1 }),
    'act-remove-turn',
  );
  const jawButton = action(
    'real.action.intoJaw',
    () => {
      const winch = store.getState().realistic.winches[winchHere()];
      dispatch({ type: 'selfTailer', winch: winchHere(), into: !winch?.selfTailer });
    },
    'act-jaw',
  );
  const ease = stepButton(t('real.action.ease'), t('real.action.easeAria'), () => {
    if (selected)
      dispatch({ type: 'ease', key: selected, metres: boat.realisticMode.hand.easeStepM });
  });
  ease.classList.add('real-action');
  ease.classList.remove('step-button');
  ease.dataset.testid = 'act-ease';
  const hold = (label: StringKey, testid: string, down: () => void, up: () => void) => {
    const button = el(
      'button',
      { type: 'button', class: 'real-action real-hold', 'data-testid': testid },
      [t(label)],
    );
    button.addEventListener('pointerdown', (event) => {
      if (event.button > 0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      down();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      button.addEventListener(type, up);
    }
    button.addEventListener('keydown', (event) => {
      if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
        event.preventDefault();
        down();
      }
    });
    button.addEventListener('keyup', (event) => {
      if (event.key === ' ' || event.key === 'Enter') up();
    });
    button.addEventListener('blur', up);
    button.addEventListener('contextmenu', (event) => event.preventDefault());
    return button;
  };
  // Let go of the winch that was pressed, even if the user has switched station since.
  let pressedWinch = '';
  const motor = hold(
    'real.action.winch',
    'act-button',
    () => {
      pressedWinch = winchHere();
      dispatch({ type: 'button', winch: pressedWinch, held: true });
    },
    () => {
      const winch = store.getState().realistic.winches[pressedWinch];
      if (winch?.button) dispatch({ type: 'button', winch: pressedWinch, held: false });
    },
  );
  const pull = hold(
    'real.action.pull',
    'act-pull',
    () => {
      if (selected) dispatch({ type: 'pull', key: selected });
    },
    () => {
      if (store.getState().realistic.pull) dispatch({ type: 'pull', key: null });
    },
  );
  const actions = el('div', { class: 'real-actions' }, [
    clutchButton,
    winchButton,
    addTurn,
    removeTurn,
    jawButton,
    ease,
    motor,
    pull,
  ]);
  // The winch handle (M4c): where it is, and a button for every handle gesture.
  const handleSpec = boat.realisticMode.winchHandle;
  const handleWhere = el('p', { class: 'handle-where', 'data-testid': 'handle-where' });
  const handleAlert = el('p', { class: 'real-alert', 'aria-live': 'polite', hidden: '' });
  const handleMeta = el('div', { class: 'control-meta', hidden: '' }, [
    el('span', { class: 'meta-line' }),
    el('span', { class: 'meta-line' }),
  ]);
  const handleTo = (to: 'carry' | 'stow' | 'socket') => () => dispatch({ type: 'handle', to });
  const takeHandle = action('real.handle.take', handleTo('carry'), 'act-handle-take');
  const outHandle = action('real.handle.out', handleTo('carry'), 'act-handle-out');
  const leaveHandle = action('real.handle.leave', handleTo('stow'), 'act-handle-leave');
  const intoHandle = action('real.handle.intoWinch', handleTo('socket'), 'act-handle-in');
  const crankHold = (label: StringKey, testid: string, turnsPerS: number) =>
    hold(
      label,
      testid,
      () => dispatch({ type: 'crank', turnsPerS }),
      () => {
        if (store.getState().realistic.handle.crank !== 0)
          dispatch({ type: 'crank', turnsPerS: 0 });
      },
    );
  const crankCw = crankHold('real.handle.crankCw', 'act-crank-cw', handleSpec.maxTurnsPerS);
  const crankCcw = crankHold('real.handle.crankCcw', 'act-crank-ccw', -handleSpec.maxTurnsPerS);
  const crankOne = crankHold('real.handle.crank', 'act-crank', handleSpec.maxTurnsPerS);
  // The gearbox switch is a toggle (IN to the left, OUT to the right): one button flips it.
  const switchFlip = action(
    'real.gearbox.flipToIn',
    () => {
      const now = store.getState().realistic.gearbox;
      dispatch({ type: 'gearbox', to: now === 'in' ? 'out' : 'in' });
    },
    'act-switch',
  );
  const handleActions = el('div', { class: 'real-actions' }, [
    switchFlip,
    takeHandle,
    outHandle,
    intoHandle,
    leaveHandle,
    crankCw,
    crankCcw,
    crankOne,
  ]);
  const handleBar = el(
    'section',
    {
      class: 'real-strip handle-bar',
      'data-testid': 'handle-bar',
      'aria-label': t('real.handle.title'),
    },
    [
      el('div', { class: 'control-head' }, [
        el('span', { class: 'control-name' }, [t('real.handle.title')]),
      ]),
      // On the console the crank buttons come first, as the line's (a note must not move them).
      ...(forConsole
        ? [handleActions, handleWhere, handleAlert, handleMeta]
        : [handleWhere, handleAlert, handleMeta, handleActions]),
    ],
  );

  // Practice (M4c): the furling line slips; a link from the data file sets it up.
  const practiceButton = el(
    'button',
    { type: 'button', class: 'action-button', 'data-testid': 'practice-furl-slips' },
    [t('real.practice.button')],
  );
  practiceButton.addEventListener('click', () => {
    const scenario = boat.realisticMode.scenarios.find((s) => s.id === 'furlLineSlips');
    if (!scenario) return;
    const { settings: now, learn, appMode } = store.getState();
    const next = parseUrlState(scenario.query, now.detail);
    const settings = { ...next.settings, debug: now.debug, step: now.step };
    // Learn and Harbour mode stay (PHASE5_SPEC 8.3, PHASE7_SPEC 7.4); otherwise the scenario's own
    // ropes mode is the mode.
    store.dispatch({
      type: 'load',
      state: {
        ...next,
        settings,
        learn,
        appMode: appMode === 'learn' || appMode === 'harbour' ? appMode : next.appMode,
      },
    });
  });
  const practice = el(
    'details',
    { class: 'strip-more real-how', 'data-testid': 'practice', 'data-hide-in-exercise': '' },
    [
      el('summary', {}, [t('real.practice.title')]),
      el('p', {}, [t('real.practice.text')]),
      practiceButton,
    ],
  );

  const learnMore = el(
    'button',
    { type: 'button', class: 'action-button learn-more', 'data-testid': 'real-learn' },
    [t('ropes.strip.learn')],
  );
  learnMore.addEventListener('click', () => {
    // Read when tapped: the fold is hidden with the strip when nothing is selected.
    const spec = selected ? tailSpecs().find((candidate) => candidate.key === selected) : undefined;
    if (!spec) return;
    openEntry(spec.ropeId);
  });
  const more = el('details', { class: 'strip-more' }, [
    el('summary', {}, [t('ropes.strip.more')]),
    el('p', { class: 'real-more-text' }),
    learnMore,
  ]);
  // The console keeps the explanations out of the block: a "?" opens them in a small popup, and
  // the title line carries the line's state (owner, after M121).
  const electric = boat.realisticMode.electricWinch.fitted;
  const help = forConsole
    ? createHelpPopup(
        t('real.help.label'),
        (close) => {
          const spec = selected
            ? tailSpecs().find((candidate) => candidate.key === selected)
            : undefined;
          const nodes: HTMLElement[] = [];
          if (spec) {
            const learn = el(
              'button',
              { type: 'button', class: 'action-button learn-more', 'data-testid': 'real-learn' },
              [t('ropes.strip.learn')],
            );
            learn.addEventListener('click', () => {
              close();
              openEntry(spec.ropeId);
            });
            nodes.push(
              el('h3', {}, [tailName(spec)]),
              el('p', {}, [part(spec.ropeId)?.short ?? '']),
              learn,
            );
          }
          const steps = [
            'real.how.1',
            'real.how.2',
            'real.how.3',
            'real.how.4',
            'real.how.5',
          ] as const;
          nodes.push(
            el('h3', {}, [t('real.how.title')]),
            ...steps.map((key) => el('p', {}, [t(key)])),
            // The winch handle is a backup on a boat with electric winches, and not on the console.
            ...(electric ? [] : [el('p', {}, [t('real.how.6')])]),
          );
          return nodes;
        },
        'console-help',
      )
    : null;
  const head = help ? el('div', { class: 'console-tools-head' }, [stripTitle, help.button]) : null;
  const strip = el(
    'section',
    {
      class: 'real-strip',
      'data-testid': 'real-strip',
      'aria-label': t('ropes.strip.label'),
    },
    forConsole
      ? // The buttons come first: a message that appears while Winch in is held (Coming in., the
        // winch load) must not push them down under the finger (owner, PR #311).
        [goThere, actions, stripAlert, stripStrain, stripStatus, stripOther]
      : [stripTitle, stripAlert, stripStatus, stripOther, goThere, actions, more],
  );
  const empty = el('p', { class: 'strip-empty' }, [t('real.strip.empty')]);
  goThere.addEventListener('click', () => {
    const station = goThere.dataset.station;
    if (station === 'port' || station === 'starboard' || station === 'helm') {
      dispatch({ type: 'station', station });
      if (station === 'helm') showSection('helm');
    }
  });

  const howTo = el('details', { class: 'strip-more real-how' }, [
    el('summary', {}, [t('real.how.title')]),
    ...(
      ['real.how.1', 'real.how.2', 'real.how.3', 'real.how.4', 'real.how.5', 'real.how.6'] as const
    ).map((key) => el('p', {}, [t(key)])),
  ]);

  const statusNodes: HTMLElement[] = [];
  const refresh = (state: AppState, previous?: AppState) => {
    const real = state.realistic;
    const station = real.station;

    // Keep the selected clutch in step with the store's selection (a rope tapped in 3D).
    const selectedSpec = selected ? tailSpecs().find((s) => s.key === selected) : undefined;
    if (state.selection !== previous?.selection || selectedSpec?.station !== station) {
      const entry = entryFor(state.selection);
      const matches = (spec: TailSpec) =>
        spec.ropeId === state.selection ||
        (entry !== undefined && entry.partIds.includes(spec.ropeId));
      if (!selectedSpec || !matches(selectedSpec) || selectedSpec.station !== station) {
        const atStation = shownTailSpecs(state.gennaker.stage).find(
          (spec) => spec.station === station && matches(spec),
        );
        selected = atStation?.key ?? null;
      }
    }

    for (const { station: id, button } of stationButtons) {
      button.setAttribute('aria-pressed', String(id === station));
    }
    const list = alertsFor(state);
    for (const { station: id, badge } of stationButtons)
      badge.hidden = !list.some((a) => a.station === id);
    const alertText = list.map((a) => a.text).join(' · ');
    if (alerts.textContent !== alertText) {
      alerts.replaceChildren(
        ...list.map((a) => {
          const go = el(
            'button',
            { type: 'button', class: 'station-alert', 'data-station': a.station },
            [a.text],
          );
          go.addEventListener('click', () => dispatch({ type: 'station', station: a.station }));
          return go;
        }),
      );
    }
    alerts.hidden = list.length === 0;
    pausedLine.hidden = !state.paused;

    // The sheets arrive on (or leave) the winches' drawings as the sail is rigged (M107).
    if (leadsShown(state.gennaker.stage) !== leadsDrawn) {
      leadsDrawn = !leadsDrawn;
      for (const [id, old] of drawings) {
        if (id !== 'port' && id !== 'starboard') continue;
        const next = createStationDrawing(store, id, { onSelect: select });
        old.element.replaceWith(next.element);
        drawings.set(id, next);
      }
    }
    for (const [id, drawing] of drawings) {
      drawing.element.hidden = id !== station;
      if (id === station) drawing.refresh(state, selected);
    }
    atHelm.hidden = station !== 'helm' || real.walk !== null;
    walkStatus.hidden = real.walk === null;
    if (real.walk) setText(walkStatus, walkText(real.walk));
    if (bow) bow.hidden = station !== 'bow';
    if (mast) {
      mast.element.hidden = station !== 'mast';
      if (station === 'mast') mast.refresh(state);
    }
    refreshHandle(state);
    // The console's tools show the handle only where a winch is (port and starboard).
    if (forConsole && (real.walk !== null || (station !== 'port' && station !== 'starboard'))) {
      handleBar.hidden = true;
    }
    // A boat with electric winches has no use for the hand crank on the console (owner, after
    // M121): the bar only shows while the handle is in the hand, so it can be laid down.
    if (forConsole && electric && real.handle.place !== 'carried') handleBar.hidden = true;

    // The strip (the clutches' stations only).
    const spec = selected ? tailSpecs().find((s) => s.key === selected) : undefined;
    // The console's tools also leave the strip out while the captain walks (M121 9.8a.1).
    const noClutches =
      station === 'helm' ||
      station === 'mast' ||
      station === 'bow' ||
      (forConsole && real.walk !== null);
    strip.hidden = noClutches;
    empty.hidden = noClutches || Boolean(spec) || Boolean(state.selection && !spec);
    const otherStation =
      !spec && state.selection ? otherStationFor(state.selection, station) : null;
    stripOther.hidden = !otherStation;
    goThere.hidden = !otherStation;
    if (otherStation) {
      const where = t(`real.station.${otherStation}` as StringKey);
      setText(stripOther, t('real.strip.elsewhere', { station: where }));
      setText(goThere, t('real.strip.go', { station: where }));
      goThere.dataset.station = otherStation;
    }
    strip.classList.toggle('is-empty', !spec);
    for (const node of [stripStatus, actions, more]) node.hidden = !spec;
    const name = stripTitle.firstElementChild as HTMLElement;
    if (head) {
      head.hidden = noClutches;
      stripTitle.hidden = false;
      if (!spec) setText(name, otherStation || state.selection ? '' : t('real.strip.emptyShort'));
    } else stripTitle.hidden = !spec;
    if (!spec) {
      stripAlert.hidden = true;
      stripStrain.hidden = true;
      return;
    }
    setText(name, forConsole ? lineSummary(state, spec) : tailName(spec));
    const isStatic = !spec.controlId;
    const { lines, alert } = isStatic
      ? { lines: [t(`ropes.static.${staticNote(spec.ropeId)}` as StringKey)], alert: null }
      : statusLines(state, spec, forConsole);
    lines.forEach((text, index) => {
      let node = statusNodes[index];
      if (!node) {
        node = el('span', { class: 'meta-line' });
        statusNodes.push(node);
        stripStatus.append(node);
      }
      node.hidden = false;
      setText(node, text);
    });
    statusNodes.slice(lines.length).forEach((node) => (node.hidden = true));
    const notice = real.notice && real.notice.tail === spec.key ? noticeText(real.notice) : null;
    // A carried handle fills the hand: no line end can be worked (owner, after M4c).
    const carried = real.handle.place === 'carried';
    const alertLine = alert ?? notice ?? (carried ? t('real.notice.handleInHand') : null);
    stripAlert.hidden = !alertLine;
    setText(stripAlert, alertLine ?? '');
    stripAlert.classList.toggle('is-running', real.reports[spec.key]?.motion === 'running');
    // The console shows the motor's load only while the winch button works.
    const working = real.winches[stationWinch(station) ?? ''];
    const strain = working?.tail === spec.key && working.button ? working.strain : null;
    stripStrain.hidden = !forConsole || strain === null;
    setText(stripStrain, strain === null ? '' : strainText(strain));

    const open = isOpen(real, spec);
    const winchId = stationWinch(station) ?? '';
    const winch = real.winches[winchId];
    const onThis = winch?.tail === spec.key;
    actions.hidden = isStatic;
    // A line led straight to a winch has no clutch to open (M107).
    clutchButton.hidden = !spec.clutch;
    setText(clutchButton, t(open ? 'real.action.close' : 'real.action.open'));
    clutchButton.setAttribute('aria-pressed', String(open));
    setText(winchButton, t(onThis ? 'real.action.offWinch' : 'real.action.onWinch'));
    winchButton.disabled = !onThis && Boolean(winch?.tail);
    addTurn.disabled = !onThis;
    removeTurn.disabled = !onThis;
    jawButton.disabled = !onThis;
    setText(
      jawButton,
      t(onThis && winch?.selfTailer ? 'real.action.outOfJaw' : 'real.action.intoJaw'),
    );
    // The strip is about the selected rope: its winch button only hauls that rope.
    motor.disabled = !onThis;
    motor.classList.toggle('is-pressed', winch?.button === true);
    pull.hidden = onThis;
    pull.classList.toggle('is-pressed', real.pull === spec.key);
    clutchButton.disabled = carried;
    ease.disabled = carried;
    pull.disabled = carried;
    for (const button of [winchButton, addTurn, removeTurn, jawButton, motor]) {
      button.disabled = button.disabled || carried;
    }
    const moreText = more.querySelector('.real-more-text');
    if (moreText) setText(moreText, part(spec.ropeId)?.short ?? '');
  };

  /** The handle bar: where the handle is, what cranking does, the buttons that apply here. */
  const refreshHandle = (state: AppState) => {
    const real = state.realistic;
    const station = real.station;
    const handle = real.handle;
    const carried = handle.place === 'carried';
    const here = carried || handle.station === station;
    const socket = socketAt(station);
    const atGearbox = socket === boat.realisticMode.mastGearbox.partId;
    const inHere = here && handle.place === 'socket';
    const where = carried
      ? t('real.handle.carried')
      : !here
        ? t(handle.place === 'socket' ? 'real.handle.awaySocket' : 'real.handle.awayStowed', {
            station: t(`real.station.${handle.station}` as StringKey),
          })
        : handle.place === 'stowed'
          ? t('real.handle.hereStowed')
          : t(atGearbox ? 'real.handle.hereGearbox' : 'real.handle.hereWinch');
    setText(handleWhere, where);
    takeHandle.hidden = !(here && handle.place === 'stowed');
    outHandle.hidden = !inHere;
    leaveHandle.hidden = !carried;
    intoHandle.hidden = !(here && handle.place !== 'socket' && socket !== null);
    setText(intoHandle, t(atGearbox ? 'real.handle.intoGearbox' : 'real.handle.intoWinch'));
    crankCw.hidden = !inHere || atGearbox;
    crankCcw.hidden = !inHere || atGearbox;
    crankOne.hidden = !inHere || !atGearbox;
    // The Bow station has no slot for the winch handle (M46).
    handleBar.hidden = station === 'bow';
    const crank = handle.crank;
    crankCw.classList.toggle('is-pressed', inHere && crank > 0 && !atGearbox);
    crankCcw.classList.toggle('is-pressed', inHere && crank < 0);
    crankOne.classList.toggle('is-pressed', inHere && crank !== 0 && atGearbox);
    switchFlip.hidden = station !== 'mast';
    setText(
      switchFlip,
      t(real.gearbox === 'in' ? 'real.gearbox.flipToOut' : 'real.gearbox.flipToIn'),
    );

    const report = inHere && crank !== 0 ? real.handleReport : null;
    const note = report ? handleNoteText(report) : null;
    handleAlert.hidden = note === null;
    setText(handleAlert, note ?? '');
    handleMeta.hidden = report === null || report.note === 'noRope';
    if (report) {
      const [speedLine, forceLine] = [...handleMeta.children] as HTMLElement[];
      if (speedLine) {
        speedLine.hidden = report.speedMps <= 0;
        setText(speedLine, t('real.handle.cranking', { speed: report.speedMps.toFixed(2) }));
      }
      if (forceLine) {
        setText(
          forceLine,
          t('real.strain.handle', {
            n: String(Math.round(report.forceN)),
            max: String(Math.round(report.stallN)),
          }),
        );
      }
    }
  };

  store.subscribe(refresh);
  refresh(store.getState());

  const api = {
    select,
    selected: () => selected,
    update: () => refresh(store.getState()),
  };
  if (forConsole) {
    return {
      ...api,
      panel: [],
      tools: [head as HTMLElement, walkStatus, alerts, pausedLine, strip, handleBar],
    };
  }
  return {
    ...api,
    tools: [],
    panel: [
      stationBar,
      walkStatus,
      atHelm,
      alerts,
      pausedLine,
      ...[...drawings.values()].map((drawing) => drawing.element),
      (mast as NonNullable<typeof mast>).element,
      bow as HTMLElement,
      empty,
      strip,
      handleBar,
      practice,
      howTo,
    ],
  };
}

function staticNote(ropeId: string): string {
  const notes = boat.clutchPanel.staticRopeNotes as Record<string, string | undefined>;
  return notes[ropeId] ?? 'none';
}

/** The station whose clutch holds the selected rope, when it is not this one. */
function otherStationFor(selection: string, station: StationId): StationId | null {
  const entry = entryFor(selection);
  if (entry?.controlId === 'ctl_rudder') return station === 'helm' ? null : 'helm';
  const spec = tailSpecs().find(
    (s) => s.ropeId === selection || (entry !== undefined && entry.partIds.includes(s.ropeId)),
  );
  return spec && spec.station !== station ? spec.station : null;
}
