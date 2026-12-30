import {
  doneAlone,
  nextOwnTry,
  recordDone,
  recordWatched,
  readProgress,
} from '../app/exerciseProgress';
import { pilotFor } from '../app/exercisePilots';
import { ownLink } from '../app/remembered';
import {
  exercisePauseBlocked,
  type ExerciseOptions,
  type ExerciseRun,
  type ExerciseWaypoint,
  recipeHidden,
} from '../app/exerciseRun';
import { baseIdOf } from '../model/ownTry';
import { rememberReturn } from '../app/exerciseReturn';
import { isRecorded, type RunRecorder } from '../app/runRecorder';
import { exerciseStartLink, parseUrlState, serializeUrlState, waypointLink } from '../app/urlState';
import type { AppState, Store } from '../app/store';
import { alertTimeText } from '../model/alerts';
import { isRealArea } from '../model/area';
import { setChosenBoat } from '../app/boatStore';
import { courseNow } from '../app/courseProgress';
import { boatId, HANSE_508 } from '../model/boat';
import { COURSE_IDS, courseNext } from '../model/course';
import {
  exercisesForBoat,
  nextOnPhone,
  EXERCISE_SETTINGS,
  exerciseDef,
  type ExerciseDef,
  type ExerciseGroup,
  type ExerciseStep,
} from '../model/exercises';
import { el } from './dom';
import { createRunPicture } from './runPicture';
import { createDebrief, type DebriefView } from './exerciseDebrief';
import { currentLanguage, t } from './i18n';
import { exerciseTextHere } from './exercisePlaces';
import {
  SECTION_IDS,
  SECTION_TITLES,
  sectionAvailable,
  type LayoutKind,
  type SectionId,
} from './modes';
import type { Sheet } from './sheet';
import { createConfirmButton, openAfterReload } from './settingsMenu';

const GROUPS: readonly ExerciseGroup[] = ['sailing', 'wind', 'sails', 'harbour', 'dinghy'];

/**
 * The panel section "Show the controls" (and the step bar's "All controls") opens for a step: the
 * step's own section, or, where that section is not in the panel, the one that holds it: the
 * Helm section for the autopilot and the engine in Realistic ropes, the Ropes section for the
 * anchor (the Bow station holds the windlass).
 */
export function controlsSectionFor(
  step: ExerciseStep,
  state: AppState,
  kind: LayoutKind,
): SectionId {
  let section: SectionId = step.opens;
  if (
    (section === 'engine' || section === 'autopilot') &&
    !sectionAvailable(section, state, kind)
  ) {
    section = 'helm';
  }
  if (section === 'anchor' && !sectionAvailable('anchor', state, kind)) section = 'ropes';
  return section;
}

/** Whole seconds left of a step's hold (PHASE10_SPEC 6.5). */
export function holdLeftS(run: ExerciseRun, holdS: number): number {
  return Math.ceil(holdS - run.holdS);
}

function groupTitle(group: ExerciseGroup): string {
  // Only the groups that have exercises are shown, so only their strings need to exist.
  return t(`exercise.group.${group}` as 'exercise.group.sailing');
}

/** The load of a link (a start link, or a waypoint link for Try again from a waypoint run). */
function loadLink(store: Store, link: string): void {
  store.dispatch({
    type: 'load',
    state: parseUrlState(link, store.getState().settings.detail),
  });
}

/** A fresh run of the same exercise (PHASE10_SPEC 7.3): from the start, or from the run's first waypoint. */
export function restartLink(state: AppState): string | null {
  const run = state.exercise;
  if (!run) return null;
  const first = run.waypoints[0];
  if (run.startStep > 0 && first) return waypointLink(state, first);
  return exerciseStartLink(run.id, state, state.settings.ropesMode);
}

/** True while the last mistake still shows in the line (the box "Pause" is unticked). */
export function lastMistakeShown(run: ExerciseRun): boolean {
  return (
    run.status === 'running' &&
    run.mistake !== null &&
    run.elapsedS - run.mistake.atS < EXERCISE_SETTINGS.mistakeShowS
  );
}

/** The boat an exercise was written for (M113). */
const boatOf = (id: string): string => exerciseDef(id)?.boat ?? HANSE_508.meta.id;

/** Another boat or the practice waters: the app has to load again for it. */
function startsAfresh(id: string): boolean {
  return isRealArea() || boatOf(id) !== boatId;
}

/** The link with the exercise's own boat, which is then the chosen one, as with the welcome's dinghy. */
function onItsBoat(link: string, id: string): string {
  const boat = boatOf(id);
  if (boat === boatId) return link;
  setChosenBoat(boat);
  const params = new URLSearchParams(link);
  if (boat === HANSE_508.meta.id) params.delete('boat');
  else params.set('boat', boat);
  return `?${params.toString()}`;
}

let askCourse: () => void = () => {};
/** The page of the course (`course.ts`), which the list of exercises opens. */
export function onCourseAsked(open: () => void): void {
  askCourse = open;
}

/**
 * The load that opens an exercise's setup card (PHASE10_SPEC 4.2). Exercises are held in the
 * practice waters: from the real area the app starts afresh there, and the menu's Back returns to
 * where she was (PHASE_DESKTOP_SPEC 6.3).
 */
export function loadExercise(
  store: Store,
  id: string,
  ropes: ExerciseDef['ropes'],
  options?: Partial<ExerciseOptions>,
): void {
  const state = store.getState();
  // M161: a lesson seen from behind opens in the free view, whichever view was chosen before.
  const from: AppState = exerciseDef(id)?.fromBehind
    ? { ...state, camera: { ...state.camera, preset: 'free' } }
    : state;
  const link = exerciseStartLink(id, from, ropes, options);
  if (startsAfresh(id)) {
    // From one exercise to the next the first way back is kept.
    if (state.appMode !== 'exercise') rememberReturn(serializeUrlState(state));
    window.location.assign(
      `${window.location.pathname}${onItsBoat(ownLink(link, state.settings), id)}`,
    );
    return;
  }
  store.dispatch({ type: 'load', state: parseUrlState(link, state.settings.detail) });
}

