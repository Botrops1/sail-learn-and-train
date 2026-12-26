// M144 (Close-up of anchor and winch, PHASE_PRACTISE_SPEC 7): scenes and live checks for
// scripts/shots.mjs, group m103 (GROUP_ALIASES), on the test clock. What is shown and said is a unit
// test (tests/closeUp.test.ts); here that both pictures are drawn and the view behind them stays
// as it was.
const DESKTOP = 'desktop-1440x900';
const SET =
  '?mode=easy&wd=90&ws=15&pl=bay&pe=-1640&pn=0&hdg=90&mf=0&jf=0&an=34&ax=-1606,0&as=1&detail=low&sea=flat';
const WINCH =
  '?mode=realistic&wd=60&ws=14&hdg=0&ms=30&mf=100&js=30&wsb=a5.3.t&st=starboard&ap=wind&detail=low&sea=flat';

export const M144_SCENES = [
  {
    name: 'anchor',
    query: SET,
    waitMs: 3000,
    viewports: [DESKTOP],
    ciSize: DESKTOP,
    closeUp: true,
  },
];

export async function liveM144Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M144 ${what}: ${detail}`);
    console.log(`live M144 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const open = (label, query) =>
    openPage(
      viewports.find((v) => v.name === DESKTOP),
      `m144 ${label}`,
      query,
      { testClock: true, closeUp: true },
    );
  /** What the window shows and says, how many colours it has, and the share of sand in it. */
  const look = (page) =>
    page.evaluate(() => {
      const root = document.querySelector('[data-testid="close-up"]');
      if (root.getBoundingClientRect().width === 0) return { open: false };
      const picture = root.querySelector('canvas');
      // Read from a copy: Chromium warns when the app's own picture is read more than once.
      const { width, height } = picture;
      const copy = Object.assign(document.createElement('canvas'), { width, height });
      const context = copy.getContext('2d', { willReadFrequently: true });
      context.drawImage(picture, 0, 0);
      const { data } = context.getImageData(0, 0, width, height);
      const colours = new Set();
      let sand = 0;
      let seen = 0;
      for (let i = 0; i < data.length; i += 4 * 97) {
        const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
        colours.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
        seen += 1;
        if (r > b + 25 && r >= g) sand += 1;
      }
      const line = root.querySelector('[data-testid="close-up-line"]');
      return {
        open: true,
        shows: picture.dataset.shows,
        says: root.dataset.says,
        colours: colours.size,
        sand: sand / seen,
        swap: !document.querySelector('[data-testid="close-up-swap"]').hidden,
        cut: line.scrollHeight > line.clientHeight + 1,
        line: line.textContent,
      };
    });

  {
    const { context, page } = await open('anchor', SET);
    await page.waitForTimeout(2500);
    const seen = await look(page);
    check(
      'at anchor: the anchor on the sand under water, and that it holds',
      seen.open &&
        seen.shows === 'anchor' &&
        seen.says === 'holds' &&
        seen.colours > 8 &&
        seen.sand > 0.25 &&
        !seen.swap &&
        !seen.cut,
      JSON.stringify(seen),
    );
    await context.close();
  }

  const { context, page } = await open('winch', WINCH);
  await page.waitForTimeout(500);
  // In Realistic it is closed until the learner opens it.
  await page.keyboard.press('v');
  await page.waitForTimeout(1000);
  const before = await look(page);
  await page.getByTestId('close-up-winch').click();
  await page.waitForTimeout(500);
  const seen = await look(page);
  check(
    'Realistic at the winch: a click on "Winch" shows it, with the rope and its turns',
    before.open &&
      seen.shows === 'winch' &&
      seen.colours > 8 &&
      /3 × round the drum/.test(seen.line) &&
      seen.swap &&
      !seen.cut,
    JSON.stringify({ before: before.shows, ...seen }),
  );
  await page.getByTestId('close-up-swap').click();
  await page.waitForTimeout(2500);
  const swapped = await look(page);
  await page.getByTestId('close-up-swap').click();
  await page.waitForTimeout(2500);
  const back = await look(page);
  check(
    'the winch changes places with the view and back',
    swapped.shows === 'home' && back.shows === 'winch',
    JSON.stringify({ swapped: swapped.shows, back: back.shows }),
  );
  await context.close();
}
