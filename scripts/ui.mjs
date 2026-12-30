// Browser-check helpers for the panel, the settings and the camera (PHASE5_SPEC 3.4; sections and modes from M27).
// Every check that opens part of the panel, the settings or a camera view goes through these, so
// that a later change of the screen changes only this file. They take a Playwright `page` and find
// things by data-testid, never by text, so they do not depend on the language.

import { readFileSync } from 'node:fs';

/** M170: the phone's place of a section: a copy of `tabOf` in src/ui/modes.ts (the app writes it on the section). */
async function placeTabOf(page, id) {
  return page.getByTestId(`section-${id}`).getAttribute('data-tab-of');
}

/** M51: true on a phone (the stacked layout), where the panel is a sheet with three places. */
export async function isStacked(page) {
  return page.evaluate(() => document.documentElement.dataset.layout === 'stacked');
}

/**
 * M170: on a phone, goes to a place ('boat' | 'practise' | 'sail') or to the 'settings' (the gear)
 * and raises a sheet at its lowest height to half; elsewhere does nothing. A place that shows
 * already is not tapped: that would move its sheet.
 */
export async function showTab(page, tab) {
  if (!(await isStacked(page))) return;
  if ((await tabNow(page)) !== tab) {
    // M171: a part's card stands in the place of the sheet and its places.
    const card = page.getByTestId('part-close');
    if (await card.isVisible()) await card.click();
    await page.getByTestId(`panel-tab-${tab}`).click();
    await sheetSettled(page);
  }
  if (await sheetAtPeek(page)) await setSheet(page, 'half');
}

/** The place shown on a phone (or 'settings'), or null elsewhere. */
export async function tabNow(page) {
  return page.evaluate(() =>
    document.documentElement.dataset.layout === 'stacked'
      ? (document.getElementById('panel-body')?.dataset.tab ?? null)
      : null,
  );
}

/** Opens a section (folded ones are opened), raises a sheet at its lowest height to half, and scrolls the section into view (M27). Ids: ropes, sails, autopilot, engine, conditions, learn, harbour (mode and settings on a phone only). */
export async function showSection(page, id) {
  if (await isConsole(page)) {
    // The console: a block is always on screen; a drawer opens from the menu.
    const place = await placeOf(page, id);
    if (!place) {
      // Mode and Settings have no place on the console: their cards open from the chip row.
      if (id === 'settings') await openSettings(page);
      else if (id === 'mode') await page.getByTestId('mode-chip').click();
      else throw new Error(`showSection: section ${id} has no place on the console`);
      return;
    }
    if ('drawer' in place && (await openDrawer(page)) !== place.drawer) {
      // M122: the Conditions drawer is opened by the widget, and the helper turns Set up on.
      const opener = place.drawer === 'conditions' ? 'conditions-widget' : `menu-${place.drawer}`;
      await page.getByTestId(opener).click();
      await page.getByTestId('drawer').waitFor({ state: 'visible' });
    }
    if ('drawer' in place && place.drawer === 'conditions') {
      const setup = page.getByTestId('conditions-setup');
      if ((await setup.isEnabled()) && (await setup.getAttribute('aria-pressed')) !== 'true') {
        await setup.click();
      }
    }
    // M122: the harbour block unfolds.
    if ('block' in place && place.block === 'harbour') {
      const toggle = page.getByTestId('harbour-toggle');
      if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
      if (id === 'anchor') await pickGear(page, 'anchor');
    }
    // Another block of the band: the harbour gear folds (unfolded, it folds the other blocks to strips).
    if (!('drawer' in place) && !('block' in place && place.block === 'harbour')) {
      const toggle = page.getByTestId('harbour-toggle');
      if ((await toggle.count()) > 0 && (await toggle.getAttribute('aria-expanded')) === 'true') {
        await toggle.click();
      }
    }
    // M120: a section the wheel or engine block replaces has no element of its own: its block is on screen.
    if ('replacedBy' in place) return;
    // No actionability wait (it can take its whole timeout on a section inside a scrolled block).
    await page.evaluate(
      (sectionId) =>
        document
          .querySelector(`[data-testid="section-${sectionId}"]`)
          ?.scrollIntoView({ block: 'nearest', behavior: 'instant' }),
      id,
    );
    return;
  }
  const section = page.getByTestId(`section-${id}`);
  if ((await section.count()) === 0) throw new Error(`showSection: unknown section ${id}`);
  // On a phone the section's place first (this also raises a sheet at peek).
  await showTab(page, await placeTabOf(page, id));
  // M174: sailing freely on a phone has its own card and no sections.
  if (await page.getByTestId('sail-card').isVisible()) {
    if (id === 'conditions') return void (await page.getByTestId('sail-choice-wind').click());
    throw new Error(`showSection: ${id} is not on the phone while sailing freely (M174)`);
  }
  // A folded section's header may sit under a sheet at peek: raise the sheet first.
  if (await sheetAtPeek(page)) await setSheet(page, 'half');
  if ((await section.getAttribute('data-open')) === 'false') {
    await page.getByTestId(`section-toggle-${id}`).click();
  }
  // M35: with every title on screen a half-height sheet leaves the open section about 100 px, so
  // (as the tap on a title does) the sheet goes to full. Checks that need the boat in view lower
  // it again with `setSheet(page, 'half')`.
  if ((await sheetHeightNow(page)) === 'half') await setSheet(page, 'full');
  await section.scrollIntoViewIfNeeded();
  // M172: the rest of an exercise's card before its start.
  const more = page.locator('[data-testid="exercise-setup-more"]:not([open]) > summary');
  if (id === 'exercises' && (await more.isVisible())) await more.click();
}