/** The mark `openAfterReload` leaves when Watch moved the boat to the practice waters. */
export const WATCH_AFTER_RELOAD = 'exercise-watch';

/** Plays the exercise whose setup card is open for the learner (Watch it). */
export function playForLearner(store: Store): void {
  store.dispatch({ type: 'exercise', command: { demo: 'watch' } });
  store.dispatch({ type: 'exercise', command: 'start' });
}

/** Opens an exercise and plays it at once: the welcome's Watch and a Learn entry's Feel it. */
export function watchExercise(store: Store, id: string, ropes: ExerciseDef['ropes']): void {
  if (startsAfresh(id)) openAfterReload(WATCH_AFTER_RELOAD);
  loadExercise(store, id, ropes);
  if (!startsAfresh(id)) playForLearner(store);
}

/** The mark `openAfterReload` leaves when the welcome's first exercise moved to the practice waters. */
export const START_AFTER_RELOAD = 'exercise-start';

/** Opens an exercise and starts it at once, for the learner to do: the welcome's first button (M161). */
export function startExercise(store: Store, id: string, ropes: ExerciseDef['ropes']): void {
  if (startsAfresh(id)) openAfterReload(START_AFTER_RELOAD);
  loadExercise(store, id, ropes);
  if (!startsAfresh(id)) store.dispatch({ type: 'exercise', command: 'start' });
}

/** "HH:MM" from the start link's `clk` (YYYYMMDDHHmm), or null when the start has none. */
export function startTimeOf(def: ExerciseDef): string | null {
  const clk = new URLSearchParams(def.start).get('clk');
  return clk === null ? null : `${clk.slice(8, 10)}:${clk.slice(10, 12)}`;
}

/**
 * The Exercises section (PHASE10_SPEC 6.5): the list, the setup card, the step card and the done
 * card. Re-rendered only when the render key changes, not every frame.
 */
