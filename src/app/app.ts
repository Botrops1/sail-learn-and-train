import { sailingInPlace } from './activity';
import { area, isRealArea, type AreaId } from '../model/area';
import { createScene, type SceneView } from '../render3d/scene';
import { createCameraChip, createViewBottom } from '../ui/cameraChip';
import { createHelmViews } from '../ui/helmViews';
import { createDebugOverlay, type FrameTimes } from '../ui/debugOverlay';
import {
  clearSceneError,
  installErrorBanner,
  showSceneError,
  webglAvailable,
} from '../ui/errorBoundary';
import { el } from '../ui/dom';
import { currentLanguage, setLanguage, t, type StringKey } from '../ui/i18n';
import { drawerSections, sectionAvailable, type DrawerId } from '../ui/modes';
import { createInfoCard } from '../ui/infoCard';
import { highlightIds } from '../model/panelEntries';
import { createPartCard } from '../ui/partCard';
import { createWatchCard } from '../ui/watchCard';
import { createPictureBanner } from '../ui/pictureBanner';
import { createLabels3d, type Labels3d } from '../ui/labels3d';
import { createConsole } from '../ui/console';
import { MENU_ORDER, createMenu, type ConsoleMenu } from '../ui/consoleMenu';
import { hasRopeMap } from '../model/ropeMap';
import { createRopeMap } from '../ui/ropeMap';
import { createConsoleFrame } from '../ui/consoleFrame';
import { createConsoleHarbour } from '../ui/consoleHarbour';
import { createConditionsSetup, createConditionsWidget } from '../ui/conditionsWidget';
import { createConsoleEngine } from '../ui/consoleEngine';
import { createLearnedCard } from '../ui/learnedCard';
import { createTripCard } from '../ui/tripCard';
import { createCloseUpWindow, type CloseUpWindow } from '../ui/closeUpWindow';
import { createWhyPicture } from '../ui/whyPicture';
import { onSpotlight } from '../ui/spotlight';
import { createPointLabel } from '../ui/pointLabel';
import { connectRows } from '../ui/pointRows';
import { createConsoleLines } from '../ui/consoleLines';
import { createConsoleWheel } from '../ui/consoleWheel';
import { removeOldDeviceKeys } from '../ui/deviceSettings';
import { layoutModeFor } from '../ui/layoutMode';
import { createLayout } from '../ui/layout';
import { createMapView, type MapView } from '../ui/mapView';
import { createMiniMap, type MiniMap } from '../ui/miniMap';
import { createModeChip } from '../ui/modeChip';
import { createSpeedPictureView } from '../ui/speedPicture';
import { createPanel, type Panel } from '../ui/panel';
import { createKeyHelp } from '../ui/keyHelp';
import { createKeyboard } from '../ui/keyboard';
import { createSettingsContent, createSettingsMenu, takeOpenAfterReload } from '../ui/settingsMenu';
import { isSettingsPageId } from '../ui/settingsPages';
import { createModePicker } from '../ui/modePicker';
import { createCaptainBubble } from '../ui/captainBubble';
import { createSheet } from '../ui/sheet';
import { createAlertCentre } from '../ui/alertCentre';
import { createConsoleChip } from '../ui/consoleChip';
import { createSoundChip } from '../ui/soundChip';
import { createSoundEngine } from '../audio/engine';
import { createCapsizeCard } from '../ui/capsizePanel';
import { createStepCard } from '../ui/stepCard';
import { createExerciseBar } from '../ui/exerciseBar';
import { twaSignedDeg } from '../model/exercises';
import { mpsToKn } from '../model/angles';
import { boat, boatId, hasFeature, isDinghy } from '../model/boat';
import { startPlaceKey } from './areaStore';
import { isTimeLapseScale } from '../model/timeScale';
import { createWelcome, shouldWelcome, welcomeSeen } from '../ui/welcome';
import { createGhostLabel } from '../ui/ghostLabel';
import { placeOf } from '../ui/panelTabs';
import { createRewindBar } from '../ui/rewindBar';
import { sheetWord } from '../ui/sailsPanel';
import { ghostNow } from './ghost';
import { createTimeBar, topClearance, trackTopHeight } from '../ui/timeBar';
import { ropesTabShows } from '../ui/ropesTab';
import { createExerciseBack } from '../ui/exerciseBack';
import { START_AFTER_RELOAD, WATCH_AFTER_RELOAD, playForLearner } from '../ui/exercisePanel';
import { createInstrumentStrip } from '../ui/instrumentStrip';
import { createWindIndicator } from '../ui/windIndicator';
import { defaultDetail } from '../model/settings';
import { createStore, MAX_STEP_S } from './store';
import { teachingOn } from './teaching';
import { createSmoothPushes, pushesNow } from './pushes';
import { roseShown } from './windRose';
import { createRewind } from './rewind';
import { createRunRecorder } from './runRecorder';
import { createSpeedPicture } from './speedPicture';
import { createTrimZones } from './trimZones';
import { DEMO_MAX_SCALE, DEMO_PART_S, recipeHidden, stepSpeedUp } from './exerciseRun';
import { createExerciseDemo } from '../ui/exerciseDemo';
import { watchCourse } from './courseProgress';
import { watchForExercises } from './exerciseReturn';
import { watchMistakes } from './practiceMemory';
import { watchTrips } from './tripMemory';
import { createFindIt, type FindIt } from '../ui/findIt';
import { createCourse } from '../ui/course';
import { createLogbook } from '../ui/logbook';
import { watchRemembered, withRemembered } from './remembered';
import { parseUrlState } from './urlState';
import { startUrlSync } from './urlSync';

