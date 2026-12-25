// M146 (Ghost boat, PHASE_PRACTISE_SPEC 9): live checks for scripts/shots.mjs, group m101
// (GROUP_ALIASES), on the test clock at four times the speed. Where the last try is and which marks there are is a unit test
// (tests/ghost.test.ts); here the words on the bar, the see-through boat and its label.
const DESKTOP = 'desktop-1440x900';
const FOLDABLE = 'foldable-820x1000';
const SAILING = '?mode=easy&ms=22&js=30&wd=60&ws=14&hdg=0&ap=hdg&tx=4&sea=flat&detail=low';

export async function liveM146Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M146 ${what}: ${detail}`);
    console.log(`live M146 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const open = (name, label, query) =>
    openPage(
      viewports.find((v) => v.name === name),
      `m146 ${label}`,
      query,
      { testClock: true, closeUp: true },
    );
  /** The words under the rail, and which of them lie on another or stick out of the bar. */
  const marks = (page) =>
    page.evaluate(() => {
      const bar = document.querySelector('.rewind').getBoundingClientRect();
      const words = [...document.querySelectorAll('.rewind-mark')].filter((one) => !one.hidden);
      const boxes = words.map((one) => one.getBoundingClientRect());
      return {
        words: words.map((one) => one.textContent),
        dots: [...document.querySelectorAll('.rewind-dot')].filter((one) => !one.hidden).length,
        wrong: boxes.filter(
          (a, i) =>
            a.left < bar.left ||
            a.right > bar.right ||
            boxes.some((b, j) => j > i && a.left < b.right && b.left < a.right),
        ).length,
        title: document.querySelector('[data-testid="rewind-title"]').textContent,
      };
    });
  const eased = async (page, times) => {
    for (let i = 0; i < times; i += 1) await page.keyboard.press('s');
  };
  /** The label of the last try, and what it stands on. */
  const label = (page) =>
    page.evaluate(() => {
      const node = document.querySelector('[data-testid="ghost-label"]');
      if (node.hidden) return null;
      const a = node.getBoundingClientRect();
      const on = [
        ...document.querySelectorAll(
          '.step-card, .close-up, .instrument-strip, .console-menu, .top-right > *, .view-bottom > *, .mini-map, .console',
        ),
      ].filter((other) => {
        const b = other.getBoundingClientRect();
        return (
          b.width > 0 &&
          a.left < b.right &&
          b.left < a.right &&
          a.top < b.bottom &&
          b.top < a.bottom
        );
      });
      return { says: node.innerText.split('\n')[0], on: on.map((one) => one.className) };
    });

  for (const name of [DESKTOP, FOLDABLE]) {
    const { context, page } = await open(name, `marks ${name}`, SAILING);
    await page.waitForTimeout(3000);
    await eased(page, 6);
    // (The big window sails on for longer, so that the last try can fall well behind.)
    await page.waitForTimeout(name === DESKTOP ? 8500 : 3500);
    await page.keyboard.press('b');
    await page.waitForTimeout(300);
    const first = await marks(page);
    check(
      `${name}: the sheet that was let out too far is marked`,
      first.words.includes('Mainsheet too loose') && first.wrong === 0 && first.dots >= 1,
      JSON.stringify(first),
    );
    await page.getByRole('button', { name: 'Mainsheet too loose' }).click();
    await page.waitForTimeout(300);
    const there = await marks(page);
    check(
      `${name}: a click on the words goes there`,
      /^(1[2-5]|3[2-5]) seconds back · Mainsheet too loose$/.test(there.title),
      there.title,
    );
    if (name === FOLDABLE) {
      await context.close();
      continue;
    }

    // Back to before the sheet was let out, and this time it stays where it was: the last try falls
    // behind.
    await page.getByTestId('rewind-slider').fill('-42');
    await page.keyboard.press('Space');
    await page.waitForTimeout(500);
    const near = await label(page);
    await page.waitForTimeout(10000);
    const away = await label(page);
    check(
      'the last try is out of sight while both sail the same water, then behind the better trimmed boat',
      near === null && /^Last try: \d+ m behind$/.test(away?.says ?? '') && away.on.length === 0,
      JSON.stringify({ near, away }),
    );
    await page.getByTestId('ghost-close').click();
    await page.waitForTimeout(300);
    check('× takes it away', (await label(page)) === null, 'gone');
    await context.close();
  }
}