export function createExercisePanel(
  store: Store,
  panel: { showSection(id: SectionId): void },
  layout: () => LayoutKind,
  sheet: Sheet,
  recorder: RunRecorder,
): HTMLElement[] {
  const root = el('div', { class: 'exercise-panel', 'data-testid': 'exercise-panel' });
  let key = '';
  /** "So far" is open, and the debrief's "Show my actions" switch (view states, not in the store). */
  let soFarOpen = false;
  /** Under the run's picture: "All steps and times" is open. */
  let detailsOpen = false;
  const debriefView: DebriefView = { showActions: false };

  const keyOf = (state: AppState): string => {
    const run = state.exercise;
    const def = run ? exerciseDef(run.id) : undefined;
    const step = run && def ? def.steps[run.step] : undefined;
    const left = run && step && run.holdS > 0 ? holdLeftS(run, step.holdS) : 0;
    const shown = run ? lastMistakeShown(run) : false;
    const debrief = run && (run.status === 'done' || run.status === 'failed' || soFarOpen);
    return `${run?.id}|${debrief ? run?.log.length : ''}|${soFarOpen}|${run?.status}|${run?.step}|${left}|${state.settings.ropesMode}|${currentLanguage()}|${document.documentElement.dataset.layout}|${run?.waypoints.length}|${run?.mistake?.atS}|${run?.options.pauseOnMistake}|${run?.options.pauseOnStep}|${run?.options.crew}|${run?.options.level}|${run?.demo}|${run?.helped.length}|${shown}`;
  };

  /** "Open water · starts 12:20": the place, and the start time when the start link has `clk` (M96). */
  function metaText(def: ExerciseDef): string {
    const pl = new URLSearchParams(def.start).get('pl') ?? 'open';
    const place = t(`exercise.place.${pl}` as 'exercise.place.open');
    const time = startTimeOf(def);
    return time === null ? place : `${place} · ${t('exercise.startsAt', { time })}`;
  }

  /** On the console: straight on, and the page with all of them (M147). */
  function courseRow(): HTMLElement {
    const { done, next } = courseNow();
    const go = el(
      'button',
      { type: 'button', class: 'exercise-start', 'data-testid': 'list-continue' },
      [
        t('course.goOn', {
          title: next === null ? '' : exerciseTextHere(next, 'easy').title,
        }),
      ],
    );
    go.hidden = next === null;
    go.addEventListener('click', () => {
      const def = next === null ? undefined : exerciseDef(next);
      if (def) startExercise(store, def.id, def.ropes);
    });
    const all = el(
      'button',
      { type: 'button', class: 'exercise-button', 'data-testid': 'list-course' },
      [t('course.open', { done: done.size, total: COURSE_IDS.length })],
    );
    all.addEventListener('click', () => askCourse());
    const other = next !== null && boatOf(next) !== boatId;
    return el('div', { class: 'course-row' }, [
      el('div', { class: 'exercise-buttons' }, [go, all]),
      ...(other
        ? [
            el('p', { class: 'hint' }, [
              t(boatOf(next) === 'dinghy' ? 'course.toDinghy' : 'course.toYacht'),
            ]),
          ]
        : []),
    ]);
  }

  /** The exercise whose card has "More about this exercise" unfolded (M172). */
  let moreOpenFor: string | null = null;

  const awayNote = (): HTMLElement =>
    el('p', { class: 'hint', 'data-testid': 'exercise-away-note' }, [t('exercise.awayNote')]);

  /** M172: the group the phone's list shows; null: the one of the exercise at its top. */
  let listGroup: ExerciseGroup | null = null;

  /**
   * The phone's list (M172, PHASE_PHONE_SPEC 8): the one to do next at the top, then one group at a
   * time, each row marked with what the phone offers: Do it or Watch.
   */
  function renderPhoneList(): void {
    const progress = readProgress();
    const { ropesMode } = store.getState().settings;
    const all = [HANSE_508.meta.id, 'dinghy'].flatMap(exercisesForBoat);
    const steps = (def: ExerciseDef) => t('exercise.list.steps', { n: def.steps.length });
    const next = nextOnPhone(progress.done, boatId);
    if (next) {
      const text = exerciseTextHere(next.id, ropesMode);
      const go = el(
        'button',
        { type: 'button', class: 'exercise-start', 'data-testid': 'list-next-go' },
        [t('exercise.list.do')],
      );
      go.addEventListener('click', () => {
        startExercise(store, next.id, next.ropes);
        sheet.setHeight('peek');
      });
      const first = Object.keys(progress.done).length === 0;
      root.append(
        el('section', { class: 'list-next', 'data-testid': 'list-next' }, [
          el('p', { class: 'list-next-over' }, [
            `${t(first ? 'exercise.list.start' : 'exercise.list.next')} · ${steps(next)}`,
          ]),
          el('h3', { class: 'list-next-title' }, [text.title]),
          el('p', {}, [text.summary]),
          go,
        ]),
      );
    }
    listGroup ??= next?.group ?? exercisesForBoat(boatId)[0]?.group ?? 'sailing';
    const groups = GROUPS.map((group) => {
      const own = all.filter((def) => def.group === group);
      const chip = el(
        'button',
        { type: 'button', class: 'list-chip', 'data-testid': `exercise-group-${group}` },
        [t(`exercise.list.group.${group}`)],
      );
      const other = own[0] !== undefined && boatOf(own[0].id) !== boatId;
      const box = el('div', { 'data-testid': `exercise-rows-${group}` }, [
        ...(other
          ? [
              el('p', { class: 'hint' }, [
                t(group === 'dinghy' ? 'course.toDinghy' : 'course.toYacht'),
              ]),
            ]
          : []),
        ...own.map((def) => {
          const starts = startTimeOf(def);
          const own = doneAlone(progress, def);
          const mark = (testId: string, className: string, text: string) =>
            el('span', { class: className, 'data-testid': `${testId}-${def.id}` }, [text]);
          const watch = def.phone === 'watch';
          const meta = el(
            'span',
            { class: 'exercise-item-meta', 'data-testid': `exercise-meta-${def.id}` },
            [
              steps(def),
              ...(starts ? [` · ${t('exercise.startsAt', { time: starts })}`] : []),
              ...(watch ? [` · ${t('exercise.list.elsewhere')}`] : []),
            ],
          );
          if (progress.done[def.id]) {
            meta.append(' · ', mark('exercise-tick', 'exercise-tick', t('exercise.list.done')));
          } else if (progress.watched[def.id]) {
            meta.append(' · ', mark('exercise-watched', '', t('exercise.watched')));
          }
          if (own)
            meta.append(' · ', mark('exercise-alone', 'exercise-tick', t('exercise.own.mark')));
          const row = el(
            'button',
            { type: 'button', class: 'list-row', 'data-testid': `exercise-item-${def.id}` },
            [
              el('span', { class: 'list-row-text' }, [
                el('strong', { class: 'exercise-item-title' }, [
                  exerciseTextHere(def.id, ropesMode).title,
                ]),
                meta,
              ]),
              el('span', { class: 'list-row-mark', ...(watch ? { 'data-watch': '' } : {}) }, [
                t(watch ? 'exercise.list.watch' : 'exercise.list.do'),
              ]),
            ],
          );
          row.addEventListener('click', () => loadExercise(store, def.id, def.ropes));
          return row;
        }),
      ]);
      chip.addEventListener('click', () => {
        listGroup = group;
        choose();
      });
      return { group, chip, box };
    });
    const choose = () => {
      for (const { group, chip, box } of groups) {
        chip.setAttribute('aria-pressed', String(group === listGroup));
        box.hidden = group !== listGroup;
      }
    };
    choose();
    root.append(
      el(
        'div',
        { class: 'list-chips', role: 'group', 'aria-label': t('exercise.list.groups') },
        groups.map(({ chip }) => chip),
      ),
      ...groups.map(({ box }) => box),
    );
  }

  function renderList(): void {
    if (layout() === 'stacked') {
      if (isRealArea()) root.append(awayNote());
      renderPhoneList();
      return;
    }
    const progress = readProgress();
    root.append(courseRow());
    if (isRealArea()) root.append(awayNote());
    for (const group of GROUPS) {
      const inGroup = exercisesForBoat(boatId).filter((exercise) => exercise.group === group);
      if (inGroup.length === 0) continue;
      root.append(el('h3', { class: 'section-title' }, [groupTitle(group)]));
      for (const def of inGroup) {
        const text = exerciseTextHere(def.id, store.getState().settings.ropesMode);
        const done = progress.done[def.id];
        const item = el(
          'button',
          { type: 'button', class: 'exercise-item', 'data-testid': `exercise-item-${def.id}` },
          [
            el('strong', { class: 'exercise-item-title' }, [text.title]),
            el('span', { class: 'hint' }, [text.summary]),
            el(
              'span',
              { class: 'hint exercise-item-meta', 'data-testid': `exercise-meta-${def.id}` },
              [metaText(def)],
            ),
          ],
        );
        if (done) {
          item.append(
            el('span', { class: 'exercise-tick', 'data-testid': `exercise-tick-${def.id}` }, [
              t('exercise.doneBest', { time: alertTimeText(done.bestS) }),
            ]),
          );
        }
        if (doneAlone(progress, def)) {
          item.append(
            el('span', { class: 'exercise-tick', 'data-testid': `exercise-alone-${def.id}` }, [
              t('exercise.own.mark'),
            ]),
          );
        }
        if (progress.watched[def.id] && !done) {
          item.append(
            el('span', { class: 'exercise-watched', 'data-testid': `exercise-watched-${def.id}` }, [
              t('exercise.watched'),
            ]),
          );
        }
        item.addEventListener('click', () => loadExercise(store, def.id, def.ropes));
        root.append(item);
      }
    }
  }

  function stepsList(def: ExerciseDef, run: ExerciseRun | null): HTMLElement {
    const text = exerciseTextHere(def.id, store.getState().settings.ropesMode);
    const list = el('ol', { class: 'exercise-steps' });
    def.steps.forEach((step, index) => {
      const done = run !== null && index < run.step;
      const current = run !== null && run.status === 'running' && index === run.step;
      const goal = text.steps[step.id]?.goal ?? step.id;
      const item = el(
        'li',
        { class: [done ? 'done' : '', current ? 'current' : ''].join(' ').trim() },
        [done ? `✓ ${goal}` : goal],
      );
      list.append(item);
    });
    return list;
  }

  function listButton(): HTMLButtonElement {
    const button = el(
      'button',
      { type: 'button', class: 'exercise-button', 'data-testid': 'exercise-list' },
      [t('exercise.list')],
    );
    button.addEventListener('click', () => store.dispatch({ type: 'exercise', command: 'stop' }));
    return button;
  }

  /** Owner, PR 144: which sections the exercise hides and what it sets for you. */
  function sectionNotes(def: ExerciseDef): HTMLElement {
    const hidden = SECTION_IDS.filter(
      (id) =>
        id !== 'mode' &&
        id !== 'goal' &&
        id !== 'exercises' &&
        id !== 'settings' &&
        !(def.sections as readonly string[]).includes(id),
    ).map((id) => t(SECTION_TITLES[id]));
    return el('div', { class: 'exercise-sections' }, [
      el('p', { class: 'hint', 'data-testid': 'exercise-sections-locked' }, [
        t('exercise.sections.locked'),
      ]),
      ...(hidden.length > 0
        ? [
            el('p', { class: 'hint', 'data-testid': 'exercise-sections-hidden' }, [
              t('exercise.sections.hidden', { list: hidden.join(', ') }),
            ]),
          ]
        : []),
    ]);
  }

  /** M163: what is different in an own try, and what Help does. */
  function ownIntro(
    { otherSide, strength }: NonNullable<ExerciseDef['ownTry']>,
    canShow: boolean,
  ): HTMLElement[] {
    const wind = [
      ...(otherSide ? [t('exercise.own.otherSide')] : []),
      ...(strength === 'same' ? [] : [t(`exercise.own.${strength}`)]),
    ];
    return [
      el('p', { 'data-testid': 'exercise-own-wind' }, [
        [t('exercise.own.same'), ...wind].join(' '),
      ]),
      el('p', { class: 'hint' }, [
        [t('exercise.own.helpHint'), ...(canShow ? [t('exercise.own.showHint')] : [])].join(' '),
      ]),
    ];
  }

  /** M163: the button that opens the exercise's next own try; nothing where there is no other. */
  function ownButton(def: ExerciseDef, primary: boolean): HTMLElement[] {
    const base = exerciseDef(baseIdOf(def.id));
    const next = base ? nextOwnTry(readProgress(), base, def.id) : null;
    if (next === null) return [];
    const button = el(
      'button',
      {
        type: 'button',
        class: primary ? 'exercise-start' : 'exercise-button',
        'data-testid': 'exercise-own',
      },
      [t('exercise.own.button')],
    );
    button.addEventListener('click', () =>
      loadExercise(store, next, store.getState().settings.ropesMode),
    );
    return [button];
  }

  function renderSetup(def: ExerciseDef, run: ExerciseRun, state: AppState): void {
    const text = exerciseTextHere(def.id, store.getState().settings.ropesMode);
    const card = el('div', { class: 'exercise-card', 'data-testid': 'exercise-setup' }, [
      el('h3', {}, [def.ownTry ? t('exercise.own.title', { title: text.title }) : text.title]),
    ]);
    const starts = startTimeOf(def);
    if (starts !== null) {
      card.append(
        el('p', { class: 'hint', 'data-testid': 'exercise-setup-start' }, [
          t('exercise.setup.startsAt', { time: starts }),
        ]),
      );
    }
    const pilot = pilotFor(run.id, run.options.level, state.settings.ropesMode);
    if (def.ownTry) card.append(...ownIntro(def.ownTry, pilot !== null));
    const parts: [string, string][] = def.ownTry
      ? []
      : [
          [t('exercise.see'), text.see],
          [t('exercise.happening'), text.happening],
          // On a phone it stands above, as what to do (M172).
          ...(layout() === 'stacked'
            ? []
            : [[t('exercise.action'), text.action] as [string, string]]),
          [t('exercise.mistake'), text.mistake],
        ];
    for (const [heading, body] of parts) {
      card.append(el('h4', {}, [heading]), el('p', {}, [body]));
    }
    const ropes = el('div', { class: 'exercise-ropes' }, [el('h4', {}, [t('exercise.ropes')])]);
    const choices = el('div', { class: 'exercise-ropes-choices' });
    for (const mode of ['easy', 'realistic'] as const) {
      const button = el(
        'button',
        {
          type: 'button',
          class: 'exercise-button',
          'aria-pressed': String(state.settings.ropesMode === mode),
          'data-testid': `exercise-ropes-${mode}`,
        },
        [t(`controls.${mode}`)],
      );
      button.addEventListener('click', () =>
        store.dispatch({ type: 'exercise', command: { ropes: mode } }),
      );
      choices.append(button);
    }
    ropes.append(choices, el('p', { class: 'hint' }, [t('exercise.ropes.hint')]));
    // A phone has simple lines only (M174).
    if (layout() !== 'stacked') card.append(ropes);
    // Level (M74): only for an exercise with levels; a tap loads the start link again.
    if (def.levels) {
      const level = el('div', { class: 'exercise-ropes', 'data-testid': 'exercise-level' }, [
        el('h4', {}, [t('exercise.level')]),
      ]);
      const levelChoices = el('div', { class: 'exercise-ropes-choices' });
      const current = run.options.level;
      for (const choice of ['easy', 'normal', 'hard'] as const) {
        const button = el(
          'button',
          {
            type: 'button',
            class: 'exercise-button',
            'aria-pressed': String(current === choice),
            'data-testid': `exercise-level-${choice}`,
          },
          [t(`exercise.level.${choice}` as 'exercise.level.easy')],
        );
        button.addEventListener('click', () => {
          if (choice !== current)
            loadExercise(store, def.id, state.settings.ropesMode, { level: choice });
        });
        levelChoices.append(button);
      }
      level.append(levelChoices, el('p', { class: 'hint' }, [t('exercise.level.hint')]));
      card.append(level);
    }
    // Alone or With crew (M71): only where the exercise has the choice and the ropes are Realistic.
    if (def.crew && state.settings.ropesMode === 'realistic') {
      const crew = el('div', { class: 'exercise-ropes', 'data-testid': 'exercise-crew' }, [
        el('h4', {}, [t('exercise.crew')]),
      ]);
      const crewChoices = el('div', { class: 'exercise-ropes-choices' });
      for (const choice of ['alone', 'crew'] as const) {
        const button = el(
          'button',
          {
            type: 'button',
            class: 'exercise-button',
            'aria-pressed': String(run.options.crew === choice),
            'data-testid': `exercise-crew-${choice}`,
          },
          [t(`exercise.crew.${choice}`)],
        );
        button.addEventListener('click', () =>
          store.dispatch({ type: 'exercise', command: { options: { crew: choice } } }),
        );
        crewChoices.append(button);
      }
      crew.append(crewChoices, el('p', { class: 'hint' }, [t('exercise.crew.hint')]));
      card.append(crew);
    }
    card.append(el('h4', {}, [t('exercise.steps')]), stepsList(def, run), sectionNotes(def));
    const box = el('input', {
      type: 'checkbox',
      'data-testid': 'exercise-pause-on-mistake',
    }) as HTMLInputElement;
    box.checked = run.options.pauseOnMistake;
    box.addEventListener('change', () =>
      store.dispatch({ type: 'exercise', command: { options: { pauseOnMistake: box.checked } } }),
    );
    const stepBox = el('input', {
      type: 'checkbox',
      'data-testid': 'exercise-pause-on-step',
    }) as HTMLInputElement;
    stepBox.checked = run.options.pauseOnStep;
    stepBox.addEventListener('change', () =>
      store.dispatch({ type: 'exercise', command: { options: { pauseOnStep: stepBox.checked } } }),
    );
    card.append(
      el('label', { class: 'exercise-check' }, [
        box,
        el('span', {}, [t('exercise.pauseOnMistake')]),
      ]),
      el('p', { class: 'hint' }, [t('exercise.pauseHint')]),
      // M161: an exercise that always stops between its steps has no choice to offer.
      ...(def.stopsBetween
        ? []
        : [
            el('label', { class: 'exercise-check' }, [
              stepBox,
              el('span', {}, [t('exercise.pauseOnStep')]),
            ]),
            el('p', { class: 'hint' }, [t('exercise.pauseOnStepHint')]),
          ]),
      el('p', { class: 'hint', 'data-testid': 'exercise-mistake-list' }, [
        t('exercise.pauseList', {
          list: def.mistakes.map((m) => text.mistakes[m.id]?.name ?? m.id).join(', '),
        }),
      ]),
    );
    if (run.startStep > 0) {
      card.append(
        el('p', { 'data-testid': 'exercise-from-step' }, [
          t('exercise.fromStep', { n: run.startStep + 1 }),
        ]),
      );
    }
    const start = el(
      'button',
      { type: 'button', class: 'exercise-start', 'data-testid': 'exercise-start' },
      [t('exercise.start')],
    );
    start.addEventListener('click', () => {
      store.dispatch({ type: 'exercise', command: 'start' });
      // On a phone the sheet goes down so the boat shows.
      if (layout() === 'stacked') sheet.setHeight('peek');
    });
    // M81: Watch it plays the exercise for the learner; hidden where no pilot exists. A phone shows
    // it first; on a computer the CSS puts it after Do it myself (the layout is not known yet here).
    // M169: an upright phone only shows the exercises that need several controls at once.
    const watchOnly = layout() === 'stacked' && def.phone === 'watch';
    const buttons: HTMLElement[] = watchOnly ? [] : [start];
    if (pilot !== null && !def.ownTry) {
      const watch = el(
        'button',
        {
          type: 'button',
          class: 'exercise-start exercise-watch',
          'data-testid': 'exercise-watch',
        },
        [t('exercise.watch')],
      );
      watch.addEventListener('click', () => {
        playForLearner(store);
        if (layout() === 'stacked') sheet.setHeight('peek');
      });
      buttons.unshift(watch);
    }
    // M163: who has done it once can go straight to the try without the recipe.
    const progress = readProgress();
    if (!watchOnly && (progress.done[def.id] || doneAlone(progress, def)))
      buttons.push(...ownButton(def, false));
    if (watchOnly) {
      card.append(
        el('p', { class: 'hint', 'data-testid': 'exercise-watch-only' }, [
          t('exercise.phone.watchOnly'),
        ]),
      );
    }
    const row = el('div', { class: 'exercise-buttons' }, [...buttons, listButton()]);
    if (layout() === 'stacked') {
      // M172: what the learner does and the buttons; the rest is one tap away.
      const [title, ...rest] = [...card.children];
      const shown = rest.filter((node) =>
        /exercise-(own-wind|setup-start|from-step|watch-only)/.test(
          (node as HTMLElement).dataset.testid ?? '',
        ),
      );
      const more = el('details', { class: 'setup-more', 'data-testid': 'exercise-setup-more' }, [
        el('summary', {}, [t('exercise.setup.more')]),
        ...rest.filter((node) => !shown.includes(node)),
      ]);
      // A choice in it draws the card again.
      more.open = moreOpenFor === run.id;
      more.addEventListener('toggle', () => {
        // (A card drawn anew takes this one away while it is open: its last event does not count.)
        if (more.isConnected) moreOpenFor = more.open ? run.id : null;
      });
      card.replaceChildren(
        title as Element,
        ...(def.ownTry ? [] : [el('p', {}, [text.action])]),
        ...shown,
        row,
        more,
      );
    } else card.append(row);
    root.append(card);
  }

  /** The name of a waypoint's row (PHASE10_SPEC 7.5). */
  function waypointName(run: ExerciseRun, wp: ExerciseWaypoint): string {
    return wp.step === 0 && run.startStep === 0
      ? t('exercise.waypointStart')
      : t('exercise.waypointStep', { n: wp.step + 1 });
  }

  /** The waypoints, newest first, each with Go back and a link to copy. */
  function waypointsBlock(run: ExerciseRun, state: AppState): HTMLElement {
    const block = el('div', { class: 'exercise-waypoints', 'data-testid': 'exercise-waypoints' }, [
      el('h4', {}, [t('exercise.waypoints')]),
    ]);
    for (const wp of [...run.waypoints].reverse()) {
      const name = waypointName(run, wp);
      const back = el(
        'button',
        {
          type: 'button',
          class: 'exercise-button',
          'aria-label': t('exercise.waypointBackTo', { name }),
          'data-testid': `exercise-waypoint-back-${wp.step}`,
        },
        [t('exercise.waypointBack')],
      );
      back.addEventListener('click', () =>
        store.dispatch({ type: 'exercise', command: { back: wp.step } }),
      );
      const link = el(
        'a',
        {
          class: 'exercise-button exercise-link',
          'aria-label': t('exercise.waypointLinkTo', { name }),
          href: location.origin + location.pathname + waypointLink(state, wp),
          'data-testid': `exercise-waypoint-link-${wp.step}`,
        },
        [t('exercise.waypointLink')],
      );
      block.append(el('div', { class: 'exercise-waypoint' }, [el('span', {}, [name]), back, link]));
    }
    return block;
  }

  /** The "So far" button and, when open, the debrief up to now (PHASE10_SPEC 8.4). */
  function soFarBlock(def: ExerciseDef, run: ExerciseRun): HTMLElement[] {
    const button = el(
      'button',
      {
        type: 'button',
        class: 'exercise-button',
        'aria-expanded': String(soFarOpen),
        'data-testid': 'exercise-so-far',
      },
      [t('exercise.soFar')],
    );
    button.addEventListener('click', () => {
      soFarOpen = !soFarOpen;
      render(store.getState(), true);
    });
    return soFarOpen
      ? [button, createDebrief(run, def, debriefView, store.getState().settings.ropesMode)]
      : [button];
  }

  /** The red/orange card of a mistake that stopped time, or of a serious one that stopped the run. */
  function renderMistake(def: ExerciseDef, run: ExerciseRun, state: AppState): void {
    const mistake = run.mistake;
    if (!mistake) return;
    const failed = run.status === 'failed';
    const m = exerciseTextHere(def.id, store.getState().settings.ropesMode).mistakes[
      mistake.mistakeId
    ];
    const last = run.waypoints[run.waypoints.length - 1];
    const back = el(
      'button',
      { type: 'button', class: 'exercise-button', 'data-testid': 'exercise-back' },
      [
        last && last.step === 0 && run.startStep === 0
          ? t('exercise.backToStart')
          : t('exercise.backTo', { n: (last?.step ?? 0) + 1 }),
      ],
    );
    back.addEventListener('click', () =>
      store.dispatch({ type: 'exercise', command: { back: last?.step ?? 0 } }),
    );
    const card = el(
      'div',
      {
        class: `exercise-card exercise-mistake${failed ? ' exercise-failed' : ''}`,
        'data-testid': failed ? 'exercise-failed' : 'exercise-mistake',
      },
      [
        el('h3', {}, [failed ? t('exercise.stopped') : t('exercise.wentWrong')]),
        el('p', {}, [m?.what ?? mistake.mistakeId]),
        el('h4', {}, [t('exercise.why')]),
        el('p', {}, [m?.why ?? '']),
        ...(m?.fix ? [el('h4', {}, [t('exercise.fix')]), el('p', {}, [m.fix])] : []),
      ],
    );
    const buttons = el('div', { class: 'exercise-buttons' });
    if (failed) {
      const again = el(
        'button',
        { type: 'button', class: 'exercise-start', 'data-testid': 'exercise-restart' },
        [t('exercise.restart')],
      );
      again.addEventListener('click', () => {
        const link = restartLink(store.getState());
        if (link) loadLink(store, link);
      });
      buttons.append(back, again, listButton());
    } else {
      const go = el(
        'button',
        { type: 'button', class: 'exercise-start', 'data-testid': 'exercise-continue' },
        [t('exercise.continue')],
      );
      go.addEventListener('click', () => store.dispatch({ type: 'exercise', command: 'continue' }));
      buttons.append(go, back);
    }
    card.append(buttons);
    if (failed)
      card.append(createDebrief(run, def, debriefView, store.getState().settings.ropesMode));
    else card.append(...soFarBlock(def, run));
    root.append(card);
    if (failed) root.append(waypointsBlock(run, state));
  }

  function helpButton(): HTMLElement {
    const button = el(
      'button',
      { type: 'button', class: 'exercise-button', 'data-testid': 'exercise-help' },
      [t('exercise.own.help')],
    );
    button.addEventListener('click', () => store.dispatch({ type: 'exercise', command: 'help' }));
    return button;
  }

  function renderRunning(def: ExerciseDef, run: ExerciseRun, state: AppState): void {
    const text = exerciseTextHere(def.id, store.getState().settings.ropesMode);
    const step = def.steps[run.step];
    if (!step) return;
    if (run.status === 'mistake') renderMistake(def, run, state);
    const card = el('div', { class: 'exercise-card', 'data-testid': 'exercise-step' }, [
      el('p', { class: 'hint' }, [
        t('exercise.stepOf', { n: run.step + 1, total: def.steps.length }),
      ]),
      el('h3', {}, [text.steps[step.id]?.goal ?? step.id]),
    ]);
    // Alone (M71): why Pause is off.
    if (exercisePauseBlocked(state)) {
      card.append(
        el('p', { class: 'hint', 'data-testid': 'exercise-alone-note' }, [t('exercise.aloneNote')]),
      );
    }
    if (run.holdS > 0 && step.holdS > 0) {
      card.append(
        el('p', { 'data-testid': 'exercise-hold' }, [
          t('exercise.hold', { s: holdLeftS(run, step.holdS) }),
        ]),
      );
    }
    const how = el(
      'button',
      {
        type: 'button',
        class: 'exercise-button',
        'aria-expanded': String(howOpen),
        'data-testid': 'exercise-how',
      },
      [t('exercise.how')],
    );
    // An own try (M163): Help in place of How?; on the step card it then shows what to reach.
    if (def.ownTry) {
      if (recipeHidden(state)) card.append(helpButton());
    } else card.append(how);
    if (howOpen && !def.ownTry) {
      const open = el(
        'button',
        { type: 'button', class: 'exercise-button', 'data-testid': 'exercise-open' },
        [t('exercise.open')],
      );
      open.addEventListener('click', () => {
        panel.showSection(controlsSectionFor(step, store.getState(), layout()));
      });
      card.append(
        el('p', { 'data-testid': 'exercise-how-text' }, [text.steps[step.id]?.how ?? '']),
        open,
      );
    }
    how.addEventListener('click', () => {
      howOpen = !howOpen;
      render(store.getState(), true);
    });
    if (lastMistakeShown(run) && run.mistake) {
      const m = text.mistakes[run.mistake.mistakeId];
      const why = el(
        'button',
        {
          type: 'button',
          class: 'exercise-button',
          'aria-expanded': String(whyOpen),
          'data-testid': 'exercise-last-why',
        },
        [t('exercise.lastWhy')],
      );
      why.addEventListener('click', () => {
        whyOpen = !whyOpen;
        render(store.getState(), true);
      });
      card.append(
        el('p', { 'data-testid': 'exercise-last-mistake' }, [
          t('exercise.lastMistake', { what: m?.what ?? run.mistake.mistakeId }),
        ]),
        why,
      );
      if (whyOpen) {
        card.append(
          el('p', { 'data-testid': 'exercise-last-why-text' }, [
            `${m?.why ?? ''} ${m?.fix ?? ''}`.trim(),
          ]),
        );
      }
    }
    if (run.status === 'running') card.append(...soFarBlock(def, run));
    card.append(stepsList(def, run));
    const stop = el(
      'button',
      { type: 'button', class: 'exercise-button', 'data-testid': 'exercise-stop' },
      [t('exercise.stop')],
    );
    createConfirmButton(
      stop,
      { idle: t('exercise.stop'), confirm: t('exercise.stopConfirm') },
      () => store.dispatch({ type: 'exercise', command: 'stop' }),
    );
    card.append(stop);
    root.append(card, waypointsBlock(run, state));
  }

  function renderDone(def: ExerciseDef, run: ExerciseRun, state: AppState): void {
    const text = exerciseTextHere(def.id, store.getState().settings.ropesMode);
    const again = el(
      'button',
      { type: 'button', class: 'exercise-start', 'data-testid': 'exercise-again' },
      [t('exercise.again')],
    );
    again.addEventListener('click', () => {
      const link = restartLink(store.getState());
      if (link) loadLink(store, link);
    });
    // A watched run ends with "Now do it myself": the same load as Try again, which has no demo.
    const doIt = el(
      'button',
      { type: 'button', class: 'exercise-start', 'data-testid': 'exercise-demo-doit' },
      [t('exercise.demo.doIt')],
    );
    doIt.addEventListener('click', () => {
      const link = restartLink(store.getState());
      if (link) loadLink(store, link);
    });
    const learner = run.demo !== 'watch';
    const helped = run.helped.length;
    // The next own try leads on, unless this one still needed help: then the same once more does.
    const watchOnly = layout() === 'stacked' && def.phone === 'watch';
    const own = learner && helped === 0 && !watchOnly ? ownButton(def, true) : [];
    if (own.length > 0) again.className = 'exercise-button';
    // The upright phone keeps its summary as it is.
    const onConsole = document.documentElement.dataset.layout === 'console';
    const picture = onConsole ? recorder.picture(run) : null;
    const details = [
      createDebrief(run, def, debriefView, store.getState().settings.ropesMode),
      waypointsBlock(run, state),
    ];
    root.append(
      el('div', { class: 'exercise-card', 'data-testid': 'exercise-done' }, [
        el('div', { class: 'exercise-result' }, [
          el('h3', {}, [t('exercise.finished')]),
          el('p', {}, [t('exercise.time', { time: alertTimeText(run.elapsedS) })]),
        ]),
        // A run from a link into the middle was not the whole try.
        ...(def.ownTry && run.startStep === 0
          ? [
              el('p', { 'data-testid': 'exercise-own-result' }, [
                helped === 0
                  ? t('exercise.own.alone')
                  : t('exercise.own.helped', { n: helped, total: def.steps.length }),
              ]),
            ]
          : []),
        ...(picture ? [createRunPicture(picture)] : [el('p', {}, [text.done])]),
        el('div', { class: 'exercise-buttons' }, [
          ...(learner || watchOnly ? [] : [doIt]),
          ...own,
          // First sail has no picture, but it leads on too.
          ...(onConsole && isRecorded(run) ? nextButton(def) : []),
          again,
          listButton(),
          ...(onConsole && isRecorded(run) ? [speedsButton()] : []),
        ]),
        ...(picture ? [el('p', {}, [text.done]), detailsBlock(details)] : details.slice(0, 1)),
      ]),
      ...(picture ? [] : details.slice(1)),
    );
  }

  /** M165: the speed picture, to which the run has just added its part. */
  function speedsButton(): HTMLElement {
    const button = el(
      'button',
      { type: 'button', class: 'exercise-button', 'data-testid': 'exercise-speeds' },
      [t('speedPicture.title')],
    );
    button.addEventListener('click', () => {
      panel.showSection('sails');
      document.querySelector('.speed-picture')?.scrollIntoView({ block: 'start' });
    });
    return button;
  }

  /** M164: straight on to the next exercise: on the console by the course (M147), else by the list. */
  function nextButton(def: ExerciseDef): HTMLElement[] {
    const listed = exercisesForBoat(boatId);
    const here = listed.findIndex((exercise) => exercise.id === baseIdOf(def.id));
    // On the console in the order of the course (M147), without a change of boat.
    const { done } = courseNow();
    const passed = (id: string) => id === baseIdOf(def.id) || done.has(id) || boatOf(id) !== boatId;
    const onCourse = layout() === 'console' ? courseNext(passed, baseIdOf(def.id)) : null;
    const next =
      onCourse === null
        ? listed.slice(here + 1).find((exercise) => exercise.own)
        : exerciseDef(onCourse);
    if (here < 0 || !next) return [];
    const { title } = exerciseTextHere(next.id, store.getState().settings.ropesMode);
    const button = el(
      'button',
      { type: 'button', class: 'exercise-button', 'data-testid': 'exercise-next' },
      [t('picture.next', { title })],
    );
    button.addEventListener('click', () =>
      loadExercise(store, next.id, store.getState().settings.ropesMode),
    );
    return [button];
  }

  /** The run's log and waypoints, folded away under the picture. */
  function detailsBlock(content: HTMLElement[]): HTMLElement {
    const block = el('details', { class: 'run-details', 'data-testid': 'run-details' }, [
      el('summary', {}, [t('picture.details')]),
      ...content,
    ]);
    block.open = detailsOpen;
    block.addEventListener('toggle', () => {
      detailsOpen = block.open;
    });
    return block;
  }

  /** The How? text is open (a view state, not in the store); closed again at every new step. */
  let howOpen = false;
  let howStep = -1;
  /** The Why? text of the last mistake is open; closed again at every new step. */
  let whyOpen = false;

  /** The card that shows: the list, or one exercise's setup, run or summary. */
  let shownCard = '';

  function render(state: AppState, force = false): void {
    const next = keyOf(state);
    if (!force && next === key) return;
    key = next;
    root.replaceChildren();
    const run = state.exercise;
    // Another card starts at its top: the summary would open where the setup card was scrolled to.
    const card = `${run?.id}|${run?.status}`;
    if (card !== shownCard) {
      shownCard = card;
      const drawer = root.closest<HTMLElement>('.drawer-body');
      if (drawer) drawer.scrollTop = 0;
    }
    const def = run ? exerciseDef(run.id) : undefined;
    if (run && def && run.step !== howStep) {
      howStep = run.step;
      howOpen = false;
      whyOpen = false;
    }
    if (!run || run.status === 'setup') {
      soFarOpen = false;
      detailsOpen = false;
      debriefView.showActions = false;
    }
    // The phone's list opens at the exercise it was left from (M172).
    if (def) listGroup = def.group;
    if (!run || !def) {
      moreOpenFor = null;
      renderList();
    } else if (run.status === 'setup') renderSetup(def, run, state);
    else if (run.status === 'done') renderDone(def, run, state);
    else if (run.status === 'failed') renderMistake(def, run, state);
    else renderRunning(def, run, state);
  }

  render(store.getState(), true);
  recorder.onReady(() => render(store.getState(), true));
  store.subscribe((state, previous) => {
    // The tick is written once, when the run turns done.
    // A run from a waypoint link did not do every step: it leaves no tick (PHASE10_SPEC 7.3).
    if (
      state.exercise?.status === 'done' &&
      previous.exercise?.status !== 'done' &&
      state.exercise.startStep === 0
    ) {
      // A watched run only earns the Watched mark; Show me ends the run only on its last step,
      // where the learner has not done the step (Back follows); else the tick as always.
      if (state.exercise.demo === 'watch') recordWatched(state.exercise.id);
      else if (state.exercise.demo === null && state.exercise.helped.length === 0) {
        recordDone(state.exercise.id, state.exercise.elapsedS);
      }
    }
    render(state);
  });
  return [root];
}
