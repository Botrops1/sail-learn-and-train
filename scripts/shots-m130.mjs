// M130 (A goal and the dotted line, PHASE_GOAL_SPEC 6.9): the section Sail to, choosing a goal on
// the map, sliding the map, and the dots and flag in 3D. The way, its steps, the link's rules and
// the texts are unit tests (tests/route.test.ts, tests/goal.test.ts). Sailing to a goal is for a
// computer, a tablet held sideways and an unfolded foldable (PHASE_GOAL_SPEC 2): the finger checks
// run at the foldable's size, and CI takes the pictures there (`ciSize`), not at phone size.
import path from 'node:path';
import { setMode, showSection, waitForLink } from './ui.mjs';

const UPWIND = '?wd=0&ws=12&hdg=50';
const FOLD = 'foldable-820x1000';
const WIDE = 'desktop-1440x900';

export const M130_SCENES = [
  { name: 'goal-upwind', query: `${UPWIND}&go=sea` },
  { name: 'goal-map', query: `${UPWIND}&go=sea&cam=map` },
  { name: 'goal-trogir-map', query: '?ar=trogir&pe=-420&pn=-140&hdg=250&go=saldun&cam=map' },
  { name: 'goal-panel', query: `${UPWIND}&go=sea`, section: 'goal' },
].map((scene) => ({ ...scene, viewports: [FOLD, WIDE], ciSize: FOLD }));

/** A one-finger slide on the map, as the touch screen sends it. */
async function slideMap(page, from, dx, dy) {
  const client = await page.context().newCDPSession(page);
  const send = (type, points) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await send('touchStart', [{ x: from.x, y: from.y }]);
  for (let i = 1; i <= 5; i += 1) {
    await send('touchMove', [{ x: from.x + (dx * i) / 5, y: from.y + (dy * i) / 5 }]);
  }
  await send('touchEnd', []);
  await client.detach();
}

const boatAt = (page) => page.evaluate(() => window.__sailMap.centre());
const zoomOut = async (page, times) => {
  for (let i = 0; i < times; i += 1) await page.getByTestId('map-zoom-out').click();
};

