// M79 (the step bar, PHASE10_PHONE_SPEC 6.8): live checks for scripts/shots.mjs, on the test
// clock. Labels contain "m79". The scenes of 6.6a item 16 are screenshots taken during the runs.
import path from 'node:path';
import { auditPage } from './a11y-audit.mjs';
import { setSheet, showBarControl, showSection } from './ui.mjs';

export const M79_SCENES = [];

/** Points of sail: seconds allowed per step (PHASE10_PHONE_SPEC 8.6). */
const POS_LIMITS_S = [10, 21, 20, 22, 25];
const TICK_MS = 250;

export async function liveM79Checks({ openPage, viewports, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M79 ${what}: ${detail}`);
    console.log(`live M79 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const phone = viewports[0];
  const wide = { name: 'wide-1440x900', width: 1440, height: 900 };
  const shot = (page, name) => page.screenshot({ path: path.join(outDir, `${prefix}${name}.png`) });
  const run = (page) => page.evaluate(() => window.__sailExercise.state());
  const read = (page) => page.evaluate(() => window.__sailExercise.read());
  const tid = (page, id) => page.getByTestId(id);

  const start = async (page) => {
    await showSection(page, 'exercises');
    await tid(page, 'exercise-start').click();
    await page.waitForTimeout(500);
  };
  /** Taps a bar button `n` times. */
  const tap = async (page, id, n = 1) => {
    await showBarControl(page, id);
    for (let i = 0; i < n; i += 1) await tid(page, id).click();
  };
  /** Taps − / + on a control row until the control reads `target`. */
  const setControl = async (page, id, target) => {
    await showBarControl(page, `bar-${id}-less`);
    for (let guard = 0; guard < 120; guard += 1) {
      const value = (await read(page)).controls[id];
      if (Math.round(value) === target) return;
      await tid(page, `bar-${id}-${value > target ? 'less' : 'more'}`).click();
    }
    throw new Error(`setControl: ${id} never reached ${target}`);
  };
  /** Waits (app time) until the run is past `step`, or gone wrong; returns the run. */
  const untilPast = async (page, step, limitS) => {
    let r = await run(page);
    const from = r.elapsedS;
    while (r.step <= step && r.status === 'running' && r.elapsedS - from < limitS + 5) {
      await page.waitForTimeout(TICK_MS);
      r = await run(page);
    }
    return { r, tookS: r.elapsedS - from };
  };
  const doneCard = async (page) => {
    await showSection(page, 'exercises');
    for (let i = 0; i < 20; i += 1) {
      if (await tid(page, 'exercise-done').isVisible())
        return tid(page, 'exercise-done').innerText();
      await page.waitForTimeout(TICK_MS);
    }
    return '';
  };

  // 1. Points of sail by taps only.
  {
    const { context, page } = await openPage(
      phone,
      'm79 points of sail by taps',
      '?m=exercise&ex=points-of-sail&step=1&debug=1',
      { testClock: true },
    );
    await start(page);
    const port = (n) => tap(page, 'bar-ap-port', n);
    const script = [
      async () => setControl(page, 'ctl_mainsheet', 12),
      async () => {
        await port(2);
        await setControl(page, 'ctl_mainsheet', 25);
      },
      async () => {
        await port(3);
        await setControl(page, 'ctl_mainsheet', 50);
        await setControl(page, 'ctl_jib_sheet', 100);
      },
      async () => {
        await port(4);
        await setControl(page, 'ctl_mainsheet', 100);
      },
      async () => port(3),
    ];
    const took = [];
    let ok = true;
    for (let step = 0; step < script.length; step += 1) {
      if ((await run(page)).step !== step) {
        ok = false;
        break;
      }
      await script[step]();
      if (step === 1) await shot(page, 'm79-phone-pos-step2');
      const { r, tookS } = await untilPast(page, step, POS_LIMITS_S[step]);
      took.push(Math.round(tookS * 10) / 10);
      if (r.step <= step || tookS > POS_LIMITS_S[step]) ok = false;
      if (r.status !== 'running' && r.status !== 'done') ok = false;
    }
    const text = await doneCard(page);
    check(
      'points of sail by taps only',
      ok && /Well done/i.test(text),
      `steps took ${JSON.stringify(took)} s (limits ${JSON.stringify(POS_LIMITS_S)}); ${text.slice(0, 60)}`,
    );
    await context.close();
  }

  // 3. Layout: the bar inside the view, clear of the chip row, the mini-map and the sheet; at half
  //    sheet it is hidden and it comes back at peek.
  {
    const { context, page } = await openPage(
      phone,
      'm79 layout',
      '?m=exercise&ex=points-of-sail&debug=1',
      { testClock: true },
    );
    await start(page);
    await page.waitForTimeout(500);
    const boxes = () =>
      page.evaluate(() => {
        const rect = (selector) => {
          const node = document.querySelector(selector);
          if (!node || node.hidden || node.offsetParent === null) return null;
          const r = node.getBoundingClientRect();
          return r.width > 0 && r.height > 0
            ? { l: r.left, t: r.top, r: r.right, b: r.bottom }
            : null;
        };
        return {
          bar: rect('[data-testid="exercise-bar"]'),
          chips: rect('[data-testid="view-bottom"]'),
          mini: rect('[data-testid="mini-map"]'),
          sheet: rect('[data-testid="sheet"]'),
          vw: window.innerWidth,
          vh: window.innerHeight,
          scroll:
            document.documentElement.scrollHeight > window.innerHeight + 1 ||
            document.documentElement.scrollWidth > window.innerWidth + 1,
        };
      });
    const overlap = (a, b) => a && b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
    const peek = await boxes();
    const inside =
      peek.bar &&
      peek.bar.l >= 0 &&
      peek.bar.t >= 0 &&
      peek.bar.r <= peek.vw &&
      peek.bar.b <= peek.vh;
    check(
      'bar fits the view and clears the chip row, the mini-map and the sheet',
      Boolean(
        inside &&
        !overlap(peek.bar, peek.chips) &&
        !overlap(peek.bar, peek.mini) &&
        !overlap(peek.bar, peek.sheet) &&
        !peek.scroll,
      ),
      JSON.stringify(peek),
    );
    await shot(page, 'm79-phone-layout');
    await setSheet(page, 'half');
    await page.waitForTimeout(300);
    const half = await boxes();
    await setSheet(page, 'peek');
    await page.waitForTimeout(300);
    const back = await boxes();
    check(
      'bar hides at half sheet and returns at peek',
      half.bar === null && back.bar !== null,
      `half ${JSON.stringify(half.bar)}, peek ${JSON.stringify(back.bar)}`,
    );
    problems.push(...(await auditPage(page, 'm79 phone bar')));
    await context.close();
  }

  // 4. Realistic ropes: one placeholder row that opens the Ropes section.
  {
    const { context, page } = await openPage(
      phone,
      'm79 realistic placeholder',
      '?m=exercise&ex=points-of-sail&mode=realistic&step=1&debug=1',
      { testClock: true },
    );
    await start(page);
    const shown = await tid(page, 'bar-row-ropes').isVisible();
    await tid(page, 'bar-ropes-stations').click();
    await page.waitForTimeout(300);
    const open = await page.evaluate(() =>
      document.querySelector('[data-testid="section-ropes"]')?.getAttribute('data-open'),
    );
    check(
      'Realistic placeholder row',
      shown && open === 'true',
      `row ${shown}, ropes open ${open}`,
    );
    await context.close();
  }

  // 5. Keys on a computer (M123, PHASE_CONSOLE_SPEC 11.6): the step bar's 1–4 and Space do
  //    nothing on the console; W / S work the main sheet as always.
  {
    const { context, page } = await openPage(
      wide,
      'm79 keys',
      '?m=exercise&ex=leave-berth&step=1&debug=1',
      { testClock: true },
    );
    await start(page);
    await page.evaluate(() => document.activeElement?.blur());
    await shot(page, 'm79-wide-leave-step1');
    const lines = (await read(page)).lines;
    await page.keyboard.press('1');
    await page.keyboard.press('Space');
    await page.waitForTimeout(300);
    const lines2 = (await read(page)).lines;
    const before = (await read(page)).controls.ctl_mainsheet;
    await page.keyboard.press('KeyW');
    const after = (await read(page)).controls.ctl_mainsheet;
    check(
      'keys on the console: 1 and Space do nothing, W hauls the main sheet',
      JSON.stringify(lines) === JSON.stringify(lines2) && after < before,
      `lines ${lines} → ${lines2}, main ${before} → ${after}`,
    );
    await context.close();
  }

  // 5b/5c. The console (M123, PHASE_CONSOLE_SPEC 11.5): there is no step bar on a computer or
  //     tablet; the chip row and the mini-map stay where they were before Start.
  for (const size of [viewports[1], { name: 'big-2200x1000', width: 2200, height: 1000 }]) {
    const { context, page } = await openPage(
      size,
      `m79 console ${size.name}`,
      '?m=exercise&ex=points-of-sail&step=1&debug=1',
      { testClock: true },
    );
    const bottoms = () =>
      page.evaluate(() => {
        const rect = (node) => {
          if (!node || node.hidden || node.offsetParent === null) return null;
          const r = node.getBoundingClientRect();
          return { l: Math.round(r.left), t: Math.round(r.top) };
        };
        const chips = [...document.querySelectorAll('.view-bottom > *')].map(rect).filter(Boolean);
        return {
          mini: rect(document.querySelector('[data-testid="mini-map"]')),
          chipTop: chips.length ? Math.min(...chips.map((c) => c.t)) : null,
          bar: rect(document.querySelector('[data-testid="exercise-bar"]')),
        };
      });
    const before = await bottoms();
    await start(page);
    await page.waitForTimeout(500);
    const after = await bottoms();
    check(
      `console ${size.name}: no step bar, the chip row and the mini-map stay at the bottom`,
      after.bar === null &&
        JSON.stringify(before.mini) === JSON.stringify(after.mini) &&
        before.chipTop === after.chipTop,
      `before ${JSON.stringify(before)}, after ${JSON.stringify(after)}`,
    );
    await shot(page, `m79-${size.name}-console`);
    await context.close();
  }

  // 6. All controls opens the step's section; the Russian bar fits.
  {
    const { context, page } = await openPage(
      phone,
      'm79 all controls',
      '?m=exercise&ex=points-of-sail&step=1&debug=1',
      { testClock: true },
    );
    await start(page);
    await tid(page, 'exercise-bar-all').click();
    await page.waitForTimeout(400);
    const open = await page.evaluate(() =>
      document.querySelector('[data-testid="section-ropes"]')?.getAttribute('data-open'),
    );
    const hidden = await tid(page, 'exercise-bar').isHidden();
    await setSheet(page, 'peek');
    await page.waitForTimeout(300);
    const back = await tid(page, 'exercise-bar').isVisible();
    check(
      'All controls opens the section; the bar comes back at peek',
      open === 'true' && hidden && back,
      `ropes open ${open}, bar hidden ${hidden}, back ${back}`,
    );
    await context.close();
  }
  {
    const { context, page } = await openPage(
      phone,
      'm79 russian',
      '?m=exercise&ex=points-of-sail&lang=ru&step=1&debug=1',
      { testClock: true },
    );
    await start(page);
    const fits = () =>
      page.evaluate(() => {
        const bar = document.querySelector('[data-testid="exercise-bar"]');
        const wide = [...bar.querySelectorAll('*')].filter(
          (n) => n.scrollWidth > n.clientWidth + 1,
        );
        return {
          page: document.documentElement.scrollWidth > window.innerWidth + 1,
          wide: wide.map((n) => `${n.tagName}.${n.className}`),
        };
      });
    // Step 3 has the most controls: the autopilot and both sheets. Each is looked at in turn.
    await setControl(page, 'ctl_mainsheet', 12);
    await untilPast(page, 0, POS_LIMITS_S[0]);
    await tap(page, 'bar-ap-port', 2);
    await setControl(page, 'ctl_mainsheet', 25);
    const { r } = await untilPast(page, 1, POS_LIMITS_S[1]);
    const seen = [];
    for (const id of ['bar-ap-port', 'bar-ctl_mainsheet-less', 'bar-ctl_jib_sheet-less']) {
      await showBarControl(page, id);
      seen.push({ id, shown: await tid(page, id).isVisible(), ...(await fits()) });
    }
    await shot(page, 'm79-phone-pos-step3-ru');
    check(
      'Russian bar fits, each control of points of sail step 3',
      r.step === 2 && seen.every((s) => s.shown && !s.page && s.wide.length === 0),
      `step ${r.step}: ${JSON.stringify(seen)}`,
    );
    await context.close();
  }
}
