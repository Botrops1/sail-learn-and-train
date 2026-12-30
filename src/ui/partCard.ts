import type { AppState, Store } from '../app/store';
import { exerciseText, exerciseWith } from '../model/exercises';
import { learnEntry, type LearnEntry } from '../model/glossary';
import { controlOfEntry } from '../model/panelEntries';
import { el } from './dom';
import { loadExercise } from './exercisePanel';
import { currentLanguage, part, quoted, t, type StringKey } from './i18n';
import type { LayoutShell } from './layout';
import { sceneOf, showItWorking } from './learnTab';
import { createOneSlider, type OneSlider } from './oneSlider';
import { ropeCss } from './ropeColours';
import type { Sheet } from './sheet';
import { endSpotlight, requestSpotlight } from './spotlight';

/**
 * The phone's card of a part (M171, PHASE_PHONE_SPEC 7.2), in the place of the sheet: what it is,
 * one slider that moves it, the way to its entry and to an exercise with it. Everything else of the
 * boat fades while it is open. It shows the part the store has selected, in Boat only.
 */
export function createPartCard(
  layout: LayoutShell,
  store: Store,
  sheet: Sheet,
  panel: { onBoat(): boolean; onChange(listener: () => void): void },
): { pick(id: string): void } {
  const card = el('section', {
    class: 'part-card',
    'data-testid': 'part-card',
    'aria-label': t('card.label'),
    tabindex: '-1',
    hidden: '',
  });
  const live = el('div', { 'aria-live': 'polite' }, [card]);
  layout.view.append(live);

  /** The part the card shows; null: no card. */
  let shown: string | null = null;
  let slider: OneSlider | null = null;
  /** The part was chosen in the list, so the camera goes there. */
  let fromList = false;

  const wanted = (state: AppState): string | null =>
    layout.viewport().mode === 'stacked' &&
    state.appMode === 'learn' &&
    state.exercise === null &&
    state.learn === null &&
    state.camera.preset !== 'map' &&
    panel.onBoat() &&
    !layout.view.hasAttribute('data-find') &&
    state.selection !== null &&
    learnEntry(state.selection, currentLanguage())
      ? state.selection
      : null;

  const button = (testId: string, text: string, onClick: () => void) => {
    const node = el('button', { type: 'button', class: 'part-button', 'data-testid': testId }, [
      text,
    ]);
    node.addEventListener('click', onClick);
    return node;
  };

  function fill(entry: LearnEntry): void {
    const control = controlOfEntry(entry);
    // Realistic lines are worked at their stations: Learn shows them, but does not move them.
    const atStation =
      control !== null &&
      control.startsWith('rope_') &&
      store.getState().settings.ropesMode === 'realistic';
    slider = control && !atStation ? createOneSlider(store, control, 'part') : null;
    const color = ropeCss(entry.id);
    const tick = el('span', { class: 'part-tick', 'aria-hidden': 'true' });
    if (color) tick.style.background = color;
    // The two sides of the cockpit may write one name in two ways: once is enough here.
    const labels = (part(entry.id)?.boatLabels ?? []).filter(
      (label, i, all) => all.findIndex((l) => l.toLowerCase() === label.toLowerCase()) === i,
    );
    const kind = [
      t(`learn.kind.${entry.kind}` as StringKey),
      ...(labels.length > 0
        ? [t('card.boatLabel', { labels: labels.map(quoted).join(', ') })]
        : []),
    ].join(' · ');
    const close = el(
      'button',
      {
        type: 'button',
        class: 'card-close',
        'data-testid': 'part-close',
        'aria-label': t('card.close'),
      },
      ['×'],
    );
    close.addEventListener('click', () => store.dispatch({ type: 'select', partId: null }));
    const scene = sceneOf(entry);
    const exercise = exerciseWith(entry.id, control);
    card.replaceChildren(
      close,
      el('p', { class: 'part-kind' }, [...(color ? [tick] : []), kind]),
      el('h2', { class: 'part-name', 'data-testid': 'part-name' }, [entry.text.name]),
      el('p', { class: 'part-short' }, [entry.text.short ?? '']),
      ...(slider ? [el('div', { class: 'part-slider' }, [slider.top, slider.line])] : []),
      ...(atStation
        ? [
            el('p', { class: 'hint', 'data-testid': 'part-at-station' }, [
              t('ropes.learnRealistic'),
            ]),
          ]
        : []),
      el('div', { class: 'part-buttons' }, [
        ...(scene
          ? [
              button('part-show', t('learn.showItWorking'), () => {
                fromList = false;
                showItWorking(store, scene);
                // The scene may light up another part than the card's.
                store.dispatch({ type: 'select', partId: entry.id });
                requestSpotlight(entry.id, 'show', { stays: true });
              }),
            ]
          : []),
        button('part-read', t('part.read'), () => {
          store.dispatch({ type: 'openLearn', id: entry.id });
          sheet.setHeight('full');
        }),
      ]),
      ...(exercise
        ? [
            button(
              'part-practise',
              t('part.practise', { title: exerciseText(exercise.id, currentLanguage()).title }),
              () => loadExercise(store, exercise.id, exercise.ropes),
            ),
          ]
        : []),
    );
    card.querySelector('[data-testid="part-practise"]')?.classList.add('part-practise');
    slider?.refresh(store.getState());
  }

  function render(): void {
    const state = store.getState();
    const id = wanted(state);
    if (id === shown) {
      if (shown !== null) slider?.refresh(state);
      return;
    }
    const entry = id ? learnEntry(id, currentLanguage()) : undefined;
    const before = shown;
    shown = id;
    if (!entry || !id) {
      card.hidden = true;
      slider = null;
      card.removeAttribute('data-part-id');
      layout.view.removeAttribute('data-part');
      sheet.setAway('part', null);
      if (before !== null) endSpotlight();
      return;
    }
    fill(entry);
    card.dataset.partId = id;
    card.hidden = false;
    card.scrollTop = 0;
    layout.view.dataset.part = id;
    sheet.setAway('part', card.offsetHeight);
    requestSpotlight(id, 'where', { stays: true, still: !fromList });
    if (fromList) card.focus({ preventScroll: true });
    fromList = false;
  }

  new ResizeObserver(() => {
    if (shown !== null) sheet.setAway('part', card.offsetHeight);
  }).observe(card);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.defaultPrevented && shown !== null) {
      store.dispatch({ type: 'select', partId: null });
    }
  });
  layout.onChange(render);
  panel.onChange(render);
  store.subscribe((state, previous) => {
    // Another part tapped beside an open entry: its card takes the entry's place. (A scene that
    // loads selects a part too, and brings new controls with it.)
    if (
      state.selection !== null &&
      state.selection !== previous.selection &&
      state.controls === previous.controls &&
      state.learn !== null &&
      state.learn === previous.learn &&
      state.selection !== state.learn &&
      // The water beside the boat: "tap anywhere to see the whole boat again" keeps the text.
      !state.selection.startsWith('env_') &&
      state.appMode === 'learn' &&
      state.exercise === null &&
      layout.viewport().mode === 'stacked'
    ) {
      store.dispatch({ type: 'openLearn', id: null });
      return;
    }
    render();
  });
  render();

  return {
    pick(id) {
      // From the map: the boat first.
      if (store.getState().camera.preset === 'map') {
        store.dispatch({ type: 'setCameraPreset', preset: 'side-port' });
      }
      fromList = true;
      if (store.getState().selection === id) store.dispatch({ type: 'select', partId: null });
      store.dispatch({ type: 'select', partId: id });
      fromList = false;
    },
  };
}
