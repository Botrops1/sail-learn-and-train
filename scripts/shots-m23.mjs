// M23 (The app in Russian): scenes and live checks for scripts/shots.mjs (PHASE4_SPEC 9.7). Labels
// contain "m23", so openPage adds held=1, sea=flat and clock=0 to queries without them.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { auditPage } from './a11y-audit.mjs';
import { chooseLanguage, closeSettings, openSettings, sectionIds, showSection } from './ui.mjs';

/** Every size, all in Russian; the section is opened by its id. */
export const M23_SCENES = [
  { name: 'ru-ropes', query: '?lang=ru&wd=90&ws=12&sel=rope_vang', waitMs: 800 },
  { name: 'ru-wind', query: '?lang=ru&wd=90&ws=12', section: 'conditions', waitMs: 800 },
  { name: 'ru-settings', query: '?lang=ru&wd=90&ws=12', settings: true, waitMs: 800 },
  { name: 'ru-map', query: '?lang=ru&wd=90&ws=12&cam=map', waitMs: 1000 },
  { name: 'ru-learn', query: '?lang=ru&learn=rope_vang', waitMs: 800 },
  { name: 'ru-realistic', query: '?lang=ru&mode=realistic', waitMs: 800 },
  // `clock=1` is not a link key (it is ignored); its presence only stops openPage adding clock=0.
  { name: 'ru-clock', query: '?lang=ru&clock=1', click: ['clock-chip'], waitMs: 1000 },
];

/** The Latin words allowed on a Russian screen: latin-words.json plus the words of the boat's labels. */
function allowedLatin() {
  const words = JSON.parse(readFileSync('content/lang/latin-words.json', 'utf8')).words;
  const allowed = new Set(words.map((word) => word.toLowerCase()));
  const boat = JSON.parse(readFileSync('content/boat/hanse508.json', 'utf8')).cockpitHardware;
  const labels = [
    ...boat.clutchBanks.flatMap((bank) => bank.clutches.map((clutch) => clutch.label)),
    boat.jibRollClutch.label,
  ];
  for (const label of labels) {
    for (const word of label.match(/[A-Za-zÀ-ÿ&]+/g) ?? []) allowed.add(word.toLowerCase());
  }
  return [...allowed];
}

/** The section titles in Russian (M27: the tabs are sections). */
const SECTION_NAMES = { ropes: 'Концы', conditions: 'Условия', learn: 'Обучение' };

/** Latin runs not in the allowed set and curly quotes, in the visible text of the page. */
export function scanLatin(page) {
  const allowed = allowedLatin();
  return page.evaluate((allowedWords) => {
    const allowedSet = new Set(allowedWords);
    const skip = 'a, input, textarea, [data-testid="build-version"], [data-testid="debug-overlay"]';
    const found = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node.parentElement;
      if (!element || element.closest(skip) || ['SCRIPT', 'STYLE'].includes(element.tagName)) {
        continue;
      }
      if (element.closest('[hidden], [aria-hidden="true"]')) continue;
      if (element.getClientRects().length === 0) continue;
      if (getComputedStyle(element).visibility === 'hidden') continue;
      const text = (node.textContent ?? '').normalize('NFC');
      for (const word of text.match(/[A-Za-zÀ-ÿ&]{2,}/g) ?? []) {
        if (!allowedSet.has(word.toLowerCase())) found.push(`"${word}" in "${text.trim()}"`);
      }
      if (/[“”]/.test(text)) found.push(`curly quote in "${text.trim()}"`);
    }
    return found;
  }, allowed);
}

