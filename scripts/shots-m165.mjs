// M165 (Speed picture, PHASE_DESKTOP2_SPEC section 14): from the summary of the run that
// `shots-m164.mjs` has just sailed, on the same page: the round diagram shows the line, and the
// run's part of it in blue, on the side it was sailed on. The sums are in tests/speedPicture.test.ts.
export async function speedPictureChecks({ page, problems }) {
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M165 ${what}: ${detail}`);
    console.log(`live M165 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };
  await page.getByTestId('exercise-speeds').click();
  for (let i = 0; i < 40 && (await page.locator('.speed-map').count()) === 0; i += 1) {
    await page.waitForTimeout(500);
  }
  await page.realWaitForTimeout(300);
  const seen = await page.evaluate(() => {
    const box = (node) => node.getBoundingClientRect();
    const map = document.querySelector('.speed-map');
    const drawer = box(document.querySelector('.console-drawer'));
    const words = [...map.querySelectorAll('.speed-words > span')];
    const middle = (box(map).left + box(map).right) / 2;
    const blue = [...map.querySelectorAll('.sailed')].map(box);
    return {
      lines: map.querySelectorAll('.can').length,
      left: blue.filter((b) => (b.left + b.right) / 2 < middle).length,
      right: blue.filter((b) => (b.left + b.right) / 2 >= middle).length,
      notYet: map.querySelectorAll('.not-yet').length,
      now: map.querySelector('.now-kn')?.textContent,
      outside: words.filter((w) => box(w).left < drawer.left || box(w).right > drawer.right).length,
      top: Math.round(box(document.querySelector('.speed-picture')).top - drawer.top),
      facts: document.querySelector('[data-testid="speed-facts"]').innerText.replace(/\n/g, ' '),
    };
  });
  check(
    'the line on both sides, the run in blue on its own side only',
    seen.lines === 2 && seen.left >= 8 && seen.right === 0 && seen.notYet === 1,
    JSON.stringify(seen),
  );
  check(
    'it opens in sight, with where she is now, and no word is cut',
    seen.outside === 0 && seen.top < 200 && /^now \d/.test(seen.now ?? ''),
    `${seen.now}, ${seen.top} px below the drawer's top`,
  );
  check(
    'it says where she is fastest and slowest',
    /side she is fastest: 8\.\d.*behind she is slowest: [45]\./.test(seen.facts),
    seen.facts,
  );
  if (process.env.SHOTS_PNG) await page.screenshot({ path: process.env.SHOTS_PNG });
}
