import { boatName } from '../model/boat';
import type { MapRope } from '../model/ropeMap';
import { el } from './dom';
import { t } from './i18n';
import { createRopeMapBoard } from './ropeMapBoard';

/**
 * One page lying down. The rule stands in the page only while the sheet does, because it is for
 * the whole print: a page with a name of its own (`@page sheet`) prints as two in older Chrome.
 */
const PAGE_RULE = '@page { size: landscape; margin: 10mm; }';

/**
 * The rope map on paper (PHASE_DESKTOP2_SPEC 8): when the browser is about to print and `wanted`
 * says so, one sheet with the whole map stands in the page instead of the app, and goes away
 * afterwards. Its size and its light colours are in style.css (`.rope-sheet`).
 */
export function printRopeMap(ropes: readonly MapRope[], wanted: () => boolean): void {
  let sheet: HTMLElement | null = null;
  const remove = () => {
    sheet?.remove();
    sheet = null;
    delete document.documentElement.dataset.sheet;
  };
  window.addEventListener('beforeprint', () => {
    remove();
    if (!wanted()) return;
    const board = createRopeMapBoard(ropes);
    sheet = el('section', { class: 'rope-sheet', 'data-testid': 'rope-sheet' }, [
      el('header', {}, [
        el('h1', {}, [t('ropemap.sheet.title', { boat: boatName })]),
        el('p', {}, [t('ropemap.sheet.lead')]),
      ]),
      board.element,
      el('p', { class: 'rope-sheet-note' }, [t('ropemap.sheet.note')]),
      el('style', {}, [PAGE_RULE]),
    ]);
    document.body.append(sheet);
    document.documentElement.dataset.sheet = 'rope-map';
    // It has its size on the page already, so the lines fit what is printed.
    board.draw(1);
  });
  window.addEventListener('afterprint', remove);
}
