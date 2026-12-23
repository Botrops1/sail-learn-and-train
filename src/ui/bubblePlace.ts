import type { ScreenBox } from '../model/labels3d';

/**
 * Where the captain's bubble stands (PHASE_GOAL_SPEC 7.5), pure: above his head, else beside it,
 * else docked at the top without a tail (in the middle, else at a side). The kind chosen last is tried first, so it does not jump.
 */
export type BubbleKind = 'above' | 'left' | 'right' | 'docked';
export interface BubbleInput {
  /** The kind chosen last. */
  last: BubbleKind | null;
  /** The bubble. */
  size: { width: number; height: number };
  view: { width: number; height: number };
  /** Buttons and cards it must not cover. */
  blocked: readonly ScreenBox[];
  /** The free height of the view, CSS px. */
  top: number;
  bottom: number;
  /** The captain's head on the screen, and the mast's x; null when he is out of sight. */
  head: { x: number; y: number; midX: number } | null;
}
export interface BubblePlace {
  kind: BubbleKind;
  x: number;
  y: number;
  /** The side of the bubble its tail is on, and where along that side. */
  tail: 'bottom' | 'left' | 'right' | null;
  tailAt: number;
  /** False: there is no free place for this size (it then stands at the top all the same). */
  fits: boolean;
}

/** From the view's sides, from a blocked rectangle, and from the captain's head, CSS px. */
const EDGE_PX = 8;
const CLEAR_PX = 6;
const HEAD_GAP_PX = 20;
/** The tail stays this far from a corner; above him it stands this far from the bubble's end. */
const TAIL_INSET_PX = 18;
const TAIL_FROM_END_PX = 28;
const DOCK_STEP_PX = 8;

const clamp = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(Math.max(low, high), value));

export function placeBubble(input: BubbleInput): BubblePlace {
  const { last, size, view, blocked, top, bottom, head } = input;
  const { width, height } = size;
  const maxX = view.width - width - EDGE_PX;
  const free = (x: number, y: number) =>
    y >= top &&
    y + height <= bottom &&
    x >= EDGE_PX &&
    x <= maxX &&
    !blocked.some(
      (b) =>
        x < b.x + b.width + CLEAR_PX &&
        x + width > b.x - CLEAR_PX &&
        y < b.y + b.height + CLEAR_PX &&
        y + height > b.y - CLEAR_PX,
    );

  if (head) {
    // Away from the sails.
    const away = head.x >= head.midX ? 1 : -1;
    const above = (): BubblePlace | null => {
      const x = clamp(head.x - width / 2 + away * (width / 2 - TAIL_FROM_END_PX), EDGE_PX, maxX);
      const tailAt = head.x - x;
      if (tailAt < TAIL_INSET_PX || tailAt > width - TAIL_INSET_PX) return null;
      return {
        kind: 'above',
        x,
        y: head.y - height - HEAD_GAP_PX,
        tail: 'bottom',
        tailAt,
        fits: true,
      };
    };
    const beside = (side: 1 | -1): BubblePlace => {
      const y = clamp(head.y - height / 2, top, bottom - height);
      return {
        kind: side > 0 ? 'right' : 'left',
        x: side > 0 ? head.x + HEAD_GAP_PX : head.x - HEAD_GAP_PX - width,
        y,
        tail: side > 0 ? 'left' : 'right',
        tailAt: clamp(head.y - y, TAIL_INSET_PX, height - TAIL_INSET_PX),
        fits: true,
      };
    };
    const candidates = [above(), beside(away), beside(away > 0 ? -1 : 1)].filter(
      (place) => place !== null,
    );
    candidates.sort((a, b) => Number(b.kind === last) - Number(a.kind === last));
    const found = candidates.find((place) => free(place.x, place.y));
    if (found) return found;
  }

  const docked = { kind: 'docked', tail: null, tailAt: 0 } as const;
  const middle = (view.width - width) / 2;
  for (const x of [middle, EDGE_PX, maxX]) {
    for (let y = top; y + height <= bottom; y += DOCK_STEP_PX) {
      if (free(x, y)) return { ...docked, x, y, fits: true };
    }
  }
  return { ...docked, x: middle, y: top, fits: false };
}
