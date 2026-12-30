// M170 (three places on the phone, PHASE_PHONE_SPEC section 6): scenes and live checks for
// scripts/shots.mjs, on the test clock, in the group of M51 (the five tabs these places replaced).
// Labels contain "m170", so openPage starts as a link does and adds no `held=1`, `sea`, `clock` or `mm`.
import path from 'node:path';
import { auditPage } from './a11y-audit.mjs';
import { findClipped } from './shots-m23.mjs';
import {
  chooseLanguage,
  choosePlace,
  dragHandle,
  setSheet,
  showSection,
  showTab,
  tabNow,
  waitForLink,
} from './ui.mjs';

const SIDE = '?cam=side-port';

export const M170_SCENES = [
  { name: 'boat', query: `${SIDE}&m=learn`, sheet: 'peek' },
  { name: 'practise', query: SIDE, tab: 'practise' },
  { name: 'sail', query: SIDE, tab: 'sail' },
  { name: 'settings', query: SIDE, tab: 'settings' },
  { name: 'sail-ru', query: `${SIDE}&lang=ru` },
];

export async function liveM170Checks({ openPage, viewports, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M170 ${what}: ${detail}`);
    console.log(`live M170 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const phone = viewports[0];
  const small = { name: 'phone-360x640', width: 360, height: 640 };
  const clock = { testClock: true };
  const tid = (page, id) => page.getByTestId(id);
  const shot = (page, name) => page.screenshot({ path: path.join(outDir, `${prefix}${name}.png`) });
  const sheetAt = (page) => tid(page, 'sheet').getAttribute('data-sheet');
  const dataOpen = (page, id) => tid(page, `section-${id}`).getAttribute('data-open');
  const settled = async (page) => {
    await page.realWaitForTimeout(350);
    await page.waitForTimeout(400);
  };
  const go = async (page, tab) => {
    await tid(page, `panel-tab-${tab}`).click();
    await settled(page);
  };
  const state = async (page) => `${await tabNow(page)} ${await sheetAt(page)}`;

  // 1. The three places: what each opens at, and the mode it brings.
  {
    const { context, page } = await openPage(small, 'm170 places', SIDE, clock);
    const sizes = [];
    for (const id of ['boat', 'practise', 'sail', 'settings']) {
      const box = await tid(page, `panel-tab-${id}`).boundingBox();
      if (!box || box.height < 44 || box.width < 44) sizes.push(`${id} ${JSON.stringify(box)}`);
    }
    for (const id of ['strip-short', 'pause-button']) {
      const box = await tid(page, id).boundingBox();
      if (!box || box.height < 44 || box.width < 44) sizes.push(`${id} ${JSON.stringify(box)}`);
    }
    check(
      'the places, the gear, the top line and Pause are full-size',
      !sizes.length,
      sizes.join(),
    );
    check('a link without a mode opens Sail', (await tabNow(page)) === 'sail', await state(page));
    await go(page, 'boat');
    check('Boat: the boat in view', (await state(page)) === 'boat peek', await state(page));
    await waitForLink(page, ['m=learn']);
    await tid(page, 'quick-read').click();
    await settled(page);
    check(
      'List: the parts',
      (await state(page)) === 'boat half' && (await tid(page, 'learn-groups').isVisible()),
      await state(page),
    );
    await go(page, 'boat');
    check('Boat again: the sheet goes down', (await sheetAt(page)) === 'peek', await state(page));
    await go(page, 'practise');
    await waitForLink(page, ['m=exercise']);
    check(
      'Practise: the list, as tall as it goes',
      (await state(page)) === 'practise full' &&
        (await page.locator('[data-testid^="exercise-item-"]').first().isVisible()),
      await state(page),
    );
    await shot(page, 'm170-phone-practise');
    await go(page, 'sail');
    await waitForLink(page, [], ['&m=']);
    check('Sail: half height', (await state(page)) === 'sail half', await state(page));
    await showSection(page, 'ropes');
    await go(page, 'boat');
    await go(page, 'sail');
    check('Sail opens where it was', (await dataOpen(page, 'ropes')) === 'true', 'Lines');
    await choosePlace(page, 'marina');
    check(
      'at the marina the engine is open first',
      (await tabNow(page)) === 'sail' && (await dataOpen(page, 'engine')) === 'true',
      await state(page),
    );
    await context.close();
  }

  // 2. The bare address opens on Boat (nothing in the link: the welcome is closed first).
  {
    const { context, page } = await openPage(phone, 'm170 bare', '', clock);
    const close = tid(page, 'welcome-close');
    if (await close.isVisible()) await close.click();
    check('the bare address opens on Boat', (await state(page)) === 'boat peek', await state(page));
    await context.close();
  }

  // 3. The top line: speed and wind; a tap shows the rest and the time card's button.
  for (const lang of ['en', 'ru', 'de', 'no']) {
    const { context, page } = await openPage(
      small,
      `m170 top ${lang}`,
      `${SIDE}&lang=${lang}`,
      clock,
    );
    const line = await tid(page, 'view-top').boundingBox();
    check(`${lang}: the top line is one row`, !!line && line.height <= 46, String(line?.height));
    check(
      `${lang}: heading and time are put away`,
      !(await tid(page, 'strip-heading').isVisible()) &&
        !(await tid(page, 'time-open').isVisible()),
      'shown',
    );
    const cut = (await findClipped(page)).filter((text) => /strip|panel-tab|quick/.test(text));
    check(`${lang}: nothing cut in the line and the places`, cut.length === 0, cut.join(' | '));
    await tid(page, 'strip-short').click();
    check(
      `${lang}: a tap shows the rest`,
      (await tid(page, 'strip-heading').isVisible()) && (await tid(page, 'time-open').isVisible()),
      'hidden',
    );
    if (lang === 'en') {
      await shot(page, 'm170-phone-more');
      problems.push(...(await auditPage(page, 'm170 more instruments')));
    }
    await tid(page, 'strip-short').click();
    check(`${lang}: another tap puts it away`, !(await tid(page, 'strip-heading').isVisible()), '');
    await context.close();
  }

  // 4. The gear: the settings, back to where one was, also after a new language.
  {
    const { context, page } = await openPage(phone, 'm170 gear', `${SIDE}&m=learn`, clock);
    await go(page, 'settings');
    check(
      'the gear opens the settings',
      (await state(page)) === 'settings full' && (await tid(page, 'settings-content').isVisible()),
      await state(page),
    );
    await go(page, 'settings');
    check('the gear again goes back', (await state(page)) === 'boat peek', await state(page));
    await go(page, 'settings');
    await chooseLanguage(page, 'ru');
    await page.waitForURL(/lang=ru/);
    await tid(page, 'panel-tab-settings').waitFor();
    check(
      'a new language comes back to them',
      (await tabNow(page)) === 'settings',
      await state(page),
    );
    await context.close();
  }

  // 5. A running exercise has the screen: no places, the lowest sheet is its handle.
  {
    const { context, page } = await openPage(small, 'm170 run', '?ex=points-of-sail&exw=1', clock);
    await showSection(page, 'exercises');
    await tid(page, 'exercise-start').click();
    await settled(page);
    const box = await tid(page, 'sheet').boundingBox();
    check(
      'a run: only the handle is left of the sheet',
      !(await tid(page, 'panel-tab-sail').isVisible()) && !!box && Math.abs(box.height - 27) <= 1,
      String(box?.height),
    );
    check('a run: the autopilot shows', await tid(page, 'strip-short-auto').isVisible(), '');
    await shot(page, 'm170-phone-run');
    await context.close();
  }

  // 5b. The place and the mode agree, whatever opened the place; a held thruster does not drag.
  {
    const { context, page } = await openPage(phone, 'm170 agree', `${SIDE}&m=learn`, clock);
    await tid(page, 'strip-short').click();
    await tid(page, 'strip-main').click();
    await settled(page);
    await waitForLink(page, [], ['&m=']);
    check('the numbers open Conditions, in Sail', (await tabNow(page)) === 'sail', '');
    await go(page, 'boat');
    await tid(page, 'panel-tab-sail').click();
    await choosePlace(page, 'marina');
    await setSheet(page, 'peek');
    const box = await tid(page, 'thruster-bow-quick-port').boundingBox();
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 20, box.y - 4, { steps: 4 });
    const height = (await tid(page, 'sheet').boundingBox()).height;
    await page.mouse.up();
    check('a thruster held with a slipping finger leaves the sheet', height === 140, `${height}`);
    await context.close();
  }

  // 6. Links and the ways there.
  for (const [query, tab, section] of [
    ['?m=learn&learn=rope_vang', 'boat', 'learn'],
    ['?sel=rope_vang', 'sail', 'ropes'],
    ['?m=exercise&ex=tacking', 'practise', 'exercises'],
  ]) {
    const { context, page } = await openPage(phone, `m170 link ${tab}`, query, clock);
    check(
      `${query} opens ${tab}`,
      (await tabNow(page)) === tab && (await dataOpen(page, section)) === 'true',
      await state(page),
    );
    await context.close();
  }

  // 7. The quick row drags the sheet; the arrow keys go through the places; each is accessible.
  {
    const { context, page } = await openPage(phone, 'm170 hands', SIDE, clock);
    await setSheet(page, 'peek');
    await dragHandle(page, -260, 8, 0, 'quick-row');
    check('a drag from the quick row raises the sheet', (await sheetAt(page)) !== 'peek', '');
    await tid(page, 'panel-tab-sail').focus();
    await page.keyboard.press('ArrowLeft');
    await settled(page);
    const focused = await page.evaluate(() => document.activeElement?.dataset.testid ?? null);
    check(
      'ArrowLeft: Practise, focused',
      (await tabNow(page)) === 'practise' && focused === 'panel-tab-practise',
      `${await tabNow(page)} ${focused}`,
    );
    for (const tab of ['boat', 'practise', 'sail', 'settings']) {
      await showTab(page, tab);
      problems.push(...(await auditPage(page, `m170 ${tab}`)));
    }
    await context.close();
  }
}
