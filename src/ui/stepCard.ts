import type { AppState, Store } from '../app/store';
import { demoCardKind, needsMoreRoom } from '../app/exerciseBar';
import { pilotFor } from '../app/exercisePilots';
import { recipeHidden, type ExerciseRun } from '../app/exerciseRun';
import { alertTimeText } from '../model/alerts';
import { controlView } from './ropeControls';
import {
  EXERCISE_SETTINGS,
  exerciseDef,
  hourText,
  stepTargets,
  targetReading,
  type ExerciseDef,
  type ExerciseText,
  type TargetRow,
} from '../model/exercises';
import type { GennakerTrimState } from '../model/gennaker';
import { overlayOpen } from './chipMenu';
import { el, isTypingTarget } from './dom';
import { SCENE } from '../render3d/sceneConfig';
import { currentLanguage, t } from './i18n';
import { exerciseTextHere } from './exercisePlaces';
import type { LayoutShell } from './layout';
import { layoutKindOf } from './modes';
import { setText } from './stepper';

/** Remembers on this device whether the hint window is open (a view setting, not in the link). */
export const COACH_KEY = 'sail-learn.coach';

function readOpen(): boolean {
  try {
    return globalThis.localStorage?.getItem(COACH_KEY) !== '0';
  } catch {
    return true;
  }
}

function writeOpen(open: boolean): void {
  try {
    globalThis.localStorage?.setItem(COACH_KEY, open ? '1' : '0');
  } catch {
    // Blocked storage: the choice is just not remembered.
  }
}

/** The target of one row in words, without the reading ("Wind 58–72° from the bow"). */
export function targetText(row: TargetRow): string {
  switch (row.kind) {
    case 'twa':
      return t('exercise.target.twa', { min: row.range[0], max: row.range[1] });
    case 'tack':
      return t(`exercise.target.tack.${row.side}` as 'exercise.target.tack.port');
    case 'trim':
      return t('exercise.target.trim', {
        sail: t(`exercise.target.sail.${row.sail}` as 'exercise.target.sail.main'),
        states: row.states
          .map((state) => t(`trim.state.${state}` as 'trim.state.good'))
          .join(t('exercise.target.or')),
      });
    case 'control':
      return t('exercise.target.control', {
        name: t(controlView(row.id).name),
        min: row.range[0],
        max: row.range[1],
      });
    case 'heading':
      return t('exercise.target.heading', { to: pad3(row.to), within: row.within });
    case 'speed':
      return row.range[1] >= 99
        ? t('exercise.target.speedFrom', { min: row.range[0] })
        : t('exercise.target.speedUnder', { max: row.range[1] });
    case 'bowTo':
      return t('exercise.target.bowTo', { max: row.range[1] });
    case 'distance':
      return t('exercise.target.distance', { max: row.range[1] });
    case 'quayGap':
      return t('exercise.target.quayGap', { min: row.range[0], max: row.range[1] });
    case 'meanWind':
      return row.range[1] >= 99
        ? t('exercise.target.meanWindFrom', { min: row.range[0] })
        : t('exercise.target.meanWind', { min: row.range[0], max: row.range[1] });
    case 'localHour':
      return row.range[1] >= 24
        ? t('exercise.target.timeFrom', { from: hourText(row.range[0]) })
        : t('exercise.target.time', { from: hourText(row.range[0]), to: hourText(row.range[1]) });
    case 'gennakerStage':
      // A range that ends at 0 is "put it away".
      return row.range[1] === 0
        ? t('exercise.target.gennakerTrim', { state: gennakerStateText('stowed') })
        : t('exercise.target.gennakerStage', { now: row.range[0] });
    case 'gennakerTrim':
      // A long list of states is "any state of a sail that is set": say that instead of listing five.
      return row.states.length > 2
        ? t('exercise.target.gennakerSet')
        : t('exercise.target.gennakerTrim', {
            state: row.states
              .map((state) => gennakerStateText(state))
              .join(t('exercise.target.or')),
          });
  }
}

