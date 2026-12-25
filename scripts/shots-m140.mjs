// M140 (Wind on the water, PHASE_DESKTOP_SPEC 9): a scene per camera view and live checks for
// scripts/shots.mjs, group m101 (GROUP_ALIASES), on the test clock. The angles are unit tests
// (tests/windRose.test.ts); here that the ring is drawn where it belongs and can be switched off.
import { showSection } from './ui.mjs';

const DESKTOP = 'desktop-1440x900';
const FOLDABLE = 'foldable-820x1000';
const PHONE = 'phone-390x844';
const REACH = '?mode=easy&ms=30&js=30&wd=60&ws=14&hdg=0&ap=wind&sea=flat';

export const M140_SCENES = ['top', 'side-port', 'side-starboard', 'bow', 'helm'].map((cam) => ({
  name: `ring-${cam}`,
  query: `${REACH}&cam=${cam}`,
  waitMs: 1500,
  viewports: cam === 'top' ? [DESKTOP, FOLDABLE] : [DESKTOP],
  ciSize: DESKTOP,
}));

export async function liveM140Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M140 ${what}: ${detail}`);
    console.log(`live M140 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const size = (name) => viewports.find((v) => v.name === name);
  const ring = (page) => page.evaluate(() => window.__sailDebug.windRose());
  const link = `${REACH}&cam=top&debug=1`;

  {
    const { context, page } = await openPage(size(DESKTOP), 'm140 ring', link, { testClock: true });
    await page.waitForTimeout(300);
    const before = await ring(page);
    // Ten degrees at a time towards the beam: the ring stays with the wind, another course lights.
    for (let i = 0; i < 4; i += 1) await page.getByTestId('autopilot-turn--10').click();
    await page.waitForTimeout(15000);
    const after = await ring(page);
    check(
      'the ring turns with the wind as she bears away, and another course lights up',
      before?.lit === 'close_reach' && after?.lit === 'beam_reach' && after.side === 'starboard',
      JSON.stringify({ before, after }),
    );

    await page.getByTestId('camera-chip').click();
    await page.getByTestId('camera-rose').click();
    await page.waitForTimeout(100);
    const off = await ring(page);
    await page.getByTestId('camera-rose').click();
    await page.waitForTimeout(100);
    const on = await ring(page);
    check(
      'the switch in the camera menu hides the ring and brings it back',
      off === null && on !== null,
      JSON.stringify({ off, on }),
    );
    await context.close();
  }

  {
    // Held still there is no ring and the view is close; sailing on, the camera makes room for it.
    const held = `${link}&held=1`;
    const { context, page } = await openPage(size(DESKTOP), 'm140 held', held, { testClock: true });
    await page.waitForTimeout(1500);
    const height = () => page.evaluate(() => window.__sailDebug.cameraPose().position[1]);
    const before = { ring: await ring(page), height: await height() };
    await showSection(page, 'conditions');
    await page.getByTestId('boat-mode').getByText('Sailing', { exact: true }).click();
    await page.waitForTimeout(4000);
    const after = { ring: await ring(page), height: await height() };
    check(
      'held still in the Top view: the camera steps back when she sails on and the ring comes',
      before.ring === null && after.ring !== null && after.height > before.height * 1.2,
      JSON.stringify({ before, after }),
    );
    await context.close();
  }

  const cases = [
    ['Realistic ropes: off at first', DESKTOP, link.replace('mode=easy', 'mode=realistic')],
    ['the phone: no ring', PHONE, link],
  ];
  for (const [what, viewport, query] of cases) {
    const { context, page } = await openPage(size(viewport), `m140 ${what}`, query, {
      testClock: true,
    });
    await page.waitForTimeout(300);
    const shown = await ring(page);
    check(what, shown === null, JSON.stringify(shown));
    await context.close();
  }
}
