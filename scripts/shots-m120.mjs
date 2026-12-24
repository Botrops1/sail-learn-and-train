// M120 (Wheel and engine, PHASE_CONSOLE_SPEC section 8): scenes and live checks for scripts/shots.mjs,
// joined to group m119 (the console's checks), on the test clock, in English. The wheel maths is a
// unit test (tests/consoleLayout.test.ts); here only the real page: a finger and a mouse on the
// wheel, the autopilot taking it over, the engine lever, the thrusters, the Realistic away layer,
// the sails strip and the dinghy's tiller.
import { setMode } from './ui.mjs';

const E = '?wd=60&ws=12&ms=40&held=1&sea=flat&ap=off';
const DESKTOP = 'desktop-1440x900';
const FOLDABLE = 'foldable-820x1000';

/** Screenshots at the desktop and foldable sizes only (the phone is unchanged). */
export const M120_SCENES = [
  { name: 'wheel-engine', query: E },
  { name: 'wheel-realistic-away', query: `${E}&mode=realistic&st=port` },
  { name: 'tiller', query: '?boat=dinghy&wd=60&ws=8&ms=40&held=1&sea=flat' },
].map((scene) => ({ ...scene, waitMs: 2500, viewports: [DESKTOP, FOLDABLE] }));

export async function liveM120Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M120 ${what}: ${detail}`);
    console.log(`live M120 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const [, , desktop] = viewports;
  const tablet = { name: 'tablet-1024x768', width: 1024, height: 768, hasTouch: true };
  const tid = (page, id) => page.getByTestId(id);
  const link = (page) => page.evaluate(() => window.location.search);
  const centre = async (page, id) => {
    const box = await tid(page, id).boundingBox();
    if (!box) throw new Error(`${id} has no box`);
    return {
      x: box.x + box.width / 2,
      y: box.y + box.height / 2,
      r: Math.min(box.width, box.height) / 2,
    };
  };

  // 1. A mouse drag a quarter turn clockwise: 90 / 12.857 = 7 degrees to starboard.
  {
    const { context, page } = await openPage(desktop, 'm120 wheel drag', E, { testClock: true });
    await page.waitForTimeout(500);
    const c = await centre(page, 'wheel-drag');
    const radius = c.r * 0.8;
    await page.mouse.move(c.x, c.y - radius);
    await page.mouse.down();
    for (let step = 1; step <= 9; step++) {
      const angle = (step * 10 * Math.PI) / 180;
      await page.mouse.move(c.x + radius * Math.sin(angle), c.y - radius * Math.cos(angle));
    }
    await page.mouse.up();
    await page.waitForTimeout(300);
    const text = ((await tid(page, 'wheel-angle').textContent()) ?? '').trim();
    const url = await link(page);
    check(
      'a quarter-turn drag: 7° to starboard',
      text.includes('7') && /rd=7(&|$)/.test(url),
      `${text} ${url}`,
    );
    // Home centres the rudder.
    await tid(page, 'wheel-drag').focus();
    await page.keyboard.press('Home');
    await page.waitForTimeout(300);
    check('Home centres the wheel', !/rd=[1-9-]/.test(await link(page)), await link(page));
    await context.close();
  }

  // 2. A finger on a tablet.
  {
    const { context, page } = await openPage(tablet, 'm120 wheel touch', E, { testClock: true });
    await page.waitForTimeout(500);
    const c = await centre(page, 'wheel-drag');
    const radius = c.r * 0.8;
    const client = await context.newCDPSession(page);
    const point = (x, y) => [{ x, y, id: 1 }];
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: point(c.x, c.y - radius),
    });
    for (let step = 1; step <= 9; step++) {
      const angle = (step * 10 * Math.PI) / 180;
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: point(c.x + radius * Math.sin(angle), c.y - radius * Math.cos(angle)),
      });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(300);
    const url = await link(page);
    check('a finger drag turns the wheel', /rd=[5-9](&|$)/.test(url), url);
    await context.close();
  }

  // 3. The autopilot takes the wheel: the drag does nothing and the note says why.
  {
    const { context, page } = await openPage(
      desktop,
      'm120 wheel autopilot',
      '?wd=60&ws=12&ms=40&held=1&sea=flat',
      { testClock: true },
    );
    await page.waitForTimeout(500);
    await tid(page, 'autopilot-compass')
      .click()
      .catch(() => undefined);
    await page.waitForTimeout(300);
    const disabled = (await tid(page, 'wheel-drag').getAttribute('aria-disabled')) === 'true';
    const c = await centre(page, 'wheel-drag');
    const before = await link(page);
    await page.mouse.move(c.x, c.y - c.r * 0.8);
    await page.mouse.down();
    await page.mouse.move(c.x + c.r * 0.8, c.y);
    await page.mouse.up();
    await page.waitForTimeout(300);
    const note = ((await tid(page, 'wheel-note').textContent()) ?? '').trim();
    check(
      'the autopilot on: the drag does nothing and the note shows',
      disabled &&
        note.length > 0 &&
        (await link(page)).match(/rd=(-?[\d.]+)/)?.[1] === before.match(/rd=(-?[\d.]+)/)?.[1],
      `${disabled} "${note}"`,
    );
    await context.close();
  }

  // 4. The engine lever: up ten times is Ahead and the rpm rises; Stop.
  {
    const { context, page } = await openPage(desktop, 'm120 engine', E, { testClock: true });
    await page.waitForTimeout(500);
    await tid(page, 'engine-startstop').click();
    await page.waitForTimeout(1500);
    await tid(page, 'engine-lever').focus();
    for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(5000);
    const status = ((await tid(page, 'engine-status').textContent()) ?? '').trim();
    const rpm = Number(((await tid(page, 'engine-rpm').textContent()) ?? '0').replace(/\D/g, ''));
    check(
      'the lever up ten times: Ahead and the rpm up',
      /ahead/i.test(status) && rpm > 800,
      `${status} ${rpm}`,
    );
    // The arrow keys work on their own too, with nothing focused: ↓ takes the lever back.
    const before = await tid(page, 'engine-lever').inputValue();
    await page.evaluate(() => document.activeElement?.blur());
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(300);
    const after = await tid(page, 'engine-lever').inputValue();
    check(
      'the arrow keys move the engine lever (↓ lowers it)',
      Number(after) < Number(before),
      `${before} -> ${after}`,
    );
    await context.close();
  }

  // 5. The thrusters work at sea (key D, no engine needed), in every mode on the console.
  {
    const { context, page } = await openPage(desktop, 'm120 thrusters', E, { testClock: true });
    await page.waitForTimeout(500);
    const shown = await tid(page, 'thrusters-block').isVisible();
    await page.keyboard.down('d');
    await page.waitForTimeout(800);
    const status = ((await tid(page, 'thrusters-status').textContent()) ?? '').trim();
    await page.keyboard.up('d');
    check(
      'the thrusters block shows and key D works',
      shown && status.length > 0,
      `${shown} ${status}`,
    );
    await context.close();
  }

  // 6. Realistic: away from the helm the block is covered; Go to the helm walks.
  {
    const { context, page } = await openPage(desktop, 'm120 away', `${E}&mode=realistic&st=port`, {
      testClock: true,
    });
    await page.waitForTimeout(500);
    // M136: at a side station Wheel and Engine stay open under a layer; its button walks to the helm.
    const away = await tid(page, 'helm-layer').isVisible();
    const inert = await tid(page, 'helm-controls').evaluate((node) => node.inert);
    const engineAway = await tid(page, 'engine-layer').isVisible();
    await tid(page, 'helm-go').click();
    await page.waitForTimeout(6000);
    const done =
      !(await tid(page, 'helm-layer').isVisible()) &&
      !(await tid(page, 'engine-layer').isVisible());
    check(
      'Realistic away: the blocks are covered; Go to the helm walks and uncovers them',
      away && inert && engineAway && done,
      `${away} ${inert} ${engineAway} ${done}`,
    );
    await context.close();
  }

  // 7. The sails strip: a sail luffing shows in words; More opens the Sails drawer.
  {
    const { context, page } = await openPage(desktop, 'm120 strip', '?wd=60&ws=12&ms=95&sea=flat', {
      testClock: true,
    });
    await page.waitForTimeout(800);
    const label = (await tid(page, 'sails-strip-main').getAttribute('aria-label')) ?? '';
    await tid(page, 'sails-strip-more').click();
    await page.waitForTimeout(300);
    const drawer = await page.evaluate(
      () => document.querySelector('[data-testid="drawer"]:not([hidden])')?.dataset.drawer ?? null,
    );
    check(
      'the sails strip: Mainsail luffs; More opens the Sails drawer',
      /Main/i.test(label) && drawer === 'sails',
      `${label} ${drawer}`,
    );
    await context.close();
  }

  // 8. The dinghy: a sideways drag moves the tiller, 40 px = 10 degrees.
  {
    const { context, page } = await openPage(
      desktop,
      'm120 tiller',
      '?boat=dinghy&wd=60&ws=8&ms=40&held=1&sea=flat',
      { testClock: true },
    );
    await page.waitForTimeout(500);
    const c = await centre(page, 'wheel-drag');
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.mouse.move(c.x - 20, c.y);
    await page.mouse.move(c.x - 40, c.y);
    await page.mouse.up();
    await page.waitForTimeout(300);
    const url = await link(page);
    check('the tiller: a 40 px drag left gives 10 degrees', /rd=-?10(&|$)/.test(url), url);
    await setMode(page, 'easy').catch(() => undefined);
    await context.close();
  }

  // 9. The dinghy lying over: the tiller does not move (the boat must be righted first).
  {
    const { context, page } = await openPage(
      desktop,
      'm120 tiller capsized',
      '?boat=dinghy&wd=-90&ws=12&cap=s&sea=flat&held=1',
      { testClock: true },
    );
    await page.waitForTimeout(500);
    const c = await centre(page, 'wheel-drag');
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.mouse.move(c.x - 20, c.y);
    await page.mouse.move(c.x - 40, c.y);
    await page.mouse.up();
    await page.waitForTimeout(300);
    const url = await link(page);
    const locked = await tid(page, 'wheel-drag').getAttribute('aria-disabled');
    check(
      'the tiller is locked while she is over: no rudder in the link',
      locked === 'true' && /rd=0(&|$)/.test(url),
      `${locked} ${url}`,
    );
    await context.close();
  }
}
