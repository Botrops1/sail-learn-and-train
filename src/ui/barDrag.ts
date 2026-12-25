import { controlSpec, snapControl, type ControlId } from '../model/controls';

/** A drag sets whole percent; the − and + beside the bar keep the step chosen in Settings. */
const DRAG_STEP = 1;

/** A finger that has gone this far sideways drags the bar, px; before that it may be a tap or a scroll. */
const FINGER_SLOP_PX = 6;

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

/** Pure: what a finger that moved `dx`, `dy` px since it came down is doing. */
export function fingerDoes(dx: number, dy: number): 'nothingYet' | 'drag' {
  return Math.abs(dx) >= FINGER_SLOP_PX && Math.abs(dx) > Math.abs(dy) ? 'drag' : 'nothingYet';
}

/**
 * Lets the learner drag a line's bar (PHASE_DESKTOP_SPEC 6.5): a press puts the line where the
 * pointer is, and it follows the pointer until it is let go, also outside the bar. `track` is the
 * drawn bar the pointer is measured on; `bar` is the taller strip round it that takes the press.
 *
 * A finger is less exact, and the strip lies over the lower half of the line's name: so a finger
 * drags only once it goes sideways, a tap is a tap on the name (`tap`), and up or down scrolls (the
 * strip's `touch-action`).
 */
export function dragBar(
  bar: HTMLElement,
  track: HTMLElement,
  id: ControlId,
  line: { locked(): boolean; value(): number; set(value: number): void; tap(): void },
): void {
  const follow = (event: PointerEvent) => {
    const box = track.getBoundingClientRect();
    if (box.width <= 0 || line.locked()) return;
    const next = barValue(id, (event.clientX - box.left) / box.width);
    if (next !== line.value()) line.set(next);
  };
  let finger: { id: number; x: number; y: number } | null = null;
  const take = (event: PointerEvent) => {
    bar.setPointerCapture(event.pointerId);
    bar.classList.add('is-dragging');
    follow(event);
  };
  const release = () => {
    finger = null;
    bar.classList.remove('is-dragging');
  };
  const dragging = () => bar.classList.contains('is-dragging');
  bar.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !event.isPrimary) return;
    if (event.pointerType === 'touch') {
      finger = { id: event.pointerId, x: event.clientX, y: event.clientY };
      return;
    }
    if (line.locked()) return;
    event.preventDefault();
    take(event);
  });
  bar.addEventListener('pointermove', (event) => {
    if (dragging()) {
      if (bar.hasPointerCapture(event.pointerId)) follow(event);
    } else if (finger?.id === event.pointerId && !line.locked()) {
      if (fingerDoes(event.clientX - finger.x, event.clientY - finger.y) === 'drag') take(event);
    }
  });
  bar.addEventListener('pointerup', (event) => {
    if (finger?.id === event.pointerId && !dragging()) {
      const moved = Math.hypot(event.clientX - finger.x, event.clientY - finger.y);
      if (moved < FINGER_SLOP_PX) line.tap();
    }
    release();
  });
  bar.addEventListener('lostpointercapture', release);
  bar.addEventListener('pointercancel', release);
}
