// M131 (The captain's advice, PHASE_GOAL_SPEC 7.8): the speech bubble: its text, its place beside
// the captain, clear of every control, folding, the switch, Realistic, and the drawer. The rules
// and whole sails by them are unit tests (tests/captainAdvice.test.ts, tests/bubblePlace.test.ts).
import path from 'node:path';
import { setCamera, setMode, setSheet, showSection, waitForLink } from './ui.mjs';

const UPWIND = '?wd=0&ws=12&hdg=50&go=sea';
const PHONE = 'phone-390x844';
const WIDE = 'desktop-1440x900';
const viewports = [PHONE, WIDE];

export const M131_SCENES = [
  { name: 'captain-tack', query: UPWIND, viewports },
  { name: 'captain-helm', query: `${UPWIND}&cam=helm`, viewports },
  { name: 'captain-map', query: `${UPWIND}&cam=map`, viewports },
];

/** The controls the bubble may not touch, by their shown boxes. */
const CONTROLS =
  '.time-bar, .view-bottom > *, .mini-map, .info-card, .chip-card, .rig-alerts > *, .helm-views, .instrument-strip, .top-right, .console, .console-menu, .console-drawer, .map-wind-box, .map-orient-group, .map-pick, .map-zoom, .map-hint, .map-recentre, .sheet';

/** The bubble's box, the head it points at, its tail's tip, and the controls it overlaps. */
export const look = (page) =>
  page.evaluate((selector) => {
    const bubble = document.querySelector('[data-testid="captain-bubble"]');
    const box = bubble.getBoundingClientRect();
    const covers = [...document.querySelectorAll(selector)]
      .filter((node) => {
        const r = node.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.height > 0 &&
          getComputedStyle(node).visibility !== 'hidden' &&
          r.left < box.right &&
          r.right > box.left &&
          r.top < box.bottom &&
          r.bottom > box.top
        );
      })
      .map((node) => node.dataset.testid ?? node.className);
    const side = bubble.dataset.tail ?? null;
    const along = parseFloat(bubble.style.getPropertyValue('--tail-at'));
    const tips = {
      bottom: { x: box.left + along, y: box.bottom + 12 },
      left: { x: box.left - 12, y: box.top + along },
      right: { x: box.right + 12, y: box.top + along },
    };
    const canvas = document.querySelector('.scene-canvas').getBoundingClientRect();
    const head = window.__sailDebug?.captainPoint() ?? null;
    return {
      side,
      covers,
      box: [box.left, box.top, box.right, box.bottom].map(Math.round),
      gap:
        side && head
          ? Math.round(
              Math.hypot(tips[side].x - canvas.left - head.x, tips[side].y - canvas.top - head.y),
            )
          : null,
    };
  }, CONTROLS);

export async function liveM131Checks({ openPage, viewports: all, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M131 ${what}: ${detail}`);
    console.log(`live M131 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const phone = all.find((v) => v.name === PHONE) ?? all[0];
  const wide = all.find((v) => v.name === WIDE) ?? all[0];
  const shot = (page, name) =>
    page.screenshot({ path: path.join(outDir, `${prefix}live-m131-${name}.png`) });

  {
    const { context, page } = await openPage(phone, 'm131 phone', `${UPWIND}&debug=1`);
    const bubble = page.getByTestId('captain-bubble');
    const text = page.getByTestId('captain-text');
    const why = page.getByTestId('captain-why');
    await page.waitForTimeout(2000);
    const first = await text.innerText();
    const side = await look(page);
    check(
      'an instruction with its reason and the goal, clear of every control',
      first.length > 5 &&
        (await why.innerText()).length > 5 &&
        (await page.getByTestId('captain-goal').innerText()).startsWith('Out at sea, north · ') &&
        side.covers.length === 0,
      `${first} ${JSON.stringify(side)}`,
    );
    check(
      'the tail ends at the captain',
      side.side !== null && side.gap !== null && side.gap <= 40,
      JSON.stringify(side),
    );
    const open = await bubble.boundingBox();
    await bubble.tap();
    await page.waitForTimeout(400);
    const small = await bubble.boundingBox();
    check(
      'a tap folds it to the instruction',
      !(await why.isVisible()) &&
        (await text.isVisible()) &&
        (await bubble.getAttribute('aria-expanded')) === 'false' &&
        small.height < open.height &&
        small.height >= 44,
      `${Math.round(open.height)} px, then ${Math.round(small.height)} px`,
    );
    await bubble.tap();
    await page.waitForTimeout(100);
    check('and a tap opens it', await why.isVisible(), await why.innerText());

    // At the wheel and on the map he is out of the picture: docked, and still on no button.
    for (const [preset, wait] of [
      ['helm', 1500],
      ['map', 800],
    ]) {
      await setCamera(page, preset);
      await page.waitForTimeout(wait);
      const docked = await look(page);
      check(
        `${preset}: docked, clear of every button`,
        docked.side === null && docked.covers.length === 0,
        JSON.stringify(docked),
      );
      await shot(page, preset);
    }
    await setCamera(page, 'side-port');

    // The sheet put away: there is more room.
    await setSheet(page, 'peek');
    await page.waitForTimeout(1500);
    const peek = await look(page);
    check('with the sheet put away', peek.covers.length === 0, JSON.stringify(peek));
    await shot(page, 'peek');

    await setMode(page, 'realistic');
    await page.waitForTimeout(3000);
    const real = await text.innerText();
    check('Realistic: no per cent', real.length > 5 && !real.includes('%'), real);

    await page.getByTestId('panel-tab-mode').tap();
    await page.getByTestId('goal-captain').scrollIntoViewIfNeeded();
    await page.getByTestId('goal-captain').tap();
    await waitForLink(page, ['go=sea', 'ca=0']);
    await page.waitForTimeout(100);
    check('the switch hides him', !(await bubble.isVisible()), 'ca=0');
    await page.getByTestId('goal-captain').tap();
    await waitForLink(page, ['go=sea'], ['ca=']);
    await page.waitForTimeout(100);
    check('and brings him back', await bubble.isVisible(), 'no ca');
    await context.close();
  }

  {
    const { context, page } = await openPage(wide, 'm131 console', `${UPWIND}&debug=1`);
    await page.waitForTimeout(1500);
    const before = await look(page);
    check(
      'the computer: beside him, clear of the console',
      before.side !== null && before.gap <= 40 && before.covers.length === 0,
      JSON.stringify(before),
    );
    await showSection(page, 'goal');
    await page.waitForTimeout(1500);
    const beside = await look(page);
    check('the drawer stays clear', beside.covers.length === 0, JSON.stringify(beside));
    await shot(page, 'drawer');
    await context.close();
  }
}