/** True if the section's content is shown now (open, not hidden, and the sheet not at peek). */
export async function sectionShown(page, id) {
  if (await isConsole(page)) {
    const place = await placeOf(page, id);
    if (!place) return false;
    if ('drawer' in place && (await openDrawer(page)) !== place.drawer) return false;
    if ('replacedBy' in place) {
      return page.getByTestId(`console-block-${place.replacedBy}`).isVisible();
    }
    if ('block' in place && place.block === 'harbour') {
      const toggle = page.getByTestId('harbour-toggle');
      if ((await toggle.count()) === 0 || (await toggle.getAttribute('aria-expanded')) !== 'true') {
        return false;
      }
    }
    const node = page.getByTestId(`section-${id}`);
    return (await node.count()) > 0 && (await node.isVisible());
  }
  if (await sheetAtPeek(page)) return false;
  const section = page.getByTestId(`section-${id}`);
  if ((await section.count()) === 0) throw new Error(`sectionShown: unknown section ${id}`);
  return (
    (await section.getAttribute('data-open')) === 'true' &&
    !(await section.evaluate((node) => node.hidden))
  );
}

/** True on the console layout (a computer, a tablet held sideways, an unfolded foldable). */
export async function isConsole(page) {
  return page.evaluate(() => document.documentElement.dataset.layout === 'console');
}

/** Where a section is on the console layout now: `{ block }`, `{ drawer }` or null (the app's own table, `window.__sailPanel`). */
async function placeOf(page, id) {
  return page.evaluate((sectionId) => window.__sailPanel?.placeOf(sectionId) ?? null, id);
}

/** The drawer that is open on the console layout, or null. */
async function openDrawer(page) {
  return page.evaluate(
    () => document.querySelector('[data-testid="drawer"]:not([hidden])')?.dataset.drawer ?? null,
  );
}

/** Opens the mode picker: the Controls section of Sail (M170, phone) or the mode card the mode chip opens (M52, console). */
async function openModePicker(page) {
  if (await isStacked(page)) {
    await showSection(page, 'mode');
  } else if (!(await page.getByTestId('mode-card').isVisible())) {
    await page.getByTestId('mode-chip').click();
    await page.getByTestId('mode-card').waitFor({ state: 'visible' });
  }
}

