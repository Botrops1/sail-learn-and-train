import { setChosenBoat } from '../app/boatStore';
import type { Store } from '../app/store';
import { boatId } from '../model/boat';
import { exerciseDef, exercisesForBoat, exerciseText } from '../model/exercises';
import { courseNow } from '../app/courseProgress';
import { el } from './dom';
import { startExercise } from './exercisePanel';
import { currentLanguage, t } from './i18n';
import type { LayoutShell } from './layout';
import type { Sheet } from './sheet';
import { areaKey } from '../app/areaStore';
import { area, isAreaId } from '../model/area';

/** The device remembers that the welcome was closed (PHASE_LAUNCH_SPEC 9.2). */
export const WELCOME_KEY = 'sail-learn.welcome';

/** The welcome shows on a first visit to the bare address (no settings after `?`). */
export function shouldWelcome(search: string, seen: boolean): boolean {
  return search === '' && !seen;
}

/** Whether this device has closed the welcome before (false if storage is blocked). */
export function welcomeSeen(): boolean {
  try {
    return globalThis.localStorage?.getItem(WELCOME_KEY) === '1';
  } catch {
    return false;
  }
}

function markSeen(): void {
  try {
    globalThis.localStorage?.setItem(WELCOME_KEY, '1');
  } catch {
    // Private window or blocked storage: the welcome may show again next time.
  }
}

/**
 * The welcome card (M85, PHASE_LAUNCH_SPEC 9.3): a modal card over the whole window with three
 * ways on: sail the first exercise, look around the boat, start on the training dinghy (M113), or close. Any way of closing it
 * remembers that it was seen. `open()` shows it again (Settings → About).
 */
export function createWelcome(
  store: Store,
  layout: LayoutShell,
  sheet: Sheet,
  canSail: boolean,
  showLearn: () => void,
  showCourse: () => void,
): { open(): void } {
  let backdrop: HTMLElement | null = null;
  let returnFocus: HTMLElement | null = null;

  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    event.stopImmediatePropagation();
    event.preventDefault();
    close();
  };

  function close(): void {
    if (!backdrop) return;
    markSeen();
    document.removeEventListener('keydown', onKey, true);
    backdrop.remove();
    backdrop = null;
    layout.root.removeAttribute('inert');
    returnFocus?.focus?.();
    returnFocus = null;
  }

  function open(): void {
    if (backdrop) return;
    returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const button = (testid: string, className: string, text: string): HTMLButtonElement =>
      el('button', { type: 'button', class: className, 'data-testid': testid }, [text]);

    // M161: the first exercise of the boat in use (First sail on the Hanse, Go and stop on the
    // dinghy), for the learner to do. In the real area (no exercises there) the app moves to the
    // practice waters and starts it there.
    const firstExercise = canSail ? exercisesForBoat(boatId)[0] : undefined;
    // M147: once something was sailed it goes on with the course, on the console.
    const course = courseNow();
    const goOn =
      firstExercise && course.begun && course.next !== null && layout.viewport().mode === 'console'
        ? exerciseDef(course.next)
        : undefined;
    const first = firstExercise
      ? button(
          'welcome-first',
          'exercise-start',
          goOn
            ? t('course.goOn', { title: exerciseText(goOn.id, currentLanguage()).title })
            : t('welcome.first'),
        )
      : null;
    const all = goOn ? button('welcome-course', 'exercise-button', t('course.title')) : null;
    all?.addEventListener('click', () => {
      close();
      showCourse();
    });
    const look = button('welcome-look', 'exercise-start', t('welcome.look'));
    // M113: start on the Training dinghy (not shown when it is the boat in use).
    const dinghy =
      // (The course has the dinghy as its second stage.)
      boatId === 'dinghy' || goOn
        ? null
        : button('welcome-dinghy', 'exercise-button', t('welcome.dinghy'));
    const closeButton = button('welcome-close', 'exercise-button', t('welcome.close'));

    first?.addEventListener('click', () => {
      close();
      const start = goOn ?? firstExercise;
      if (start) startExercise(store, start.id, start.ropes);
      if (layout.viewport().mode === 'stacked') sheet.setHeight('peek');
    });
    look.addEventListener('click', () => {
      close();
      store.dispatch({ type: 'setAppMode', mode: 'learn' });
      showLearn();
    });
    dinghy?.addEventListener('click', () => {
      close();
      setChosenBoat('dinghy');
      // The language lives only in the link: keep it, as the Settings chooser does.
      const { language } = store.getState().settings;
      const langKey = language === 'en' ? '' : `&lang=${language}`;
      const ar = isAreaId(area.id) ? areaKey(area.id) : '';
      window.location.assign(`${window.location.pathname}?v=1${ar}&boat=dinghy${langKey}`);
    });
    closeButton.addEventListener('click', close);

    const card = el(
      'div',
      {
        class: 'welcome-card',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'welcome-title',
        'data-testid': 'welcome',
      },
      [
        el('h2', { class: 'welcome-title', id: 'welcome-title' }, [t('welcome.title')]),
        el('p', { class: 'welcome-body' }, [t('welcome.body')]),
        ...(first ? [first] : []),
        ...(all ? [all] : []),
        look,
        ...(dinghy ? [dinghy] : []),
        closeButton,
        el('p', { class: 'welcome-later' }, [t('welcome.later')]),
      ],
    );
    const overlay = el('div', { class: 'welcome-backdrop', 'data-testid': 'welcome-backdrop' }, [
      card,
    ]);
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) close();
    });

    backdrop = overlay;
    document.body.append(overlay);
    layout.root.setAttribute('inert', '');
    document.addEventListener('keydown', onKey, true);
    (first ?? look).focus();
  }

  return { open };
}
