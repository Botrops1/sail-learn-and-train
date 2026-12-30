// M27 (modes and sections): scenes and live checks for scripts/shots.mjs (PHASE5_SPEC 8.9).
// Labels contain "m27", so openPage adds nothing: the app opens as it does without a link
// (Sailing, Coastal waves, the clock chip shown).
import { auditPage } from './a11y-audit.mjs';
import { readEntry, setMode, showSection, tabNow, waitForLink } from './ui.mjs';

const BOAT = '?wd=60&ws=12';
export const M27_SCENES = [
  { name: 'learn-mode', query: `?m=learn${BOAT.replace('?', '&')}` },
  {
    name: 'easy-peek-selected',
    query: `?sel=rope_mainsheet${BOAT.replace('?', '&')}`,
    sheet: 'peek',
  },
];

export async function liveM27Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M27 ${what}: ${detail}`);
    console.log(`live M27 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const [phone, , desktop] = viewports;
  // M170: the place shows what the learner is doing.
  const chipLabel = async (page) =>
    ({ boat: 'Learn', practise: 'Exercise', settings: 'Settings' })[await tabNow(page)] ?? 'Sail';
  const dataOpen = (page, id) => page.getByTestId(`section-${id}`).getAttribute('data-open');
  const learnName = async (page) => (await page.getByTestId('learn-name').innerText()).trim();

  // 2. Learn mode: first and open; the link; an entry; back to Easy drops m and learn.
  {
    const { context, page } = await openPage(phone, 'm27 learn mode', BOAT);
    await setMode(page, 'learn');
    await waitForLink(page, ['&m=learn']);
    check(
      'Boat opens its section',
      (await dataOpen(page, 'learn')) === 'true',
      String(await dataOpen(page, 'learn')),
    );
    await showSection(page, 'learn');
    await page.getByTestId('learn-group-ropes').evaluate((node) => {
      node.open = true;
    });
    await readEntry(page, 'learn-entry-rope_vang');
    await waitForLink(page, ['learn=rope_vang']);
    await setMode(page, 'easy');
    await waitForLink(page, [], ['&m=', 'learn=']);
    await setMode(page, 'learn');
    await page.getByTestId('learn-name').waitFor({ state: 'visible' });
    check('the Vang entry shows again', (await learnName(page)) === 'Vang', await learnName(page));
    await context.close();
  }

  // 4. Old links.
  {
    const open = async (query, label) => openPage(phone, `m27 old ${label}`, query);
    let opened = await open('?learn=term_north', 'learn');
    await opened.page.waitForTimeout(500);
    check(
      '?learn= opens Learn mode',
      (await chipLabel(opened.page)) === 'Learn',
      await chipLabel(opened.page),
    );
    check(
      '"North" shows',
      (await learnName(opened.page)) === 'North',
      await learnName(opened.page),
    );
    await opened.context.close();

    opened = await open('?learn=rope_vang&mode=realistic', 'both');
    await opened.page.waitForTimeout(500);
    check(
      'learn= wins: Learn mode',
      (await chipLabel(opened.page)) === 'Learn',
      await chipLabel(opened.page),
    );
    await opened.context.close();
  }

  // 5. Show me in Learn mode, then Back.
  {
    const { context, page } = await openPage(phone, 'm27 show me', '?m=learn&learn=rope_vang');
    await page.waitForTimeout(500);
    // The boat's speed (`bs`) and the rudder (`rd`, the autopilot moves it) change all the time:
    // compare the rest of the link.
    const link = () => page.evaluate(() => window.location.search.replace(/&(bs|rd)=[^&]*/g, ''));
    const before = await link();
    await page.getByTestId('learn-show-me').click();
    await page.waitForTimeout(800);
    check('the chip still reads Learn', (await chipLabel(page)) === 'Learn', await chipLabel(page));
    await page.goBack();
    await page.waitForTimeout(800);
    const after = await link();
    check('Back returns to the same link', after === before, `${before} | ${after}`);
    check('still Learn', (await chipLabel(page)) === 'Learn', await chipLabel(page));
    await context.close();
  }

  // 5b. Show me after reading an entry in Easy mode's Learn section (review of PR #65): Back
  // returns to the entry.
  {
    const { context, page } = await openPage(phone, 'm27 show me easy', BOAT);
    await page.waitForTimeout(500);
    await showSection(page, 'learn');
    await page.getByTestId('learn-group-ropes').evaluate((node) => {
      node.open = true;
    });
    await readEntry(page, 'learn-entry-rope_vang');
    await page.getByTestId('learn-show-me').click();
    await page.waitForTimeout(800);
    await page.goBack();
    await page.waitForTimeout(800);
    const back = await page.evaluate(() => window.location.search);
    check(
      'Show me from Easy: Back returns to the entry',
      back.includes('m=learn') && back.includes('learn=rope_vang'),
      back,
    );
    check('the Vang entry shows again', (await learnName(page)) === 'Vang', await learnName(page));
    await context.close();
  }

  // 6. More and Try it.
  {
    const { context, page } = await openPage(phone, 'm27 more', '?sel=part_boom&wd=60&ws=12');
    await page.waitForTimeout(500);
    await page.getByTestId('card-more').click();
    await waitForLink(page, ['m=learn', 'learn=part_boom']);
    check('More: Learn mode', (await chipLabel(page)) === 'Learn', await chipLabel(page));
    check('the Boom entry shows', (await learnName(page)) === 'Boom', await learnName(page));
    await context.close();
  }

  // 11. Accessibility.
  {
    let opened = await openPage(phone, 'm27 a11y learn', '?m=learn&learn=rope_vang&wd=60&ws=12');
    await opened.page.waitForTimeout(500);
    problems.push(...(await auditPage(opened.page, 'm27 learn entry')));
    await opened.context.close();

    opened = await openPage(desktop, 'm27 a11y desktop', BOAT);
    await opened.page.waitForTimeout(500);
    problems.push(...(await auditPage(opened.page, 'm27 easy, desktop')));
    await opened.context.close();
  }
}
