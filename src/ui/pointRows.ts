import { entryFor } from '../model/panelEntries';
import { onPointing, point, unpoint, type Pointing } from './pointing';

/** A row of a line in the panel, Easy, Realistic or a mooring line, with the rope it works. */
const ROW = '[data-rope-line]';

const ropeOf = (row: HTMLElement): string => row.dataset.ropeLine ?? '';

/** The two ends of one line are one; a mooring line, which has no entry, is itself. */
const lineOf = (partId: string): string => entryFor(partId)?.key ?? partId;

function rowAt(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>(ROW) : null;
}

/**
 * The panel's rows and the ropes on the boat point at each other (PHASE_DESKTOP_SPEC 10): the mouse or
 * the keyboard on a row lights its rope, and the mouse on a rope lights its rows, on both sides.
 */
export function connectRows(root: HTMLElement): void {
  const start = (row: HTMLElement, from: Pointing['from']) => {
    const box = row.getBoundingClientRect();
    point({ partId: ropeOf(row), from, x: box.left, y: box.top });
  };
  root.addEventListener('pointerover', (event) => {
    if (event.pointerType !== 'mouse') return;
    const row = rowAt(event.target);
    if (row === rowAt(event.relatedTarget)) return;
    if (row) start(row, 'row');
    else unpoint('row');
  });
  root.addEventListener('pointerleave', () => unpoint('row'));
  root.addEventListener('focusin', (event) => {
    const row = rowAt(event.target);
    // A mouse click leaves the focus behind without meaning it.
    if (row && (event.target as Element).matches(':focus-visible')) start(row, 'focus');
  });
  root.addEventListener('focusout', () => unpoint('focus'));

  onPointing((pointing) => {
    const pointed = pointing && lineOf(pointing.partId);
    for (const row of root.querySelectorAll<HTMLElement>(ROW)) {
      row.classList.toggle('is-pointed', lineOf(ropeOf(row)) === pointed);
    }
  });
}