/**
 * M27: chooses a mode (learn, easy, realistic, exercise, harbour). M124 (PHASE_CONSOLE_SPEC 12.7):
 * learn and exercise are an activity; easy and realistic are Sail freely, then the controls;
 * harbour is Sail freely, then the marina (the checks that chose Harbour wanted its picture).
 */
export async function setMode(page, mode) {
  if (await isStacked(page)) {
    const tab = { learn: 'boat', exercise: 'practise' }[mode] ?? 'sail';
    await showTab(page, tab);
    if (mode === 'harbour') await choosePlace(page, 'marina');
    if (mode === 'easy' || mode === 'realistic') {
      const choice = page.getByTestId(`controls-choice-${mode}`);
      if ((await choice.count()) === 0 || (await choice.getAttribute('aria-checked')) === 'true')
        return;
      await openModePicker(page);
      await choice.click();
      await page.getByTestId('section-toggle-mode').click();
      await setSheet(page, 'half');
    }
    return;
  }
  await openModePicker(page);
  if (mode === 'learn' || mode === 'exercise') {
    await page.getByTestId(`activity-choice-${mode}`).click();
    return;
  }
  await page.getByTestId('activity-choice-sail').click();
  if (mode === 'harbour') {
    await choosePlace(page, 'marina');
    return;
  }
  const choice = page.getByTestId(`controls-choice-${mode}`);
  if ((await choice.count()) === 0) return;
  if ((await choice.getAttribute('aria-checked')) === 'true') return;
  await openModePicker(page);
  await choice.click();
  // A Controls choice leaves the console's card open (12.10a item 9): close it.
  await page.getByTestId('mode-chip').click();
}

/** M35: the ids of the sections that are available now (open or folded), in page order; on the console those with a place in a block or a drawer. */
export async function sectionIds(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('[data-section]')]
      .filter((node) => !node.hidden)
      .map((node) => node.getAttribute('data-section')),
  );
}

/** M35: only one section is open at a time, so "every section open" is now "each section in turn": opens each available section and calls `visit(id)` while it is open, with the sheet at least half. */
export async function eachSection(page, visit) {
  if (await sheetAtPeek(page)) await setSheet(page, 'half');
  for (const id of await sectionIds(page)) {
    await showSection(page, id);
    await visit(id);
  }
}

/** The sheet's height ('peek', 'half', 'full') in the stacked layout, else null. */
async function sheetHeightNow(page) {
  return page.evaluate(() =>
    document.documentElement.dataset.layout === 'stacked'
      ? (document.querySelector('[data-testid="sheet"]')?.getAttribute('data-sheet') ?? null)
      : null,
  );
}

/** True in the stacked layout with the sheet at its lowest height ("at peek", PHASE5_SPEC 3.1). */
async function sheetAtPeek(page) {
  return page.evaluate(
    () =>
      document.documentElement.dataset.layout === 'stacked' &&
      document.querySelector('[data-testid="sheet"]')?.getAttribute('data-sheet') === 'peek',
  );
}

/** Waits until the sheet has finished moving (its height animation ended). */
async function sheetSettled(page) {
  await page.waitForFunction(
    () =>
      document.querySelector('[data-testid="sheet"]')?.getAttribute('data-sheet-moving') ===
      'false',
  );
}

/** M26: sets the sheet's height by tapping its handle (no-op in the side layout). */
export async function setSheet(page, height) {
  const sheet = page.getByTestId('sheet');
  for (let taps = 0; taps <= 3; taps += 1) {
    if (await page.evaluate(() => document.documentElement.dataset.layout !== 'stacked')) return;
    if ((await sheet.getAttribute('data-sheet')) === height) break;
    if (taps === 3) throw new Error(`setSheet: the sheet never reached ${height}`);
    await page.getByTestId('sheet-handle').click();
    await sheetSettled(page);
  }
  await sheetSettled(page);
}

