// M92 (the time widget, issue #172, PHASE_TIME_SPEC 1.8): scenes and live checks for
// scripts/shots.mjs. Labels contain "m92", so openPage sails with the clock shown. The pages run
// on the test clock (`onTestClock`). Carry on in an exercise is checked by the m67 group, the
// step pause's Resume by m69, the ×4 note by m81.
import path from 'node:path';
import { auditPage } from './a11y-audit.mjs';
import { closeSettings, openSettings, showInstruments } from './ui.mjs';

const BOAT = '?wd=60&ws=12&ms=20&js=25&cam=side-port';

export const M92_SCENES = [
  { name: 'widget', query: BOAT },
  { name: 'card', query: BOAT, click: ['time-open'] },
  { name: 'paused', query: BOAT, click: ['pause-button'] },
  { name: 'held', query: `${BOAT}&held=1` },
  { name: 'ru-card', query: `${BOAT}&lang=ru`, click: ['time-open'] },
];

export async function liveM92Checks({ openPage, viewports, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M92 ${what}: ${detail}`);
    console.log(`live M92 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const desktop = viewports[2];
  const shot = (page, name) => page.screenshot({ path: path.join(outDir, `${prefix}${name}.png`) });
  const tid = (page, id) => page.getByTestId(id);
  const box = (page, id) =>
    page.evaluate((testId) => {
      const node = document.querySelector(`[data-testid="${testId}"]`);
      if (!node || node.getClientRects().length === 0) return null;
      const b = node.getBoundingClientRect();
      return { x: b.x, y: b.y, w: b.width, h: b.height, r: b.right, b: b.bottom };
    }, id);
  const viewBox = (page) =>
    page.evaluate(() => {
      const b = document.querySelector('.view').getBoundingClientRect();
      return { x: b.x, w: b.width, r: b.right, b: b.bottom };
    });

  // 2. The Settings switches: Clock off leaves "Time ×1"; both off leave only Pause.
  {
    const { context, page } = await openPage(desktop, 'm92 switches', BOAT);
    await showInstruments(page);
    await openSettings(page, 'see');
    await tid(page, 'clock-switch').uncheck();
    await closeSettings(page);
    await page.waitForTimeout(300);
    check(
      'Clock off: the speed stays, the clock goes',
      (await tid(page, 'time-status').isVisible()) && !(await tid(page, 'clock-chip').isVisible()),
      'speed only',
    );
    await tid(page, 'time-open').click();
    check(
      'Clock off: the card has no clock part',
      (await tid(page, 'time-speed').isVisible()) && !(await tid(page, 'clock-card').isVisible()),
      'speeds only',
    );
    await page.keyboard.press('Escape');
    await openSettings(page, 'see');
    await page.locator('#time-bar-toggle').uncheck();
    await closeSettings(page);
    await page.waitForTimeout(300);
    check(
      'both off: only Pause',
      !(await tid(page, 'time-open').isVisible()) && (await tid(page, 'pause-button').isVisible()),
      'Pause only',
    );
    await context.close();
  }

  // 3. Held still, steady wind, flat water: the clock and the Held still chip; the card has only the clock.
  {
    const { context, page } = await openPage(desktop, 'm92 held', `${BOAT}&held=1&sea=flat`);
    await showInstruments(page);
    await page.waitForTimeout(500);
    check(
      'held: the clock and "Held still", no speed, no Pause',
      (await tid(page, 'clock-chip').isVisible()) &&
        (await tid(page, 'held-chip').isVisible()) &&
        !(await tid(page, 'time-status').isVisible()) &&
        !(await tid(page, 'pause-button').isVisible()),
      'clock and chip',
    );
    await tid(page, 'time-open').click();
    check(
      'held: the card shows the clock, no speeds',
      (await tid(page, 'clock-card').isVisible()) && !(await tid(page, 'time-speed').isVisible()),
      'clock only',
    );
    await shot(page, 'live-desktop-held-card');
    await context.close();
  }

  // 4. A computer: the widget right of the wind box with the Attention chip (console: centred at
  // the top, the chip beside it); the card 420 px at most and on top.
  {
    const { context, page } = await openPage(desktop, 'm92 desktop', BOAT);
    await page.waitForTimeout(800);
    const bar = await box(page, 'time-bar');
    const alert = await box(page, 'alert-chip');
    const strip = await box(page, 'instrument-strip');
    // The console (M119; centred since PR #311) puts the Attention chip in the same row, left of the widget.
    const onConsole = await page.evaluate(
      () => document.documentElement.dataset.layout === 'console',
    );
    const chipOk = onConsole
      ? !!alert && !!bar && alert.r <= bar.x && Math.abs(alert.y - bar.y) < 20
      : !!alert && !!bar && alert.y >= bar.b;
    check(
      'desktop: the widget beside the wind box, the Attention chip under it (console: beside it)',
      !!bar && !!alert && !!strip && bar.x >= strip.r && chipOk,
      JSON.stringify({ bar, alert, strip }),
    );
    await tid(page, 'time-open').click();
    const card = await box(page, 'time-card');
    const onTop = await page.evaluate(() => {
      const c = document.querySelector('[data-testid="time-card"]').getBoundingClientRect();
      const hit = document.elementFromPoint(c.left + 20, c.top + 60);
      return hit?.closest('[data-testid="time-card"]') !== null;
    });
    // Owner, PR #317: on the console the card stands over the right column, clear of the boat.
    const view = await page.evaluate(() => {
      const b = document.querySelector('.view').getBoundingClientRect();
      return { w: b.width, r: b.right };
    });
    check(
      'desktop: the card is in the right column (a third of the view, 480 px at most) and on top',
      !!card &&
        !!view &&
        card.w <= Math.min(480, view.w / 3) + 0.5 &&
        card.r >= view.r - 12 &&
        onTop,
      JSON.stringify({ card, view, onTop }),
    );
    await shot(page, 'live-desktop-card');
    problems.push(...(await auditPage(page, 'm92 desktop card')));
    await context.close();
  }

  // 5. Russian: the words fit, the card opens.
  {
    const { context, page } = await openPage(desktop, 'm92 ru', `${BOAT}&lang=ru`);
    await showInstruments(page);
    await page.waitForTimeout(500);
    const word = (await tid(page, 'pause-button').textContent())?.trim();
    const bar = await box(page, 'time-open');
    const view = await viewBox(page);
    check(
      'ru: Пауза, and the widget inside the view',
      word === 'Пауза' && !!bar && bar.r <= view.r,
      JSON.stringify({ word, bar }),
    );
    await tid(page, 'time-open').click();
    const heading = await page.locator('.time-card-heading').first().innerText();
    check('ru: the card says Скорость времени', heading === 'Скорость времени', heading);
    await shot(page, 'live-desktop-ru-card');
    await context.close();
  }
}
