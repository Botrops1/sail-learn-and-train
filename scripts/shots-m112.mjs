// M112 (The captain walks): live checks for scripts/shots.mjs (PHASE_PEOPLE_SPEC 8.7). Joins the
// m17 group, on the test clock. The route, the facing and the refusals are unit tests
// (tests/people.test.ts, tests/realistic.test.ts); here only the real page: the walk in the 3D
// view, the panel's line and the taps. No scenes: a scene cannot wait in the middle of a walk.
import path from 'node:path';
import { waitForLink, lowDetail } from './ui.mjs';

export const M112_SCENES = [];

/** The autopilot holds the wind at 60° over starboard, so the windward side is starboard throughout. */
const W = '?mode=realistic&st=port&wd=60&ws=10&ms=40&js=60&ap=wind&apt=60&sea=flat&cam=top&debug=1';

export async function liveM112Checks({ openPage, viewports, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M112 ${what}: ${detail}`);
    console.log(`live M112 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const desktop = lowDetail(viewports[2]);
  const shot = (page, name) => page.screenshot({ path: path.join(outDir, `${prefix}${name}.png`) });
  const captain = (page) => page.evaluate(() => window.__sailDebug.captain());
  const near = (a, b) => Math.abs(a - b) <= 0.01;
  const walkTo = (page, station) => page.getByTestId(`station-walk-${station}`).click();
  /** Waits until the walk is over (at most 6 s of app time). */
  const arrived = async (page) => {
    for (let i = 0; i < 24; i += 1) {
      if ((await captain(page))?.pose === 'stand') return true;
      await page.waitForTimeout(250);
    }
    return false;
  };

  // Port to starboard: the walk shows, he arrives, and the link has the station. Then turned back
  // on the way: he goes on walking and ends where he came from.
  {
    const { context, page } = await openPage(desktop, 'm112 walk', W, { testClock: true });
    await page.waitForTimeout(800);
    await walkTo(page, 'starboard');
    await page.waitForTimeout(300);
    const walking = await captain(page);
    await shot(page, 'm112-walking');
    const over = await arrived(page);
    const link = await waitForLink(page, ['st=starboard']);
    const there = await captain(page);
    check(
      'the walk to starboard: he walks, then stands at the winch',
      walking?.pose === 'walk' && over && there.z > 0.9 && link.includes('st=starboard'),
      JSON.stringify({ walking, there, link }),
    );
    await walkTo(page, 'port');
    await page.waitForTimeout(400);
    await walkTo(page, 'starboard');
    await page.waitForTimeout(100);
    const turned = await captain(page);
    const back = await arrived(page);
    const end = await captain(page);
    check(
      'turned back on the way: still walking, then at the starboard winch again',
      turned?.pose === 'walk' && back && near(end.x, there.x) && near(end.z, there.z),
      JSON.stringify({ turned, end }),
    );
    await context.close();
  }
}