/**
 * M26: drags the sheet's handle by `dy` CSS px (negative = up) in `steps` moves, waiting `delayMs`
 * between them (0 = a fling). With waits the mouse is used. A fling is sent as pointer events from
 * inside the page, in one task: headless drawing makes every mouse move take ~100 ms, so a mouse
 * "fling" would be slow in wall-clock time and the app would rightly not treat it as one.
 */
export async function dragHandle(page, dy, steps, delayMs, testId = 'sheet-handle') {
  const box = await page.getByTestId(testId).boundingBox();
  if (!box) throw new Error(`dragHandle: ${testId} is not shown`);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  if (delayMs === 0) {
    await page.evaluate(
      ({ x, y, dy, steps, testId }) => {
        const handle = document.querySelector(`[data-testid="${testId}"]`);
        const send = (type, clientY) =>
          handle.dispatchEvent(
            new PointerEvent(type, {
              pointerId: 1,
              pointerType: 'mouse',
              isPrimary: true,
              button: 0,
              buttons: type === 'pointerup' ? 0 : 1,
              clientX: x,
              clientY,
              bubbles: true,
              cancelable: true,
            }),
          );
        send('pointerdown', y);
        for (let step = 1; step <= steps; step += 1) send('pointermove', y + (dy * step) / steps);
        send('pointerup', y + dy);
      },
      { x, y, dy, steps, testId },
    );
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let step = 1; step <= steps; step += 1) {
      await page.mouse.move(x, y + (dy * step) / steps);
      await page.waitForTimeout(delayMs);
    }
    await page.mouse.up();
  }
  await sheetSettled(page);
}

/** Opens the settings: the gear of the top line (M170, phone) or the settings card the gear opens (M52, side and wide layouts). Either way `settings-content` is shown. `pageId` ('sound' | 'see' | 'boat' | 'share' | 'help') goes to that page and unfolds what is folded on it (M167). */
export async function openSettings(page, pageId) {
  if (await isStacked(page)) {
    await showTab(page, 'settings');
  } else if (!(await page.getByTestId('settings-card').isVisible())) {
    await page.getByTestId('settings-button').click();
    await page.getByTestId('settings-card').waitFor({ state: 'visible' });
  }
  await page.getByTestId('settings-content').waitFor({ state: 'visible' });
  if (!pageId) return;
  const target = page.getByTestId(`settings-page-${pageId}`);
  if (!(await target.isVisible())) {
    if (!(await page.getByTestId('settings-page-front').isVisible())) await settingsBack(page);
    await page.getByTestId(`settings-open-${pageId}`).click();
    await target.waitFor({ state: 'visible' });
  }
  for (const fold of await target.locator('details:not([open]) > summary').all()) {
    await fold.click();
  }
}

/** From a page of the settings back to the front page: the card's head on a computer, the page's own on a phone. */
export async function settingsBack(page) {
  await page
    .locator('[data-testid="settings-card-back"]:visible, .settings-back:visible')
    .first()
    .click();
  await page.getByTestId('settings-page-front').waitFor({ state: 'visible' });
}

/** Picks a language in the Language dialog (Settings must be open): the page reloads on the new language. */
export async function chooseLanguage(page, code) {
  await page.getByTestId('language-open').click();
  await page.getByTestId('language-dialog').waitFor({ state: 'visible' });
  await page.locator('label.segment', { has: page.getByTestId(`language-${code}`) }).click();
}

/** Closes the settings (on a phone the gear again, which goes back to the place before; elsewhere the card's ×). */
export async function closeSettings(page) {
  if (await isStacked(page)) {
    if ((await tabNow(page)) === 'settings') await page.getByTestId('panel-tab-settings').click();
    await page.getByTestId('settings-content').waitFor({ state: 'hidden' });
    return;
  }
  if (await page.getByTestId('settings-card').isVisible()) {
    await page.getByTestId('settings-card-close').click();
  }
  await page.getByTestId('settings-card').waitFor({ state: 'hidden' });
}

