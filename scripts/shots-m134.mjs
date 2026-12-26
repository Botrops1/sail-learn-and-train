// M134 (Into our berth, PHASE_GOAL_B_SPEC 5.5): the captain's words on the console while she turns in
// front of the berth and while she is tied up: what glows, and that his bubble and the window "Your
// berth from above" keep clear of each other. The rules and the whole way in are unit tests
// (tests/captainAdviceBerth.test.ts, tests/captainAdviceBerthReal.test.ts).
import path from 'node:path';

const MARINA = '?pl=marina&wd=0&ws=4&eng=1&fd=1&mf=0&jf=0&bs=0&pe=2.8&go=berth&detail=low';
const WIDE = 'desktop-1440x900';

export async function liveM134Checks({ openPage, viewports, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M134 ${what}: ${detail}`);
    console.log(`live M134 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const wide = viewports.find((v) => v.name === WIDE) ?? viewports[0];
  const open = (label, rest) =>
    openPage(wide, label, `${MARINA}&${rest}`, { testClock: true, closeUp: true });
  const glowing = (page, id) => page.getByTestId(id).getAttribute('data-next');

  // In front of the berth: a short push with the keys, then he says to let go.
  {
    const { context, page } = await open('m134 turn', 'pn=1468&hdg=90');
    const text = page.getByTestId('captain-text');
    await page.waitForTimeout(800);
    const asked = await text.innerText();
    const lit = [
      await glowing(page, 'thruster-bow-starboard'),
      await glowing(page, 'thruster-stern-port'),
      await glowing(page, 'thruster-bow-port'),
    ];
    check(
      'he asks for a short push, and the two sides glow',
      /for about \d s\./.test(asked) && lit[0] === '' && lit[1] === '' && lit[2] === null,
      `${asked} ${JSON.stringify(lit)}`,
    );
    const berthWindow = page.getByTestId('close-up');
    for (let i = 0; i < 10 && !(await berthWindow.isVisible()); i += 1) {
      await page.waitForTimeout(500);
    }
    await page.waitForTimeout(1500);
    const bubble = await page.getByTestId('captain-bubble').boundingBox();
    const box = await berthWindow.boundingBox();
    const apart =
      bubble !== null &&
      box !== null &&
      (bubble.x + bubble.width <= box.x || bubble.y >= box.y + box.height);
    check('his words are clear of the berth from above', apart, JSON.stringify([bubble, box]));
    await page.screenshot({ path: path.join(outDir, `${prefix}live-m134-turn.png`) });

    const seconds = Number(/about (\d) s/.exec(asked)?.[1] ?? 2);
    await page.keyboard.down('KeyD');
    await page.keyboard.down('KeyJ');
    await page.waitForTimeout(seconds * 1000 + 300);
    await page.keyboard.up('KeyD');
    await page.keyboard.up('KeyJ');
    await page.waitForTimeout(200);
    const after = await text.innerText();
    check(
      'the push is done: he says so at once, and nothing glows',
      after.startsWith('Let go of the thrusters') &&
        (await glowing(page, 'thruster-bow-starboard')) === null,
      after,
    );
    await context.close();
  }

  // More wind than he helps in: he offers the bay, and one click goes there (M135).
  {
    const link = `${MARINA.replace('ws=4', 'ws=20')}&pn=1468&hdg=90`;
    const { context, page } = await openPage(wide, 'm135 too much wind', link, { testClock: true });
    const offer = page.getByTestId('captain-offer');
    await page.waitForTimeout(1500);
    const said = await page.getByTestId('captain-text').innerText();
    const bubble = await page.getByTestId('captain-bubble').boundingBox();
    const box = await offer.boundingBox();
    const inside =
      bubble !== null &&
      box !== null &&
      box.x >= bubble.x &&
      box.y >= bubble.y &&
      box.x + box.width <= bubble.x + bubble.width &&
      box.y + box.height <= bubble.y + bubble.height;
    check(
      'too much wind: he offers the bay inside his words',
      said.startsWith('Too much wind') && inside,
      `${said} ${JSON.stringify([bubble, box])}`,
    );
    await page.screenshot({ path: path.join(outDir, `${prefix}live-m135-wind.png`) });
    await offer.click();
    await page.waitForTimeout(3500);
    const goal = await page.getByTestId('captain-goal').innerText();
    check(
      'one click and the bay is the goal',
      goal.startsWith('The bay: anchor') && !(await offer.isVisible()),
      goal,
    );
    await context.close();
  }

  // At the quay: the folded harbour gear glows, then the line inside it.
  {
    const { context, page } = await open('m134 lines', 'pn=1489&hdg=180');
    const text = page.getByTestId('captain-text');
    await page.waitForTimeout(800);
    const first = await text.innerText();
    const folded = await glowing(page, 'harbour-toggle');
    await page.getByTestId('harbour-toggle').click();
    await page.waitForTimeout(700);
    const button = page.locator(
      '.harbour-content[data-next="true"] [data-testid$="-take"]:visible',
    );
    check(
      'he asks for the first stern line; the gear glows, then its button',
      first === 'Take the port (left) stern line.' && folded === '' && (await button.count()) === 1,
      `${first} ${folded} ${await button.count()}`,
    );
    await button.first().click();
    await page.waitForTimeout(4500);
    const second = await text.innerText();
    check('then the other one', second === 'Take the starboard (right) stern line.', second);
    await context.close();
  }

  // The day out (M149): from Sail to to the plan; in a low window the strip and the close-up
  // window stand clear of each other; lunch passes in seconds.
  {
    const low = { width: 1280, height: 600 };
    const { context, page } = await openPage(low, 'm149 day out', '?ar=trogir&day=lunch', {
      testClock: true,
      closeUp: true,
    });
    const plan = page.getByTestId('trip-plan');
    const go = page.getByTestId('trip-go');
    await page.waitForTimeout(800);
    check(
      'the card tells the plan of the part in the link',
      (await plan.innerText()).startsWith('The anchor holds.') &&
        (await go.innerText()) === 'Have lunch until 12:30',
      await plan.innerText(),
    );
    await go.click();
    for (let i = 0; i < 20 && !(await go.isVisible()); i += 1) await page.waitForTimeout(500);
    const next = await go.innerText();
    check('lunch passes in seconds, then the next plan', next === 'Anchor up', next);
    const notes = await page.getByTestId('trip-notes').textContent();
    check('the card tells how lunch went', notes.includes('The anchor held'), notes);
    await go.click();
    const closeUp = page.getByTestId('close-up');
    for (let i = 0; i < 10 && !(await closeUp.isVisible()); i += 1) await page.waitForTimeout(500);
    const strip = await page.getByTestId('trip-card').boundingBox();
    const box = await closeUp.boundingBox();
    check(
      'the strip is under the close-up window',
      strip !== null && box !== null && box.y + box.height <= strip.y,
      JSON.stringify([strip, box]),
    );
    const text = page.getByTestId('captain-text');
    for (let i = 0; i < 10 && !(await text.isVisible()); i += 1) await page.waitForTimeout(500);
    const said = await text.innerText();
    check('he starts with the engine', said === 'Start the engine.', said);
    const focused = await page.evaluate(() => document.activeElement?.className);
    check('the keyboard stays in the card', focused === 'trip-title', focused);
    await page.screenshot({ path: path.join(outDir, `${prefix}live-m149-day.png`) });
    await page.getByTestId('trip-stop').click();
    await page.getByTestId('menu-goal').click();
    await page.locator('.trip-entry summary').click();
    await page.waitForTimeout(300);
    const done = await page.getByTestId('trip-part-lunch').getAttribute('aria-label');
    check('the part that was sailed has a tick', done === 'Lunch at anchor, done', done);
    // The logbook (M151): the page over the console, and back.
    await page.getByTestId('open-logbook').click();
    await page.realWaitForTimeout(1500);
    const book = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="logbook"]');
      const { bottom } = root.querySelector('.log-buttons').getBoundingClientRect();
      return {
        badges: root.querySelectorAll('.log-badge').length,
        items: root.querySelectorAll('.log-list li').length,
        dots: root.querySelectorAll('.log-dot').length,
        buttons: bottom <= innerHeight && root.scrollWidth <= innerWidth,
        focus: document.activeElement?.dataset.testid,
      };
    });
    check(
      'the logbook has the moment on the chart, in the list and on the wind, its buttons in view',
      book.badges === 1 && book.items === 1 && book.dots === 1 && book.buttons,
      JSON.stringify(book),
    );
    check('the keyboard is on the page', book.focus === 'log-back', book.focus);
    const told = await page.evaluate(() => {
      const wind = document.querySelector('.log-wind svg');
      wind.scrollIntoView();
      const { left, width } = wind.getBoundingClientRect();
      const finger = { pointerType: 'touch', clientX: left + width / 2 };
      wind.dispatchEvent(new PointerEvent('pointerdown', finger));
      wind.dispatchEvent(new PointerEvent('pointerleave', finger));
      const words = wind.querySelector('.log-said');
      return `${getComputedStyle(words).visibility} ${words.textContent}`;
    });
    check('a tap on the wind tells the time and the knots', /^visible .*kn$/.test(told), told);
    await page.screenshot({ path: path.join(outDir, `${prefix}live-m151-logbook.png`) });
    await page.keyboard.press('Escape');
    check('Escape closes it', (await page.getByTestId('logbook').count()) === 0);
    await page.getByTestId('open-logbook').click();
    await page.getByTestId('log-way-back').click();
    await page.waitForTimeout(800);
    const back = await page.getByTestId('trip-card').innerText();
    check('Sail the way back opens its plan', back.includes('Home to our berth'), back);
    await page.getByTestId('menu-goal').click();
    await page.getByTestId('trip-day').click();
    await page.waitForTimeout(800);
    check(
      'Sail to opens the day from its start',
      (await go.innerText()) === 'Leave the berth',
      await go.innerText(),
    );
    const drawer = await page.getByTestId('trip-day').isVisible();
    check('the drawer makes room for the card', !drawer);
    await context.close();
  }
}
