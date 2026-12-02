// M123 (Exercises on the console, PHASE_CONSOLE_SPEC section 11): scenes and live checks for
// scripts/shots.mjs, group m93 (GROUP_ALIASES), on the test clock, in English. On the console an
// exercise has no step bar: the parts the step needs carry `data-need` (a pulsing orange outline)
// and the other blocks `data-dim`.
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
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    const byEnter = (await run(page)).demo;
    check(
      '3: Show me plays the step, Stop watching shows while it plays, Enter presses Show me',
      showMe && playing === 'showMe' && stopShown && stopped === null && byEnter === 'showMe',
      JSON.stringify({ showMe, playing, stopShown, stopped, byEnter }),
    );
    await act(page, { type: 'exercise', command: { demo: null } });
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
}
