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
}
