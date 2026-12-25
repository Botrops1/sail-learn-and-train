// M131 (The captain's advice, PHASE_GOAL_SPEC 7.8): the speech bubble: its text, its place beside
// the captain, clear of every control, folding, the switch, Realistic, and the drawer. The rules
// and whole sails by them are unit tests (tests/captainAdvice.test.ts, tests/bubblePlace.test.ts).
// Live on a landscape tablet with touch, the scenes on a computer and a foldable: not made for
// upright phones (owner).
import path from 'node:path';
import { setCamera, setMode, showSection, waitForLink } from './ui.mjs';

const UPWIND = '?wd=0&ws=12&hdg=50&go=sea';
const FOLDABLE = 'foldable-820x1000';
const WIDE = 'desktop-1440x900';
const TABLET = { name: 'tablet-1180x820', width: 1180, height: 820 };
/** So low that only the smallest bubble fits. */
const LOW = { name: 'low-900x420', width: 900, height: 420 };
const viewports = [FOLDABLE, WIDE];

export const M131_SCENES = [
  { name: 'captain-tack', query: UPWIND, viewports, ciSize: FOLDABLE },
  { name: 'captain-helm', query: `${UPWIND}&cam=helm`, viewports, ciSize: FOLDABLE },
  { name: 'captain-map', query: `${UPWIND}&cam=map`, viewports, ciSize: FOLDABLE },
];

/** The controls the bubble may not touch, by their shown boxes. */
const CONTROLS =
  '.time-bar, .view-bottom > *, .mini-map, .info-card, .chip-card, .rig-alerts > *, .helm-views, .instrument-strip, .top-right, .console, .console-menu, .console-drawer, .map-wind-box, .map-orient-group, .map-pick, .map-zoom, .map-hint, .map-recentre, .calm-card, .sheet';

/** The bubble's box, the head it points at, its tail's tip, and the controls it overlaps. */
const look = (page) =>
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

export async function liveM131Checks({ openPage, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M131 ${what}: ${detail}`);
    console.log(`live M131 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const shot = (page, name) =>
    page.screenshot({ path: path.join(outDir, `${prefix}live-m131-${name}.png`) });
  const beside = (at) => at.side !== null && at.gap !== null && at.gap <= 40;

  {
    const { context, page } = await openPage(
      TABLET,
      'm131 tablet',
      `${UPWIND}&detail=low&debug=1`,
      {
        testClock: true,
        touch: true,
      },
    );
    const bubble = page.getByTestId('captain-bubble');
    const text = page.getByTestId('captain-text');
    const why = page.getByTestId('captain-why');
    await page.waitForTimeout(1000);
    const first = await text.innerText();
    const side = await look(page);
    check(
      'an instruction with its reason and the goal, its tail at the captain, on no control',
      first.length > 5 &&
        (await why.innerText()).length > 5 &&
        (await page.getByTestId('captain-goal').innerText()).startsWith('Out at sea, north · ') &&
        beside(side) &&
        side.covers.length === 0,
      `${first} ${JSON.stringify(side)}`,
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
    for (const preset of ['helm', 'map']) {
      await setCamera(page, preset);
      await page.waitForTimeout(700);
      const docked = await look(page);
      check(
        `${preset}: docked, clear of every button`,
        docked.side === null && docked.covers.length === 0,
        JSON.stringify(docked),
      );
      await shot(page, preset);
    }
    await setCamera(page, 'side-port');
    await setMode(page, 'realistic');
    await page.waitForTimeout(300);
    const real = await text.innerText();
    check('Realistic: no per cent', real.length > 5 && !real.includes('%'), real);

    await showSection(page, 'goal');
    await page.waitForTimeout(700);
    const drawer = await look(page);
    check('the open drawer stays clear', drawer.covers.length === 0, JSON.stringify(drawer));
    await shot(page, 'drawer');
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

  // Where only the instruction fits, a tap shows the reason in its place.
  {
    const { context, page } = await openPage(LOW, 'm131 low', `${UPWIND}&detail=low`, {
      testClock: true,
      touch: true,
    });
    const bubble = page.getByTestId('captain-bubble');
    await page.waitForTimeout(1000);
    const seen = async () => ({
      size: await bubble.getAttribute('data-size'),
      text: await page.getByTestId('captain-text').isVisible(),
      why: await page.getByTestId('captain-why').isVisible(),
      expanded: await bubble.getAttribute('aria-expanded'),
    });
    const states = [await seen()];
    for (let i = 0; i < 2; i += 1) {
      await bubble.tap();
      await page.waitForTimeout(400);
      states.push(await seen());
    }
    const instruction = { size: 'short', text: true, why: false, expanded: 'false' };
    const reason = { size: 'short', text: false, why: true, expanded: 'true' };
    check(
      'smallest size: a tap shows the reason instead, another the instruction',
      JSON.stringify(states) === JSON.stringify([instruction, reason, instruction]),
      JSON.stringify(states),
    );
    await context.close();
  }
}
