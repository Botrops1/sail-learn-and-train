// M145 (Rewind, PHASE_PRACTISE_SPEC 8): live checks for scripts/shots.mjs, group m101
// (GROUP_ALIASES), on the test clock. That she is shown exactly as she was, and sails on from there,
// is a unit test (tests/rewind.test.ts); here the button, the bar, the keys and where they stand.
const DESKTOP = 'desktop-1440x900';
const FOLDABLE = 'foldable-820x1000';
const PHONE = 'phone-390x844';
const SAILING = '?mode=easy&ms=22&js=30&wd=60&ws=14&hdg=0&ap=wind&tx=4&sea=flat&detail=low';
// Turning slowly past dead before the wind, the mainsail far out: it comes over by itself.
const GYBE = '?mode=easy&wd=-170&ws=14&hdg=0&ms=90&js=60&ap=off&rd=8&tx=4&sea=flat&detail=low';
const EXERCISE = '?ex=tacking&mode=easy&detail=low&sea=flat';

export async function liveM145Checks({ openPage, viewports, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M145 ${what}: ${detail}`);
    console.log(`live M145 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  const open = (name, label, query) =>
    openPage(
      viewports.find((v) => v.name === name),
      `m145 ${label}`,
      query,
      { testClock: true, closeUp: true },
    );
  /** The bar and the two buttons: what they say, and what they stand on. */
  const look = (page) =>
    page.evaluate(() => {
      const node = (id) => document.querySelector(`[data-testid="${id}"]`);
      const box = (el) => el.getBoundingClientRect();
      const seen = (el) => el !== null && box(el).width > 0;
      const bar = node('rewind');
      const open = seen(bar);
      const undo = node('rewind-undo');
      const over = open ? bar : seen(undo) ? undo : null;
      const others =
        '.step-card, .close-up, .instrument-strip, .console-menu, .top-right > *, .rig-alerts > *, .view-bottom > *, .mini-map, .console';
      const on = over
        ? [...document.querySelectorAll(others)]
            .filter((other) => {
              if (other === over || (open && other.closest('.rig-alerts'))) return false;
              const [a, b] = [box(over), box(other)];
              return (
                b.width > 0 &&
                b.height > 0 &&
                a.left < b.right - 1 &&
                b.left < a.right - 1 &&
                a.top < b.bottom - 1 &&
                b.top < a.bottom - 1
              );
            })
            .map((other) => other.className)
        : [];
      const small = [...document.querySelectorAll('.rewind button, .rewind-open, .rewind-undo')]
        .filter(seen)
        .filter((one) => box(one).width < 43.5 || box(one).height < 43.5).length;
      return {
        open,
        says: open ? node('rewind-title').textContent : '',
        undo: seen(undo) ? undo.textContent : '',
        button: seen(node('rewind-open')),
        pause: node('pause-button').textContent,
        on,
        small,
      };
    });
  const clear = (seen) => seen.open && seen.on.length === 0 && seen.small === 0;

  {
    const { context, page } = await open(DESKTOP, 'bar', SAILING);
    await page.waitForTimeout(3750);
    await page.keyboard.press('b');
    await page.waitForTimeout(300);
    const first = await look(page);
    check(
      'B after a quarter of a minute: ten seconds back, time stands, clear of everything',
      clear(first) && /^1[01] seconds back/.test(first.says) && first.pause === 'Resume',
      JSON.stringify(first),
    );
    await page.getByTestId('rewind-slider').fill('-5');
    await page.waitForTimeout(300);
    const moved = await look(page);
    await page.keyboard.press('Space');
    await page.waitForTimeout(1000);
    const on = await look(page);
    check(
      'the dot moved to five seconds, then Space: she sails on',
      /^[56] seconds back/.test(moved.says) && !on.open && on.pause === 'Pause',
      JSON.stringify({ moved: moved.says, open: on.open, pause: on.pause }),
    );
    await page.getByTestId('rewind-open').click();
    await page.waitForTimeout(300);
    const again = await look(page);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const left = await look(page);
    check(
      'its button opens it, Escape goes back to now',
      again.open && !left.open && left.pause === 'Pause',
      JSON.stringify({ again: again.says, left: left.open }),
    );
    // The lowest window with the console (M160).
    await page.setViewportSize({ width: 1152, height: 500 });
    await page.waitForTimeout(1000);
    await page.keyboard.press('b');
    await page.waitForTimeout(300);
    const low = await look(page);
    check('in a low window it covers nothing', clear(low), JSON.stringify(low));
    await context.close();
  }

  {
    const { context, page } = await open(DESKTOP, 'gybe', GYBE);
    let seen = await look(page);
    for (let i = 0; i < 30 && seen.undo === ''; i += 1) {
      await page.waitForTimeout(1000);
      seen = await look(page);
    }
    const places = {};
    for (const [width, height] of [
      [1152, 500],
      [1280, 800],
      [820, 1000],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(500);
      const there = await look(page);
      places[`${width}x${height}`] = there.undo === '' ? 'not there' : there.on.join() || 'free';
    }
    check(
      'the button for it stands on nothing, in four windows',
      Object.values(places).every((said) => said === 'free'),
      JSON.stringify(places),
    );
    await page.getByTestId('rewind-undo').click();
    await page.waitForTimeout(300);
    const back = await look(page);
    const gybed = await page.getByText('Accidental gybe!').isVisible();
    check(
      'after an accidental gybe one click goes to ten seconds before it',
      seen.undo === '10 s before the accidental gybe' && clear(back) && !back.undo && !gybed,
      JSON.stringify({ undo: seen.undo, ...back, gybed }),
    );
    await context.close();
  }

  {
    const { context, page } = await open(FOLDABLE, 'exercise', EXERCISE);
    await page.getByTestId('exercise-start').click();
    await page.waitForTimeout(4000);
    await page.getByTestId('rewind-open').click();
    await page.waitForTimeout(500);
    const seen = await look(page);
    await page.getByTestId('rewind-cancel').click();
    await page.waitForTimeout(500);
    const left = await look(page);
    check(
      'an exercise on the foldable: beside the step card; "Back to now" closes it',
      clear(seen) && !left.open && left.pause === 'Pause',
      JSON.stringify({ ...seen, left: left.open }),
    );
    await context.close();
  }

  const { context, page } = await open(PHONE, 'phone', SAILING);
  await page.waitForTimeout(1000);
  await page.keyboard.press('b');
  const phone = await look(page);
  check('the phone has none of it', !phone.button && !phone.open, JSON.stringify(phone));
  await context.close();
}
