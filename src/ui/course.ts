import { courseNow, type CourseNow } from '../app/courseProgress';
import { readMistakes, readNames, worthRepeating } from '../app/practiceMemory';
import type { Store } from '../app/store';
import { boatId } from '../model/boat';
import { COURSE, COURSE_IDS } from '../model/course';
import { exerciseDef } from '../model/exercises';
import { findables, toRepeat } from '../model/findIt';
import { el } from './dom';
import { loadExercise, onCourseAsked, startExercise } from './exercisePanel';
import { exerciseTextHere } from './exercisePlaces';
import { part, t } from './i18n';
import type { LayoutShell } from './layout';

/** So many names stand on the card. */
const NAMES_SHOWN = 3;

export interface CoursePage {
  open(): void;
}

/**
 * Your course (M147, PHASE_PRACTISE_SPEC 10): one page over the whole window with every exercise in
 * six stages, what is done, and one button that goes on. The boat waits behind it. On the console
 * only: the page closes when the window becomes a phone's.
 */
export function createCourse(
  store: Store,
  layout: LayoutShell,
  /** Find it on the boat (M148); null: there is no 3D view to click on. */
  findIt: (() => void) | null,
): CoursePage {
  let page: HTMLElement | null = null;
  let returnFocus: HTMLElement | null = null;
  /** The page stopped the time, so closing it lets it run on. */
  let stopped = false;

  function close(): void {
    if (!page) return;
    page.remove();
    page = null;
    layout.root.removeAttribute('inert');
    if (stopped) store.dispatch({ type: 'setPaused', paused: false });
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    returnFocus = null;
  }

  /** Closes the page and goes to the exercise: started at once, or its card first. */
  function go(id: string, start: boolean): void {
    const def = exerciseDef(id);
    if (!def) return;
    returnFocus = null;
    close();
    if (start) startExercise(store, id, def.ropes);
    else loadExercise(store, id, def.ropes);
  }

  function nextCard({ next }: CourseNow): HTMLElement {
    const def = next === null ? undefined : exerciseDef(next);
    if (next === null || !def) {
      return el('section', { class: 'course-next', 'data-testid': 'course-next' }, [
        el('p', {}, [t('course.allDone')]),
      ]);
    }
    const { title, summary } = exerciseTextHere(next, def.ropes);
    const button = el(
      'button',
      { type: 'button', class: 'course-continue', 'data-testid': 'course-continue' },
      [t('course.continue')],
    );
    button.addEventListener('click', () => go(next, true));
    const boat = def.boat ?? 'hanse508';
    return el('section', { class: 'course-next', 'data-testid': 'course-next' }, [
      el('div', {}, [
        el('p', { class: 'course-small' }, [t('course.next')]),
        el('h3', { 'data-testid': 'course-next-title' }, [title]),
        el('p', {}, [summary]),
        ...(boat === boatId
          ? []
          : [
              el('p', { class: 'course-small', 'data-testid': 'course-boat' }, [
                t(boat === 'dinghy' ? 'course.toDinghy' : 'course.toYacht'),
              ]),
            ]),
      ]),
      button,
    ]);
  }

  /** One of the two smaller cards beside the next exercise. */
  function sideCard(
    id: 'find' | 'repeat',
    title: string,
    text: string,
    act: { text: string; go: () => void } | null,
  ): HTMLElement {
    const button =
      act &&
      el('button', { type: 'button', class: 'course-back', 'data-testid': `course-${id}-go` }, [
        act.text,
      ]);
    if (act) button?.addEventListener('click', act.go);
    return el('section', { class: 'course-side', 'data-testid': `course-${id}` }, [
      el('h3', {}, [title]),
      el('p', {}, [text]),
      ...(button ? [button] : []),
    ]);
  }

  function findCard(start: () => void): HTMLElement {
    const names = readNames();
    const list = findables(boatId);
    const again = toRepeat(list, names).slice(0, NAMES_SHOWN);
    const text =
      again.length > 0
        ? t('course.find.repeat', { names: again.map((id) => part(id)?.name ?? id).join(', ') })
        : t(list.some(({ id }) => names[id]) ? 'course.find.more' : 'course.find.first');
    return sideCard('find', t('find.title'), text, {
      text: t('course.find.go'),
      go: () => {
        returnFocus = null;
        close();
        start();
      },
    });
  }

  function repeatCard(): HTMLElement {
    const worth = worthRepeating(readMistakes());
    const def = worth ? exerciseDef(worth.id) : undefined;
    const text = def && exerciseTextHere(def.id, def.ropes);
    const mistake = worth && text?.mistakes[worth.mistakeId];
    if (!worth || !text || !mistake) {
      return sideCard('repeat', t('course.repeat'), t('course.repeat.none'), null);
    }
    return sideCard(
      'repeat',
      t('course.repeat'),
      t('course.repeat.line', { title: text.title, mistake: mistake.name, n: worth.times }),
      { text: t('course.repeat.go'), go: () => go(worth.id, true) },
    );
  }

  function stages({ done, next }: CourseNow): HTMLElement[] {
    return COURSE.map(({ id: stage, exercises }, i) => {
      const count = exercises.filter((id) => done.has(id)).length;
      const list = exercises.map((id) => {
        const { title, summary } = exerciseTextHere(id, exerciseDef(id)?.ropes ?? 'easy');
        const is = done.has(id) ? 'done' : id === next ? 'next' : 'open';
        const button = el(
          'button',
          {
            type: 'button',
            class: 'course-item',
            'data-is': is,
            'data-testid': `course-item-${id}`,
            title: summary,
          },
          [
            el('span', { class: 'course-mark', 'aria-hidden': 'true' }, [
              is === 'done' ? '✓' : is === 'next' ? '▶' : '',
            ]),
            el('span', {}, [title]),
            ...(is === 'done'
              ? [el('span', { class: 'visually-hidden' }, [` (${t('course.done')})`])]
              : []),
          ],
        );
        button.addEventListener('click', () => go(id, false));
        return el('li', {}, [button]);
      });
      const bar = el('div', { class: 'course-bar', 'aria-hidden': 'true' }, [el('span')]);
      bar.style.setProperty('--share', `${(100 * count) / exercises.length}%`);
      return el(
        'section',
        {
          class: 'course-stage',
          'data-testid': `course-stage-${stage}`,
          ...(next !== null && exercises.includes(next) ? { 'data-now': '' } : {}),
        },
        [
          el('p', { class: 'course-small course-stage-head' }, [
            el('span', {}, [t('course.stage', { n: i + 1 })]),
            el('span', {}, [t('course.of', { done: count, total: exercises.length })]),
          ]),
          el('h3', {}, [t(`course.stage.${stage}`)]),
          bar,
          el('ul', {}, list),
        ],
      );
    });
  }

  function open(): void {
    if (page || layout.viewport().mode !== 'console') return;
    returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const now = courseNow();
    const back = el(
      'button',
      { type: 'button', class: 'course-back', 'data-testid': 'course-back' },
      [t('course.back')],
    );
    back.addEventListener('click', close);
    page = el(
      'div',
      {
        class: 'course',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'course-title',
        'data-testid': 'course',
        tabindex: '-1',
      },
      [
        el('div', { class: 'course-inside' }, [
          el('header', { class: 'course-head' }, [
            el('div', {}, [
              el('h2', { id: 'course-title' }, [t('course.title')]),
              el('p', { 'data-testid': 'course-count' }, [
                t('course.count', { done: now.done.size, total: COURSE_IDS.length }),
              ]),
            ]),
            back,
          ]),
          el('div', { class: 'course-top' }, [
            nextCard(now),
            ...(findIt ? [findCard(findIt)] : []),
            repeatCard(),
          ]),
          el('div', { class: 'course-stages' }, stages(now)),
        ]),
      ],
    );
    // The keys belong to the page while it is open, not to the boat.
    page.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key !== 'Escape') return;
      event.preventDefault();
      close();
    });
    const before = store.getState().paused;
    if (!before) store.dispatch({ type: 'setPaused', paused: true });
    // An exercise sailed alone has no Pause (M71): it goes on behind the page.
    stopped = !before && store.getState().paused;
    document.body.append(page);
    layout.root.setAttribute('inert', '');
    (page.querySelector<HTMLElement>('.course-continue') ?? back).focus();
  }

  layout.onChange(() => {
    if (layout.viewport().mode !== 'console') close();
  });
  onCourseAsked(open);
  return { open };
}
