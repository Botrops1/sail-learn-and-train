// M5 (polish and Phase 1 sign-off): scenes and live checks for scripts/shots.mjs.
// Labels in 3D, the halyards in 3D, Realistic mode's ropes wrapped on the winches, the error
// boundary (no WebGL, a 3D view that fails, a lost graphics context, an uncaught error), the
// accessibility audit, the disclaimer, privacy and maker notes and the report link in Settings → About and the frame times in the debug overlay.
import path from 'node:path';
import { auditPage } from './a11y-audit.mjs';
import { closeSettings, openSettings, setSheet, showSection } from './ui.mjs';

/** Screenshots at every size. */
export const M5_SCENES = [
  { name: 'labels-side-port', query: '?wd=60&ws=12&cam=side-port&lb=1' },
  { name: 'labels-off-side-port', query: '?wd=60&ws=12&cam=side-port' },
  { name: 'rope-boxes-top', query: '?wd=90&ws=12&cam=top&sel=fit_rope_bin' },
  { name: 'labels-top-mainsheet', query: '?wd=90&ws=12&ms=50&cam=top&sel=rope_mainsheet&lb=1' },
  { name: 'labels-helm', query: '?wd=60&ws=12&cam=helm&lb=1' },
  { name: 'spi-halyard-selected', query: '?wd=60&ws=12&cam=side-port&sel=rope_spi_halyard' },
  { name: 'main-halyard-selected-top', query: '?wd=60&ws=12&cam=top&sel=rope_main_halyard' },
  {
    name: 'realistic-rope-wrapped-helm',
    query: '?mode=realistic&wd=90&ws=12&cam=helm&wp=b5.3.t&wsb=a5.2.h',
  },
  {
    name: 'footer-disclaimer',
    query: '?wd=60&ws=12',
    settings: 'help',
    scrollTo: '[data-testid="disclaimer"]',
  },
];

/** Close-ups (boat coordinates: x forward, y up, z starboard) for the live checks. */
const CLOSE_UPS = {
  portWinch: { position: [-8.45, 2.75, -2.55], target: [-7.05, 1.62, -1.6], fov: 38 },
  starboardWinch: { position: [-8.45, 2.75, 2.55], target: [-7.05, 1.62, 1.6], fov: 38 },
  mastFoot: { position: [-2.4, 3.6, 2.2], target: [0, 2.35, 0], fov: 40 },
  masthead: { position: [6.5, 24, -6.5], target: [0.1, 20.8, 0], fov: 32 },
};

