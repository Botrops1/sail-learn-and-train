// M132 (Round land and shallows, PHASE_GOAL_SPEC 8.7): the way out of the Trogir marina and round
// land on the water and on the map, the planning text, letting go of a line by the captain's
// advice, and the bubble beside the unfolded harbour gear. The way itself and whole sails by it are
// unit tests (tests/route.test.ts, tests/captainAdviceReal.test.ts). Not for upright phones (owner).
import path from 'node:path';
import { lineAction, waitForLink } from './ui.mjs';

const ACI = '?ar=trogir&pl=aci&wd=60&ws=10';
const FOLD = 'foldable-820x1000';
const WIDE = 'desktop-1440x900';
const viewports = [FOLD, WIDE];

export const M132_SCENES = [
  { name: 'goal-aci', query: `${ACI}&go=necujam`, viewports, ciSize: FOLD },
  {
    name: 'goal-necujam-map',
    query: `${ACI}&go=necujam&cam=map`,
    viewports,
    ciSize: FOLD,
    click: Array(8).fill('map-zoom-out'),
  },
];

/** Whether two boxes on the page overlap. */
const touches = (page, a, b) =>
  page.evaluate(
    ([first, second]) => {
      const box = (selector) => document.querySelector(selector).getBoundingClientRect();
      const [p, q] = [box(first), box(second)];
      return p.left < q.right && p.right > q.left && p.top < q.bottom && p.bottom > q.top;
    },
    [a, b],
  );

export async function liveM132Checks({ openPage, viewports: sizes, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M132 ${what}: ${detail}`);
    console.log(`live M132 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const fold = sizes.find((v) => v.name === FOLD) ?? sizes[0];
  const { context, page } = await openPage(fold, 'm132 marina', `${ACI}&detail=low&debug=1`, {
    testClock: true,
    touch: true,
  });
  const text = page.getByTestId('captain-text');
  await page.getByTestId('menu-goal').tap();
  await page.getByTestId('goal-necujam').scrollIntoViewIfNeeded();
  await page.getByTestId('goal-necujam').tap();
  await page.waitForTimeout(500);
  const status = await page.getByTestId('goal-status').innerText();
  check('a goal behind land: a way and its distance', /Nečujam.* nm to go/.test(status), status);
  await waitForLink(page, ['go=necujam']);
  await page.getByTestId('drawer-close').tap();
  await page.waitForTimeout(500);
  const first = await text.innerText();
  check('tied up he starts with the lazy line', first.includes('lazy line'), first);

  await page.getByTestId('harbour-toggle').tap();
  await page.waitForTimeout(1000);
  check(
    'the bubble keeps clear of the unfolded harbour gear',
    !(await touches(page, '[data-testid="captain-bubble"]', '.harbour-content')),
    'side by side',
  );
  await page.screenshot({ path: path.join(outDir, `${prefix}live-m132-harbour.png`) });
  await lineAction(page, 'll', 'letGo');
  await page.waitForTimeout(3000);
  const second = await text.innerText();
  check('let go there, he names the next line', second.includes('port (left) stern'), second);
  await context.close();
}
