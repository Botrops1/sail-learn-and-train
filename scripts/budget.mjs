// The budget check (PHASE9_SPEC 6.8, M60): the 3D picture must stay light enough for a phone.
// Opens each preset view at both details, with Easy and Realistic ropes, and fails over budget.
// It runs on every PR from M60 on (group `budget` in scripts/shots.mjs).

export const BUDGET = {
  // The look pass draws the yacht and the harbour a second time for the sea's mirror (High only).
  // Before it: 300 calls, 270000 triangles.
  // Then 410000 triangles, until the marina's neighbours got full detail (desktop first, owner 2026-12-22).
  high: { calls: 420, triangles: 500000 },
  low: { calls: 150, triangles: 120000 },
};

const CAMS = ['side-port', 'side-starboard', 'top', 'bow', 'helm'];
const ROPES = [
  ['', 'easy'],
  ['&mode=realistic', 'realistic'],
];

/** Opens each preset view at both details, in Easy and Realistic ropes, on a 1,280 × 800 page, and fails over budget. */
export async function checkBudget({ openPage, problems }) {
  const viewport = { width: 1280, height: 800, name: 'budget' };
  for (const detail of ['high', 'low']) {
    for (const cam of CAMS) {
      for (const [extra, ropes] of ROPES) {
        const query = `?debug=1&held=1&sea=flat&clock=0&mm=0&fx=1&cam=${cam}&detail=${detail}${extra}`;
        const { context, page } = await openPage(viewport, `budget ${detail} ${cam}`, query);
        await page.waitForTimeout(2500);
        const { calls, triangles } = await page.evaluate(() => window.__sailDebug.stats());
        const limit = BUDGET[detail];
        const ok = calls <= limit.calls && triangles <= limit.triangles;
        console.log(
          `budget ${detail} ${cam} ${ropes}: ${calls} calls, ${triangles} triangles ${ok ? 'ok' : 'OVER'}`,
        );
        if (!ok) {
          problems.push(
            `budget ${detail} ${cam} ${ropes}: ${calls} calls (max ${limit.calls}), ${triangles} triangles (max ${limit.triangles})`,
          );
        }
        await context.close();
      }
    }
  }
  // M73 (PHASE10_SPEC 15.5): the busy tight marina, the most crowded picture, Easy ropes only.
  for (const detail of ['high', 'low']) {
    for (const cam of ['helm', 'side-port']) {
      const query = `?debug=1&held=1&sea=flat&clock=0&mm=0&fx=1&cam=${cam}&detail=${detail}&pl=marina&ml=tight&tr=busy`;
      const { context, page } = await openPage(viewport, `budget ${detail} ${cam} marina`, query);
      await page.waitForTimeout(2500);
      const { calls, triangles } = await page.evaluate(() => window.__sailDebug.stats());
      const limit = BUDGET[detail];
      const ok = calls <= limit.calls && triangles <= limit.triangles;
      console.log(
        `budget ${detail} ${cam} marina: ${calls} calls, ${triangles} triangles ${ok ? 'ok' : 'OVER'}`,
      );
      if (!ok) {
        problems.push(
          `budget ${detail} ${cam} marina: ${calls} calls (max ${limit.calls}), ${triangles} triangles (max ${limit.triangles})`,
        );
      }
      await context.close();
    }
  }
}
