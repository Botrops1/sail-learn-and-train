import { capsized, type AppState, type Store } from '../app/store';
import { wrap180 } from '../model/angles';
import { hasFeature, isDinghy } from '../model/boat';
import { controlSpec } from '../model/controls';
import { tillerAngleDeg } from '../model/dinghy';
import { wheelTurnDeg } from '../model/steering';
import { createAutopilotPanel } from './autopilotPanel';
import { createCapsizeLockedLine, lockWhileCapsized } from './capsizePanel';
import { el } from './dom';
import { t } from './i18n';
import { createHelmAway } from './helmAway';
import { setText } from './stepper';

/** Wheel degrees for one degree of rudder (12.857 on the Hanse: 2.5 turns for 70 degrees). */
export const WHEEL_DEG_PER_RUDDER_DEG = (): number => wheelTurnDeg(1);

/** A drag that starts this close to the centre of the wheel does nothing (CSS px). */
const DEAD_ZONE_PX = 18;
/** The rudder is sent in steps of this many degrees. */
const ROUND_DEG = 0.5;
/** Sideways drag of the tiller: degrees of rudder per pixel. */
const TILLER_DEG_PER_PX = 0.25;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * The rudder after the grip moved from `fromDeg` to `toDeg` round the wheel's centre (compass
 * style: 0 = up, clockwise positive). The step is wrapped to ±180 so a drag across the bottom
 * does not jump, and the result stays between the rudder's stops.
 */
export function rudderAfterDrag(rudder: number, fromDeg: number, toDeg: number): number {
  const spec = controlSpec('ctl_rudder');
  const next = rudder + wrap180(toDeg - fromDeg) / WHEEL_DEG_PER_RUDDER_DEG();
  return clamp(next, spec.min, spec.max);
}