/** Chooses a camera preset from the camera chip's menu. */
export async function setCamera(page, preset) {
  await page.getByTestId('camera-chip').click();
  await page.getByTestId(`camera-option-${preset}`).click();
}

/** M64: taps a Helm-camera button: 'ropes' | 'panel' | 'other'. */
export async function helmView(page, which) {
  const id = { ropes: 'helm-look-ropes', panel: 'helm-look-panel', other: 'helm-other-wheel' }[
    which
  ];
  if (!id) throw new Error(`helmView: unknown button ${which}`);
  await page.getByTestId(id).click();
}

/** The y (CSS px from the page top) of the top of the chip row: taps on the 3D view stay above it. */
export async function viewBottom(page) {
  const box = await page.getByTestId('view-bottom').boundingBox();
  if (!box) throw new Error('viewBottom: the chip row is not shown');
  return box.y;
}

/**
 * Polls the address bar (up to 3 s of app time; the link is written 300 ms after a change) until it contains
 * every string of `has` and none of `hasNot`; returns the link, throws with the link if it never does.
 */
export async function waitForLink(page, has, hasNot = []) {
  // The wait is bounded by app time (the steps below), so a slow machine gets as many frames as a
  // fast one; the real-time cap only stops a page that has hung.
  const STEP_MS = 50;
  const APP_BUDGET_MS = 3000;
  const hangCap = Date.now() + 20000;
  let waited = 0;
  let link = '';
  for (;;) {
    link = await page.evaluate(() => window.location.search + window.location.hash);
    if (has.every((part) => link.includes(part)) && !hasNot.some((part) => link.includes(part))) {
      return link;
    }
    if (waited >= APP_BUDGET_MS || Date.now() > hangCap) {
      throw new Error(
        `waitForLink: wanted [${has.join(', ')}] and none of [${hasNot.join(', ')}], got ${link}`,
      );
    }
    await page.waitForTimeout(STEP_MS);
    waited += STEP_MS;
  }
}

/**
 * The panel's group order (a copy of `GROUPS` in src/ui/exercisePanel.ts; tests/exerciseListIds.test.ts
 * fails when they differ). The panel lists the exercises group by group, in file order inside a group.
 */
export const EXERCISE_GROUP_ORDER = ['sailing', 'wind', 'sails', 'harbour', 'dinghy'];

/**
 * The `data-testid` of every exercise-list item of a boat (M118: the Hanse 508 unless a boat is
 * named; an exercise with no `boat` is the Hanse's), in the order the panel lists them, read from
 * content/exercises/exercises.json, so a new exercise changes no check that compares the list.
 */
export function exerciseItemTestIds(boat = 'hanse508') {
  const { exercises } = JSON.parse(readFileSync('content/exercises/exercises.json', 'utf8'));
  return EXERCISE_GROUP_ORDER.flatMap((group) =>
    exercises
      .filter((exercise) => exercise.group === group && (exercise.boat ?? 'hanse508') === boat)
      .map((exercise) => `exercise-item-${exercise.id}`),
  );
}

/** The items of the list on this page (M172: the phone's list has the dinghy's too). */
export async function listedItemTestIds(page) {
  const yacht = exerciseItemTestIds();
  return (await isStacked(page)) ? [...yacht, ...exerciseItemTestIds('dinghy')] : yacht;
}

/** Taps an exercise in the list; on a phone its group is chosen first (M172). */
export async function pickExercise(page, id) {
  const item = page.getByTestId(`exercise-item-${id}`);
  if (!(await item.isVisible()) && (await isStacked(page))) {
    const { exercises } = JSON.parse(readFileSync('content/exercises/exercises.json', 'utf8'));
    await page.getByTestId(`exercise-group-${exercises.find((e) => e.id === id).group}`).click();
  }
  await item.click();
}

/** M66 (M93: the head of the step card): the step line's text over the 3D view, or null while hidden. */
export async function exerciseLine(page) {
  const line = page.getByTestId('step-card-text');
  return (await line.isVisible()) ? ((await line.textContent()) ?? '').trim() : null;
}

