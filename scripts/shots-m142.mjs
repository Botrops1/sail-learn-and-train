// M142 (Show why, PHASE_DESKTOP_SPEC 11): live checks for scripts/shots.mjs, group
// m103 (GROUP_ALIASES), on the test clock. The forces are unit tests (tests/pushes.test.ts); here that
// the button draws them in sight, that easing the sheet shows, and that a second press ends it.
const DESKTOP = 'desktop-1440x900';
const FOLDABLE = 'foldable-820x1000';
const PHONE = 'phone-390x844';
const LINK =
  '?mode=easy&ms=22&js=30&wd=60&ws=14&hdg=0&ap=wind&sea=flat&cam=side-port&detail=low&debug=1';
const WORDS = ['forward', 'sideways', 'keel'];

export async function liveM142Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M142 ${what}: ${detail}`);
    console.log(`live M142 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const size = (name) => viewports.find((v) => v.name === name);
  const kg = async (page, id) =>
    Number(/(\d+) kg/.exec((await page.getByTestId(`why-${id}`).textContent()) ?? '')?.[1]);
  /** The words that are hidden, cut by the view's edge, on one another or on something else. */
  const bad = (page) =>
    page.evaluate((ids) => {
      const boxes = ids.map((id) => {
        const box = document.querySelector(`[data-testid="why-${id}"]`).getBoundingClientRect();
        return { id, box };
      });
      const over = (a, b) =>
        a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const others =
        '.console-menu, [data-testid="mini-map"], .why-card, .rig-alerts > *, .top-right, .console';
      const taken = [...document.querySelectorAll(others)]
        .map((node) => node.getBoundingClientRect())
        .filter((box) => box.width > 0 && box.height > 0);
      return boxes
        .filter(
          ({ id, box }) =>
            box.width === 0 ||
            box.left < 0 ||
            box.right > window.innerWidth ||
            taken.some((other) => over(box, other)) ||
            boxes.some((other) => other.id !== id && over(box, other.box)),
        )
        .map(({ id }) => id);
    }, WORDS);

  for (const name of [DESKTOP, FOLDABLE]) {
    const { context, page } = await openPage(size(name), `m142 ${name}`, LINK, {
      testClock: true,
    });
    await page.waitForTimeout(1000);
    await page.getByTestId('sails-strip-why').click();
    await page.waitForTimeout(3000);
    const before = { forward: await kg(page, 'forward'), sideways: await kg(page, 'sideways') };
    const keel = await kg(page, 'keel');
    const wrong = await bad(page);
    check(
      `${name}: three arrows with their weights, the keel's the same as the sideways one, all readable`,
      before.forward > 300 && before.sideways > 500 && keel === before.sideways && !wrong.length,
      JSON.stringify({ ...before, keel, wrong }),
    );
    if (name === FOLDABLE) {
      // In strong wind the arrows are long: their words keep clear of the small map too.
      await page.goto(page.url().replace(/ws=[\d.]+/, 'ws=25'));
      await page.waitForTimeout(1000);
      await page.getByTestId('sails-strip-why').click();
      await page.waitForTimeout(4000);
      const strong = await bad(page);
      check('in 25 knots the words are still readable', !strong.length, JSON.stringify(strong));
      // The lowest window with the console (M160): little sea is left between the chips and the line.
      await page.setViewportSize({ width: 1152, height: 500 });
      await page.waitForTimeout(2000);
      const low = await bad(page);
      check('in a low window the words are still readable', !low.length, JSON.stringify(low));
      await context.close();
      continue;
    }

    for (let i = 0; i < 4; i += 1) await page.keyboard.press('s');
    await page.waitForTimeout(9000);
    const after = await kg(page, 'sideways');
    const said = await page.getByTestId('why-next').textContent();
    check(
      'easing the mainsheet: less sideways, and the line says that she stands up',
      after < before.sideways * 0.9 && /stands up/.test(said),
      JSON.stringify({ before: before.sideways, after, said }),
    );

    await page.getByTestId('sails-strip-why').click();
    await page.waitForTimeout(1500);
    const gone = [];
    for (const id of WORDS) if (await page.getByTestId(`why-${id}`).isVisible()) gone.push(id);
    const ring = await page.evaluate(() => window.__sailDebug.windRose() !== null);
    check(
      'a second press takes the arrows away and brings the ring of courses back',
      gone.length === 0 && !(await page.getByTestId('why-card').isVisible()) && ring,
      JSON.stringify({ still: gone, ring }),
    );
    await context.close();
  }

  const { context, page } = await openPage(size(PHONE), 'm142 phone', LINK, { testClock: true });
  await page.waitForTimeout(300);
  const onPhone = await page.getByTestId('sails-strip-why').isVisible();
  check('the phone has no Why?', !onPhone, String(onPhone));
  await context.close();
}
