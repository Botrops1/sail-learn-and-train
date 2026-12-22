import type { ConsoleView } from './console';
import { el } from './dom';
import { t } from './i18n';

/**
 * The small button in the chip row that hides the console's band, so the yacht has the whole
 * window, and brings it back (also the C key). Computer layout only (CSS). Not stored: every page
 * load starts with the controls in sight.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/** A window with a panel at its foot, and an arrow that says where the panel goes. */
function icon(shown: boolean): SVGSVGElement {
  const node = document.createElementNS(SVG_NS, 'svg');
  const attrs = { viewBox: '0 0 24 24', width: '24', height: '24', 'aria-hidden': 'true' };
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  const path = (d: string) => {
    const line = document.createElementNS(SVG_NS, 'path');
    line.setAttribute('d', d);
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', 'currentColor');
    line.setAttribute('stroke-width', '2');
    line.setAttribute('stroke-linecap', 'round');
    line.setAttribute('stroke-linejoin', 'round');
    node.append(line);
  };
  path('M4 4 H20 V20 H4 Z');
  path('M4 15.5 H20');
  path(shown ? 'M9 8.5 L12 11.5 L15 8.5' : 'M9 11 L12 8 L15 11');
  return node;
}

export function createConsoleChip(row: HTMLElement, view: ConsoleView): HTMLButtonElement {
  const chip = el('button', {
    type: 'button',
    class: 'view-chip console-chip',
    'data-testid': 'console-chip',
  });
  const sync = () => {
    const label = t(view.shown() ? 'console.hide' : 'console.show');
    chip.setAttribute('aria-expanded', String(view.shown()));
    chip.setAttribute('aria-label', label);
    chip.title = label;
    chip.replaceChildren(icon(view.shown()));
  };
  chip.addEventListener('click', () => view.setShown(!view.shown()));
  view.onShownChange(sync);
  sync();
  // Before the speaker, which stays next to the gear (M87).
  row.insertBefore(
    chip,
    row.querySelector('[data-testid="sound-chip"]') ??
      row.querySelector('[data-testid="settings-button"]'),
  );
  return chip;
}
