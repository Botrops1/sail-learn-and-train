// M133 (Parking at anchor or on a buoy, PHASE_GOAL_SPEC 9.6): the approach to the anchor's place
// and to the buoy, and the captain's words while the chain runs out under a finger on the unfolded
// harbour gear. The rules and whole sails until she is parked are unit tests
// (tests/captainAdvicePark.test.ts, tests/captainAdviceReal.test.ts). Not for upright phones (owner).
import path from 'node:path';
import { holdWindlass } from './ui.mjs';

const BAY = '?pl=bay&pn=10&hdg=270&wd=-90&ws=10';
const FOLD = 'foldable-820x1000';
const WIDE = 'desktop-1440x900';
const viewports = [FOLD, WIDE];

export const M133_SCENES = [
  { name: 'goal-anchor', query: `${BAY}&pe=-1500&go=bay-anchor`, viewports, ciSize: FOLD },
  { name: 'goal-buoy', query: `${BAY}&pe=-1380&go=bay-buoy`, viewports, ciSize: FOLD },
];

export async function liveM133Checks({ openPage, viewports: sizes, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M133 ${what}: ${detail}`);
    console.log(`live M133 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const fold = sizes.find((v) => v.name === FOLD) ?? sizes[0];
  const { context, page } = await openPage(
    fold,
    'm133 anchor',
    `${BAY}&pe=-1557.5&bs=0&go=bay-anchor&tx=4&detail=low&debug=1`,
    { testClock: true, touch: true },
  );
  const text = page.getByTestId('captain-text');
  await page.waitForTimeout(500);
  const first = await text.innerText();
  check('over the place he asks for the anchor', first.includes('Let the anchor down'), first);

  await page.getByTestId('harbour-toggle').tap();
  await page.waitForTimeout(500);
  await holdWindlass(page, 'down', 9000);
  const second = await text.innerText();
  check('on the bottom: more chain, in metres', /until \d+ m/.test(second), second);
  await page.screenshot({ path: path.join(outDir, `${prefix}live-m133-chain.png`) });
  await context.close();
}
