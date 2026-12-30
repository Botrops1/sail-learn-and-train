// M36 (notification centre, issue #80): scenes and live checks for scripts/shots.mjs
// (PHASE5_SPEC 14). Labels contain "m36", so openPage lets the app open as it does without a
// link (Sailing, Coastal waves, the clock chip shown, every section folded); only the mini-map is
// hidden.
// The live checks run on the test clock (shots.mjs passes `onTestClock`): waitForTimeout moves the app's time on.
import path from 'node:path';
import { auditPage } from './a11y-audit.mjs';
import { showSection } from './ui.mjs';

const BOAT = '?wd=60&ws=12';

export const M36_SCENES = [
  { name: 'start', query: BOAT },
  // Held still with the fenders out: the reminder starts when she sails, so the list is empty.
  { name: 'fenders-held', query: `${BOAT}&held=1&fd=1` },
];

export async function liveM36Checks({ openPage, viewports, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M36 ${what}: ${detail}`);
    console.log(`live M36 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const [, foldable, desktop, landscape] = viewports;
  const shot = (page, name) => page.screenshot({ path: path.join(outDir, `${prefix}${name}.png`) });
  const box = (page, id) => page.getByTestId(id).boundingBox();
  const items = (page) => page.getByTestId('alert-item');
  const kinds = (page) =>
    page.evaluate(() =>
      [...document.querySelectorAll('[data-testid="alert-item"]')].map((n) =>
        n.getAttribute('data-kind'),
      ),
    );
  const cardOpen = (page) => page.getByTestId('alert-centre').isVisible();
  /** The app's time passes (test clock) until the entry shows in the list; false after `ms`. */
  const waitForKind = async (page, kind, ms) => {
    for (let spent = 0; spent < ms; spent += 250) {
      if ((await kinds(page)).includes(kind)) return true;
      await page.waitForTimeout(250);
    }
    return false;
  };

  // Phone: only the Attention button at the start, next to the clock chip, inside the screen.
  {
    const { context, page } = await openPage(desktop, 'm36 phone start', BOAT);
    const chip = await box(page, 'alert-chip');
    const camera = await box(page, 'camera-chip');
    const chipRow = await box(page, 'view-bottom');
    check(
      'the Attention button is high enough to tap',
      !!chip && chip.height >= 44 && chip.width >= 44,
      JSON.stringify(chip),
    );
    // M51: the gear is a tab now; the button is at the right end of the chip row.
    check(
      'the Attention button is at the right end of the chip row, after the camera chip',
      !!chip &&
        !!camera &&
        !!chipRow &&
        chip.x >= camera.x + camera.width &&
        chip.x + chip.width <= desktop.width &&
        chipRow.x + chipRow.width - (chip.x + chip.width) <= 16,
      JSON.stringify({ chip, camera, chipRow }),
    );
    check('the card is folded', !(await cardOpen(page)), 'alert-centre');
    check(
      'no badge before anything happened',
      await page.getByTestId('alert-badge').isHidden(),
      'badge',
    );
    check(
      'the page does not scroll sideways',
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'scrollWidth',
    );
    await shot(page, 'live-desktop-start');
    await page.getByTestId('alert-chip').click();
    check(
      'a tap opens the empty history',
      (await cardOpen(page)) && (await page.getByTestId('alert-empty').isVisible()),
      'empty',
    );
    const open = await box(page, 'alert-centre');
    const row = await box(page, 'view-bottom');
    check(
      'the card opens above the chip row, inside the screen',
      !!open &&
        !!row &&
        open.y + open.height <= row.y &&
        open.y >= 0 &&
        open.x >= 0 &&
        open.x + open.width <= desktop.width,
      JSON.stringify({ open, row }),
    );
    await shot(page, 'live-desktop-empty');
    await page.keyboard.press('Escape');
    check('Escape folds it again', !(await cardOpen(page)), 'alert-centre');
    await context.close();
  }

  // Phone: the fender reminder is written, counted, listed, and its "?" opens the Learn entry.
  {
    const { context, page } = await openPage(desktop, 'm36 phone fenders', `${BOAT}&held=1&fd=1`, {
      testClock: true,
    });
    await showSection(page, 'conditions');
    await page.locator('label:has([data-testid="boat-mode-sailing"])').click();
    await page.waitForTimeout(500);
    const badge = page.getByTestId('alert-badge');
    check(
      'the badge counts 1 new alert',
      (await badge.isVisible()) && (await badge.innerText()) === '1',
      'badge',
    );
    await page.getByTestId('alert-chip').click();
    check(
      'the list has the fender reminder',
      JSON.stringify(await kinds(page)) === '["fendersOut"]',
      JSON.stringify(await kinds(page)),
    );
    check('the badge goes when the list is open', await badge.isHidden(), 'badge');
    const text = await items(page).first().innerText();
    check(
      'the reminder says what to do',
      text.includes('Bring the fenders in before you sail.'),
      text,
    );
    const learn = items(page).first().getByTestId('alert-learn');
    const learnBox = await learn.boundingBox();
    check(
      'the ? button is high enough to tap',
      !!learnBox && learnBox.height >= 44 && learnBox.width >= 44,
      JSON.stringify(learnBox),
    );
    await shot(page, 'live-desktop-fenders');
    problems.push(...(await auditPage(page, 'm36 alert history')));
    await learn.click();
    await page.waitForTimeout(500);
    check('the card folds to show the Learn section', !(await cardOpen(page)), 'alert-centre');
    const name = await page.getByTestId('learn-name').innerText();
    check('the ? opens the Fender entry', name === 'Fender', name);
    await shot(page, 'live-desktop-learn');
    await context.close();
  }

  // Phone: an accidental gybe is kept after its short messages are gone.
  {
    const { context, page } = await openPage(
      desktop,
      'm36 phone gybe',
      '?wd=175&ws=20&ms=100&js=100&tx=0.5&cam=top',
    );
    await showSection(page, 'autopilot');
    const turn = page.locator('[data-section="autopilot"]').getByTestId('autopilot-turn--10');
    await turn.click();
    await turn.click();
    await page.getByTestId('alert-chip').click();
    const found = await waitForKind(page, 'gybe', 90_000);
    check('the gybe is in the history', found, JSON.stringify(await kinds(page)));
    if (found) {
      const text = await items(page).first().innerText();
      check('it keeps the report', text.includes('Accidental gybe!') && /kN/.test(text), text);
      const danger = await page.locator('[data-testid="alert-item"].is-danger').count();
      check('an accidental gybe is marked as a danger', danger >= 1, `${danger}`);
      await shot(page, 'live-desktop-gybe');
      // The short report over the view goes away after 8 s; the history keeps it.
      await page.waitForTimeout(20_000);
      check(
        'the live report is gone and the history still has the gybe',
        (await page.getByTestId('gybe-report').isHidden()) && (await kinds(page)).includes('gybe'),
        JSON.stringify(await kinds(page)),
      );
    }
    await context.close();
  }

  // Every window starts folded; the card opens only when the Attention button is tapped (owner,
  // PR #311), under that button; the × button closes it to the Attention button.
  for (const [viewport, name] of [
    [desktop, 'desktop'],
    [foldable, 'foldable'],
    [landscape, 'landscape'],
  ]) {
    const { context, page } = await openPage(viewport, `m36 ${name}`, BOAT);
    // The console places its frame on the next animation frame after the page is built.
    await page.waitForTimeout(500);
    check(`${name}: the history starts folded`, !(await cardOpen(page)), 'alert-centre');
    await page.getByTestId('alert-chip').click();
    check(`${name}: the history is open now`, await cardOpen(page), 'alert-centre');
    const card = await box(page, 'alert-centre');
    // The console: under the Attention button; a phone (its button is in the bottom row): under
    // the top row.
    const onConsole = await page.evaluate(
      () => document.documentElement.dataset.layout === 'console',
    );
    const chip = await box(page, onConsole ? 'alert-chip' : 'view-top');
    // Owner, PR #317: on the console the card stands over the right column, clear of the boat.
    const inColumn = onConsole
      ? !!card && card.x + card.width >= viewport.width - 24 && card.width <= viewport.width / 3 + 1
      : !!card && !!chip && card.y >= chip.y + chip.height;
    check(
      `${name}: the card is inside the view, in the right column (phone: under the top row)`,
      !!card &&
        !!chip &&
        inColumn &&
        card.x >= 0 &&
        card.x + card.width <= viewport.width &&
        card.y + card.height <= viewport.height,
      JSON.stringify({ card, chip }),
    );
    await shot(page, `live-${name}-open`);
    await page.getByTestId('alert-close').click();
    check(
      `${name}: the × button closes it to the Attention button`,
      !(await cardOpen(page)),
      'alert-centre',
    );
    await page.getByTestId('alert-chip').click();
    check(`${name}: the button opens it again`, await cardOpen(page), 'alert-centre');
    await page.getByTestId('alert-close').click();
    await shot(page, `live-${name}-folded`);
    problems.push(...(await auditPage(page, `m36 ${name}`)));
    await context.close();
  }

  // The "?" opens the entry where the Learn section is: the mode stays as it was
  // (owner, PR #85: it moved sections between columns).
  {
    const { context, page } = await openPage(desktop, 'm36 desktop learn', `${BOAT}&held=1&fd=1`);
    await showSection(page, 'conditions');
    await page.locator('label:has([data-testid="boat-mode-sailing"])').click();
    await page.waitForTimeout(500);
    // The history opens only on a tap (owner, PR #311).
    await page.getByTestId('alert-chip').click();
    await items(page).first().getByTestId('alert-learn').click();
    await page.waitForTimeout(500);
    const drawer = await page.evaluate(
      () => document.querySelector('[data-testid="drawer"]:not([hidden])')?.dataset.drawer ?? null,
    );
    check('the ? opens the Learn drawer', drawer === 'learn', String(drawer));
    // M52: on the wide layout the mode chip names the mode.
    const chipText = await page.getByTestId('mode-chip').innerText();
    check('the ? keeps the mode', chipText.includes('Sail freely · Easy'), chipText);
    const learnOpen = await page.getByTestId('section-learn').getAttribute('data-open');
    const name = await page.getByTestId('learn-name').innerText();
    check(
      'the ? opens the Learn section on the Fender entry',
      learnOpen === 'true' && name === 'Fender',
      `${learnOpen} ${name}`,
    );
    await shot(page, 'live-desktop-learn');
    await context.close();
  }

  // Russian: the button and the empty text are translated and fit.
  {
    const { context, page } = await openPage(desktop, 'm36 russian', `${BOAT}&lang=ru`, {
      testClock: true,
    });
    await page.getByTestId('alert-chip').click();
    const label = (await page.getByTestId('alert-chip').getAttribute('aria-label')) ?? '';
    check('the Russian button says Внимание', label.includes('Внимание'), label);
    await shot(page, 'live-desktop-ru');
    await context.close();
  }
}
