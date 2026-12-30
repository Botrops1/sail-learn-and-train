// M4a (clutch-bank panel, Easy mode): scenes and live checks for scripts/shots.mjs.
// Kept in its own file so the shared screenshot script changes little.
import path from 'node:path';
import { closeSettings, openSettings, waitForLink } from './ui.mjs';

/** Screenshots for the M4 checklist (WORKFLOW.md), at every size. */
export const M4A_SCENES = [
  { name: 'ropes-tab-helm', query: '?cam=helm' },
  { name: 'select-vang-side', query: '?sel=rope_vang&cam=side-port' },
  {
    name: 'select-mainsheet-two-ends-top',
    query: '?sel=rope_mainsheet&cam=top',
  },
  {
    name: 'select-main-furling-against-side',
    query: '?sel=rope_main_furling_line&cam=side-port',
  },
  { name: 'select-main-halyard-static', query: '?sel=rope_main_halyard&cam=side-port' },
  { name: 'select-spi-halyard-static', query: '?sel=rope_spi_halyard&cam=side-port' },
  { name: 'wheel-25-stbd-helm', query: '?sel=part_rudder&rd=25&cam=helm' },
  {
    name: 'jib-sheet-hauled-against-furl-bow',
    query: '?js=30&jf=40&jr=40&sel=rope_jib_sheet&cam=bow',
  },
  { name: 'settings-share-reset', query: '?cam=side-port', settings: 'share' },
];

/** Live checks for the M4 checklist: the step size, Share (a link that opens the same state) and Reset. */
export async function liveM4aChecks({ openPage, viewports, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M4a ${what}: ${detail}`);
    console.log(`live M4a ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const desktop = viewports[2];
  const search = (page) => page.evaluate(() => window.location.search);
  const waitUrl = (page) => page.waitForTimeout(500);
  const shot = (page, name) => page.screenshot({ path: path.join(outDir, `${prefix}${name}.png`) });

  // Step size: 1 % and 5 % for a line's + button.
  {
    const { context, page } = await openPage(desktop, 'm4a step size', '?cam=side-port&lb=0');
    for (const [size, link] of [
      ['1 %', 'vg=51'],
      ['5 %', 'vg=55'],
    ]) {
      await openSettings(page, 'boat');
      await page.getByText(size, { exact: true }).click();
      await closeSettings(page);
      await page.getByRole('button', { name: 'More: Vang' }).click();
      await waitUrl(page);
      check(`step ${size}`, (await search(page)).includes(link), await search(page));
    }
    await context.close();
  }

  // Share: the copied link opens exactly the same state, also the jib sheet hauled against a
  // partly furled jib (the M3 item left for M4). Reset restores the defaults.
  {
    const { context, page } = await openPage(
      desktop,
      'm4a share',
      '?wd=90&ws=12&js=30&jf=40&jr=40&cam=bow',
    );
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openSettings(page, 'share');
    await page.getByTestId('share-button').click();
    await page.waitForTimeout(300);
    const link = await page.evaluate(() => navigator.clipboard.readText());
    const here = await page.evaluate(() => window.location.href);
    check('share: link = address bar', link === here, link);
    check('share: link keeps the furl (jr)', /[?&]jr=40(&|$)/.test(link), link);
    await shot(page, 'live-desktop-share-copied');

    const other = await context.newPage();
    await other.goto(link, { waitUntil: 'networkidle' });
    await other.waitForSelector('canvas.scene-canvas');
    await other.waitForTimeout(1200);
    const linkThere = await other.evaluate(() => window.location.href);
    check('share: other tab shows the same', linkThere === link, linkThere);
    await other.screenshot({ path: path.join(outDir, `${prefix}live-desktop-share-opened.png`) });
    await other.close();

    // Reset needs a second tap.
    await page.getByTestId('reset-button').click();
    await waitUrl(page);
    check('reset: first tap only asks', /js=30/.test(await search(page)), await search(page));
    // The second tap comes straight after the first (Reset waits 4 s for it): with the 3D view
    // filling the whole phone screen (M26) headless drawing is slow, and a normal click can
    // wait several frames. The link is then waited for, not guessed with a fixed pause.
    await page.getByTestId('reset-button').dispatchEvent('click');
    await waitForLink(page, ['cam=side-port'], ['sel=']).catch(() => undefined);
    const reset = await search(page);
    check(
      'reset: defaults',
      // The mini-map and the clock stay as the page had them (M168).
      // The wheel (`rd`) and the speed (`bs`) are live since M6 and M8: the autopilot trims the
      // wheel against weather helm within the first second, so only the rest is compared.
      reset.replace(/rd=-?\d+/, 'rd=0').replace(/bs=[\d.]+/, 'bs=6.8') ===
        '?v=1&ms=30&js=30&vg=50&tl=100&mf=100&jf=100&rd=0&wd=60&ws=12&cam=side-port&step=5&detail=high&mm=0&bs=6.8&clock=0',
      reset,
    );
    await context.close();
  }
}