export async function liveM130Checks({ openPage, viewports, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M130 ${what}: ${detail}`);
    console.log(`live M130 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const fold = viewports.find((v) => v.name === FOLD) ?? viewports[0];
  const wide = viewports.find((v) => v.name === WIDE) ?? viewports[0];
  const shot = (page, name) =>
    page.screenshot({ path: path.join(outDir, `${prefix}live-m130-${name}.png`) });

  // 1, 2 and 5. The list in the drawer, the way off and on, Realistic, and stop.
  {
    const { context, page } = await openPage(fold, 'm130 list', `${UPWIND}&debug=1`);
    const status = page.getByTestId('goal-status');
    const drawn = () => page.evaluate(() => window.__sailDebug.goalWay());
    await page.getByTestId('menu-goal').tap();
    check('a finger on the menu opens it', await status.isVisible(), await status.innerText());
    await page.getByTestId('goal-sea').scrollIntoViewIfNeeded();
    await page.getByTestId('goal-sea').tap();
    await waitForLink(page, ['go=sea']);
    const text = await status.innerText();
    check(
      'a goal of the list: distance and turns',
      /^Out at sea, north: 0\.6 nm to go\. Turns through the wind on the way: [1-9]\.$/.test(
        text,
      ) && (await page.getByTestId('goal-sea').getAttribute('aria-pressed')) === 'true',
      text,
    );
    const on = await drawn();
    check('dots and flag in 3D', on.dots > 20 && on.flag, JSON.stringify(on));
    await page.getByTestId('goal-show-way').tap();
    await waitForLink(page, ['go=sea', 'wy=0']);
    await page.waitForTimeout(100);
    const off = await drawn();
    check('Show the way off: only the flag', off.dots === 0 && off.flag, JSON.stringify(off));
    await page.getByTestId('goal-show-way').tap();
    await waitForLink(page, ['go=sea'], ['wy=']);
    await setMode(page, 'realistic');
    await page.waitForTimeout(300);
    await showSection(page, 'goal');
    check(
      'Realistic: the goal stays, the way is off until it is ticked',
      !(await page.getByTestId('goal-show-way').isChecked()) &&
        (await waitForLink(page, ['go=sea', 'mode=realistic'], ['wy='])) !== '',
      await status.innerText(),
    );
    await page.getByTestId('goal-stop').scrollIntoViewIfNeeded();
    await page.getByTestId('goal-stop').tap();
    await waitForLink(page, ['mode=realistic'], ['go=']);
    await page.waitForTimeout(100);
    const none = await drawn();
    check(
      'Stop sailing there: no goal, no flag',
      (await status.innerText()) === 'No goal yet.' && !none.flag,
      JSON.stringify(none),
    );
    await context.close();
  }

  // 3 and 4. Choose on the map, and slide it.
  {
    const { context, page } = await openPage(fold, 'm130 map', `${UPWIND}&debug=1`);
    await page.getByTestId('menu-goal').tap();
    await page.getByTestId('goal-map').scrollIntoViewIfNeeded();
    await page.getByTestId('goal-map').tap();
    const pick = page.getByTestId('map-goal-pick');
    const hint = page.getByTestId('map-hint');
    await pick.waitFor({ state: 'visible' });
    check(
      'Choose on the map opens the map, picking',
      (await pick.getAttribute('aria-pressed')) === 'true' &&
        (await hint.innerText()) === 'Tap the water where you want to go.',
      await hint.innerText(),
    );
    await zoomOut(page, 3);
    const boat = await boatAt(page);
    await page.touchscreen.tap(boat.x, boat.y - 100);
    const link = await waitForLink(page, ['go=']);
    const go = /go=(-?[\d.]+),(-?[\d.]+)/.exec(link);
    check(
      'a tap on the water sets the goal there',
      go !== null &&
        Math.abs(Number(go[1])) < 15 &&
        Math.abs(Number(go[2]) - 100) < 20 &&
        (await pick.getAttribute('aria-pressed')) === 'false',
      link,
    );
    await slideMap(page, { x: boat.x - 60, y: boat.y + 90 }, 80, -50);
    await page.waitForTimeout(100);
    const slid = await boatAt(page);
    const back = page.getByTestId('map-recentre');
    check(
      'one finger slides the map',
      Math.abs(slid.x - boat.x - 80) < 3 &&
        Math.abs(slid.y - boat.y + 50) < 3 &&
        (await back.isVisible()),
      JSON.stringify({ boat, slid }),
    );
    await shot(page, 'slid');
    // A tap right after a slide is no click for the browser: its gestures run on real time.
    await page.realWaitForTimeout(400);
    await back.tap();
    await back.waitFor({ state: 'hidden' });
    const home = await boatAt(page);
    check(
      'Back to the boat brings her back and goes away',
      Math.abs(home.x - boat.x) < 0.5 &&
        Math.abs(home.y - boat.y) < 0.5 &&
        !(await back.isVisible()),
      JSON.stringify(home),
    );
    await context.close();
  }
  {
    const { context, page } = await openPage(fold, 'm130 land', '?pl=bay&cam=map&debug=1');
    await zoomOut(page, 3);
    await page.getByTestId('map-goal-pick').tap();
    const boat = await boatAt(page);
    await page.touchscreen.tap(boat.x - 150, boat.y - 200);
    await page.waitForTimeout(100);
    const hint = await page.getByTestId('map-hint').innerText();
    check(
      'a tap on land says so and picking goes on',
      hint.startsWith('Too close to land') &&
        (await page.getByTestId('map-goal-pick').getAttribute('aria-pressed')) === 'true',
      hint,
    );
    await shot(page, 'land');
    await context.close();
  }

  // Zooming with the wheel and with two fingers, and the bubble at a tapped spot.
  {
    const { context, page } = await openPage(fold, 'm130 zoom', `${UPWIND}&cam=map&debug=1`);
    await zoomOut(page, 3);
    const at = (e, n) => page.evaluate(([x, y]) => window.__sailMap.toScreen(x, y), [e, n]);
    const scale = () => page.evaluate(() => window.__sailMap.metresPerPx());
    const boat = await boatAt(page);
    // Astern of her, clear of the wind's wedge: Back to the boat appears there with the first step.
    const spot = { x: boat.x - 60, y: boat.y + 170 };
    await page.mouse.move(spot.x, spot.y);
    const place = [boat.x - spot.x, boat.y - spot.y];
    for (let i = 0; i < 3; i += 1) await page.mouse.wheel(0, 100);
    await page.waitForTimeout(200);
    const wide = await scale();
    const kept = await at(-place[0], place[1]);
    check(
      'the wheel zooms out and keeps the place under the pointer',
      wide > 1.4 && Math.hypot(kept.x - spot.x, kept.y - spot.y) < 12,
      `${wide.toFixed(2)} m/px, ${JSON.stringify({ spot, kept })}`,
    );
    // Left of that button: open water, clear of every card.
    const water = { x: boat.x - 160, y: spot.y };
    const client = await page.context().newCDPSession(page);
    const pinch = (type, apart) =>
      client.send('Input.dispatchTouchEvent', {
        type,
        touchPoints:
          apart === null
            ? []
            : [
                { x: water.x - apart, y: water.y, id: 1 },
                { x: water.x + apart, y: water.y, id: 2 },
              ],
      });
    await pinch('touchStart', 40);
    for (const apart of [55, 70, 80]) await pinch('touchMove', apart);
    await pinch('touchEnd', null);
    await page.waitForTimeout(200);
    const close = await scale();
    const bubble = page.getByTestId('map-spot');
    check(
      'two fingers apart zoom in and are no tap',
      Math.abs(close / wide - 0.5) < 0.05 && !(await bubble.isVisible()),
      `${wide.toFixed(2)} to ${close.toFixed(2)} m/px`,
    );
    // A tap right after a gesture is no click for the browser: its gestures run on real time.
    await page.realWaitForTimeout(400);
    await page.touchscreen.tap(water.x, water.y);
    await bubble.waitFor({ state: 'visible' });
    const words = await bubble.innerText();
    await shot(page, 'spot');
    await page.getByTestId('map-spot-go').tap();
    const link = await waitForLink(page, ['go=']);
    check(
      'a tap on the water tells the depth, and its button sails there',
      words.startsWith('40 m deep') && link.includes('go=') && !(await bubble.isVisible()),
      `${words.replaceAll('\n', ' | ')} ${link}`,
    );
    await context.close();
  }

  // The computer: the menu opens the drawer, with the area's own goals.
  {
    const query = '?ar=trogir&pe=-420&pn=-140&hdg=250&go=saldun';
    const { context, page } = await openPage(wide, 'm130 console', query);
    await showSection(page, 'goal');
    const title = await page.getByTestId('drawer-title').innerText();
    const goals = await page.locator('[data-testid="section-goal"] .goal-name').allInnerTexts();
    check(
      'the menu item opens the drawer with the Trogir goals',
      title === 'Sail to' && goals.length === 5 && goals[0] === 'Saldun bay (Čiovo)',
      `${title}: ${goals.join(', ')}`,
    );
    await shot(page, 'console');
    await context.close();
  }
}
