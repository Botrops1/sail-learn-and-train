// M158 (Rope map, PHASE_DESKTOP2_SPEC section 7): opened from the Learn drawer and the port lines,
// a rope pointed at on its line, the map, the boat and the panel together, the quiz, the window
// sizes, and where it is missing. What runs where is a unit test (tests/ropeMap.test.ts).
const SAIL = '?ar=trogir&pl=necujam&wd=45&ws=10&cam=side-port&detail=low&debug=1';
/** The big map behind it: the 3D view stands still, which saves most of the time. */
const ON_MAP = '?ar=trogir&pl=necujam&wd=45&ws=10&cam=map&debug=1';
const DESKTOP = 'desktop-1440x900';
const FOLDABLE = 'foldable-820x1000';
const LOW = { name: 'low-1280x600', width: 1280, height: 600 };

export async function liveM158Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M158 ${what}: ${detail}`);
    console.log(`live M158 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const size = (name) => viewports.find((v) => v.name === name);
  const tid = (page, id) => page.getByTestId(id);
  const lit = (page) => tid(page, 'rope-map').getAttribute('data-lit');
  const openMap = async (page) => {
    await tid(page, 'menu-learn').click();
    await tid(page, 'rope-map-learn').click();
    await page.waitForTimeout(300);
  };
  /** The names of the line rows that are marked as chosen in the panel. */
  const chosen = (page) => page.locator('.console-lines .is-selected:visible').count();

  /** Everything on the map in view without scrolling, no word cut, and Pause not under it. */
  const fits = async (page, name) => {
    const found = await page.evaluate(() => {
      const root = document.querySelector('.rope-map');
      const cut = [...root.querySelectorAll('h3, li, .rope-map-plate, .rope-map-winch')]
        .filter((node) => node.scrollWidth > node.clientWidth + 1)
        .map((node) => node.textContent);
      const pause = document.querySelector('[data-testid="pause-button"]')?.getBoundingClientRect();
      const top =
        pause &&
        document.elementFromPoint(pause.left + pause.width / 2, pause.top + pause.height / 2);
      return {
        cut,
        scrolls: root.scrollHeight - root.clientHeight,
        pause: top?.closest('[data-testid="pause-button"]') !== null && top !== undefined,
      };
    });
    check(
      `6: ${name}: all in view, no word cut, Pause free`,
      found.cut.length === 0 && found.scrolls <= 0 && found.pause,
      JSON.stringify(found),
    );
  };

  {
    const { context, page } = await openPage(size(DESKTOP), 'm158 map', SAIL, { testClock: true });
    await tid(page, 'rope-map-lines').click();
    await page.waitForTimeout(300);
    const first = await tid(page, 'rope-map').isVisible();
    await page.keyboard.press('Escape');
    const gone = !(await tid(page, 'rope-map').isVisible());
    check('1: the port lines open it and Escape closes it', first && gone, `${first} ${gone}`);

    await openMap(page);
    const drawer = await tid(page, 'drawer').isVisible();
    const lines = await page.locator('.rope-map-lines g').count();
    check('1: opened from Learn, the drawer goes', !drawer && lines === 11, `${drawer} ${lines}`);

    // A point on the line of the topping lift, half way along it.
    const at = await page.evaluate(() => {
      const path = document.querySelector('.rope-map-lines [data-key="b2"] .hit');
      const p = path.getPointAtLength(path.getTotalLength() * 0.1);
      const box = document.querySelector('.rope-map-lines').getBoundingClientRect();
      return { x: box.left + p.x, y: box.top + p.y };
    });
    await page.mouse.move(at.x, at.y);
    await page.waitForTimeout(200);
    const name = await tid(page, 'rope-map-name').textContent();
    const [on, rows] = [await lit(page), await chosen(page)];
    check(
      '2: a line pointed at lights its rope and its row in the panel',
      on === 'boomUp' && rows === 1 && name === 'Topping lift: lifts the boom.',
      `${on} ${rows} ${name}`,
    );
    await page.mouse.move(120, 440);
    await page.waitForTimeout(200);
    check('2: and leaves it again', (await lit(page)) === null, String(await lit(page)));

    await tid(page, 'rope-map-a1').click();
    await page.mouse.move(120, 440);
    await page.waitForTimeout(200);
    const plates = await page.locator('.rope-map-plate[data-on]').count();
    check('3: a click keeps the main sheet, both its ends', plates === 2, String(plates));
    // As a tap on the boat does it.
    await page.locator('.console-line-name:visible', { hasText: 'Vang' }).click();
    const tapped = await lit(page);
    check('3: a rope chosen elsewhere is kept on the map', tapped === 'boomDown', String(tapped));
    await tid(page, 'rope-map-a1').click();
    await tid(page, 'rope-map-act').click();
    await page.waitForTimeout(300);
    const card = await tid(page, 'info-card').getAttribute('data-part-id');
    const shut = !(await tid(page, 'rope-map').isVisible());
    check('3: Where is it? shows it on the boat', shut && card === 'rope_mainsheet', String(card));

    await openMap(page);
    await fits(page, DESKTOP);
    await tid(page, 'rope-map-quiz').click();
    const ask = () => tid(page, 'rope-map').getAttribute('data-ask');
    const app = page.locator('.rope-map-app').first();
    const hidden = await app.evaluate((node) => getComputedStyle(node).visibility);
    check('4: a question takes the names away', hidden === 'hidden', hidden);
    for (let i = 0; i < 6; i += 1) {
      const deed = await ask();
      if (i === 0) {
        await page.locator(`.rope-map-plate:not([data-deed="${deed}"])`).first().click();
        const told = await tid(page, 'rope-map-text').textContent();
        check('4: a wrong rope says what it does', told.startsWith('Not that one.'), told);
        check('4: and gives nothing away', (await lit(page)) === null, String(await lit(page)));
      }
      await page.locator(`.rope-map-plate[data-deed="${deed}"]`).last().click();
      if ((await lit(page)) !== deed) check('4: the right rope lights', false, deed);
      await tid(page, 'rope-map-act').click();
    }
    const done = await tid(page, 'rope-map-name').textContent();
    check('4: the count at the end', done === '5 of 6 right at the first try.', done);
    await tid(page, 'menu-sails').click();
    const away = !(await tid(page, 'rope-map').isVisible());
    check('5: another drawer closes it', away, String(away));
    await context.close();
  }

  // Two more windows, in Russian, whose words are the longest.
  {
    const { context, page } = await openPage(size(FOLDABLE), 'm158 sizes', `${ON_MAP}&lang=ru`, {
      testClock: true,
    });
    await openMap(page);
    await fits(page, FOLDABLE);
    await page.setViewportSize({ width: LOW.width, height: LOW.height });
    await page.waitForTimeout(300);
    await fits(page, LOW.name);
    await context.close();
  }

  for (const [what, viewport, query] of [
    ['an exercise', size(DESKTOP), '?m=exercise&ex=points-of-sail&cam=map'],
    ['the dinghy', size(DESKTOP), '?boat=dinghy&cam=map'],
  ]) {
    const { context, page } = await openPage(viewport, `m158 ${what}`, query, { testClock: true });
    await page.waitForTimeout(300);
    const there = await tid(page, 'rope-map-lines').isVisible();
    check(`7: no button: ${what}`, !there, String(there));
    await context.close();
  }
}
