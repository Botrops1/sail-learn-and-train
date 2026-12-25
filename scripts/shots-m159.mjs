// M159 (Rope map on paper, PHASE_DESKTOP2_SPEC section 8): the sheet is one page lying down with
// every line and no cut word, in the language with the longest words, and the app is as before.
// The sheet has one size for every window, so one page is enough.
import { openLineMap } from './shots-m158.mjs';

const SAIL = '?ar=trogir&pl=necujam&cam=side-port&detail=low&lang=ru';

export async function liveM159Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M159 ${what}: ${detail}`);
    console.log(`live M159 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const viewport = viewports.find((v) => v.name === 'desktop-1440x900');
  const { context, page } = await openPage(viewport, 'm159 sheet', SAIL, { testClock: true });
  await openLineMap(page);

  // The print window itself cannot open here: the button only has to ask for it.
  const asked = await page.evaluate(() => {
    let count = 0;
    window.print = () => (count += 1);
    document.querySelector('[data-testid="rope-map-print"]').click();
    return count;
  });
  check('1: Print asks the browser to print', asked === 1, String(asked));

  const sheet = await page.evaluate(() => {
    window.dispatchEvent(new Event('beforeprint'));
    const root = document.querySelector('.rope-sheet');
    const found = {
      cut: [...root.querySelectorAll('h3, li, .rope-map-plate, .rope-map-winch')]
        .filter((node) => node.scrollWidth > node.clientWidth + 1)
        .map((node) => node.textContent),
      lines: root.querySelectorAll('.rope-map-lines g').length,
      over: root.scrollHeight - root.clientHeight,
    };
    window.dispatchEvent(new Event('afterprint'));
    return found;
  });
  check(
    '1: every line on the sheet, no word cut',
    sheet.cut.length === 0 && sheet.lines === 11 && sheet.over <= 0,
    JSON.stringify(sheet),
  );

  // How high the page is in print, to tell an overflow from a break when it is not one page.
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({ media: 'print' });
  const printPx = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.emulateMedia({ media: null });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
  const pages = pdf.match(/\/Type\s*\/Page\b/g)?.length;
  const [, wide, high] = pdf.match(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/) ?? [];
  check(
    '2: one page, lying down',
    pages === 1 && Number(wide) > Number(high),
    `${pages} pages, ${wide} x ${high}, ${printPx} px high`,
  );
  const left = await page.locator('.rope-sheet').count();
  const open = await page.getByTestId('rope-map').isVisible();
  check('2: afterwards the map is there as before', left === 0 && open, `${left} ${open}`);

  await page.getByTestId('rope-map-quiz').click();
  const print = await page.getByTestId('rope-map-print').isVisible();
  check('3: no Print in the quiz', !print, String(print));
  await context.close();
}