/** Buttons, segments, section headers and labels whose text is wider than their box. */
export function findClipped(page) {
  return page.evaluate(() => {
    const found = [];
    for (const element of document.querySelectorAll('button, .segment, label')) {
      if (element.closest('[hidden], [aria-hidden="true"], .visually-hidden')) continue;
      if (element.classList.contains('visually-hidden')) continue;
      const rect = element.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      if (element.scrollWidth > element.clientWidth + 1) {
        const name = element.getAttribute('data-testid') ?? element.className;
        found.push(`${element.tagName.toLowerCase()}[${name}] "${element.textContent?.trim()}"`);
      }
    }
    // Text drawn inside a picture (SVG) is cut off at the picture's edge, which scrollWidth
    // cannot see: its box must lie inside the picture's box.
    for (const text of document.querySelectorAll('svg text')) {
      if (text.closest('[hidden], [aria-hidden="true"], .visually-hidden')) continue;
      if (getComputedStyle(text).visibility === 'hidden') continue;
      const svg = text.ownerSVGElement;
      if (!svg) continue;
      const picture = svg.getBoundingClientRect();
      const box = text.getBoundingClientRect();
      if (box.width < 2 || picture.width < 2) continue;
      if (
        box.right > picture.right + 1 ||
        box.left < picture.left - 1 ||
        box.bottom > picture.bottom + 1 ||
        box.top < picture.top - 1
      ) {
        found.push(`svg text "${text.textContent?.trim()}" runs past its picture`);
      }
    }
    return found;
  });
}

