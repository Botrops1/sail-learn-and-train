// M123 (Exercises on the console, PHASE_CONSOLE_SPEC section 11): scenes and live checks for
// scripts/shots.mjs, group m93 (GROUP_ALIASES), on the test clock, in English. On the console an
// exercise has no step bar: the parts the step needs carry `data-need` (a pulsing orange outline)
// and the other blocks `data-dim`. The step texts name the places of the screen (issue #314), and
// Enter presses Show me also after a mouse click on a console button (issue #312).
import { FAST, act, controls, read, run, setSpeed, turn, waitForStep } from './exercise-drive.mjs';
import { showSection, waitForLink } from './ui.mjs';

const POS = '?m=exercise&ex=points-of-sail&debug=1';
const DESKTOP = 'desktop-1440x900';
const FOLDABLE = 'foldable-820x1000';

/** The points-of-sail run, started with Do it myself: the outlines and the dimming (11.9 scene). */
export const M123_SCENES = [
  {
    name: 'exercise-step',
    query: '?m=exercise&ex=points-of-sail',
    section: 'exercises',
    click: ['exercise-start'],
  },
].map((scene) => ({ ...scene, waitMs: 2500, viewports: [DESKTOP, FOLDABLE] }));

export async function liveM123Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M123 ${what}: ${detail}`);
    console.log(`live M123 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const desktop = viewports.find((v) => v.name.startsWith('desktop'));
  const tid = (page, id) => page.getByTestId(id);
  const attr = (page, selector, name) =>
    page.evaluate(([s, n]) => document.querySelector(s)?.getAttribute(n) ?? null, [selector, name]);
  const need = (page, id) => attr(page, `[data-testid="${id}"]`, 'data-need');
  const start = async (page) => {
    await showSection(page, 'exercises');
    await tid(page, 'exercise-start').click();
    await page.waitForTimeout(500);
    await page.evaluate(() => document.activeElement?.blur());
  };
  const drawer = (page) =>
    page.evaluate(() => {
      const node = document.querySelector('[data-testid="drawer"]');
      return node && !node.hidden && node.getClientRects().length > 0
        ? (node.getAttribute('data-drawer') ?? 'open')
        : null;
    });

  // 1, 3 and 7: points of sail, Do it myself, on a computer.
  {
    const { context, page } = await openPage(desktop, 'm123 points of sail', POS, {
      testClock: true,
    });
    await showSection(page, 'exercises');
    const onSetup = await drawer(page);
    await tid(page, 'exercise-start').click();
    await page.waitForTimeout(500);
    await page.evaluate(() => document.activeElement?.blur());
    const afterStart = await drawer(page);
    check(
      '7: the Exercises drawer is open on setup and closed once the run starts',
      onSetup !== null && afterStart === null,
      `setup ${onSetup}, running ${afterStart}`,
    );
    // Issue #314: the step text names the console's line blocks and sails strip.
    const how = await page.evaluate(
      () => document.querySelector('[data-testid="step-card-how"]')?.textContent ?? '',
    );
    check(
      '#314: the step text names the line blocks and the sails strip, no mark left',
      how.includes('In the Port lines or Starboard lines block') &&
        how.includes('in the sails strip') &&
        !/\{\w+\}/.test(how),
      how,
    );

    const barShown = await tid(page, 'exercise-bar').isVisible();
    const marks = {
      main: await need(page, 'line-row-ctl_mainsheet'),
      mainPort: await need(page, 'line-row-ctl_mainsheet-port'),
      sailMain: await need(page, 'sails-strip-main'),
      sailJib: await need(page, 'sails-strip-jib'),
      compass: await need(page, 'conditions-widget'),
      engineDim: await attr(page, '[data-testid="console-block-engine"]', 'data-dim'),
      jibRow: await need(page, 'line-row-ctl_jib_sheet'),
    };
    check(
      '1: no step bar; the main sheet rows, Main, Jib and the compass outlined; Engine dimmed',
      !barShown &&
        marks.main === 'true' &&
        marks.mainPort === 'true' &&
        marks.sailMain === 'true' &&
        marks.sailJib === 'true' &&
        marks.compass === 'true' &&
        marks.engineDim === 'true' &&
        marks.jibRow === null,
      JSON.stringify({ barShown, ...marks }),
    );
    await tid(page, 'engine-startstop').click();
    await page.waitForTimeout(3000);
    const running = (await read(page)).engineRunning;
    check('1: a dimmed control still works (the engine starts)', running === true, `${running}`);
    await tid(page, 'engine-startstop').click();
    await page.evaluate(() => document.activeElement?.blur());

    // 3. Show me on the step card; Stop watching while it plays; Enter presses Show me.
    const showMe = await tid(page, 'step-card-showme').isVisible();
    await tid(page, 'step-card-showme').click();
    await page.waitForTimeout(300);
    const playing = (await run(page)).demo;
    const stopShown = await tid(page, 'step-card-stopdemo').isVisible();
    await tid(page, 'step-card-stopdemo').click();
    await page.waitForTimeout(300);
    const stopped = (await run(page)).demo;
    // Issue #312: a console button clicked with the mouse keeps the focus; Enter still presses
    // Show me, not that button (it gets no second click).
    await tid(page, 'engine-startstop').click();
    await page.evaluate(() => {
      const button = document.querySelector('[data-testid="engine-startstop"]');
      window.__m123Clicks = 0;
      button?.addEventListener('click', () => (window.__m123Clicks += 1));
    });
    await page.waitForTimeout(300);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    const byEnter = (await run(page)).demo;
    const buttonNotPressed = await page.evaluate(
      () =>
        document.activeElement?.getAttribute('data-testid') === 'engine-startstop' &&
        window.__m123Clicks === 0,
    );
    check(
      '3: Show me plays the step, Stop watching shows while it plays, Enter presses Show me (also after a click on a console button)',
      showMe &&
        playing === 'showMe' &&
        stopShown &&
        stopped === null &&
        byEnter === 'showMe' &&
        buttonNotPressed === true,
      JSON.stringify({ showMe, playing, stopShown, stopped, byEnter, buttonNotPressed }),
    );
    await act(page, { type: 'exercise', command: { demo: null } });
    await page.waitForTimeout(300);
    await tid(page, 'engine-startstop').click();
    await page.evaluate(() => document.activeElement?.blur());
    await page.waitForTimeout(300);

    // 7 (end): the run driven to done opens the Exercises drawer again.
    await act(page, { type: 'exercise', command: { back: 0 } });
    await page.waitForTimeout(300);
    const plan = [
      async () => controls(page, { ctl_mainsheet: 12 }),
      async () => {
        await turn(page, 2);
        await controls(page, { ctl_mainsheet: 25 });
      },
      async () => {
        await turn(page, 3);
        await controls(page, { ctl_mainsheet: 50, ctl_jib_sheet: 100 });
      },
      async () => {
        await turn(page, 4);
        await controls(page, { ctl_mainsheet: 100 });
      },
      async () => turn(page, 3),
    ];
    await setSpeed(page, FAST);
    for (const [index, doStep] of plan.entries()) {
      await doStep();
      if (!((await waitForStep(page, index + 1, 40)) <= 40)) break;
    }
    for (let i = 0; i < 40 && (await run(page)).status === 'running'; i += 1) {
      await page.waitForTimeout(500);
    }
    await setSpeed(page, 1);
    await page.waitForTimeout(300);
    const end = (await run(page)).status;
    const atEnd = await drawer(page);
    const cleared = await page.evaluate(
      () => document.querySelectorAll('[data-need], [data-dim]').length,
    );
    check(
      '7: on done the Exercises drawer opens again and every outline is gone',
      end === 'done' && atEnd !== null && cleared === 0,
      `status ${end}, drawer ${atEnd}, marks left ${cleared}`,
    );
    await context.close();
  }

  // 2. The arrow keys steer on the console during a run (11.6).
  {
    const { context, page } = await openPage(desktop, 'm123 arrows', POS, { testClock: true });
    await start(page);
    await tid(page, 'autopilot-off').click();
    await page.evaluate(() => document.activeElement?.blur());
    await page.waitForTimeout(300);
    for (let i = 0; i < 3; i += 1) await page.keyboard.press('ArrowRight');
    const link = await waitForLink(page, ['rd=15']).catch((error) => String(error.message));
    check('2: → × 3 steers during a run (rd=15 in the link)', link.includes('rd=15'), link);
    await context.close();
  }

  // 4. Setting the sails (Realistic), from Port: at step 2 the starboard walk button and the a2
  //    clutch are outlined.
  {
    const { context, page } = await openPage(
      desktop,
      'm123 set sails',
      '?m=exercise&ex=set-sails&st=port&debug=1',
      { testClock: true },
    );
    await start(page);
    // Step 1 asks for nothing but holding head to wind with the engine.
    let r = await run(page);
    for (let i = 0; i < 160 && r.step < 1 && r.status === 'running'; i += 1) {
      await page.waitForTimeout(250);
      r = await run(page);
    }
    const walk = await need(page, 'station-walk-starboard');
    const clutch = await attr(
      page,
      '[data-testid="station-drawing-starboard"] [data-key="a2"]',
      'data-need',
    );
    check(
      '4: step 2 outlines the walk to Starboard and the a2 clutch there',
      r.step === 1 && walk === 'true' && clutch === 'true',
      JSON.stringify({ step: r.step, status: r.status, walk, clutch }),
    );
    await context.close();
  }

  // 5. Entering the berth: at its fenders step the harbour gear unfolds with the fenders outlined.
  {
    const { context, page } = await openPage(
      desktop,
      'm123 enter berth',
      '?m=exercise&ex=enter-berth&debug=1',
      { testClock: true },
    );
    await start(page);
    const open = await attr(page, '[data-testid="console-block-harbour"]', 'data-open');
    const fenders = await need(page, 'fenders');
    const dim = await attr(page, '[data-testid="console-block-harbour"]', 'data-dim');
    check(
      '5: the harbour gear unfolds by itself and the fenders are outlined',
      open === 'true' && fenders === 'true' && dim === null,
      JSON.stringify({ open, fenders, dim }),
    );
    await context.close();
  }

  // 6. Reduced motion: a steady outline, no animation.
  {
    const { context, page } = await openPage(desktop, 'm123 reduced motion', POS, {
      testClock: true,
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await start(page);
    const name = await page.evaluate(() => {
      const node = document.querySelector('[data-need="true"]:not(g)');
      return node ? getComputedStyle(node).animationName : 'no outlined part';
    });
    check('6: reduced motion: the outline does not pulse', name === 'none', name);
    await context.close();
  }

  // 8 (owner, PR #311). The unfolded Fold in landscape: the step card is the right column, from the
  // top down to the chip row, with Show me in view; the menu stands at the left, under the
  // instrument card and above the mini-map; Attention and the time widget are centred between the
  // columns; the boat is framed left of the card (its middle about a third in). Opening Learn puts
  // the drawer under the card in the same column.
  {
    const { context, page } = await openPage(
      { name: 'fold-landscape-823x600', width: 823, height: 600, layout: 'console' },
      'm123 fold card',
      POS,
      { testClock: true },
    );
    await start(page);
    await page.waitForTimeout(1500);
    const read = () =>
      page.evaluate(() => {
        const box = (s) => {
          const node = document.querySelector(s);
          if (!node || node.hidden || node.offsetHeight === 0) return null;
          const r = node.getBoundingClientRect();
          return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width };
        };
        return {
          card: box('[data-testid="step-card"]'),
          map: box('[data-testid="mini-map"]'),
          menu: box('.console-menu'),
          strip: box('[data-testid="instrument-strip"]'),
          chips: box('.view-bottom'),
          time: box('[data-testid="time-bar"]'),
          alert: box('[data-testid="alert-chip"]'),
          drawer: box('[data-testid="drawer"]'),
          showMe: box('[data-testid="step-card-showme"]'),
          boat: window.__sailCamera.boatBox(),
          width: innerWidth,
        };
      });
    const b = await read();
    const { card, map, menu, strip, chips, time, alert, showMe, boat, width } = b;
    const apart = (x, y) =>
      !x || !y || x.right <= y.left || y.right <= x.left || x.bottom <= y.top || y.bottom <= x.top;
    const boatMid = (boat.left + boat.right) / 2 / width;
    const ok =
      card !== null &&
      card.left >= width * 0.55 &&
      card.top <= 16 &&
      card.bottom <= chips.top &&
      apart(card, map) &&
      showMe !== null &&
      showMe.width > 0 &&
      showMe.bottom <= card.bottom &&
      menu !== null &&
      strip !== null &&
      // Under the card and above the mini-map, or beside the card on a short screen.
      ((menu.left <= 16 && menu.top >= strip.bottom && (!map || menu.bottom <= map.top)) ||
        (menu.left >= strip.right && menu.top <= 16)) &&
      [time, alert].every(
        (x) =>
          x &&
          x.left >= Math.max(strip.right, menu.top <= 16 ? menu.right : 0) &&
          x.right <= card.left,
      ) &&
      boatMid > 0.2 &&
      boatMid < 0.45;
    const r = (x) => (x ? [x.left, x.top, x.right, x.bottom].map(Math.round).join(',') : null);
    check(
      '8: on the Fold the card is the right column, the menu at the left, the chips between, the boat a third in',
      ok,
      JSON.stringify({
        card: r(card),
        menu: r(menu),
        strip: r(strip),
        map: r(map),
        time: r(time),
        alert: r(alert),
        boatMid: boatMid.toFixed(2),
      }),
    );
    await page.getByTestId('menu-learn').click();
    await page.waitForTimeout(500);
    const c = await read();
    check(
      '8: Learn opens in the right column under the step card',
      c.drawer !== null &&
        c.card !== null &&
        c.drawer.top >= c.card.bottom &&
        Math.abs(c.drawer.right - c.card.right) < 2 &&
        c.drawer.bottom <= c.chips.top,
      JSON.stringify({ card: r(c.card), drawer: r(c.drawer) }),
    );
    await context.close();
  }

  // 11 (owner, PR #317, on the Fold): the right column is at most a third of the view; the menu
  // is one compact column; Attention stays in the top row beside the time widget; the part card
  // stands in the right column; with Learn open, tapping another part opens its article there.
  {
    const fold = viewports.find((v) => v.name === FOLDABLE);
    const { context, page } = await openPage(fold, 'm123 right column', '?wd=60&ws=12&ms=40&lb=1', {
      testClock: true,
    });
    await page.waitForTimeout(800);
    const box = (selector) =>
      page.evaluate((sel) => {
        const node = document.querySelector(sel);
        if (!node || node.getClientRects().length === 0) return null;
        const b = node.getBoundingClientRect();
        return { x: b.x, y: b.y, r: b.right, b: b.bottom, w: b.width, h: b.height };
      }, selector);
    const view = await box('.view');
    await tid(page, 'menu-learn').click();
    await page.waitForTimeout(400);
    await page.waitForTimeout(800);
    // Labels a tap reaches once the camera has framed the boat beside the drawer.
    const labels = await page.locator('.label3d[data-part-id]').evaluateAll((nodes) =>
      nodes
        .filter((n) => {
          const b = n.getBoundingClientRect();
          if (b.width === 0) return false;
          const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
          return hit === n || n.contains(hit);
        })
        .map((n) => n.dataset.partId),
    );
    const drawerBox = await box('[data-testid="drawer"]');
    const menu = await box('.console-menu');
    const items = await page.evaluate(() =>
      [...document.querySelectorAll('.console-menu-item')]
        .filter((n) => !n.hidden)
        .map((n) => Math.round(n.getBoundingClientRect().x)),
    );
    const strip = await box('.instrument-strip');
    const map = await box('.mini-map');
    const chip = await box('[data-testid="alert-chip"]');
    const time = await box('.time-bar');
    check(
      '11: the right column is at most a third of the view',
      drawerBox !== null && drawerBox.w <= view.w / 3 + 1,
      JSON.stringify({ drawer: drawerBox?.w, third: view.w / 3 }),
    );
    check(
      '11: the menu is one narrow column at the left, between the card and the mini-map; Attention is in the top row with the time widget',
      menu !== null &&
        new Set(items).size === 1 &&
        strip !== null &&
        menu.x < strip.r / 2 &&
        menu.y >= strip.b &&
        (map === null || menu.b <= map.y) &&
        menu.w < strip.w &&
        chip !== null &&
        time !== null &&
        Math.abs(chip.y - time.y) < 12 &&
        chip.r <= time.x + 8,
      JSON.stringify({ menu, strip, map, columns: [...new Set(items)], chip, time }),
    );
    const first = labels[0];
    const second = labels.find((id) => id !== first);
    await page.locator(`.label3d[data-part-id="${first}"]`).click();
    await page.waitForTimeout(400);
    const open1 = await attr(page, '[data-testid="drawer"]', 'data-drawer');
    const learnA = await page.evaluate(
      () =>
        document.querySelector('[data-testid="drawer"] [data-testid="learn-name"]')?.textContent ??
        null,
    );
    await page.locator(`.label3d[data-part-id="${second}"]`).click();
    await page.waitForTimeout(400);
    const learnB = await page.evaluate(
      () =>
        document.querySelector('[data-testid="drawer"] [data-testid="learn-name"]')?.textContent ??
        null,
    );
    check(
      '11: with Learn open, tapping another part opens its article in the column',
      open1 === 'learn' && learnA !== null && learnB !== null && learnA !== learnB,
      JSON.stringify({ first, second, open1, learnA, learnB }),
    );
    await tid(page, 'drawer-close').click();
    await page.locator(`.label3d[data-part-id="${first}"]`).click();
    await page.waitForTimeout(400);
    const card = await box('[data-testid="info-card"]');
    check(
      '11: the part card stands in the right column, clear of the boat',
      card !== null && card.r > view.w - 12 && card.w <= view.w / 3 + 1,
      JSON.stringify({ card, view: view.w }),
    );
    await context.close();
  }

  // 10 (owner, PR #311). Tapping a sail in the sails strip during a run neither leaves Exercise
  // mode nor opens Learn: the run goes on.
  {
    const { context, page } = await openPage(desktop, 'm123 sail tap', POS, { testClock: true });
    await start(page);
    await tid(page, 'sails-strip-main').click();
    await page.waitForTimeout(500);
    const after = await page.evaluate(() => ({
      mode: new URLSearchParams(location.search).get('m'),
      drawer: document.querySelector('[data-testid="drawer"]')?.hidden === false,
      card: document.querySelector('[data-testid="step-card"]')?.hidden === false,
    }));
    check(
      '10: a sail tapped during a run keeps the run (no Learn, mode stays)',
      after.mode !== 'learn' && !after.drawer && after.card,
      JSON.stringify(after),
    );
    await context.close();
  }

  // 9 (owner, PR #311). Realistic on the console: holding Winch in brings a message, which comes
  // under the buttons (the button does not move under the finger) and is light text on a dark tint.
  {
    const { context, page } = await openPage(
      desktop,
      'm123 winch hold',
      '?mode=realistic&ws=0&tl=0&vg=0&wp=b5.4.t&sel=rope_vang',
      { testClock: true },
    );
    await page.emulateMedia({ colorScheme: 'dark' });
    const button = page.locator('.console-tools [data-testid="act-button"]');
    // The console band slides into place on a CSS transition (real time): press only once the
    // button stands still, or a slow machine measures it on the way (nightly 2026-12-06).
    let before = await button.boundingBox();
    for (let i = 0; i < 40; i++) {
      await page.realWaitForTimeout(150);
      const next = await button.boundingBox();
      const still = Math.abs(next.y - before.y) < 0.5 && Math.abs(next.x - before.x) < 0.5;
      before = next;
      if (still) break;
    }
    await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(800);
    const during = await button.boundingBox();
    const alert = await page.evaluate(() => {
      const node = document.querySelector('.console-tools [data-testid="real-strip"] .real-alert');
      return node && !node.hidden
        ? { color: getComputedStyle(node).color, bg: getComputedStyle(node).backgroundColor }
        : null;
    });
    await page.mouse.up();
    check(
      '9: Winch in (hold) stays put while its message appears; the message is light on dark',
      alert !== null &&
        Math.abs(during.y - before.y) < 1 &&
        alert.color === 'rgb(238, 244, 248)' &&
        alert.bg.startsWith('rgba(255, 159, 28, 0.'),
      JSON.stringify({ before: before.y, during: during.y, alert }),
    );
    await context.close();
  }

  // Issue #314: on a phone the same step text names the Lines section and the Sails section.
  {
    const phone = viewports.find((v) => v.name.startsWith('phone-390'));
    const { context, page } = await openPage(phone, 'm123 phone text', POS, { testClock: true });
    await showSection(page, 'exercises');
    await tid(page, 'exercise-start').click();
    await page.waitForTimeout(500);
    const how = await page.evaluate(
      () => document.querySelector('[data-testid="step-card-how"]')?.textContent ?? '',
    );
    check(
      '#314: phone: the step text names the Lines section and the Sails section',
      how.includes('In the Lines section') && how.includes('in the Sails section'),
      how,
    );
    await context.close();
  }
}
