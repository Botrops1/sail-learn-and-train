import { controlSpec, snapControl, type ControlId } from '../model/controls';

/** A drag sets whole percent; the − and + beside the bar keep the step chosen in Settings. */
const DRAG_STEP = 1;

/** Pure: how far along its bar a control stands, 0 to 1. */
export function barFraction(id: ControlId, value: number): number {
  const { min, max } = controlSpec(id);
  return Math.max(0, Math.min(1, (value - min) / (max - min)));
}

/** Pure: the control's value where the pointer is, `fraction` along the bar (outside it: its end). */
export function barValue(id: ControlId, fraction: number): number {
  const { min, max } = controlSpec(id);
  const inside = Math.max(0, Math.min(1, fraction));
  return snapControl(id, min + inside * (max - min), DRAG_STEP);
}

/**
 * Lets the learner drag a line's bar (PHASE_DESKTOP_SPEC 6.5): a press puts the line where the
 * pointer is, and it follows the pointer until it is let go, also outside the bar. `track` is the
 * drawn bar the pointer is measured on; `bar` is the taller strip round it that takes the press.
 */
export function dragBar(
  bar: HTMLElement,
  track: HTMLElement,
  id: ControlId,
  line: { locked(): boolean; value(): number; set(value: number): void },
): void {
  const follow = (event: PointerEvent) => {
    const box = track.getBoundingClientRect();
    if (box.width <= 0 || line.locked()) return;
    const next = barValue(id, (event.clientX - box.left) / box.width);
    if (next !== line.value()) line.set(next);
  };
  const release = () => bar.classList.remove('is-dragging');
  bar.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || line.locked()) return;
    event.preventDefault();
    bar.setPointerCapture(event.pointerId);
    bar.classList.add('is-dragging');
    follow(event);
  });
  bar.addEventListener('pointermove', (event) => {
    if (bar.hasPointerCapture(event.pointerId)) follow(event);
  });
  bar.addEventListener('lostpointercapture', release);
  bar.addEventListener('pointercancel', release);
}