export async function liveM23Checks({ openPage, viewports, outDir, prefix, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M23 ${what}: ${detail}`);
    console.log(`live M23 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const [phone] = viewports;
  const shot = (page, name) => page.screenshot({ path: path.join(outDir, `${prefix}${name}.png`) });

  /** The address bar is written 300 ms after a change: poll up to 1 s. */
  const wait = async (page, test, text) => {
    try {
      await page.waitForFunction(test, text, { timeout: 1000 });
      return true;
    } catch {
      return false;
    }
  };
  const has = (page, text) => wait(page, (value) => location.search.includes(value), text);

  const scanText = scanLatin;
  const clipped = findClipped;

  // 1. The Russian page: html lang, the section titles, the language control.
  {
    const { context, page } = await openPage(phone, 'm23 basics', '?lang=ru');
    await page.waitForTimeout(500);
    const lang = await page.evaluate(() => document.documentElement.lang);
    check('html lang is ru', lang === 'ru', lang);
    const titles = {};
    for (const id of Object.keys(SECTION_NAMES)) {
      titles[id] = (
        await page.getByTestId(`section-toggle-${id}`).locator('.section-head-title').innerText()
      ).trim();
    }
    check(
      'the section titles in Russian',
      JSON.stringify(titles) === JSON.stringify(SECTION_NAMES),
      JSON.stringify(titles),
    );
    await openSettings(page);
    const shown = (await page.getByTestId('language-now').innerText()).trim();
    check('the Language button names Русский', shown === 'Русский', shown);
    await context.close();
  }

  // 2 and 3. The Latin scan and the clipping check, in every view.
  {
    const views = [
      ['?lang=ru&wd=90&ws=12', ['settings']],
      ['?lang=ru&wd=90&ws=12&learn=rope_vang', []],
      ['?lang=ru&mode=realistic', []],
      ['?lang=ru&cam=map', []],
    ];
    for (const [query, extra] of views) {
      const { context, page } = await openPage(phone, `m23 scan ${query}`, query);
      await page.waitForTimeout(600);
      // One section is open at a time (M35): each section in turn, then the extras.
      const tabs = [...(await sectionIds(page)), ...extra];
      for (const tab of tabs) {
        if (tab === 'settings') await openSettings(page);
        else await showSection(page, tab);
        await page.waitForTimeout(300);
        const latin = await scanText(page);
        check(
          `Latin scan ${query} ${tab}`,
          latin.length === 0,
          latin.length ? latin.join(' | ') : 'clean',
        );
        const cut = await clipped(page);
        check(
          `nothing clipped ${query} ${tab}`,
          cut.length === 0,
          cut.length ? cut.join(' | ') : 'clean',
        );
        if (tab === 'settings') await closeSettings(page);
      }
      if (query.includes('realistic')) {
        await showSection(page, 'ropes');
        // The Mast and Bow stations have their own drawings and texts; the Helm is its own
        // section since M53 (scanned after the loop).
        for (const station of ['starboard', 'mast', 'bow']) {
          await page.locator(`button.station-button[data-station="${station}"]`).click();
          await page.waitForTimeout(300);
          const latin = await scanText(page);
          check(
            `Latin scan realistic ${station}`,
            latin.length === 0,
            latin.length ? latin.join(' | ') : 'clean',
          );
          const cut = await clipped(page);
          check(
            `nothing clipped realistic ${station}`,
            cut.length === 0,
            cut.length ? cut.join(' | ') : 'clean',
          );
        }
        await showSection(page, 'helm');
        const helmLatin = await scanText(page);
        check(
          'Latin scan realistic helm',
          helmLatin.length === 0,
          helmLatin.length ? helmLatin.join(' | ') : 'clean',
        );
        const helmCut = await clipped(page);
        check(
          'nothing clipped realistic helm',
          helmCut.length === 0,
          helmCut.length ? helmCut.join(' | ') : 'clean',
        );
        await shot(page, 'live-phone-m23-realistic-mast');
      }
      await context.close();
    }
  }

  // 4. The Language control: English and back, each a page reload.
  {
    const { context, page } = await openPage(
      phone,
      'm23 switch to English',
      '?lang=ru&wd=90&ws=12',
    );
    await openSettings(page);
    await chooseLanguage(page, 'en');
    await page.waitForURL((url) => !url.search.includes('lang='), { timeout: 5000 });
    await page.waitForSelector('canvas.scene-canvas', { state: 'attached', timeout: 10_000 });
    const ropeTitle = (
      await page.getByTestId('section-toggle-ropes').locator('.section-head-title').innerText()
    ).trim();
    check(
      'English: no lang in the address bar and the Lines section',
      ropeTitle === 'Lines',
      ropeTitle,
    );
    await openSettings(page);
    await chooseLanguage(page, 'ru');
    await page.waitForURL((url) => url.search.includes('lang=ru'), { timeout: 5000 });
    await page.waitForSelector('canvas.scene-canvas', { state: 'attached', timeout: 10_000 });
    const title = (
      await page.getByTestId('section-toggle-ropes').locator('.section-head-title').innerText()
    ).trim();
    check('Russian again: the section reads Концы', title === 'Концы', title);
    await context.close();
  }

  // 4b. The Language dialog: one button in Settings, a dialog with every language, Norwegian on its own link.
  {
    const { context, page } = await openPage(phone, 'm23 language dialog', '?wd=90&ws=12');
    await openSettings(page);
    check(
      'Settings show one Language button, no row of languages',
      (await page.getByTestId('language-open').count()) === 1 &&
        (await page.locator('[data-testid="settings-page-front"] input[type="radio"]').count()) ===
          0,
      'one button',
    );
    await page.getByTestId('language-open').click();
    const dialog = page.getByTestId('language-dialog');
    await dialog.waitFor({ state: 'visible' });
    const codes = await dialog
      .locator('input[type="radio"]')
      .evaluateAll((nodes) => nodes.map((node) => node.value));
    check(
      'the dialog lists English, German, Norwegian and Russian',
      codes.join() === 'en,de,no,ru',
      codes.join(),
    );
    check(
      'the current language is checked',
      await page.getByTestId('language-en').isChecked(),
      'en',
    );
    await shot(page, 'live-phone-m23-language-dialog');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    const back = await page.evaluate(
      () => document.activeElement?.getAttribute('data-testid') ?? null,
    );
    check(
      'Escape closes the dialog and the button has the focus',
      back === 'language-open',
      String(back),
    );
    await page.getByTestId('language-open').click();
    await dialog.waitFor({ state: 'visible' });
    await page.getByTestId('language-backdrop').click({ position: { x: 5, y: 5 } });
    await dialog.waitFor({ state: 'hidden' });
    check('a tap beside the card closes the dialog', true, 'closed');
    await chooseLanguage(page, 'no');
    await page.waitForURL((url) => url.search.includes('lang=no'), { timeout: 5000 });
    await page.waitForSelector('canvas.scene-canvas', { state: 'attached', timeout: 10_000 });
    const lang = await page.evaluate(() => document.documentElement.lang);
    const ropes = (
      await page.getByTestId('section-toggle-ropes').locator('.section-head-title').innerText()
    ).trim();
    check(
      'Norwegian: html lang is no and the Ropes section reads Tau',
      lang === 'no' && ropes === 'Tau',
      `${lang} ${ropes}`,
    );
    await openSettings(page);
    const shown = (await page.getByTestId('language-now').innerText()).trim();
    check('the Language button names Norsk', shown === 'Norsk', shown);
    await shot(page, 'live-phone-m23-norwegian-settings');
    problems.push(...(await auditPage(page, 'm23 Norwegian settings')));
    await context.close();
  }

  // 5. A Russian entry: name, other names, the draft line, and search by the other name.
  {
    const { context, page } = await openPage(phone, 'm23 north', '?lang=ru&learn=term_north');
    await page.waitForTimeout(500);
    const name = (await page.getByTestId('learn-name').innerText()).trim();
    check('term_north is "север"', name === 'север', name);
    const alternatives = await page.getByTestId('learn-alternatives').innerText();
    check('its other names contain "норд"', alternatives.includes('норд'), alternatives);
    check(
      'the "not yet checked by a sailor" line shows',
      await page.getByTestId('learn-text-status').isVisible(),
      'text status',
    );
    await shot(page, 'live-phone-m23-north');
    await context.close();
    const search = await openPage(phone, 'm23 search', '?lang=ru&wd=90&ws=12');
    await showSection(search.page, 'learn');
    await search.page.getByTestId('learn-search').fill('норд');
    const hit = await search.page.getByTestId('learn-hit-term_north').count();
    check('search "норд" finds term_north', hit === 1, String(hit));
    await search.context.close();
  }

  // 6. The checked names.
  {
    const { context, page } = await openPage(phone, 'm23 gennaker', '?lang=ru&learn=sail_gennaker');
    await page.waitForTimeout(500);
    const name = (await page.getByTestId('learn-name').innerText()).trim();
    check('sail_gennaker is "геннакер"', name === 'геннакер', name);
    const alternatives = await page.getByTestId('learn-alternatives').innerText();
    check('its other names contain "генакер"', alternatives.includes('генакер'), alternatives);
    await page.goto(page.url().replace('learn=sail_gennaker', 'learn=term_round_up'));
    await page.waitForSelector('canvas.scene-canvas', { state: 'attached', timeout: 10_000 });
    await page.waitForTimeout(500);
    const roundUp = (await page.getByTestId('learn-name').innerText()).trim();
    check('term_round_up is "брочинг"', roundUp === 'брочинг', roundUp);
    await context.close();
  }

  // 7. Show me and Back keep the language and do not reload the page.
  {
    const { context, page } = await openPage(phone, 'm23 show me', '?lang=ru&learn=rope_vang');
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      window.__m23 = 1;
    });
    await page.getByTestId('learn-show-me').click();
    check('Show me keeps lang=ru', await has(page, 'lang=ru'), 'in the address bar');
    await shot(page, 'live-phone-m23-show-me');
    await page.goBack();
    check('Back keeps lang=ru', await has(page, 'lang=ru'), 'in the address bar');
    const marker = await page.evaluate(() => window.__m23);
    check('Back did not reload the page', marker === 1, String(marker));
    await context.close();
  }

  // 8. Accessibility of the Learn tab and the settings in Russian.
  {
    const { context, page } = await openPage(phone, 'm23 a11y', '?lang=ru&learn=rope_vang');
    await page.waitForTimeout(500);
    const learn = await auditPage(page, 'm23 a11y learn');
    check(
      'accessibility: Learn in Russian',
      learn.length === 0,
      learn.length ? learn.join(' | ') : 'clean',
    );
    await openSettings(page);
    await page.waitForTimeout(300);
    const view = await auditPage(page, 'm23 a11y settings');
    check(
      'accessibility: Settings in Russian',
      view.length === 0,
      view.length ? view.join(' | ') : 'clean',
    );
    await context.close();
  }
}