const svgNs = 'http://www.w3.org/2000/svg';
function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string>,
  children: SVGElement[] = [],
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(svgNs, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

function keyCap(text: string): HTMLElement {
  return el('kbd', { class: 'key-cap' }, [text]);
}

/** The wheel drawing: a rim, eight spokes and an accent mark at the top that turns with it. */
function wheelDrawing(): { root: SVGSVGElement; rotor: SVGGElement } {
  const spokes = Array.from({ length: 8 }, (_, i) =>
    svg('line', {
      x1: '60',
      y1: '60',
      x2: '60',
      y2: '10',
      class: 'wheel-spoke',
      transform: `rotate(${i * 45} 60 60)`,
    }),
  );
  const rotor = svg('g', { class: 'wheel-rotor' }, [
    svg('circle', { cx: '60', cy: '60', r: '52', class: 'wheel-rim' }),
    ...spokes,
    svg('circle', { cx: '60', cy: '60', r: '9', class: 'wheel-hub' }),
    svg('circle', { cx: '60', cy: '8', r: '5', class: 'wheel-mark' }),
  ]);
  const root = svg(
    'svg',
    { viewBox: '0 0 120 120', class: 'wheel-drawing', 'aria-hidden': 'true' },
    [rotor],
  );
  return { root, rotor };
}

/**
 * The dinghy's tiller drawing (160 × 120), seen from above with the bow up: the hull, and on the
 * transom the pivot of the tiller. The handle (forward of the pivot, in the cockpit) and the rudder
 * blade (aft of it, in the water) are one piece that turns about the pivot: the handle follows the
 * finger, the blade swings the other way. The words stay still.
 */
function tillerDrawing(): { root: SVGSVGElement; stick: SVGGElement } {
  const label = (
    x: number,
    y: number,
    anchor: string,
    key: 'tiller.bow' | 'tiller.handle' | 'tiller.blade',
  ) => {
    const node = svg('text', {
      x: String(x),
      y: String(y),
      'text-anchor': anchor,
      class: 'tiller-label',
    });
    node.textContent = t(key);
    return node;
  };
  const stick = svg('g', { class: 'tiller-stick' }, [
    svg('rect', { x: '77', y: '84', width: '6', height: '24', rx: '2', class: 'tiller-blade' }),
    svg('line', { x1: '80', y1: '84', x2: '80', y2: '36', class: 'tiller-bar' }),
    svg('circle', { cx: '80', cy: '36', r: '7', class: 'wheel-mark' }),
  ]);
  const root = svg(
    'svg',
    { viewBox: '0 0 160 120', class: 'tiller-drawing', 'aria-hidden': 'true' },
    [
      svg('path', {
        d: 'M80 18 C102 32 108 54 108 84 L52 84 C52 54 58 32 80 18 Z',
        class: 'tiller-hull',
      }),
      stick,
      svg('circle', { cx: '80', cy: '84', r: '3', class: 'tiller-pivot' }),
      label(80, 11, 'middle', 'tiller.bow'),
      label(118, 40, 'start', 'tiller.handle'),
      label(92, 116, 'start', 'tiller.blade'),
    ],
  );
  return { root, stick };
}

/**
 * The wheel block of the console (PHASE_CONSOLE_SPEC 8): a drawn wheel that is turned by dragging
 * it, with the autopilot buttons beside it; on the dinghy a tiller dragged sideways. It reads the
 * state and dispatches `setControls` (at most once a frame) and the autopilot commands. In
 * Realistic ropes a layer covers it until the captain stands at the helm.
 */
export function createConsoleWheel(store: Store): HTMLElement {
  const dinghy = isDinghy();
  const spec = controlSpec('ctl_rudder');
  const stepOf = () => store.getState().settings.step;
  const rudderOf = (state: AppState) => state.controls.ctl_rudder;
  const autopilotOn = (state: AppState) =>
    hasFeature('autopilot') && state.autopilot.mode !== 'off';

  const wheel = dinghy ? null : wheelDrawing();
  const tiller = dinghy ? tillerDrawing() : null;
  const drawing = (wheel?.root ?? tiller?.root) as SVGSVGElement;

  // The grip: a slider in the accessibility tree; the drag, the mouse wheel and Home work on it.
  const grip = el('div', {
    id: 'control-ctl_rudder',
    class: dinghy ? 'wheel-grip tiller-grip' : 'wheel-grip',
    role: 'slider',
    tabindex: '0',
    'aria-label': t(dinghy ? 'control.tiller' : 'wheel.label'),
    'aria-valuemin': String(spec.min),
    'aria-valuemax': String(spec.max),
    'aria-valuenow': '0',
    'data-testid': 'wheel-drag',
    'data-part-id': 'part_rudder',
    // What an exercise step outlines here (PHASE_CONSOLE_SPEC 11.3).
    'data-target': 'control:ctl_rudder',
  });
  grip.append(drawing);
  const angle = el('span', { class: 'wheel-angle', 'data-testid': 'wheel-angle' });
  const note = el('p', { class: 'hint wheel-note', 'data-testid': 'wheel-note', hidden: '' }, [
    t('wheel.autoNote'),
  ]);
  const caps = el('span', { class: 'wheel-keys' }, [keyCap('←'), keyCap('→')]);
  const readout = el('div', { class: 'wheel-readout' }, [angle, caps]);
  // The dinghy says which way the bow goes, since the tiller moves the other way.
  const turns = el('span', { class: 'tiller-turns', 'data-testid': 'tiller-turns' });
  const controls: HTMLElement[] = [grip, readout, note];
  if (dinghy) controls.splice(2, 0, turns);

  if (dinghy) controls.unshift(createCapsizeLockedLine(store));
  const side = el('div', { class: 'wheel-side' });
  if (hasFeature('autopilot')) side.append(autopilotPanelWithKey(store));
  const row = el('div', { class: 'wheel-row' }, [
    el('div', { class: 'wheel-main' }, controls),
    side,
  ]);
  if (dinghy) lockWhileCapsized(store, row);

  // Realistic ropes: until the captain stands at the helm a layer covers the controls.
  const helmAway = createHelmAway(store, 'helm');
  const layer = helmAway.layer;
  const controlsBox = el('div', { class: 'helm-controls', 'data-testid': 'helm-controls' }, [row]);
  const root = el('div', { class: 'console-wheel' }, [controlsBox, layer]);

  const send = (value: number) => {
    const next = clamp(Math.round(value / ROUND_DEG) * ROUND_DEG, spec.min, spec.max);
    if (next !== rudderOf(store.getState())) {
      store.dispatch({ type: 'setControls', values: { ctl_rudder: next } });
    }
  };
  /** True while nothing may move the wheel: the autopilot steers or the dinghy is over. */
  const inert = () => autopilotOn(store.getState()) || capsized(store.getState());

  // Dragging: the wheel by the angle of the finger round its centre, the tiller sideways.
  let drag: { lastPhi: number; lastX: number; pending: number } | null = null;
  let frame = 0;
  const flush = () => {
    frame = 0;
    if (drag && !inert()) send(drag.pending);
  };
  const queue = () => {
    if (!frame) frame = window.requestAnimationFrame(flush);
  };
  const phiOf = (event: PointerEvent): { phi: number; dist: number } => {
    const box = drawing.getBoundingClientRect();
    const dx = event.clientX - (box.left + box.width / 2);
    const dy = event.clientY - (box.top + box.height / 2);
    return { phi: (Math.atan2(dx, -dy) * 180) / Math.PI, dist: Math.hypot(dx, dy) };
  };
  grip.addEventListener('pointerdown', (event) => {
    if (event.button > 0 || inert()) return;
    const { phi, dist } = phiOf(event);
    if (!dinghy && dist < DEAD_ZONE_PX) return;
    event.preventDefault();
    grip.focus({ preventScroll: true });
    grip.setPointerCapture?.(event.pointerId);
    drag = { lastPhi: phi, lastX: event.clientX, pending: rudderOf(store.getState()) };
  });
  grip.addEventListener('pointermove', (event) => {
    if (!drag) return;
    if (dinghy) {
      drag.pending = clamp(
        drag.pending - (event.clientX - drag.lastX) * TILLER_DEG_PER_PX,
        spec.min,
        spec.max,
      );
      drag.lastX = event.clientX;
    } else {
      const { phi } = phiOf(event);
      drag.pending = rudderAfterDrag(drag.pending, drag.lastPhi, phi);
      drag.lastPhi = phi;
    }
    queue();
  });
  const end = (event: PointerEvent) => {
    if (!drag) return;
    if (!inert()) send(drag.pending);
    drag = null;
    grip.releasePointerCapture?.(event.pointerId);
  };
  grip.addEventListener('pointerup', end);
  grip.addEventListener('pointercancel', end);

  // The mouse wheel: one step per notch, down = starboard. Home centres the rudder.
  grip.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      if (inert() || event.deltaY === 0) return;
      send(rudderOf(store.getState()) + Math.sign(event.deltaY) * stepOf());
    },
    { passive: false },
  );
  grip.addEventListener('keydown', (event) => {
    if (event.key !== 'Home' || inert()) return;
    event.preventDefault();
    send(0);
  });

  const refresh = (state: AppState) => {
    const rudder = rudderOf(state);
    const rounded = Math.round(rudder * 10) / 10;
    const off = autopilotOn(state);
    const locked = off || capsized(state);
    if (wheel) wheel.rotor.setAttribute('transform', `rotate(${wheelTurnDeg(rudder)} 60 60)`);
    if (tiller) tiller.stick.setAttribute('transform', `rotate(${tillerAngleDeg(rudder)} 80 84)`);
    const deg = Math.abs(rounded);
    const sideWord = t(rounded > 0 ? 'wheel.short.stbd' : 'wheel.short.port');
    if (dinghy) {
      // The handle goes to the side the finger goes; the bow goes the other way (PT-75).
      const handleSide = t(rounded > 0 ? 'wind.side.port' : 'wind.side.starboard');
      const bowSide = t(rounded > 0 ? 'wind.side.starboard' : 'wind.side.port');
      setText(
        angle,
        rounded === 0 ? t('tiller.centred') : t('tiller.value', { deg, side: handleSide }),
      );
      setText(turns, rounded === 0 ? t('tiller.straight') : t('tiller.turns', { side: bowSide }));
    } else {
      setText(angle, rounded === 0 ? t('wheel.centred') : `${deg}° ${sideWord}`);
    }
    grip.setAttribute('aria-valuenow', String(rounded));
    grip.setAttribute(
      'aria-valuetext',
      rounded === 0
        ? t('wheel.amidships')
        : t('wheel.valueText', {
            deg,
            side: t(rounded > 0 ? 'wind.side.starboard' : 'wind.side.port'),
          }),
    );
    grip.setAttribute('aria-disabled', String(locked));
    grip.dataset.inert = String(locked);
    note.hidden = !off;

    // Realistic ropes: the layer, until the captain stands at the helm.
    const real = state.realistic;
    root.dataset.station = state.settings.ropesMode === 'realistic' ? real.station : '';
    helmAway.sync(state, controlsBox);
  };
  store.subscribe(refresh);
  refresh(store.getState());
  // The Realistic root carries the old testid.
  const syncRoot = (state: AppState) => {
    if (state.settings.ropesMode === 'realistic') root.setAttribute('data-testid', 'helm-station');
    else root.removeAttribute('data-testid');
  };
  store.subscribe(syncRoot);
  syncRoot(store.getState());
  return root;
}

/** The autopilot buttons with their key cap (P). */
function autopilotPanelWithKey(store: Store): HTMLElement {
  const panel = createAutopilotPanel(store, { heading: false });
  // One quiet line under the buttons: the key, and what the autopilot is doing.
  const line = el('div', { class: 'autopilot-foot' }, [
    el('span', { class: 'autopilot-key' }, [keyCap('P')]),
  ]);
  const status = panel.querySelector('.autopilot-status');
  if (status) {
    status.before(line);
    line.append(status);
  } else panel.append(line);
  return panel;
}
