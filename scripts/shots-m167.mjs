// M167 (settings in six rows, PHASE_LOOK_SPEC section 6): the front page and the pages behind it,
// for scripts/shots.mjs. What each setting does is checked by the group of the thing it sets.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { auditPage } from './a11y-audit.mjs';
import { openSettings, settingsBack, showSection, showTab } from './ui.mjs';

const PAGES = ['sound', 'see', 'boat', 'share', 'help'];

export const M167_SCENES = [
  {
    name: 'settings-see',
    query: '?detail=low&held=1',
    settings: 'see',
    ciSize: 'desktop-1440x900',
  },
];

export async function liveM167Checks({ openPage, viewports, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M167 ${what}: ${detail}`);
    console.log(`live M167 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const [phone, , desktop] = viewports;
  const focused = (page) =>
    page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? null);
  const shot = (page, name) =>
    page.screenshot({ path: path.join(outDir, `${prefix}live-m167-${name}.png`) });

  // 1. A computer: six rows; every page fits without scrolling, in the longest languages too.
  for (const lang of ['en', 'de', 'ru']) {
    const { context, page } = await openPage(
      desktop,
      `m167 desktop ${lang}`,
      `?detail=low&held=1&lang=${lang}`,
    );
    // As in a browser that offers to install the app and has saved it for use without internet.
    const texts = JSON.parse(await readFile(`content/lang/${lang}/ui.json`, 'utf8'));
    await page.evaluate((text) => {
      window.dispatchEvent(new Event('beforeinstallprompt', { cancelable: true }));
      const line = document.querySelector('[data-testid="offline-state"]');
      line.hidden = false;
      line.textContent = text;
    }, texts['offline.ready']);
    await page.getByTestId('settings-button').click();
    const rows = await page
      .getByTestId('settings-page-front')
      .locator('button.settings-row')
      .evaluateAll((nodes) => nodes.map((node) => node.dataset.testid));
    check(
      `${lang}: six rows`,
      rows.join() ===
        'settings-open-sound,language-open,settings-open-see,settings-open-boat,settings-open-share,settings-open-help',
      rows.join(' '),
    );
    const spare = {};
    for (const id of PAGES) {
      await page.getByTestId(`settings-open-${id}`).click();
      spare[id] = await page
        .getByTestId('settings-card')
        .locator('.chip-card-body')
        .evaluate((body) => body.clientHeight - body.scrollHeight);
      if (lang === 'en') {
        const from = await focused(page);
        if (from !== 'settings-card-back') check(`${id}: focus on the way back`, false, from);
        problems.push(...(await auditPage(page, `m167 desktop ${id}`)));
        await shot(page, `desktop-${id}`);
      }
      await page.getByTestId('settings-card-back').click();
      const back = await focused(page);
      if (back !== `settings-open-${id}`) check(`${id}: focus back on its row`, false, back);
    }
    check(
      `${lang}: no page scrolls`,
      Object.values(spare).every((px) => px >= 0),
      JSON.stringify(spare),
    );
    if (lang === 'en') {
      // Closed on a page and opened again: the front page.
      await page.getByTestId('settings-open-see').click();
      await page.keyboard.press('Escape');
      await page.getByTestId('settings-button').click();
      const title = await page.locator('#settings-title').innerText();
      check(
        'opened again: the front page',
        title === 'Settings' && (await page.getByTestId('settings-page-front').isVisible()),
        title,
      );
    }
    await context.close();
  }

  // 2. A phone: the same pages in the Settings tab; the switch on the Sound row works on its own.
  {
    const { context, page } = await openPage(phone, 'm167 phone', '?detail=low&held=1');
    await showTab(page, 'settings');
    await page.getByTestId('sound-front-switch').check();
    check(
      'phone: the switch does not open the page',
      await page.getByTestId('settings-page-front').isVisible(),
      'front page',
    );
    await page.getByTestId('settings-open-sound').click();
    check(
      'phone: the Sound page follows the switch',
      await page.getByTestId('sound-switch').isChecked(),
      'on',
    );
    // A group's far left is off and says so; its old volume is not lost.
    const slider = page.getByTestId('sound-music-volume');
    await slider.fill('60');
    await slider.fill('0');
    const said = await page.getByTestId('sound-music-volume-value').innerText();
    const stored = await page.evaluate(() => localStorage.getItem('sail-learn.sound'));
    check(
      'phone: music at the far left',
      said === 'Off' && /"music":false/.test(stored) && /"musicVolume":60/.test(stored),
      `${said} ${stored}`,
    );
    await page.getByTestId('sound-front-switch').evaluate((input) => input.click());
    for (const id of PAGES) {
      await openSettings(page, id);
      problems.push(...(await auditPage(page, `m167 phone ${id}`)));
      await shot(page, `phone-${id}`);
    }
    await settingsBack(page);

    // 3. The gennaker is rigged and stowed in the Sails section now.
    const inSettings = await page
      .getByTestId('settings-content')
      .locator('[data-testid^="gennaker"]')
      .count();
    await showSection(page, 'sails');
    const steps = page.getByTestId('gennaker-steps');
    const before = await steps.isVisible();
    await page.getByTestId('gennaker-rigged').click();
    check(
      'the gennaker: rigged in Sails, then its steps show',
      inSettings === 0 && !before && (await steps.isVisible()),
      `${inSettings} in Settings, steps ${before}`,
    );
    problems.push(...(await auditPage(page, 'm167 phone sails')));
    await context.close();
  }
}
