// M38 (right column: Mode, Settings, corners; issues #90, #91, #92, #93, tracking issue #94): scenes
// and live checks for scripts/shots.mjs (PHASE5_SPEC 16). Labels contain "m38", so openPage lets
// the app open as it does without a link (Sailing, Coastal waves, the clock chip shown, the
// mini-map shown, every section folded). The live checks run on the test clock (shots.mjs passes
// `onTestClock`): waitForTimeout moves the app's time on.
import path from 'node:path';
import { auditPage } from './a11y-audit.mjs';
import {
  chooseLanguage,
  closeSettings,
  isConsole,
  openSettings,
  setMode,
  showSection,
  setSheet,
} from './ui.mjs';

const BOAT = '?wd=60&ws=12';

export const M38_SCENES = [
  { name: 'start', query: BOAT },
  { name: 'part-card', query: `${BOAT}&sel=part_hull` },
];

/** The windows of the done-when list (issue #92): a small, a usual and a large computer window. */
const W1280 = { name: 'w1280', width: 1280, height: 800 };
const W1920 = { name: 'w1920', width: 1920, height: 1000 };

export async function liveM38Checks({ openPage, viewports, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M38 ${what}: ${detail}`);
    console.log(`live M38 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const [phone, foldable, desktop] = viewports;
  const shot = (page, name) => page.screenshot({ path: path.join(outDir, `${prefix}${name}.png`) });
  const box = async (page, id) => {
    const node = page.getByTestId(id).first();
    if ((await node.count()) === 0 || !(await node.isVisible())) return null;
    const b = await node.boundingBox();
    return b && { x: b.x, y: b.y, w: b.width, h: b.height };
  };
  const overlap = (a, b) =>
    !!a && !!b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const search = (page) => page.evaluate(() => window.location.search);
  /** The section ids of one column, top to bottom. */
  const column = (page, selector) =>
    page.evaluate(
      (sel) =>
        [...document.querySelectorAll(`${sel} [data-section]`)]
          .filter((node) => !node.hidden)
          .map((node) => node.getAttribute('data-section')),
      selector,
    );
  const visible = async (page, id) => {
    const node = page.getByTestId(id).first();
    return (await node.count()) > 0 && (await node.isVisible());
  };

  // Computer windows (issues #91, #92, #93; M52): no Mode and no Settings section, the mode chip,
  // the View button and the gear bottom-right and the mini-map bottom-left, nothing overlapping.
  for (const viewport of [W1280, desktop, W1920]) {
    const name = viewport.name;
    const { context, page } = await openPage(viewport, `m38 wide ${name}`, `${BOAT}&sel=part_hull`);
    await page.waitForTimeout(1500);
    check(`${name}: console layout`, await isConsole(page), String(await isConsole(page)));
    const shown = await column(page, 'body');
    check(
      `${name}: Easy, no Mode and no Settings section`,
      !shown.includes('mode') && !shown.includes('settings'),
      JSON.stringify(shown),
    );
    check(
      `${name}: the mode chip and the gear are in the chip row`,
      (await visible(page, 'mode-chip')) && (await visible(page, 'settings-button')),
      'chips',
    );
    check(
      `${name}: no Rope colours section`,
      (await page.getByTestId('section-legend').count()) === 0 &&
        (await page.getByTestId('rope-legend').count()) === 0,
      'legend',
    );
    const title = await page.getByTestId('mode-chip').innerText();
    // M124 (PHASE_CONSOLE_SPEC 12.10): the chip reads "Sail freely · Easy", no "Mode:".
    check(`${name}: the mode chip names the mode`, title.includes('Sail freely · Easy'), title);

    // The corners.
    const view = await box(page, 'view-top'); // only to know the view's left edge
    const fullBox = await page.locator('.view').first().boundingBox();
    // M119: the corners are those of the view above the console band (M120: and its sails strip,
    // so the inset the layout reserves at the bottom).
    const inset = await page.evaluate(() => {
      // The custom property holds a calc(): measure it with a probe element.
      const shell = document.querySelector('.shell');
      if (!shell) return 0;
      const probe = document.createElement('div');
      probe.style.cssText =
        'position:absolute;visibility:hidden;height:var(--view-bottom-inset,0px)';
      shell.appendChild(probe);
      const h = probe.getBoundingClientRect().height;
      probe.remove();
      return h;
    });
    const viewBox = { ...fullBox, height: fullBox.height - inset };
    const mini = await box(page, 'mini-map');
    const camera = await box(page, 'camera-chip');
    const gear = await box(page, 'settings-button');
    const card = await box(page, 'info-card');
    const attention = await box(page, 'alert-centre');
    check(
      `${name}: the mini-map is in the bottom-left corner`,
      !!mini &&
        mini.x - viewBox.x <= 12 &&
        viewBox.y + viewBox.height - (mini.y + mini.h) <= 12 &&
        viewBox.y + viewBox.height - (mini.y + mini.h) >= 4,
      JSON.stringify({ mini, viewBox }),
    );
    check(
      `${name}: the gear is in the bottom-right corner, the View button left of it`,
      !!camera &&
        !!gear &&
        camera.x + camera.w <= gear.x &&
        viewBox.x + viewBox.width - (gear.x + gear.w) <= 12 &&
        viewBox.y + viewBox.height - (gear.y + gear.h) <= 12,
      JSON.stringify({ camera, gear, viewBox }),
    );
    check(
      `${name}: nothing overlaps the corners`,
      !overlap(mini, camera) &&
        !overlap(mini, card) &&
        !overlap(mini, attention) &&
        !overlap(camera, card) &&
        !overlap(camera, attention) &&
        !!card,
      JSON.stringify({ mini, camera, card, attention, view }),
    );
    // The View menu opens above its chip and stays inside the view.
    await page.getByTestId('camera-chip').click();
    const menu = await box(page, 'camera-menu');
    check(
      `${name}: the View menu opens inside the view, above the button`,
      !!menu &&
        menu.x >= viewBox.x &&
        menu.x + menu.w <= viewBox.x + viewBox.width &&
        menu.y + menu.h <= camera.y,
      JSON.stringify({ menu, camera }),
    );
    await page.keyboard.press('Escape');
    // The full map and back: the Close chip takes the corner.
    await page.getByTestId('mini-map').click();
    await page.waitForTimeout(500);
    const close = await box(page, 'map-close');
    const cameraOnMap = await box(page, 'camera-chip');
    const gearOnMap = await box(page, 'settings-button');
    check(
      `${name}: on the map the Close chip sits left of the View button, the gear in the corner`,
      !!close &&
        !!cameraOnMap &&
        !overlap(close, cameraOnMap) &&
        close.x < cameraOnMap.x &&
        !!gearOnMap &&
        viewBox.x + viewBox.width - (gearOnMap.x + gearOnMap.w) <= 12,
      JSON.stringify({ close, cameraOnMap }),
    );
    await page.getByTestId('map-close').click();
    await page.waitForTimeout(300);
    check(`${name}: Close brings the mini-map back`, await visible(page, 'mini-map'), 'mini-map');
    if (name === 'desktop-1440x900') await shot(page, 'live-wide-corners');
    await context.close();
  }

  // The mode card works as the chip's list did (issue #91; M52), at 1,440 px.
  {
    const { context, page } = await openPage(desktop, 'm38 mode card', `${BOAT}&ms=40&vg=70`);
    await page.getByTestId('mode-chip').click();
    await page.getByTestId('mode-card').waitFor({ state: 'visible' });
    const choices = await page.locator('.mode-picker .mode-choice').count();
    const names = await page.locator('.mode-choice .mode-option-name').allInnerTexts();
    const hints = await page.locator('.mode-choice .mode-option-hint').allInnerTexts();
    check(
      'M124: the mode card lists Learn, Sail freely, Exercise, then Easy and Realistic, each with a description',
      choices === 5 &&
        names.join() === 'Learn,Sail freely,Exercise,Easy,Realistic' &&
        hints.every((hint) => hint.length > 30),
      JSON.stringify({ names, hints }),
    );
    check(
      'Sail freely and Easy are the checked ones',
      (await page.getByTestId('activity-choice-sail').getAttribute('aria-checked')) === 'true' &&
        (await page.getByTestId('controls-choice-easy').getAttribute('aria-checked')) === 'true',
      'aria-checked',
    );
    await shot(page, 'live-wide-mode-open');
    await setMode(page, 'realistic');
    await page.waitForTimeout(300);
    let link = await search(page);
    check(
      'Realistic: the link says so, the ropes keep their values, the card closes and the chip names the mode',
      link.includes('mode=realistic') &&
        link.includes('ms=40') &&
        link.includes('vg=70') &&
        (await page.getByTestId('mode-card').isHidden()) &&
        (await page.getByTestId('mode-chip').innerText()).includes('Sail freely · Realistic') &&
        (await page.getByTestId('controls-choice-realistic').getAttribute('aria-checked')) ===
          'true',
      link,
    );
    await setMode(page, 'learn');
    await page.waitForTimeout(300);
    link = await search(page);
    const learnColumn = await column(page, 'body');
    check(
      'Learn: the link has m=learn, column 1 has no Mode and no Settings',
      link.includes('m=learn') &&
        !learnColumn.includes('mode') &&
        !learnColumn.includes('settings'),
      `${link} ${learnColumn.join()}`,
    );
    await setMode(page, 'easy');
    await page.waitForTimeout(300);
    link = await search(page);
    check(
      'back to Easy: the link has no m=learn and the values are kept',
      !link.includes('m=learn') && link.includes('ms=40'),
      link,
    );
    // Keyboard: arrow keys move between the choices.
    await setMode(page, 'easy');
    await page.getByTestId('mode-chip').click();
    await page.getByTestId('activity-choice-learn').focus();
    await page.keyboard.press('ArrowDown');
    const focused = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'));
    check(
      'the arrow keys move between the choices',
      focused === 'activity-choice-sail',
      String(focused),
    );
    problems.push(...(await auditPage(page, 'm38 mode card open')));
    await context.close();
  }

  // The settings card (issue #93; M52), at 1,440 px.
  {
    const { context, page } = await openPage(desktop, 'm38 settings card', `${BOAT}&held=1&fd=1`);
    await openSettings(page);
    const wanted = [
      '[data-testid="language-open"]',
      '#labels-toggle',
      '#time-bar-toggle',
      '[data-testid="clock-switch"]',
      '#mini-map-toggle',
      'input[name="step"]',
      'input[name="detail"]',
      '[data-testid="share-button"]',
      '[data-testid="reset-button"]',
      '#debug-toggle',
      '[data-testid="disclaimer"]',
      '[data-testid="build-version"]',
    ];
    const missing = [];
    for (const selector of wanted) {
      if ((await page.getByTestId('settings-card').locator(selector).count()) === 0) {
        missing.push(selector);
      }
    }
    check(
      'the settings card has every setting and About',
      missing.length === 0,
      missing.length ? `missing ${missing.join(', ')}` : 'all there',
    );
    check(
      'no Rope colour legend setting',
      (await page.locator('#legend-toggle').count()) === 0,
      'legend-toggle',
    );
    check(
      'no Settings section, nothing inert',
      (await page.getByTestId('section-settings').isHidden()) &&
        // M122: the Conditions controls are inert until Set up is on, so that body is left out.
        (await page.evaluate(
          () =>
            [...document.querySelectorAll('[inert]')].filter(
              (node) => !node.closest('[data-testid="section-conditions"]'),
            ).length,
        )) === 0,
      'section',
    );
    await shot(page, 'live-wide-settings-open');
    problems.push(...(await auditPage(page, 'm38 settings card open')));
    // A setting works in the card.
    await openSettings(page, 'see');
    await page.locator('label[for="labels-toggle"]').click();
    await page.waitForTimeout(300);
    let link = await search(page);
    check('Labels in 3D on: the link says lb=1', link.includes('lb=1'), link);
    // Share keeps its status line.
    await openSettings(page, 'share');
    await page.getByTestId('share-button').click();
    await page.waitForTimeout(300);
    const status = await page.locator('.action-status').innerText();
    check('Share gives its message', status.length > 0, status);
    // Reset asks twice and empties the Attention history. (The open card covers the menu: close it first.)
    await closeSettings(page);
    await showSection(page, 'conditions');
    await page.locator('label:has([data-testid="boat-mode-sailing"])').click();
    await page.waitForTimeout(500);
    // The Attention card opens on a tap (owner, PR #311); open, it lists the entry.
    await page.getByTestId('alert-chip').click();
    const itemsBefore = await page.getByTestId('alert-item').count();
    check(
      'a message is in the Attention history before Reset',
      itemsBefore === 1,
      String(itemsBefore),
    );
    await openSettings(page, 'share');
    await page.getByTestId('reset-button').click();
    check(
      'Reset asks for a second tap',
      (await page.getByTestId('reset-button').getAttribute('data-armed')) === 'true',
      'armed',
    );
    await page.getByTestId('reset-button').click();
    await page.waitForTimeout(500);
    link = await search(page);
    const itemsLeft = await page.getByTestId('alert-item').count();
    check(
      'Reset empties the Attention history and leaves the names on (M168)',
      link.includes('lb=1') && itemsLeft === 0 && !(await visible(page, 'alert-badge')),
      `${link} items ${itemsLeft}`,
    );
    // Closing the card.
    await closeSettings(page);
    check(
      'the settings card closes',
      !(await visible(page, 'settings-content')),
      'settings-content',
    );
    await context.close();
  }

  // A new language reloads the page and the settings card is open afterwards.
  {
    const { context, page } = await openPage(desktop, 'm38 settings language', BOAT);
    await openSettings(page);
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle' }),
      chooseLanguage(page, 'ru'),
    ]);
    await page.waitForSelector('canvas.scene-canvas', { state: 'attached' });
    const openAfter = await page.getByTestId('settings-card').isVisible();
    const heading = await page.locator('#settings-title').innerText();
    check(
      'Russian: the page reloaded and the settings card is open, in Russian',
      openAfter && heading.includes('Настройки') && (await search(page)).includes('lang=ru'),
      `${openAfter} ${heading}`,
    );
    const modeTitle = await page.getByTestId('mode-chip').innerText();
    check(
      'Russian: the mode chip names the mode',
      modeTitle.includes('Свободное плавание · Простой'),
      modeTitle,
    );
    problems.push(...(await auditPage(page, 'm38 settings Russian')));
    await shot(page, 'live-wide-settings-ru');
    await context.close();
  }

  // Not wide (a foldable, 820 px; M52): "Easy ▾" bottom-left and the gear bottom-right open the same
  // cards; going wide closes the card.
  {
    const { context, page } = await openPage(foldable, 'm38 narrow', BOAT);
    check(
      'a window below 1,280 px has the mode chip and the gear',
      (await visible(page, 'mode-chip')) && (await visible(page, 'settings-button')),
      'chips',
    );
    check(
      'no Mode and no Settings section there',
      (await page.getByTestId('section-mode').isHidden()) &&
        (await page.getByTestId('section-settings').isHidden()),
      'sections',
    );
    const chipText = (await page.getByTestId('mode-chip').innerText()).replace(/\s+/g, ' ').trim();
    // Since M143 one button more stands in the row, so the chip has room for its short name only.
    check(
      'the mode chip names the mode there',
      ['Sail freely · Easy ▾', 'Sail freely · Easy', 'Easy ▾', 'Easy'].includes(chipText),
      chipText,
    );
    await openSettings(page);
    check(
      'the gear opens the card with the settings in it',
      (await visible(page, 'settings-card')) &&
        (await page.getByTestId('settings-card').locator('#labels-toggle').count()) === 1,
      'card',
    );
    await closeSettings(page);
    await setMode(page, 'realistic');
    await page.waitForTimeout(300);
    check('the chip changes the mode', (await search(page)).includes('mode=realistic'), 'mode');
    // Wide: the open card closes.
    await openSettings(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForFunction(() => document.documentElement.dataset.console === 'wide');
    await page.waitForTimeout(300);
    check('turning wide closes the card', !(await visible(page, 'settings-card')), 'wide');
    await openSettings(page);
    check('the gear opens the card there too', await visible(page, 'settings-content'), 'card');
    await page.setViewportSize({ width: 820, height: 1000 });
    await page.waitForFunction(() => document.documentElement.dataset.console !== 'wide');
    await page.waitForTimeout(300);
    await openSettings(page);
    check(
      'turning narrow again: the gear opens the card with the settings',
      (await page.getByTestId('settings-card').locator('#labels-toggle').count()) === 1,
      'narrow',
    );
    await closeSettings(page);
    await context.close();
  }

  // Phone (issues #91, #93; M51 rewrote this block): the mode chip and the gear are tabs now; the
  // chip row holds the camera chip and "!"; the mode list (a line under each mode) is the Mode
  // tab; the Mode section is the first of Sail, the settings open from the gear; no Rope colours section.
  {
    const { context, page } = await openPage(phone, 'm38 phone', BOAT);
    const camera = await box(page, 'camera-chip');
    const alert = await box(page, 'alert-chip');
    check(
      'phone: the chip row holds the camera chip and the Attention button, no mode chip or gear',
      !!camera &&
        !!alert &&
        camera.x < alert.x &&
        !(await visible(page, 'mode-chip')) &&
        !(await visible(page, 'settings-button')),
      JSON.stringify({ camera, alert }),
    );
    const ids = await page.evaluate(() =>
      [...document.querySelectorAll('[data-section]')]
        .filter((node) => !node.hidden)
        .map((node) => node.getAttribute('data-section')),
    );
    check(
      'phone: the Mode and Settings sections are there, no Rope colours section',
      ids.join() ===
        'mode,goal,ropes,sails,autopilot,engine,conditions,learn,place,anchor,harbour,status,exercises,settings',
      ids.join(),
    );
    await showSection(page, 'mode');
    const hints = await page.locator('.mode-picker .mode-option-hint:visible').allInnerTexts();
    check(
      'phone: the choice of controls has a line under each',
      hints.length === 2 && hints.every((hint) => hint.length > 10),
      JSON.stringify(hints),
    );
    await shot(page, 'live-phone-mode-menu');
    await setSheet(page, 'half');
    const mini = await box(page, 'mini-map');
    check(
      'phone: the mini-map is in the bottom-left corner, left of the camera chip (owner, PR 152)',
      !!mini &&
        !!camera &&
        mini.x <= 12 &&
        mini.x + mini.w <= camera.x &&
        mini.y + mini.h >= camera.y,
      JSON.stringify({ mini, camera }),
    );
    await context.close();
  }

  // Old links: lg=0 (the removed Rope colours setting) opens the same picture, with no error.
  {
    const { context, page } = await openPage(desktop, 'm38 old link', `${BOAT}&lg=0`);
    const ids = await column(page, '.panel-body');
    check(
      'an old link with lg=0 opens normally and the link no longer carries lg',
      !ids.includes('mode') && !(await search(page)).includes('lg='),
      `${ids.join()} ${await search(page)}`,
    );
    await context.close();
  }

  // The Ropes section shows every rope's colour (issue #90): each row has a swatch with a stroke,
  // and the red "fighting" colour is explained.
  {
    // The phone: the console has no Ropes list (its lines are rows, M121).
    const { context, page } = await openPage(phone, 'm38 rope colours', BOAT);
    await showSection(page, 'ropes');
    const rows = await page.locator('.rope-list .rope-item').count();
    const strokes = await page.evaluate(() =>
      [...document.querySelectorAll('.rope-list .rope-item .rope-item-swatch line')].map((node) =>
        node.getAttribute('stroke'),
      ),
    );
    const staticRows = await page
      .locator('.rope-list .rope-item')
      .evaluateAll(
        (nodes) => nodes.filter((node) => !node.querySelector('.rope-item-swatch line')).length,
      );
    check(
      'the Ropes list shows a colour for every rope (the wheel is in Steering since PR 144)',
      rows >= 8 && strokes.length === rows && staticRows === 0 && new Set(strokes).size >= 4,
      JSON.stringify({
        rows,
        strokes: strokes.length,
        distinct: new Set(strokes).size,
        staticRows,
      }),
    );
    const fighting = await page.getByText('Red: this line pulls against another one').count();
    check(
      'the red "fighting" colour is explained in the Ropes section',
      fighting > 0,
      String(fighting),
    );
    await shot(page, 'live-wide-ropes-colours');
    await context.close();
  }
}