/**
 * M93: the step card while it shows the demo moments (row 1 "Now you", row 2 "Step done"), the
 * card the step bar used to hold (`exercise-demo-card`).
 */
export function demoStepCard(page) {
  // M173: a phone's watching card stands for "Step done".
  return page
    .locator(
      '.watch-card[data-ended]:visible, .step-card[data-row="1"]:visible, .step-card[data-row="2"]:visible',
    )
    .first();
}

/** M93: the title of the demo moment: the card's head without the "Watching ·" / "Showing ·" prefix. */
export async function demoStepTitle(page) {
  return page.getByTestId('step-card-text').evaluate((node) =>
    Array.from(node.childNodes)
      .filter((child) => child.nodeType === 3)
      .map((child) => child.textContent)
      .join('')
      .trim(),
  );
}

/**
 * M112: waits until the captain's walk is over (the panel's `walk-status` line is hidden: read
 * from the element, since the line sits in the Ropes section, which is hidden while the Helm
 * section is open). Polls with `page.waitForTimeout` (the test clock moves on by exactly that),
 * 120 times 250 ms: 30 s of app time, enough for the longest walk at x1 or faster.
 */
export async function waitForWalk(page) {
  for (let i = 0; i < 120; i += 1) {
    if (await page.getByTestId('walk-status').evaluate((node) => node.hidden)) return;
    await page.waitForTimeout(250);
  }
  throw new Error('waitForWalk: the walk is still going after 30 s of app time');
}

/** M53: opens the Helm section (Realistic ropes) and, if "Go to the helm" shows, walks there (M112: and waits for the walk). */
export async function goToHelm(page) {
  await showSection(page, 'helm');
  const go = page.getByTestId('helm-go');
  if (await go.isVisible()) await go.click();
  await waitForWalk(page);
}

/**
 * M112: walks the captain to a station (Realistic ropes) and waits until he is there: `helm` through
 * `goToHelm`, any other station by the Ropes section's station button. A tap on the station he is
 * at starts no walk and returns at once.
 */
export async function goToStation(page, station) {
  if (station === 'helm') return goToHelm(page);
  if (await isConsole(page)) {
    // M121: the station is one of the line blocks; its walk button starts the walk (none: he is there).
    // On a narrow console the two blocks share one: the station's tab comes first.
    if (station !== 'port' && station !== 'starboard') {
      throw new Error('no mast or bow station on the console layout');
    }
    const tab = page.locator(`[data-testid="lines-tab-${station}"]:visible`);
    if ((await tab.isVisible()) && (await tab.getAttribute('aria-selected')) !== 'true') {
      await tab.click();
    }
    const walk = page.getByTestId(`station-walk-${station}`);
    if (await walk.isVisible()) await walk.click();
    await waitForWalk(page);
    return;
  }
  await showSection(page, 'ropes');
  await page.locator(`.station-button[data-station="${station}"]`).tap();
  await waitForWalk(page);
}

/**
 * M41: holds a thruster joystick (which: 'bow' | 'stern', dir: -1 | 1) for `ms` milliseconds of app
 * time (page.waitForTimeout); via: 'section' (opens the Engine section first, where the thrusters are) | 'quick' | 'helm'.
 * `during`, if given, runs once the joystick has been held for half of `ms`.
 */