export async function liveM5Checks({
  openPage,
  browser,
  origin,
  viewports,
  outDir,
  prefix,
  problems,
}) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M5 ${what}: ${detail}`);
    console.log(`live M5 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const shot = (page, name) => page.screenshot({ path: path.join(outDir, `${prefix}${name}.png`) });
  const [phone, foldable, desktop] = viewports;
  const search = (page) => page.evaluate(() => window.location.search);
  /** A close-up from a boat position; the debug overlay (needed for the hook) is hidden. */
  const closeUp = async (page, view) => {
    await setSheet(page, 'peek');
    await page.addStyleTag({ content: '.debug { display: none !important; }' });
    await page.evaluate((v) => window.__sailDebug.setView(v.position, v.target, v.fov), view);
    await page.waitForTimeout(800);
  };
  /** Polls, because on the test clock the app's time stands still inside `page.waitForFunction`. */
  const waitUrl = async (page, test) => {
    for (let i = 0; i < 30 && !(await page.evaluate(test)); i += 1) await page.waitForTimeout(100);
  };
  /** Close-ups at High detail: a slow CI machine fell behind with their frames and no picture came. */
  const STILL = { testClock: true };

  // Labels in 3D: off by default (owner, PR 344); on, a tap on a label selects its part; off again in Settings.
  for (const viewport of [phone, desktop]) {
    const { context, page } = await openPage(viewport, `labels ${viewport.name}`, '?wd=60&lb=1');
    await page.waitForTimeout(1500);
    const shown = await page.locator('.label3d.label3d-shown').count();
    check(`labels shown (${viewport.name})`, shown >= 6, `${shown} labels`);
    const mast = page.locator('.label3d.label3d-shown[data-part-id="part_mast"]');
    check(`mast label (${viewport.name})`, (await mast.count()) === 1, 'shown');
    await mast.click();
    await waitUrl(page, () => window.location.search.includes('sel=part_mast'));
    check(
      `tap a label (${viewport.name})`,
      (await search(page)).includes('sel=part_mast'),
      await search(page),
    );
    const selectedLabel = await page.locator('.label3d-selected').getAttribute('data-part-id');
    check(
      `selected label highlighted (${viewport.name})`,
      selectedLabel === 'part_mast',
      String(selectedLabel),
    );
    await shot(page, `live-${viewport.name}-labels-mast-selected`);
    await openSettings(page, 'see');
    await page.getByText('Names of the parts', { exact: true }).click();
    await closeSettings(page);
    await waitUrl(page, () => !window.location.search.includes('lb=1'));
    const hidden = await page.locator('[data-testid="labels3d"]').isHidden();
    check(
      `labels off (${viewport.name})`,
      hidden && !(await search(page)).includes('lb=1'),
      await search(page),
    );
    await context.close();
  }

  // Halyards in 3D: a tap on each one in the view finds it; close-ups of the mast foot and top.
  {
    const { context, page } = await openPage(
      desktop,
      'halyards',
      '?wd=60&ws=12&cam=side-port&debug=1&detail=high&lb=0',
      STILL,
    );
    await setSheet(page, 'peek');
    await page.waitForTimeout(1000);
    const box = await page.locator('canvas.scene-canvas').boundingBox();
    // The console has no rope list since M121 (a halyard has no row): the tap checks select it.
    const selectFromLines = async (p, id) => {
      await showSection(p, 'ropes');
      const item = p.locator(`[data-select="${id}"]`);
      if ((await item.count()) === 0) {
        // The camera is still settling after the close-up: let it, as the drawer's opening did.
        await p.waitForTimeout(800);
        return false;
      }
      await item.click();
      const close = p.getByTestId('drawer-close');
      if (await close.isVisible()) await close.click();
      return true;
    };
    const tapAt = async (partId, fraction) => {
      const p = await page.evaluate(
        ([id, f]) => window.__sailDebug.partPoint(id, f),
        [partId, fraction],
      );
      if (!p) return null;
      await page.mouse.click(box.x + p.x, box.y + p.y);
      await page.waitForTimeout(300);
      return page.evaluate(() =>
        document.querySelector('[data-testid="info-card"]')?.getAttribute('data-part-id'),
      );
    };
    const spi = await tapAt('rope_spi_halyard', 0);
    check('tap the gennaker halyard on the mast front', spi === 'rope_spi_halyard', String(spi));
    await shot(page, 'live-desktop-spi-halyard-tapped');
    await page.keyboard.press('Escape');
    await closeUp(page, CLOSE_UPS.mastFoot);
    const listed = await selectFromLines(page, 'rope_main_halyard');
    await page.waitForTimeout(800);
    await shot(page, 'live-desktop-mast-foot-main-halyard-selected');
    if (listed) {
      const main = await tapAt('rope_main_halyard', 0.5);
      check('tap the main halyard at the mast foot', main === 'rope_main_halyard', String(main));
    }
    await closeUp(page, CLOSE_UPS.masthead);
    await selectFromLines(page, 'rope_spi_halyard');
    await page.waitForTimeout(800);
    await shot(page, 'live-desktop-masthead-spi-halyard-selected');
    await context.close();
    if (!listed) {
      // The console has no rope list (a halyard has no row): open the link with it selected.
      const second = await openPage(
        desktop,
        'halyards console',
        '?wd=60&ws=12&cam=side-port&debug=1&detail=high&lb=0&sel=rope_main_halyard',
        STILL,
      );
      await closeUp(second.page, CLOSE_UPS.mastFoot);
      const at = await second.page.evaluate(() =>
        window.__sailDebug.partPoint('rope_main_halyard', 0.5),
      );
      let main = null;
      if (at) {
        const b2 = await second.page.locator('canvas.scene-canvas').boundingBox();
        await second.page.mouse.click(b2.x + at.x, b2.y + at.y);
        await second.page.waitForTimeout(300);
        main = await second.page.evaluate(() =>
          document.querySelector('[data-testid="info-card"]')?.getAttribute('data-part-id'),
        );
      }
      check(
        'tap the main halyard at the mast foot',
        main === 'rope_main_halyard',
        `${at ? 'point' : 'no point'} ${main}`,
      );
      await second.context.close();
    }
  }

  // Realistic mode in 3D: the rope put on a winch is drawn wrapped with its turns. Put the vang
  // on the port winch with the buttons, three turns, into the self-tailer; then the jib sheet on
  // the starboard winch wrapped the wrong way, tail in the hand.
  for (const viewport of [phone, foldable]) {
    const { context, page } = await openPage(
      viewport,
      `winch wraps ${viewport.name}`,
      '?mode=realistic&wd=90&ws=12&debug=1&detail=high&sel=rope_vang',
      STILL,
    );
    await page.waitForTimeout(800);
    // The phone's Ropes panel and the console's station card (M136) share these test ids.
    const press = async (id, times = 1) => {
      // The close-ups are shot with the sheet at its lowest; the buttons are in the panel.
      await setSheet(page, 'half');
      for (let i = 0; i < times; i += 1) {
        await page.locator(`[data-testid="${id}"]:visible`).first().click();
        await page.waitForTimeout(150);
      }
    };
    await press('act-winch');
    await press('act-add-turn', 3);
    await press('act-jaw');
    await waitUrl(page, () => window.location.search.includes('wp=b5.3.t'));
    check(
      `vang on the port winch (${viewport.name})`,
      (await search(page)).includes('wp=b5.3.t'),
      await search(page),
    );
    await closeUp(page, CLOSE_UPS.portWinch);
    await page.waitForTimeout(800);
    await shot(page, `live-${viewport.name}-port-winch-vang-3-turns-self-tailer`);
    // The rope comes off again: the 3D rope ends at its clutch.
    await press('act-jaw');
    await press('act-remove-turn', 3);
    await press('act-winch');
    await waitUrl(page, () => !window.location.search.includes('wp='));
    await page.waitForTimeout(500);
    await shot(page, `live-${viewport.name}-port-winch-empty`);
    await context.close();
  }
  {
    const { context, page } = await openPage(
      phone,
      'winch wrong way',
      '?mode=realistic&st=starboard&wd=90&ws=12&wsb=a5.-2.h&debug=1&detail=high',
      STILL,
    );
    await page.waitForTimeout(800);
    await closeUp(page, CLOSE_UPS.starboardWinch);
    await page.waitForTimeout(800);
    await shot(page, 'live-phone-starboard-winch-jib-sheet-wrong-way-in-hand');
    await context.close();
  }

  // Error boundary 1: no WebGL. The message replaces the 3D view; the panel still works.
  for (const viewport of [phone, desktop]) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      hasTouch: viewport.width < 1000,
      serviceWorkers: 'block',
    });
    await context.addInitScript(() => {
      try {
        localStorage.setItem('sail-learn.welcome', '1');
      } catch {
        // Storage blocked: nothing to mark.
      }
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        return /webgl/.test(type) ? null : original.call(this, type, ...rest);
      };
    });
    await page.goto(`${origin}/sail-learn-and-train/?wd=90&ws=12`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const message = await page
      .getByTestId('scene-error')
      .innerText()
      .catch(() => '');
    check(
      `no WebGL: message (${viewport.name})`,
      message.includes('3D not supported on this device'),
      message.split('\n')[0],
    );
    await showSection(page, 'ropes');
    // The console has the vang as a row, not in the Ropes list (M121).
    if ((await page.locator('[data-select="rope_vang"]').count()) > 0) {
      await page.locator('[data-select="rope_vang"]').click();
    }
    await page.getByRole('button', { name: 'More: Vang' }).click();
    await waitUrl(page, () => window.location.search.includes('vg=55'));
    check(
      `no WebGL: the panel works (${viewport.name})`,
      (await search(page)).includes('vg=55'),
      await search(page),
    );
    check(
      `no WebGL: no errors (${viewport.name})`,
      errors.length === 0,
      errors.join(' | ') || 'none',
    );
    await page.getByTestId('scene-error').scrollIntoViewIfNeeded();
    await shot(page, `live-${viewport.name}-no-webgl-message`);
    await context.close();
  }

  // Error boundary 2: the 3D view fails while running, then the graphics context is lost and
  // comes back; 3: an uncaught error shows the banner once.
  {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      serviceWorkers: 'block',
    });
    await context.addInitScript(() => {
      try {
        localStorage.setItem('sail-learn.welcome', '1');
      } catch {
        // Storage blocked: nothing to mark.
      }
    });
    const page = await context.newPage();
    await page.goto(`${origin}/sail-learn-and-train/?wd=90&ws=12`, { waitUntil: 'networkidle' });
    await page.waitForSelector('canvas.scene-canvas');
    await page.waitForTimeout(800);
    // Context lost: the message says the view is paused; restored: the message goes.
    await page.evaluate(() => {
      const canvas = document.querySelector('canvas.scene-canvas');
      const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
      window.__lose = gl.getExtension('WEBGL_lose_context');
      window.__lose.loseContext();
    });
    await page.waitForTimeout(500);
    const lost = await page
      .getByTestId('scene-error')
      .innerText()
      .catch(() => '');
    check('context lost: message', lost.includes('The 3D view is paused'), lost.split('\n')[0]);
    await shot(page, 'live-phone-context-lost-message');
    await page.evaluate(() => window.__lose.restoreContext());
    await page.waitForTimeout(1000);
    const back = await page.getByTestId('scene-error').count();
    check('context restored: message gone', back === 0, `${back} message(s)`);
    // A failing draw call: the 3D view stops with a message, the panel keeps working.
    await page.evaluate(() => {
      for (const proto of [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype]) {
        proto.drawElements = () => {
          throw new Error('test: a draw call failed');
        };
      }
    });
    await page.waitForTimeout(800);
    const failed = await page
      .getByTestId('scene-error')
      .innerText()
      .catch(() => '');
    check(
      '3D fails while running: message',
      failed.includes('The 3D view stopped working'),
      failed.split('\n')[0],
    );
    await showSection(page, 'ropes');
    await page.locator('[data-select="rope_vang"]').click();
    await page.getByRole('button', { name: 'More: Vang' }).click();
    await waitUrl(page, () => window.location.search.includes('vg=55'));
    check('3D failed: the panel works', (await search(page)).includes('vg=55'), await search(page));
    await shot(page, 'live-phone-3d-failed-message');
    // An uncaught error anywhere: the banner, once.
    await page.evaluate(() => {
      setTimeout(() => {
        throw new Error('test: something went wrong');
      });
      setTimeout(() => {
        throw new Error('test: a second error');
      });
    });
    await page.waitForTimeout(500);
    const banners = await page.getByTestId('error-banner').count();
    check('uncaught error: one banner', banners === 1, `${banners} banner(s)`);
    await shot(page, 'live-phone-error-banner');
    await page.getByTestId('error-banner').getByRole('button', { name: 'Close' }).click();
    check('banner closes', (await page.getByTestId('error-banner').count()) === 0, 'closed');
    await context.close();
  }

  // Accessibility audit (phone): names, text sizes, touch targets, keyboard focus.
  for (const [name, query, tab] of [
    ['ropes-easy', '?sel=rope_vang', null],
    ['wind', '', 'conditions'],
    ['view', '', 'settings'],
    ['realistic-port', '?mode=realistic&sel=rope_vang', null],
    ['realistic-starboard', '?mode=realistic&st=starboard&wsb=a5.3.t&hd=starboard.w', null],
    ['realistic-helm', '?mode=realistic&st=helm', null],
    ['realistic-mast', '?mode=realistic&st=mast&hd=mast.w', null],
  ]) {
    const { context, page } = await openPage(phone, `a11y ${name}`, query);
    await page.waitForTimeout(600);
    if (tab === 'settings') await openSettings(page);
    else if (tab) await showSection(page, tab);
    const found = await auditPage(page, `a11y ${name}`);
    check(`accessibility ${name}`, found.length === 0, found.length ? found.join(' | ') : 'clean');
    await context.close();
  }

  // Footer: version, disclaimer and the source link.
  {
    const { context, page } = await openPage(phone, 'footer', '');
    await openSettings(page, 'help');
    const text = await page.getByTestId('settings-page-help').innerText();
    check(
      'footer disclaimer',
      text.includes('Learning aid, not a substitute for sailing instruction.'),
      text.replace(/\n/g, ' | '),
    );
    check(
      'about: privacy and maker notes',
      text.includes('the app sends nothing about you') &&
        text.includes('counted anonymously with GoatCounter') &&
        text.includes('not affiliated with Hanse Yachts'),
      text.replace(/\n/g, ' | '),
    );
    const report = await page.getByTestId('report-link').getAttribute('href');
    check(
      'about: report link opens the issue forms',
      report === 'https://github.com/Botrops1/sail-learn-and-train/issues/new/choose',
      String(report),
    );
    // The icon and the link-preview picture are served, and the preview tags hold full addresses.
    const head = await page.evaluate(async () => {
      const href = (selector, attribute) =>
        document.querySelector(selector)?.getAttribute(attribute);
      const icon = document.querySelector('link[rel="icon"]')?.href;
      const touch = document.querySelector('link[rel="apple-touch-icon"]')?.href;
      const image = href('meta[property="og:image"]', 'content') ?? '';
      const local = new URL(new URL(image).pathname, location.origin).href;
      const ok = async (url) => (url ? (await fetch(url)).ok : false);
      return { image, served: [await ok(icon), await ok(touch), await ok(local)] };
    });
    check(
      'icons and link-preview picture',
      /^https:\/\/botrops1\.github\.io\/sail-learn-and-train\/(pr-preview\/pr-\d+\/)?og-image\.jpg$/.test(
        head.image,
      ) && head.served.every(Boolean),
      `${head.image} · served ${head.served.join(', ')}`,
    );
    await context.close();
  }

  // Frame times in the debug overlay (headless software rendering: not the phone's numbers).
  for (const viewport of [phone, desktop]) {
    const { context, page } = await openPage(viewport, `perf ${viewport.name}`, '?debug=1&wd=60');
    await page.waitForTimeout(3000);
    const overlay = await page.getByTestId('debug-overlay').innerText();
    const row = (label) => new RegExp(`${label}\\s+(.+)`).exec(overlay)?.[1] ?? '?';
    const ok = /Work\/frame\s+step [\d.]+ · 3D [\d.]+ ms/.test(overlay);
    check(
      `debug frame times (${viewport.name}, headless)`,
      ok,
      `FPS ${row('FPS')}, slowest ${row('Slowest')}, ${row('Work/frame')}, ${row('Detail')}, calls ${row('Draw calls')}`,
    );
    await shot(page, `live-${viewport.name}-debug-frame-times`);
    await context.close();
  }
}