/** M108: the words for a gennaker trim state (`stowed` has its own string, the others are the Sails block's). */
function gennakerStateText(state: GennakerTrimState): string {
  return state === 'stowed'
    ? t('exercise.target.gennakerStowed')
    : t(`gennaker.trim.${state}` as 'gennaker.trim.good');
}

/** 270 → "270", 90 → "090". */
function pad3(n: number): string {
  return String(Math.round(((n % 360) + 360) % 360)).padStart(3, '0');
}

/** What the boat shows now for a row ("now 61°"). */
function nowText(row: TargetRow, value: number | string): string {
  if (row.kind === 'twa') return t('exercise.target.nowDeg', { value });
  if (row.kind === 'heading') return t('exercise.target.nowDeg', { value: pad3(Number(value)) });
  if (row.kind === 'quayGap') return t('exercise.target.nowM', { value });
  if (row.kind === 'control') return t('exercise.target.nowPct', { value });
  if (row.kind === 'speed') return t('exercise.target.nowKnots', { value });
  if (row.kind === 'bowTo') return t('exercise.target.nowOff', { value });
  if (row.kind === 'distance') return t('exercise.target.nowM', { value });
  if (row.kind === 'meanWind') return t('exercise.target.nowKn', { value });
  if (row.kind === 'localHour') return t('exercise.target.nowWord', { value });
  if (row.kind === 'gennakerStage') return t('exercise.target.nowWord', { value });
  if (row.kind === 'gennakerTrim') {
    return t('exercise.target.nowWord', { value: gennakerStateText(value as GennakerTrimState) });
  }
  const word =
    row.kind === 'trim'
      ? t(`trim.state.${String(value)}` as 'trim.state.good')
      : t(`wind.side.${String(value)}` as 'wind.side.port');
  return t('exercise.target.nowWord', { value: word });
}

type Tone = 'none' | 'done' | 'mistake' | 'pause';
type Row = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** What the card shows for a run (PHASE_STEP_CARD_SPEC 4.2): the first row that matches wins. */
function rowOf(state: AppState, run: ExerciseRun, onPhone: boolean): Row {
  const demoCard = demoCardKind(state);
  if (demoCard === 'nowYou') return 1;
  if (demoCard === 'stepDone') return 2;
  // M169: while the exercise waits for a larger screen, the bar has the one button that goes on.
  if (run.status === 'running' && needsMoreRoom(state, onPhone)) return 7;
  if (run.status === 'running' && run.stepPause && state.paused) return 3;
  if (run.status === 'mistake') return 4;
  if (run.status === 'failed') return 5;
  if (run.status === 'done') return 6;
  return 7;
}

/**
 * The step card over the 3D view while an exercise runs (M93, PHASE_STEP_CARD_SPEC): one box for what
 * used to be the step line, the hint window and the demo card. It shows the step (with the hold
 * ring), the step's hint behind a tap, "Step done" and "Now you" with their buttons, and a mistake
 * with why, what to do, Carry on and Back. It is built only from the run state.
 */