export async function holdThruster(page, which, dir, ms, via = 'section', during = undefined) {
  if (via === 'section') await showSection(page, 'engine');
  if (via === 'helm') await goToHelm(page);
  const suffix = via === 'section' ? '' : `-${via}`;
  const half = page.getByTestId(`thruster-${which}${suffix}-${dir < 0 ? 'port' : 'starboard'}`);
  await half.scrollIntoViewIfNeeded();
  const box = await half.boundingBox();
  if (!box) throw new Error(`holdThruster: ${which} ${dir} has no box`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  try {
    await page.waitForTimeout(ms / 2);
    if (during) await during();
    await page.waitForTimeout(ms / 2);
  } finally {
    await page.mouse.up();
  }
}

/** M42: chooses a place ('open' | 'marina' | 'bay') in the Place section (opened first). */
export async function choosePlace(page, place) {
  await showSection(page, 'place');
  await page.getByTestId(`place-${place}`).click();
}

/**
 * On the console the harbour card shows the controls of one part at a time (PHASE_CONSOLE_SPEC 15):
 * chooses a line's code or 'anchor' on its drawing. Nothing to do on a phone.
 */
export async function pickGear(page, part) {
  if (!(await isConsole(page))) return;
  await page.locator(`.gear-name[data-gear="${part}"]`).locator('visible=true').click();
}

/** M44, M45: taps a line action: code ('sp' | 'ss' | 'll' | 'bl' | 'sl'), action ('take' | 'tighten' | 'ease' | 'letGo'); the Harbour gear section is opened first. */
export async function lineAction(page, code, action) {
  await showSection(page, 'harbour');
  await pickGear(page, code);
  await page.getByTestId(`line-${code}-${action}`).click();
}

/**
 * M46: holds the windlass button ('down' | 'up') for `ms` milliseconds of app time
 * (page.waitForTimeout); `suffix` '' (the Anchor section, opened first), '-bow' or '-helm'.
 */
export async function holdWindlass(page, dir, ms, suffix = '') {
  if (suffix === '') await showSection(page, 'anchor');
  if (suffix === '-helm') await goToHelm(page);
  const button = page.getByTestId(`windlass-${dir}${suffix}`);
  await button.scrollIntoViewIfNeeded();
  const box = await button.boundingBox();
  if (!box) throw new Error(`holdWindlass: ${dir}${suffix} has no box`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  try {
    await page.waitForTimeout(ms);
  } finally {
    await page.mouse.up();
  }
}

/**
 * M60: aims the camera at a part (debug=1): hides `.debug` and lowers the sheet to peek (as
 * scripts/shots-m50.mjs does), target = the middle of partBox(partId), camera `distanceM` from it
 * along normalize(`from`) (a boat-frame direction from the part to the camera), lens `fovDeg`,
 * then waits 800 ms. Returns false when the part is not drawn; the caller then records a problem.
 */
export async function closeUpOn(page, partId, from, distanceM, fovDeg = 40) {
  await setSheet(page, 'peek');
  await page.addStyleTag({ content: '.debug { display: none !important; }' });
  const aimed = await page.evaluate(
    ({ id, direction, distance, fov }) => {
      const box = window.__sailDebug.partBox(id);
      if (!box) return false;
      const target = box.min.map((value, i) => (value + box.max[i]) / 2);
      const length = Math.hypot(...direction);
      const position = target.map((value, i) => value + (direction[i] / length) * distance);
      window.__sailDebug.setView(position, target, fov);
      return true;
    },
    { id: partId, direction: from, distance: distanceM, fov: fovDeg },
  );
  if (aimed) await page.waitForTimeout(800);
  return aimed;
}

/** M87: what the sound engine's check hook shows now (`window.__sailSound`, PHASE_AUDIO_SPEC 4.2). */
export function soundProbe(page) {
  return page.evaluate(() => {
    const p = window.__sailSound;
    return { context: p.context(), targets: p.targets(), events: p.events() };
  });
}

/** M87: switches Sound on in Settings (if it is off) and waits until the audio context runs. */
export async function soundOn(page) {
  await openSettings(page, 'sound');
  const box = page.getByTestId('sound-switch');
  if (!(await box.isChecked())) await box.check();
  await closeSettings(page);
  for (let i = 0; i < 30; i += 1) {
    if ((await soundProbe(page)).context === 'running') return;
    await page.waitForTimeout(100);
  }
}

/**
 * M169: the phone's step bar shows one control at a time. Brings the control of a bar button or row
 * (`testId`) to the front with the buttons at the bar's top; nothing to do when it is already shown.
 */
export async function showBarControl(page, testId) {
  const wanted = page.getByTestId(testId);
  if (await wanted.isVisible()) return;
  const tabs = page.locator('[data-testid^="bar-tab-"]');
  for (let i = 0; i < (await tabs.count()); i += 1) {
    await tabs.nth(i).click();
    if (await wanted.isVisible()) return;
  }
}

/** M169: the smallest window with the console, for long runs of what the upright phone only shows: fewer pixels to draw, so quicker. */
export const SMALL_CONSOLE = { name: 'console-840x600', width: 840, height: 600 };

/**
 * M169: hides the page (its layout and the app go on) while a check drives a long run through the
 * debug hook. Without a graphics card putting the console's layers on the screen costs far more than
 * the app itself; GitHub's machines need minutes for it. Show it before a click or a picture.
 */
export async function hidePage(page, hidden) {
  await page.evaluate((on) => {
    document.body.style.visibility = on ? 'hidden' : '';
    document.body.classList.toggle('check-hidden', on);
    if (!document.getElementById('check-hidden')) {
      const style = document.createElement('style');
      style.id = 'check-hidden';
      style.textContent =
        '.check-hidden * { visibility: hidden !important; animation: none !important; }';
      document.head.append(style);
    }
  }, hidden);
}

/** M169: starts such a run: on the map, where the 3D view is not drawn, with the page hidden. */
export async function startLongRun(page) {
  await setCamera(page, 'map');
  await hidePage(page, true);
}

/** Shows the page in the middle of a long run, for `take` (a picture), and goes back to the map. */
export async function pictureFrom(page, preset, take) {
  await hidePage(page, false);
  await setCamera(page, preset);
  await page.waitForTimeout(300);
  await take();
  await setCamera(page, 'map');
  await hidePage(page, true);
}

/**
 * M170: puts the phone's whole row of instruments and the time card's button on the screen (its top
 * line shows the speed and the wind alone). Elsewhere, and when they show already, nothing happens.
 */
export async function showInstruments(page) {
  const more = page.locator('[data-testid="view-top"][data-more]');
  const line = page.getByTestId('strip-short');
  if ((await line.isVisible()) && (await more.count()) === 0) await line.click();
}

/**
 * Taps an entry of the Learn list (`learn-entry-…`, `learn-hit-…`) and opens its text: on a phone a
 * part shows on the boat first (M171), and its card's Read more leads on.
 */
export async function readEntry(page, testId) {
  // Back from a part's text shows its card again.
  const close = page.getByTestId('part-close');
  if (await close.isVisible()) await close.click();
  await page.getByTestId(testId).click();
  const read = page.getByTestId('part-read');
  if (await read.isVisible()) await read.click();
}

/**
 * Real touch input (Chrome DevTools Protocol), as a finger on a phone: the mouse does not show
 * what the browser does with a touch. Found on the owner's phone after M4b: the browser took
 * the touch over to scroll the panel and cancelled every drag in the drawing.
 */
export function touchTools(cdp, page) {
  const send = (type, x, y) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
    });
  const where = async (selector) => {
    const box = await page.locator(selector).first().boundingBox();
    if (!box) throw new Error(`no box for ${selector}`);
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
  };
  return {
    where,
    /** Finger down at the first point, along the rest, up at the last. */
    async swipe(points, { hold = 0 } = {}) {
      const [first, ...rest] = points;
      await send('touchStart', first.x, first.y);
      for (const p of rest) {
        await send('touchMove', p.x, p.y);
        await page.waitForTimeout(20);
      }
      if (hold) await page.waitForTimeout(hold);
      const last = rest.at(-1) ?? first;
      await send('touchEnd', last.x, last.y);
    },
  };
}

/** Points along a line from a to b. */
export function line(a, b, steps = 10) {
  return Array.from({ length: steps + 1 }, (_, i) => ({
    x: a.x + ((b.x - a.x) * i) / steps,
    y: a.y + ((b.y - a.y) * i) / steps,
  }));
}
