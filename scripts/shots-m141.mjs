// M141 (Point at it, PHASE_DESKTOP_SPEC 10): live checks for scripts/shots.mjs, group m103
// (GROUP_ALIASES), on the test clock. When a rest counts and that every part has its words are unit
// tests (tests/pointing.test.ts); here that the mouse finds the parts and the rows light the ropes.
const DESKTOP = 'desktop-1440x900';
const LINK =
  '?mode=easy&ms=22&js=30&wd=60&ws=14&hdg=0&held=1&sea=flat&cam=side-port&detail=low&debug=1';

export async function liveM141Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M141 ${what}: ${detail}`);
    console.log(`live M141 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const desktop = viewports.find((v) => v.name === DESKTOP);
  const { context, page } = await openPage(desktop, 'm141 point', LINK, { testClock: true });
  const label = page.getByTestId('point-label');
  const words = async () => ((await label.isVisible()) ? await label.textContent() : null);
  const lit = () => page.evaluate(() => window.__sailDebug.pointedRopes());
  await page.waitForTimeout(500);

  // The small parts in sight: the mouse on each names a part (it, or one that covers it there).
  const spots = await page.evaluate(() => {
    const canvas = document.querySelector('.scene-canvas');
    const box = canvas.getBoundingClientRect();
    return window.__sailDebug
      .hitCentres()
      .map(({ partId, x, y }) => ({ partId, x: x + box.left, y: y + box.top }))
      .filter(({ x, y }) => document.elementFromPoint(x, y) === canvas);
  });
  const named = new Set();
  const dumb = [];
  for (const { partId, x, y } of spots) {
    if (named.has(partId)) continue;
    await page.mouse.move(x, y);
    await page.waitForTimeout(250);
    if ((await words()) === null) dumb.push(partId);
    named.add(partId);
  }
  check(
    'the mouse on every small part in sight brings a name',
    named.size > 5 && dumb.length === 0,
    JSON.stringify({ parts: named.size, dumb }),
  );

  // The long parts: the first place on the view where a tap would find each of them.
  const places = await page.evaluate(() => {
    const canvas = document.querySelector('.scene-canvas');
    const box = canvas.getBoundingClientRect();
    const found = {};
    for (let y = 8; y < box.height; y += 24) {
      for (let x = 8; x < box.width; x += 24) {
        if (document.elementFromPoint(x + box.left, y + box.top) !== canvas) continue;
        const partId = window.__sailDebug.partAt(x, y);
        if (partId) found[partId] ??= { x: x + box.left, y: y + box.top };
      }
    }
    return found;
  });
  const longParts = {};
  const LONG = ['part_forestay', 'part_backstay', 'rope_topping_lift'];
  for (const partId of LONG) {
    if (!places[partId]) continue;
    await page.mouse.move(places[partId].x, places[partId].y);
    await page.waitForTimeout(250);
    longParts[partId] = (await label.isVisible()) ? await label.getAttribute('data-part-id') : null;
  }
  const rowLit = await page
    .locator('.console-line[data-rope-line="rope_topping_lift"]')
    .first()
    .evaluate((node) => node.classList.contains('is-pointed'));
  check(
    'the stays and a rope answer the mouse, and the rope lights its row',
    LONG.every((id) => longParts[id] === id) && rowLit,
    JSON.stringify({ longParts, rowLit }),
  );

  const last = spots.at(-1);
  await page.mouse.move(last.x, last.y);
  await page.waitForTimeout(250);
  const before = await words();
  await page.mouse.wheel(0, 300);
  await page.waitForTimeout(100);
  const after = await words();
  check(
    'moving the camera hides the label',
    before !== null && after === null,
    JSON.stringify({ before, after }),
  );

  const silent = [];
  let rows = 0;
  for (const row of await page.locator('.console-line').all()) {
    if (!(await row.isVisible())) continue;
    rows += 1;
    await row.locator('.console-line-name').hover();
    await page.waitForTimeout(700);
    const rope = await row.getAttribute('data-rope-line');
    const ropes = await lit();
    const marked = await row.evaluate((node) => node.classList.contains('is-pointed'));
    if ((await words()) === null || !ropes.includes(rope) || !marked) silent.push(rope);
  }
  await page.mouse.move(700, 800);
  await page.waitForTimeout(200);
  check(
    'every row lights its rope and says its line; off the rows the light goes out',
    rows >= 6 && silent.length === 0 && (await lit()).length === 0,
    JSON.stringify({ rows, silent }),
  );

  await page.getByTestId('line-row-ctl_mainsheet').locator('.console-line-name').focus();
  await page.keyboard.press('Tab');
  await page.waitForTimeout(100);
  const byKeys = await lit();
  check(
    'the keyboard on a row lights its rope',
    byKeys.includes('rope_mainsheet'),
    JSON.stringify(byKeys),
  );
  await context.close();
}