/** How often the FPS figure is refreshed, ms. */
const FPS_WINDOW_MS = 500;

/** Wires store, layout, panel, 3D view and the main loop together. */
export function startApp(host: HTMLElement, options: { missingBoat?: string | null } = {}): void {
  // Before `startUrlSync` writes settings into the address bar: the welcome shows only without any.
  const firstSearch = window.location.search;
  // The language first: every element below is built once with t() (PHASE4_SPEC 9.3).
  const initial = parseUrlState(
    withRemembered(
      // With no link the real area opens in its marina (owner, 2026-12-22).
      firstSearch.replace(/^\?/, '') === '' && isRealArea() && hasFeature('harbour')
        ? `?ar=${area.id}${startPlaceKey(area.id as AreaId)}`
        : firstSearch,
    ),
    defaultDetail(window.screen.width, window.screen.height),
  );
  setLanguage(initial.settings.language);
  document.documentElement.lang = currentLanguage();
  document.title = t('app.title');
  const store = createStore(initial);
  // M170: on an upright phone the bare address opens on Boat.
  if (firstSearch === '' && layoutModeFor(window.innerWidth, window.innerHeight) === 'stacked') {
    store.dispatch({ type: 'setAppMode', mode: 'learn' });
  }
  startUrlSync(store);
  watchForExercises(store);
  watchCourse(store);
  watchMistakes(store);
  watchTrips(store);
  watchRemembered(store);

  removeOldDeviceKeys();
  const layout = createLayout(host);
  const reportError = installErrorBanner(layout.root);
  // The top area (strip, time bar, clock) is built first: the sheet sizes itself below it. It
  // joins the view further down, in its old place among the overlays.
  const top = el('div', { class: 'view-top', 'data-testid': 'view-top' });
  const sheet = createSheet(layout, layout.view, top);
  // The settings and the mode picker are built once (M52): a phone shows them in
  // sections of its sheet, elsewhere the cards of the gear and the mode chip hold them (`panel.ts` moves them).
  // `welcome` is assigned further down, once the panel and the 3D view exist (as `reframe` is).
  let welcome: { open(): void } | undefined = undefined;
  const keyHelp = createKeyHelp();
  const settingsContent = createSettingsContent(
    store,
    () => {
      if (layout.viewport().mode === 'stacked') sheet.setHeight('peek');
      welcome?.open();
    },
    keyHelp,
  );
  // The page may have reloaded for a new language (the settings open again) or a new
  // area (the Location section opens again); read once.
  const [reopenId, reopenPage] = (takeOpenAfterReload() ?? '').split('/');
  const reopen = reopenId === 'settings';
  // The chip row at the bottom of the view (M25): the gear always (the settings work without
  // WebGL), the camera chip only with the 3D view. A phone has its gear in the top line (M170).
  const chipRow = createViewBottom(layout.view);
  const modePicker = createModePicker(store, () => modeCard.close(true));
  // The mode chip comes first in the row, with or without WebGL.
  const modeCard = createModeChip(chipRow, store, layout);
  const settingsCard = createSettingsMenu(chipRow, layout, reopen, settingsContent);
  // A new boat comes back on the page it was chosen on.
  if (reopen && isSettingsPageId(reopenPage)) settingsContent.showPage(reopenPage);
  // The sound (M87): off until the learner switches it on; the engine starts inside a tap.
  const sound = createSoundEngine(store);
  // The console (a band of blocks along the bottom) and the menu with its one drawer: built once
  // on every layout, shown on the console layout only (`panel.ts` fills them).
  // The sails strip opens a Learn entry or the Sails drawer; `panel` exists a little later.
  const late: { panel?: Panel; menu?: ConsoleMenu; map?: MapView } = {};
  /**
   * A sail or line name tapped on the console (owner, PR #311): during an exercise run it opens
   * nothing (the step card keeps the right column and the run goes on); in Exercise mode between
   * runs the entry opens without leaving the mode; otherwise the app switches to Learn as before.
   */
  const openLearnFor = (id: string) => {
    const { appMode, exercise } = store.getState();
    if (appMode !== 'exercise') late.panel?.openLearnEntry(id);
    else if (exercise?.status !== 'running' && exercise?.status !== 'mistake')
      late.panel?.showLearnEntry(id);
  };
  // M138: the green zones of the sheets, worked out a little in every frame.
  const zones = createTrimZones();
  // M164: the run as it is sailed, for the picture in its summary.
  const recorder = createRunRecorder();
  // M165: how fast she can sail on every course, and what the learner has reached of it.
  const speeds = createSpeedPicture();
  recorder.onSailed(speeds.add);
  const speedPicture = createSpeedPictureView(speeds);
  // M142: what pushes her, drawn at the boat; the dinghy has no keel to draw.
  const why = createWhyPicture(layout.view);
  const smoothPushes = createSmoothPushes();
  let keelHeld = false;
  // M143: built with the chip row further down; it needs the 3D view.
  let closeUp: CloseUpWindow | undefined;
  onSpotlight((spotlight) => {
    if (!spotlight) return;
    why.set(false);
    closeUp?.putBack();
  });
  const consoleView = createConsole(
    layout.view,
    store,
    layout,
    {
      openLearn: openLearnFor,
      openSails: () => late.menu?.open('sails'),
      openDrawer: (id) => late.menu?.open(id),
      fitStrip: (strip) => modeCard.fitWith(strip),
    },
    zones,
    isDinghy() ? null : why.button,
  );
  const learned = createLearnedCard(layout.view, store);
  createTripCard(layout.view, store);
  // M141: the mouse names what it rests on, and rows and ropes light each other.
  createPointLabel(layout.view, store);
  connectRows(consoleView.root);
  consoleView.root.dataset.boat = isDinghy() ? 'dinghy' : 'hanse508';
  // The wheel and engine blocks are drawn once and stay in their slots on every ropes mode. They
  // are in the page on the console layout only: on the phone the sheet's own sections carry the
  // same test ids and element ids.
  const wheelBlock = createConsoleWheel(store);
  const engineBlock = createConsoleEngine(store);
  // M121: the port and starboard line blocks (the Ropes section is not in the page on the console).
  const lineBlocks = [
    ['port', createConsoleLines(store, 'port', openLearnFor, zones)],
    ['starboard', createConsoleLines(store, 'starboard', openLearnFor, zones)],
  ] as const;
  const seatBlocks = () => {
    if (layout.viewport().mode === 'console') {
      if (!wheelBlock.isConnected) consoleView.slot('wheel').append(wheelBlock);
      if (!engineBlock.isConnected) consoleView.slot('engine').append(engineBlock);
      for (const [side, block] of lineBlocks) {
        if (!block.isConnected) consoleView.slot(side).append(block);
      }
    } else {
      wheelBlock.remove();
      engineBlock.remove();
      for (const [, block] of lineBlocks) block.remove();
    }
  };
  seatBlocks();
  layout.onChange(seatBlocks);
  // M122: the harbour gear is a block of the band, folded at every load.
  createConsoleHarbour(store, consoleView);
  const menuLabels: Record<DrawerId, StringKey> = {
    exercises: 'menu.exercises',
    goal: 'menu.goal',
    learn: 'menu.learn',
    sails: 'menu.sails',
    conditions: 'menu.conditions',
    place: 'menu.place',
    status: 'menu.status',
  };
  // The Conditions drawer has no menu button: the widget opens it, and its header has Set up.
  const menu = createMenu(
    layout.view,
    store,
    [...MENU_ORDER, 'conditions' as const].map((id) => {
      const sections = drawerSections(id);
      return {
        id,
        label: t(menuLabels[id]),
        sections,
        shown: () =>
          sections.some((section) => sectionAvailable(section, store.getState(), 'console')),
        ...(id === 'conditions'
          ? {
              button: false,
              header: () => createConditionsSetup(store, () => late.menu),
              returnTo: () => conditionsWidget,
            }
          : {}),
      };
    }),
  );
  late.menu = menu;
  menu.addButton(createExerciseBack(store, menu.close));
  createConsoleFrame(layout.view, layout);
  const conditionsWidget = createConditionsWidget(store, menu);
  // M158: the rope map stands where the drawer does, so one closes the other.
  if (hasRopeMap()) {
    const ropeMap = createRopeMap(layout.view, store, layout, menu.close);
    menu.onChange((id) => id !== null && ropeMap.close());
    menu.pane('learn').prepend(ropeMap.button('rope-map-learn'));
    consoleView.slot('port').append(ropeMap.button('rope-map-lines'));
  }
  const showWidget = () => {
    conditionsWidget.hidden = layout.viewport().mode !== 'console';
  };
  showWidget();
  layout.onChange(showWidget);
  let partCard: ReturnType<typeof createPartCard> | undefined;
  let findIt: FindIt | null = null;
  const panel: Panel = createPanel(
    layout.panel,
    store,
    sheet,
    layout,
    settingsContent.element,
    modePicker,
    { mode: modeCard, settings: settingsCard },
    reopenId === 'settings' || reopenId === 'place' ? reopenId : null,
    { console: consoleView, menu },
    { recorder, speedPicture: speedPicture.root },
    // The map is built further down; without the 3D view there is none and the tap does nothing.
    () => {
      if (!late.map) return;
      store.dispatch({ type: 'setCameraPreset', preset: 'map' });
      if (layout.viewport().mode === 'stacked') sheet.setHeight('peek');
      late.map.pickGoal();
    },
    // M171: a part of the list shows on the boat; without the 3D view its entry opens.
    {
      pick: (id) => (partCard ? partCard.pick(id) : store.dispatch({ type: 'openLearn', id })),
      drawn: (id) => highlightIds(id).some((one) => scene?.isDrawn(one)),
      quiz: () => findIt?.start(),
    },
  );
  late.panel = panel;
  // The day out's card stands there too: a part's plan and its end come forward.
  store.subscribe(({ trip }, { trip: before }) => {
    if (trip === before || (trip?.phase !== 'plan' && trip?.phase !== 'end')) return;
    if (menu.openId() === 'goal') menu.close();
  });
  // The step card and the exercise bar stand where the drawer does, so starting an exercise closes
  // the Exercises drawer ("Open in Exercises" on the step card brings it back).
  // M123 (PHASE_CONSOLE_SPEC 11.5): the drawer opens again for the debrief (done or failed), also
  // in place of the Sails drawer a gennaker step opened.
  let wasRunning = store.getState().exercise?.status === 'running';
  let lastStatus = store.getState().exercise?.status ?? '';
  store.subscribe(() => {
    const status = store.getState().exercise?.status ?? '';
    const running = status === 'running';
    if (running && !wasRunning && menu.openId() === 'exercises') menu.close();
    wasRunning = running;
    const ended = (status === 'done' || status === 'failed') && status !== lastStatus;
    const wasActive = lastStatus === 'running' || lastStatus === 'mistake';
    lastStatus = status;
    menu.update();
    if (ended && wasActive && layout.viewport().mode === 'console') menu.open('exercises');
  });
  const debug = createDebugOverlay(layout.view, store);

  // Error boundary (M5): without WebGL, or if the 3D view fails, a message takes its place and
  // the panel, the wind chip and Pause keep working.
  let scene: SceneView | undefined;
  if (!webglAvailable()) {
    showSceneError(layout.view, 'scene.unsupported');
  } else {
    try {
      scene = createScene(layout.view, store);
    } catch (error) {
      showSceneError(layout.view, 'scene.unsupported', error);
    }
  }

  // Under the view's own buttons and cards.
  const labels: Labels3d | undefined = scene ? createLabels3d(layout.view, store) : undefined;
  // M131: the captain's advice; without the 3D view, and on the map, it stands at the top.
  const bubble = createCaptainBubble(layout.view, store, consoleView);
  // The bird's-eye map (M7) takes the 3D view's place while the camera is on Map. It needs no
  // WebGL, but without the camera chip there is no way back, so it comes with the 3D view.
  const map = scene ? createMapView(layout.view, store, layout) : undefined;
  if (map) late.map = map;
  // The mini-map (M28) sits over the 3D view while Sailing; it needs the 3D view and the sheet.
  const miniMap: MiniMap | undefined = scene
    ? createMiniMap(layout.view, store, layout, sheet)
    : undefined;
  // The top of the view: the instrument strip and the time bar (Pause), side by side or, where
  // the view is too narrow for both, the bar under the strip.
  layout.view.append(top);
  if (options.missingBoat) showMissingBoat(layout.view, options.missingBoat);
  createInstrumentStrip(
    top,
    store,
    () => {
      // On a phone Conditions is in Sail, which is a mode of its own.
      const { appMode, exercise, settings } = store.getState();
      if (layout.viewport().mode === 'stacked' && !exercise && placeOf(appMode) !== 'sail') {
        store.dispatch({ type: 'setAppMode', mode: settings.ropesMode });
      }
      panel.showSection('conditions');
    },
    panel.showLearnEntry,
    layout,
  );
  // The wind compass stands inside the instrument card, at its right end (owner, after M122).
  top.querySelector('[data-testid="instrument-strip"]')?.append(conditionsWidget);
  // The time widget (M92: the speed, the clock and Pause in one) and the Attention chip. On a phone both wrappers vanish (`display: contents`) and their
  // children join the top row.
  const topRight = el('div', { class: 'top-right', 'data-testid': 'top-right' });
  const topChips = el('div', { class: 'top-chips' });
  topRight.append(topChips);
  top.append(topRight);
  // The time widget joins the wrapper: on the console the wrapper stands centred at the top with
  // Attention beside or under it (owner, PR #311).
  const timeBar = createTimeBar(topRight, layout.view, store, layout);
  // M145: the last two minutes, and sailing on from any moment of them.
  // M170: the phone's gear stands at the right end of the top line.
  topRight.append(panel.gear);
  const rewind = createRewind(store);
  const rewindBar = createRewindBar(topRight, layout.view, store, layout, rewind);
  const ghostLabel = createGhostLabel(layout.view, rewind.forgetTry);
  // M116: the capsize card sits above the step card.
  createCapsizeCard(top, store);
  createStepCard(top, store, layout, () => panel.showSection('exercises'));
  // The step bar over the bottom of the view; `reframe` is assigned further down (a no-op without 3D).
  let reframe = () => {};
  const demo = createExerciseDemo(store);
  createExerciseBar(layout.view, store, layout, sheet, panel, () => reframe());
  const watching = createWatchCard(layout, store, sheet, (id) => scene?.isDrawn(id) ?? false);
  // After the step bar, so its key listener runs first and keeps ← → and the number keys in a run.
  createKeyboard(store, keyHelp, {
    toggleConsole: () => consoleView.setShown(!consoleView.shown()),
    toggleCloseUp: () => closeUp?.toggle(),
    goBack: rewindBar.press,
    pressPause: () => {
      if (!rewindBar.sailOn()) timeBar.press();
    },
    toggleMap: map
      ? () => {
          const onMap = store.getState().camera.preset === 'map';
          const preset = onMap ? (map.before() ?? 'side-port') : 'map';
          store.dispatch({ type: 'setCameraPreset', preset });
        }
      : null,
  });
  // CSS hides what would load a scene (and end the run) while an exercise exists.
  const markExercise = () => {
    document.documentElement.toggleAttribute('data-exercise', store.getState().exercise !== null);
  };
  markExercise();
  store.subscribe(markExercise);
  if (store.getState().settings.debug) {
    // For the browser checks (PHASE10_SPEC 6.5): drive and read an exercise.
    (window as unknown as Record<string, unknown>).__sailExercise = {
      dispatch: (action: Parameters<typeof store.dispatch>[0]) => store.dispatch(action),
      state: () => {
        const run = store.getState().exercise;
        return run ? { ...run, waypoints: run.waypoints.length } : null;
      },
      read: () => {
        const s = store.getState();
        return {
          boatId,
          dinghy: s.dinghy,
          twsKn: s.wind.twsKn,
          twaDeg: twaSignedDeg(s),
          speedKn: mpsToKn(s.boat.speedMps),
          heelDeg: s.boat.heelDeg,
          controls: s.controls,
          jibOutPct: 100 * s.rig.jibSolution.unfurled,
          engineRunning: s.engine.running,
          gear: s.engine.gear,
          paused: s.paused,
          timeScale: s.settings.timeScale,
          boomDeg: s.rig.theta.value,
          gybing: s.rig.gybing,
          eastM: s.boat.eastM,
          northM: s.boat.northM,
          headingDeg: s.boat.headingDeg,
          speedMps: s.boat.speedMps,
          leverPct: s.engine.leverPct,
          thrusters: s.thrusters,
          lines: s.lines.lines.map((l) => l.code),
          crew: s.lines.crew?.code ?? null,
          anchorPhase: s.anchor.phase,
          chainOutM: s.anchor.chainOutM,
          anchorEastM: s.anchor.eastM,
          anchorNorthM: s.anchor.northM,
          anchorCutOut: s.anchor.cutOut,
          walking: s.realistic.walk !== null,
        };
      },
    };
  }
  // The camera frames the boat below the time bar; `resize` is set once the scene exists.
  trackTopHeight(layout.view, top, () => reframe());
  createWindIndicator(layout.view, store);
  const card = createInfoCard(layout, store, {
    shownInPanel: (partId) =>
      (panel.shows('ropes') &&
        ropesTabShows(partId) &&
        store.getState().appMode !== 'learn' &&
        !sailingInPlace(store.getState())) ||
      (panel.shows('learn') && store.getState().learn === partId),
    atPeek: sheet.atPeek,
    atFull: sheet.atFull,
    // Owner, PR #311: on the console the Learn drawer is the one card; the part card waits.
    besideDrawer: () => layout.viewport().mode !== 'stacked' && menu.openId() === 'learn',
    // Sailing in a place stays (issue #102; was Harbour mode); the other modes switch to Learn mode.
    showLearn: (id) =>
      sailingInPlace(store.getState()) || store.getState().appMode === 'exercise'
        ? panel.showLearnEntry(id)
        : panel.openLearnEntry(id),
  });
  if (scene) partCard = createPartCard(layout, store, sheet, panel);
  menu.onChange(() => card.refresh());
  // Owner, PR #317: with the Learn drawer open, tapping another part opens its article there.
  store.subscribe((state, previous) => {
    if (
      state.selection &&
      state.selection !== previous.selection &&
      layout.viewport().mode !== 'stacked' &&
      menu.openId() === 'learn'
    )
      panel.showLearnEntry(state.selection);
  });
  // M109: the card that says a picture of a sail not on this boat is showing.
  layout.view.append(createPictureBanner(store));
  panel.onChange(() => card.refresh());
  sheet.onChange(() => {
    card.refresh();
    reframe();
  });
  // Whether the card stays away depends on the open entry (the Learn section shows the same part).
  store.subscribe((state, previous) => {
    if (state.learn !== previous.learn) card.refresh();
  });
  if (scene) {
    // The phone can take the graphics memory back (many tabs, low memory): say so until it
    // returns.
    scene.canvas.addEventListener('webglcontextlost', () =>
      showSceneError(layout.view, 'scene.lost'),
    );
    scene.canvas.addEventListener('webglcontextrestored', () => clearSceneError(layout.view));
    if (map) {
      createCameraChip(chipRow, store, map);
      createHelmViews(layout.view, store);
    }
    const view = scene;
    const resize = () => {
      const viewBox = layout.view.getBoundingClientRect();
      const stacked = layout.viewport().mode === 'stacked';
      // Stacked: the boat is framed above the sheet and the chip row (PHASE5_SPEC 3.3); side by
      // side the panel is beside the view, so only the chip row covers it.
      // The step bar (M79) stands between the sheet and the chip row on a phone: its height counts.
      const stackPx = parseFloat(layout.view.style.getPropertyValue('--exercise-stack-h')) || 0;
      // On a computer the bar may stand over the chip row, or beside it in the row (owner, PR 168).
      const stackBox = layout.view.querySelector('[data-testid="exercise-stack"]');
      const barTop =
        stackBox instanceof HTMLElement && stackBox.offsetHeight > 0
          ? stackBox.getBoundingClientRect().top
          : Infinity;
      const inset = stacked
        ? sheet.cameraInset() + stackPx
        : viewBox.bottom - Math.min(chipRow.getBoundingClientRect().top, barTop, consoleView.top());
      view.resize(
        layout.view.clientWidth,
        layout.view.clientHeight,
        inset,
        stacked,
        // Stacked (phones): the strip spans the view's width, so the boat is framed below the
        // whole top area, also in Held still where the time bar sits beside the strip.
        stacked ? Math.ceil(top.offsetTop + top.offsetHeight + 4) : topClearance(top),
        stacked ? 0 : rightColumn(viewBox),
      );
    };
    /**
     * The console's right column (owner, PR #311): the step card and an open drawer cover the
     * right of the view, so the boat is framed in the part left of them (about a third in).
     */
    const rightColumn = (viewBox: DOMRect) => {
      let left = viewBox.right;
      for (const node of layout.view.querySelectorAll<HTMLElement>(
        '.view-top > .step-card, .console-drawer, .rope-map, .close-up[data-swapped]',
      )) {
        if (node.hidden || node.offsetHeight === 0) continue;
        left = Math.min(left, node.getBoundingClientRect().left);
      }
      return Math.max(0, viewBox.right - left);
    };
    reframe = resize;
    const observer = new ResizeObserver(resize);
    observer.observe(layout.view);
    observer.observe(consoleView.root);
    // Built before this point: the step card and the drawer change the framing when they show.
    for (const node of layout.view.querySelectorAll(
      '.view-top > .step-card, .console-drawer, .rope-map',
    ))
      observer.observe(node);
    resize();
  }
  // The history of the short alerts (M36, issue #80). After the camera chip, so that its button
  // stands between the camera chip and the gear in the chip row.
  createAlertCentre(topChips, chipRow, layout.view, store, layout, panel.showLearnEntry);
  // The speaker chip (M87): a computer only (CSS hides it on a phone), before the gear.
  if (sound.supported) createSoundChip(chipRow);
  createConsoleChip(chipRow, consoleView);
  if (scene)
    closeUp = createCloseUpWindow(layout.view, chipRow, store, layout, zones.now, () => reframe());

  // The welcome (M85): a first visit to the bare address opens it; Settings → About opens it again.
  findIt = scene
    ? createFindIt(layout.view, store, layout, sheet, menu.close, scene.isDrawn)
    : null;
  createLogbook(store, layout);
  const course = createCourse(store, layout, findIt?.start ?? null);
  welcome = createWelcome(
    store,
    layout,
    sheet,
    scene !== undefined,
    () => panel.showSection('learn'),
    course.open,
  );
  if (shouldWelcome(firstSearch, welcomeSeen())) welcome.open();
  // An exercise chosen to watch or to do in the real area moved the boat to the practice waters:
  // it starts there.
  else if (
    (reopenId === WATCH_AFTER_RELOAD || reopenId === START_AFTER_RELOAD) &&
    scene !== undefined &&
    store.getState().exercise?.status === 'setup'
  ) {
    if (reopenId === WATCH_AFTER_RELOAD) playForLearner(store);
    else store.dispatch({ type: 'exercise', command: 'start' });
    if (layout.viewport().mode === 'stacked') sheet.setHeight('peek');
  }

  let frames = 0;
  let windowStart = performance.now();
  let fps = 0;
  let last: number | undefined;
  // Frame times for the debug overlay (M5 performance pass), summed over the FPS window.
  const sums = { worstFrameMs: 0, stepMs: 0, drawMs: 0 };
  let times: FrameTimes | undefined;
  let stepFailed = false;
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    const raw = last === undefined ? 0 : (now - last) / 1000;
    if (last !== undefined) sums.worstFrameMs = Math.max(sums.worstFrameMs, now - last);
    // The rig moves towards the controls (lagged ropes, smoothed boom), then it is drawn.
    const start = performance.now();
    try {
      const { exercise: run, settings } = store.getState();
      if (run !== null && run.demo !== null && run.status === 'running') {
        // PHASE10_PHONE_SPEC 4.2: the pilots were tuned at 0.05 s, so a demo plays in parts of at
        // most that, and at ×4 at most; a step's own speed-up (M96) raises that cap, and a
        // time-lapse step plays in parts of the slice length.
        const up = stepSpeedUp(store.getState());
        const scale = Math.min(settings.timeScale, Math.max(DEMO_MAX_SCALE, up ?? 0));
        const appDt = Math.min(raw, MAX_STEP_S) * scale;
        const partS = isTimeLapseScale(scale) ? boat.windModes.timeLapseSliceS : DEMO_PART_S;
        const parts = Math.max(1, Math.ceil(appDt / partS));
        const play = (dt: number) => {
          demo.frame();
          store.dispatch({ type: 'step', dt });
        };
        for (let i = 0; i < parts && !watching.reading(); i += 1)
          play(appDt / parts / settings.timeScale);
        watching.hurry(() => play(partS / store.getState().settings.timeScale));
      } else {
        store.dispatch({ type: 'step', dt: raw });
      }
    } catch (error) {
      // Said once (console and banner), not every frame.
      if (!stepFailed) console.error(error);
      stepFailed = true;
      reportError(error);
    }
    last = now;
    const onConsole = layout.viewport().mode === 'console';
    const { ropesMode } = store.getState().settings;
    // An own try hides the green until Help (M163).
    const green = onConsole && teachingOn('zones', ropesMode) && !recipeHidden(store.getState());
    zones.frame(store.getState(), now, green);
    const sailed = store.getState();
    rewindBar.frame({
      main: sheetWord(sailed, zones.now(), 'main'),
      jib: sheetWord(sailed, zones.now(), 'jib'),
    });
    const speedsShown = onConsole && late.menu?.openId() === 'sails';
    speeds.frame(store.getState(), zones.now(), speedsShown);
    if (speedsShown) speedPicture.update(store.getState());
    // A moment that is only looked at is not sailed.
    if (!rewind.browsing()) {
      recorder.frame(store.getState());
      learned.frame(store.getState(), zones.now(), now, why.on());
    }
    const stepped = performance.now();
    if (map?.shown()) {
      why.set(false);
      closeUp?.frame(now, store.getState(), false);
      ghostLabel.frame(null, null);
      // The map shows: no 3D drawing (saves the battery), no labels in 3D.
      labels?.update([]);
      try {
        map.update(now);
      } catch (error) {
        // A map that fails to draw gives the 3D view back; the panel keeps working.
        console.error(error);
        reportError(error);
        store.dispatch({ type: 'setCameraPreset', preset: 'side-port' });
      }
    } else if (scene) {
      try {
        const state = store.getState();
        const roseOn = onConsole && teachingOn('rose', ropesMode);
        // One picture at a time: the ring makes room for the arrows of "Why?".
        scene.showWindRose(roseOn && !why.on() && roseShown(state), roseOn);
        if (!onConsole) why.set(false);
        // The arrows of "Why?" have a view of their own.
        if (why.on()) closeUp?.putBack();
        scene.showCloseUp(closeUp?.frame(now, state, true) ?? null);
        const pushes = smoothPushes(why.on() ? pushesNow(state, keelHeld) : null, state.rig.timeS);
        keelHeld = pushes?.keelHolds ?? false;
        scene.showPushes(pushes);
        const ghost = onConsole && !why.on() ? ghostNow(rewind.lastTry(), state) : null;
        scene.showGhost(ghost);
        scene.render(now);
        ghostLabel.frame(ghost, scene.ghostTip());
        why.frame(state, pushes, scene.pushTips());
        labels?.update(store.getState().settings.labels ? scene.labelPoints() : []);
      } catch (error) {
        // A 3D view that fails while running stops; the panel keeps working (M5).
        scene = undefined;
        labels?.update([]);
        miniMap?.hide();
        showSceneError(layout.view, 'scene.failed', error);
      }
      try {
        miniMap?.update(now);
      } catch (error) {
        // A mini-map that fails to draw goes away; the 3D view keeps working.
        console.error(error);
        reportError(error);
        miniMap?.hide();
      }
    }
    bubble.update(now, map?.shown() ? undefined : scene);
    sums.stepMs += stepped - start;
    sums.drawMs += performance.now() - stepped;
    frames += 1;
    if (now - windowStart >= FPS_WINDOW_MS) {
      fps = (frames * 1000) / (now - windowStart);
      times = {
        worstFrameMs: sums.worstFrameMs,
        stepMs: sums.stepMs / frames,
        drawMs: sums.drawMs / frames,
      };
      Object.assign(sums, { worstFrameMs: 0, stepMs: 0, drawMs: 0 });
      frames = 0;
      windowStart = now;
    }
    debug.update(
      fps,
      layout.viewport(),
      { device: window.devicePixelRatio || 1, render: scene?.pixelRatio ?? 0 },
      scene?.stats(),
      times,
    );
    // The sound follows the state with the frame's real seconds (it catches its own errors).
    sound.frame(raw);
  };
  requestAnimationFrame(loop);
}

/** M58: the link named a boat this device does not have; the Hanse 508 is shown instead (16.3). */
function showMissingBoat(view: HTMLElement, id: string): void {
  const close = el(
    'button',
    {
      type: 'button',
      class: 'boat-note-close',
      'data-testid': 'boat-missing-close',
      'aria-label': t('settings.close'),
    },
    ['×'],
  );
  const note = el('div', { class: 'boat-note', role: 'status', 'data-testid': 'boat-missing' }, [
    el('p', {}, [t('boat.missing', { id })]),
    close,
  ]);
  close.addEventListener('click', () => note.remove());
  view.append(note);
}
