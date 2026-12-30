import type { AppState, Store } from '../app/store';
import { exerciseDef } from '../model/exercises';
import { pointOfSail } from '../model/pointsOfSail';
import { el } from './dom';
import { t, type StringKey } from './i18n';
import type { LayoutShell } from './layout';
import { wheelFactor } from './mapGeometry';
import { MINI_MAP, drawMiniMap } from './mapView';
import type { Sheet } from './sheet';

export interface MiniMap {
  /** Redraws when the mini-map shows and the last draw is old enough (call every frame). */
  update(nowMs: number): void;
  /** Hides the mini-map for good (the 3D view failed). */
  hide(): void;
}

/** The step of the run has a buoy or a place to go to. */
function markShown({ exercise }: AppState): boolean {
  if (exercise === null || exercise.status === 'setup') return false;
  return exerciseDef(exercise.id)?.steps[exercise.step]?.show !== undefined;
}

/**
 * The mini-map (M28, PHASE5_SPEC 9.4): a small north-up map in the corner of the 3D view while
 * the boat is Sailing, just above the chip row. A tap opens the full map (not on a phone). It shows only when the
 * setting is on, the camera is not on the map, and (on a phone) the sheet is not at full height.
 * It sets `data-mini-map` on the view while it shows, so the info card can keep clear of it.
 */
export function createMiniMap(
  view: HTMLElement,
  store: Store,
  layout: LayoutShell,
  sheet: Sheet,
): MiniMap {
  const canvas = el('canvas', { 'data-testid': 'mini-map-canvas' });
  const button = el(
    'button',
    {
      type: 'button',
      class: 'mini-map',
      'data-testid': 'mini-map',
      'aria-label': t('minimap.open'),
    },
    [canvas],
  );
  button.hidden = true;
  // The key that opens it stands beside it (the console only): the small map has no room to spare.
  const cap = el('kbd', { class: 'key-cap mini-map-cap', 'aria-hidden': 'true' }, ['M']);
  view.append(button, cap);
  const context = canvas.getContext('2d');

  let hiddenForGood = false;
  let shown = false;
  let lastDrawMs = -Infinity;
  let dpr = 1;
  let metresPerPx: number = MINI_MAP.metresPerPx;
  /** The width the canvas was last sized for, CSS px (the canvas is square). */
  let sizedFor = 0;

  const shouldShow = (): boolean => {
    if (hiddenForGood) return false;
    const state = store.getState();
    return (
      // M174: on a phone only in a step with a buoy or a place.
      (layout.viewport().mode === 'stacked' ? markShown(state) : state.settings.miniMap) &&
      state.boat.mode === 'sailing' &&
      state.camera.preset !== 'map' &&
      !sheet.atFull()
    );
  };

  /** Sizes the canvas to its CSS width. Reads the layout, so never once per frame. */
  const resize = () => {
    if (!shown) return;
    const width = canvas.clientWidth;
    dpr = Math.min(window.devicePixelRatio || 1, MINI_MAP.maxDpr);
    if (width > 0 && width !== sizedFor) {
      sizedFor = width;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = canvas.width;
    }
  };

  /** What a screen reader hears; a phone has no full map, so there it is no button to press. */
  const label = () => {
    const stacked = layout.viewport().mode === 'stacked';
    const id = button.dataset.pointOfSail;
    const point = id === undefined ? '' : t(`pos.short.${id}` as StringKey);
    const text = stacked
      ? t('minimap.name')
      : id === undefined
        ? t('minimap.open')
        : t('minimap.openWithPoint', { point });
    button.setAttribute('aria-label', text);
    button.setAttribute('role', stacked ? 'img' : 'button');
    button.tabIndex = stacked ? -1 : 0;
  };

  /** Applies the visibility rule and the `data-mini-map` attribute (no layout read). */
  const applyVisibility = () => {
    const show = shouldShow();
    if (show === shown) return;
    shown = show;
    button.hidden = !show;
    view.toggleAttribute('data-mini-map', show);
    if (show) {
      // A mini-map that has just appeared is drawn at the next frame, not after the pause.
      lastDrawMs = -Infinity;
      resize();
    }
  };

  /** The size changes only with the layout or the sheet's height (PHASE5_SPEC 10.4). */
  const refresh = () => {
    applyVisibility();
    resize();
  };

  store.subscribe((state, previous) => {
    if (
      state.camera.preset !== previous.camera.preset ||
      state.boat.mode !== previous.boat.mode ||
      state.settings.miniMap !== previous.settings.miniMap ||
      state.exercise?.step !== previous.exercise?.step ||
      state.exercise?.status !== previous.exercise?.status
    ) {
      applyVisibility();
    }
  });
  layout.onChange(refresh);
  layout.onChange(label);
  label();
  sheet.onChange(refresh);

  button.addEventListener('click', () => {
    // The full map is on the larger screens.
    if (layout.viewport().mode === 'stacked') return;
    store.dispatch({ type: 'setCameraPreset', preset: 'map' });
    // The mini-map hides itself; the focus goes to the Close chip that took its place.
    view.querySelector<HTMLElement>('[data-testid="map-close"]')?.focus();
  });

  // The wheel over it zooms it; it stays round the boat.
  button.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const { closest, widest } = MINI_MAP.zoom;
      metresPerPx = Math.max(closest, Math.min(widest, metresPerPx * wheelFactor(event)));
      lastDrawMs = -Infinity;
    },
    { passive: false },
  );

  // The words are never drawn here; `mapLayout` only needs a width.
  const width = (text: string) => text.length * 7;

  applyVisibility();
  return {
    update(nowMs) {
      applyVisibility();
      if (!shown || !context || sizedFor === 0 || nowMs - lastDrawMs < 1000 / MINI_MAP.maxFps) {
        return;
      }
      lastDrawMs = nowMs;
      // On a large monitor it is drawn larger, not with more sea in it.
      const { scale } = layout.viewport();
      context.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      const state = store.getState();
      drawMiniMap(context, state, sizedFor / scale, width, metresPerPx);
      // The browser checks read the attribute; a screen reader hears the point of sail.
      const id = pointOfSail(state.rig.wind.twaDeg).id;
      if (button.dataset.pointOfSail !== id) {
        button.dataset.pointOfSail = id;
        label();
      }
    },
    hide() {
      hiddenForGood = true;
      applyVisibility();
    },
  };
}
