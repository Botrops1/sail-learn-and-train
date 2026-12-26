/**
 * What the mouse (or the keyboard's focus) rests on (PHASE_DESKTOP_SPEC 10): the channel between the
 * 3D view, the panel's rows and the small label. UI state only: never in the store or the link.
 */
export interface Pointing {
  partId: string;
  /** The 3D view, a row of the panel, or a row the keyboard stands on. */
  from: 'view' | 'row' | 'focus';
  /** Where the label goes, client px: the pointer, or the row's top left corner. */
  x: number;
  y: number;
}

let current: Pointing | null = null;
/** M148: the quiz asks where a part is, so nothing points at one. */
let quiet = false;
const listeners = new Set<(pointing: Pointing | null) => void>();

/** Says what is pointed at now; null: nothing. */
export function point(next: Pointing | null): void {
  if (next === current || (quiet && next !== null)) return;
  current = next;
  for (const listener of listeners) listener(next);
}

/** On: nothing is pointed at until it is off again. */
export function quietPointing(on: boolean): void {
  quiet = on;
  if (on) point(null);
}

/** Takes back what `from` pointed at, and leaves what another one points at. */
export function unpoint(...from: Pointing['from'][]): void {
  if (current !== null && from.includes(current.from)) point(null);
}

export const pointingNow = (): Pointing | null => current;

export function onPointing(listener: (pointing: Pointing | null) => void): void {
  listeners.add(listener);
}