export function createStepCard(
  top: HTMLElement,
  store: Store,
  layout: LayoutShell,
  onOpen: () => void,
): void {
  // The remembered choice (side and wide). On a phone (M80) the hint starts folded at every run
  // start and step change; a tap opens it until the next of these and is not remembered.
  let remembered = readOpen();
  let stackedOpen = false;
  const stacked = () => layoutKindOf(layout.viewport()) === 'stacked';
  const isOpen = () => (stacked() ? stackedOpen : remembered);
  let prevStatus = '';
  let prevRun = '';
  let prevStep = -1;
  let lastId = '';
  let lastStep = -1;

  const ring = el('span', {
    class: 'exercise-ring',
    'data-testid': 'exercise-ring',
    'aria-hidden': 'true',
    hidden: '',
  });
  const prefixSpan = el('span', { class: 'step-card-demo', 'data-testid': 'step-card-demo' });
  const label = el('span', { class: 'step-card-text', 'data-testid': 'step-card-text' });
  const chevron = el('span', { class: 'step-card-chevron', 'aria-hidden': 'true' });
  const headButton = el('button', {
    type: 'button',
    class: 'step-card-head',
    'data-testid': 'step-card-head',
  });
  headButton.append(ring, label, chevron);
  const body = el('div', {
    class: 'step-card-body',
    id: 'step-card-body',
    'data-testid': 'step-card-body',
  });
  // M123 (PHASE_CONSOLE_SPEC 11.5): on the console, with no step bar, the card carries the bar's
  // ▶ Show me and Stop watching at its bottom right.
  const showMe = el(
    'button',
    { type: 'button', class: 'exercise-button', 'data-testid': 'step-card-showme', hidden: '' },
    [t('exercise.bar.showMe')],
  );
  const stopDemo = el(
    'button',
    { type: 'button', class: 'exercise-button', 'data-testid': 'step-card-stopdemo', hidden: '' },
    [t('exercise.bar.stopDemo')],
  );
  showMe.addEventListener('click', () =>
    store.dispatch({ type: 'exercise', command: { demo: 'showMe' } }),
  );
  stopDemo.addEventListener('click', () =>
    store.dispatch({ type: 'exercise', command: { demo: null } }),
  );
  // M163: in an own try, Help stands where Show me does, until it is pressed in this step.
  const helpButton = (testid: string) => {
    const node = el('button', { type: 'button', class: 'exercise-button', 'data-testid': testid }, [
      t('exercise.own.help'),
    ]);
    node.addEventListener('click', () => {
      if (!stacked() && !isOpen()) headButton.click();
      store.dispatch({ type: 'exercise', command: 'help' });
    });
    return node;
  };
  const help = helpButton('step-card-help');
  help.hidden = true;
  const demoButtons = el(
    'div',
    { class: 'step-card-demo-buttons', 'data-testid': 'step-card-demo-buttons', hidden: '' },
    [help, showMe, stopDemo],
  );
  const root = el(
    'section',
    {
      class: 'step-card',
      'data-testid': 'step-card',
      'aria-label': t('exercise.card.label'),
      hidden: '',
    },
    // The title row: on the console Show me stands beside the step's text (`display: contents`
    // elsewhere), so only the hint scrolls when the card is short.
    [el('div', { class: 'step-card-top' }, [headButton, demoButtons]), body],
  );
  top.append(root);

  /** Shows Show me and Stop watching on the console as the bar's head did (`exercise-bar-showme`). */
  const syncDemoButtons = (state: AppState) => {
    const run = state.exercise;
    const playing = run?.demo != null;
    const onConsole = !stacked() && !root.hidden;
    const running = onConsole && !playing && run?.status === 'running';
    const helpOn = running && recipeHidden(state);
    const showMeOn =
      running && !helpOn && pilotFor(run.id, run.options.level, state.settings.ropesMode) !== null;
    const stopOn = onConsole && playing;
    if (showMe.hidden === showMeOn) showMe.hidden = !showMeOn;
    if (help.hidden === helpOn) help.hidden = !helpOn;
    if (stopDemo.hidden === stopOn) stopDemo.hidden = !stopOn;
    const any = helpOn || showMeOn || stopOn;
    if (demoButtons.hidden === any) demoButtons.hidden = !any;
  };

  // Enter presses Show me on the console (11.10a item 6), as the bar's Enter does on a phone.
  // A console button keeps the focus after a mouse click; Enter still presses Show me then, and
  // only a button reached with the keyboard (Tab) keeps Enter (issue #312). `:focus-visible`
  // cannot tell them apart: Chromium sets it on the key press itself, so the way the focus came
  // is remembered here.
  const clickFocused = new WeakSet<EventTarget>();
  let pointerDown = false;
  document.addEventListener('pointerdown', () => (pointerDown = true), true);
  document.addEventListener('keydown', () => (pointerDown = false), true);
  document.addEventListener(
    'focusin',
    (event) => {
      if (event.target === null) return;
      if (pointerDown) clickFocused.add(event.target);
      else clickFocused.delete(event.target);
      pointerDown = false;
    },
    true,
  );
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.defaultPrevented || event.repeat) return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (isTypingTarget(event.target) || overlayOpen()) return;
    const target = event.target;
    if (target instanceof HTMLButtonElement || target instanceof HTMLAnchorElement) {
      const clicked =
        target.closest('[data-testid="console"]') !== null && clickFocused.has(target);
      if (!clicked) return;
    }
    if (document.querySelector('.welcome-backdrop') !== null) return;
    if (stacked() || showMe.hidden || store.getState().exercise?.demo != null) return;
    event.preventDefault();
    showMe.click();
  });

  let row: Row = 7;
  let built = '';
  let rows: { row: TargetRow; item: HTMLElement }[] = [];

  /** Rows 1–4 are always open (the learner must see their buttons); row 7 follows the fold. */
  const bodyOpen = () => row <= 4 || (row === 7 && isOpen());
  const showFold = () => {
    const open = bodyOpen();
    if (body.hidden === open) body.hidden = !open;
    if (row === 7) {
      headButton.setAttribute('aria-expanded', String(isOpen()));
      headButton.setAttribute('aria-controls', 'step-card-body');
      setText(chevron, isOpen() ? '▴' : '▾');
    } else {
      headButton.removeAttribute('aria-expanded');
      headButton.removeAttribute('aria-controls');
      setText(chevron, '');
    }
    chevron.hidden = row !== 7;
    fit();
  };
  /**
   * M80 (review): on a phone the open card ends inside the share of the view the camera counts as
   * covered (`maxTopInsetShare`), so the yacht never hides under it; its text scrolls inside and
   * the buttons stay at its foot.
   */
  const fit = () => {
    const view = root.closest('.view');
    if (!stacked() && view instanceof HTMLElement) fitConsole(view);
    if (!stacked() || body.hidden || root.hidden || !view) {
      if (body.style.maxHeight !== '') body.style.maxHeight = '';
      if (body.style.overflowY !== '') body.style.overflowY = '';
      return;
    }
    const viewTop = view.getBoundingClientRect().top;
    const limit = SCENE.camera.maxTopInsetShare * view.clientHeight;
    const used = headButton.getBoundingClientRect().bottom - viewTop;
    const height = `${Math.max(48, Math.floor(limit - used - 4))}px`;
    if (body.style.maxHeight !== height) body.style.maxHeight = height;
    body.style.overflowY = 'auto';
  };
  /**
   * On the console the card is the right column of the 3D view (owner, PR #311): from the top down
   * to the chip row. An open drawer (the Sails drawer a gennaker step opens, Learn) stands under it:
   * the card then keeps at most 40 % of the column and tells the drawer where it ends
   * (`--drawer-top` on the view). Its text scrolls inside; Show me stays at its top.
   */
  const fitConsole = (view: HTMLElement) => {
    const drawer = view.querySelector<HTMLElement>('.console-drawer');
    if (root.hidden) {
      view.style.removeProperty('--drawer-top');
      return;
    }
    const area = top.getBoundingClientRect();
    const chips = view.querySelector('.view-bottom');
    const lower =
      chips instanceof HTMLElement && chips.offsetHeight > 0
        ? chips.getBoundingClientRect().top
        : view.getBoundingClientRect().bottom;
    const room = Math.max(96, Math.floor(lower - 8 - area.top));
    const drawerOpen = drawer !== null && !drawer.hidden;
    const maxPx = `${drawerOpen ? Math.max(96, Math.floor(room * 0.4)) : room}px`;
    if (root.style.getPropertyValue('--step-card-max-h') !== maxPx)
      root.style.setProperty('--step-card-max-h', maxPx);
    if (!drawerOpen) {
      view.style.removeProperty('--drawer-top');
      return;
    }
    const viewTop = view.getBoundingClientRect().top;
    const drawerTop = `${Math.ceil(root.getBoundingClientRect().bottom - viewTop + 8)}px`;
    if (view.style.getPropertyValue('--drawer-top') !== drawerTop)
      view.style.setProperty('--drawer-top', drawerTop);
  };
  headButton.addEventListener('click', () => {
    if (row === 5 || row === 6) {
      onOpen();
      return;
    }
    if (row !== 7) return;
    if (stacked()) stackedOpen = !stackedOpen;
    else {
      remembered = !remembered;
      writeOpen(remembered);
    }
    sync(store.getState());
  });

  const flash = () => {
    root.classList.remove('exercise-flash');
    void root.offsetWidth;
    root.classList.add('exercise-flash');
  };

  const button = (
    testid: string,
    text: string,
    primary: boolean,
    onClick: () => void,
  ): HTMLElement => {
    const node = el(
      'button',
      {
        type: 'button',
        class: primary ? 'exercise-start' : 'exercise-button',
        'data-testid': testid,
      },
      [text],
    );
    node.addEventListener('click', onClick);
    return node;
  };
  const buttonsBox = (...nodes: HTMLElement[]) => el('div', { class: 'exercise-buttons' }, nodes);
  const heading = (text: string) => el('p', { class: 'step-card-heading' }, [text]);

  /** M161: what comes next, on a card shown while time stands still: its goal and how it goes. */
  const nextStep = (def: ExerciseDef, run: ExerciseRun, texts: ExerciseText): Node[] => {
    const next = def.steps[run.step];
    if (!next) return [];
    const text = texts.steps[next.id];
    return [
      heading(t('exercise.card.next', { goal: text?.goal ?? next.id })),
      ...(text?.how ? [el('p', { class: 'step-card-how' }, [text.how])] : []),
    ];
  };

  /** The body of one row, built again when its key changes. */
  const buildBody = (def: ExerciseDef, run: ExerciseRun): Node[] => {
    const texts = exerciseTextHere(def.id, store.getState().settings.ropesMode);
    if (row === 1) {
      return [
        el('p', { class: 'step-card-how' }, [t('exercise.demo.nowYou')]),
        buttonsBox(
          button('exercise-demo-back', t('exercise.demo.back'), true, () => {
            const now = store.getState().exercise;
            if (now) store.dispatch({ type: 'exercise', command: { back: now.demoStep } });
          }),
        ),
      ];
    }
    if (row === 2) {
      const finished = def.steps[run.step - 1];
      return [
        // Where a step can begin afresh, what comes next matters more than what was just done.
        ...(def.stopsBetween
          ? nextStep(def, run, texts)
          : [
              el('p', { class: 'step-card-how' }, [
                (finished && texts.steps[finished.id]?.how) || '',
              ]),
            ]),
        buttonsBox(
          button('exercise-demo-next', t('exercise.demo.next'), true, () =>
            store.dispatch({ type: 'setPaused', paused: false }),
          ),
          // M169: not on an upright phone that only shows this exercise.
          ...(stacked() && def.phone === 'watch'
            ? []
            : [
                button('exercise-demo-try', t('exercise.demo.try'), false, () => {
                  const now = store.getState().exercise;
                  if (now) store.dispatch({ type: 'exercise', command: { back: now.step - 1 } });
                }),
              ]),
        ),
      ];
    }
    if (row === 3) {
      const next = def.steps[run.step];
      const goal = next ? (texts.steps[next.id]?.goal ?? next.id) : '';
      return [
        // M161: where time stops between all steps, it stops to be read: the next step's how too.
        ...(def.stopsBetween
          ? nextStep(def, run, texts)
          : [el('p', { class: 'step-card-how' }, [t('exercise.card.next', { goal })])]),
        buttonsBox(
          button('step-card-next', t('exercise.demo.next'), true, () =>
            store.dispatch({ type: 'setPaused', paused: false }),
          ),
        ),
      ];
    }
    if (row === 4) {
      const m = run.mistake ? texts.mistakes[run.mistake.mistakeId] : undefined;
      const last = run.waypoints[run.waypoints.length - 1];
      return [
        el('p', { class: 'step-card-heading' }, [t('exercise.why')]),
        el('p', { class: 'step-card-how' }, [m?.why ?? '']),
        ...(m?.fix
          ? [
              el('p', { class: 'step-card-heading' }, [t('exercise.fix')]),
              el('p', { class: 'step-card-how' }, [m.fix]),
            ]
          : []),
        buttonsBox(
          button('step-card-continue', t('exercise.continue'), true, () =>
            store.dispatch({ type: 'exercise', command: 'continue' }),
          ),
          button(
            'step-card-back',
            last && last.step === 0 && run.startStep === 0
              ? t('exercise.backToStart')
              : t('exercise.backTo', { n: (last?.step ?? 0) + 1 }),
            false,
            () => store.dispatch({ type: 'exercise', command: { back: last?.step ?? 0 } }),
          ),
        ),
      ];
    }
    if (row === 7 && recipeHidden(store.getState())) {
      rows = [];
      return [
        el('p', { class: 'step-card-how', 'data-testid': 'step-card-own' }, [
          t('exercise.own.card'),
        ]),
        ...(stacked() ? [buttonsBox(helpButton('step-card-help-phone'))] : []),
      ];
    }
    if (row === 7) {
      const step = def.steps[run.step];
      const text = step ? texts.steps[step.id] : undefined;
      rows = step ? stepTargets(def, step).map((entry) => ({ row: entry, item: el('li') })) : [];
      const list = el('ul', { class: 'step-card-targets', 'data-testid': 'step-card-targets' });
      list.append(...rows.map((entry) => entry.item));
      return [
        ...(text?.how
          ? [el('p', { class: 'step-card-how', 'data-testid': 'step-card-how' }, [text.how])]
          : def.ownTry && pilotFor(run.id, run.options.level, store.getState().settings.ropesMode)
            ? [
                el('p', { class: 'step-card-how', 'data-testid': 'step-card-own-help' }, [
                  t('exercise.own.helpCard'),
                ]),
              ]
            : []),
        ...(rows.length > 0 ? [heading(t('exercise.coach.targets')), list] : []),
        buttonsBox(button('step-card-open', t('exercise.card.open'), false, onOpen)),
      ];
    }
    return [];
  };

  const sync = (state: AppState) => {
    const run = state.exercise;
    const def = run ? exerciseDef(run.id) : undefined;
    const status = run?.status ?? '';
    // M80: a phone folds the hint at every run start and step change (not on coming back from a mistake).
    if (status === 'running') {
      const returning = prevStatus === 'mistake' && prevRun === run?.id && prevStep === run.step;
      if (
        !returning &&
        (prevStatus !== 'running' || prevRun !== run?.id || prevStep !== run.step)
      ) {
        stackedOpen = false;
      }
    }
    prevStatus = status;
    prevRun = run?.id ?? '';
    prevStep = run?.step ?? -1;
    if (
      !run ||
      !def ||
      run.status === 'setup' ||
      (run.status === 'running' && !def.steps[run.step])
    ) {
      if (!root.hidden) root.hidden = true;
      built = '';
      lastStep = -1;
      syncDemoButtons(state);
      return;
    }
    const doneNow = run.id === lastId && lastStep >= 0 && run.step > lastStep;
    lastId = run.id;
    lastStep = run.step;
    if (root.hidden) root.hidden = false;
    if (doneNow) flash();

    row = rowOf(state, run, stacked());
    const texts = exerciseTextHere(def.id, store.getState().settings.ropesMode);
    const what = run.mistake
      ? (texts.mistakes[run.mistake.mistakeId]?.what ?? run.mistake.mistakeId)
      : '';
    let tone: Tone = 'none';
    let text: string;
    switch (row) {
      case 1:
        text = t('exercise.demo.nowYouTitle');
        tone = 'pause';
        break;
      case 2:
      case 3:
        text = t('exercise.demo.stepDone', { n: run.step });
        tone = 'done';
        break;
      case 4:
        text = t('exercise.linePaused', { what });
        tone = 'mistake';
        break;
      case 5:
        text = t('exercise.lineStopped', { what });
        tone = 'mistake';
        break;
      case 6:
        text = t('exercise.lineDone', { time: alertTimeText(run.elapsedS) });
        tone = 'done';
        break;
      default: {
        const step = def.steps[run.step];
        const goal = (step && texts.steps[step.id]?.goal) ?? step?.id ?? '';
        text = t('exercise.line', { n: run.step + 1, total: def.steps.length, goal });
        // Not pausing: the last mistake shows for a few seconds (PHASE10_SPEC 7.5).
        if (run.mistake && run.elapsedS - run.mistake.atS < EXERCISE_SETTINGS.mistakeShowS) {
          text = t('exercise.lineMistake', { what });
          tone = 'mistake';
        }
      }
    }
    if (root.dataset.tone !== tone) root.dataset.tone = tone;
    if (root.dataset.row !== String(row)) root.dataset.row = String(row);

    // The hold countdown as a ring that fills with the seconds in it (owner, PR 148).
    const stepNow = row === 7 && run.holdS > 0 ? def.steps[run.step] : undefined;
    if (stepNow && stepNow.holdS > 0) {
      ring.hidden = false;
      ring.style.setProperty(
        '--fill',
        `${Math.min(100, (100 * run.holdS) / stepNow.holdS).toFixed(0)}%`,
      );
      ring.dataset.s = String(Math.ceil(stepNow.holdS - run.holdS));
    } else if (!ring.hidden) {
      ring.hidden = true;
    }

    // M81: while the app plays (Watch, Show me) every text starts with what it is doing.
    const prefix =
      run.demo === 'watch'
        ? t('exercise.watching')
        : run.demo === 'showMe'
          ? t('exercise.showing')
          : '';
    const shown = `${prefix}|${text}`;
    if (label.dataset.shown !== shown) {
      label.dataset.shown = shown;
      setText(prefixSpan, prefix);
      label.replaceChildren(...(prefix ? [prefixSpan] : []), text);
    }

    const key = [
      row,
      run.id,
      run.step,
      run.helped.length,
      row === 4 ? `${run.mistake?.mistakeId}|${run.waypoints.length}` : '',
      currentLanguage(),
      // The step texts name the places of this screen (issue #314): rebuilt on a fold or a mode.
      layoutKindOf(layout.viewport()),
      state.settings.ropesMode,
    ].join('|');
    if (key !== built) {
      built = key;
      body.replaceChildren(...buildBody(def, run));
    }
    syncDemoButtons(state);
    showFold();
    if (row === 7 && bodyOpen()) {
      for (const { row: target, item } of rows) {
        const reading = targetReading(target, state);
        const mark = reading?.ok ? '✓' : '○';
        const now = reading ? ` · ${nowText(target, reading.value)}` : '';
        setText(item, `${mark} ${targetText(target)}${now}`);
        item.classList.toggle('ok', reading?.ok === true);
      }
    }
  };
  // The strip and the time widget change height (a wrapped badge): the card moves, so it fits again.
  const refit = new ResizeObserver(() => requestAnimationFrame(fit));
  refit.observe(top);
  // On the console the card also keeps clear of the chip row and makes room for an open drawer
  // (both built after the card).
  requestAnimationFrame(() => {
    const view = root.closest('.view');
    for (const node of [
      view,
      view?.querySelector('.console-drawer'),
      view?.querySelector('.view-bottom'),
    ])
      if (node) refit.observe(node);
  });
  sync(store.getState());
  store.subscribe(sync);
  layout.onChange(() => sync(store.getState()));
}
