/**
 * Runs `step` for a part of a frame: at least once, and no further time that would end too late if
 * it takes as long as the last. `step` returns true when there is nothing left; so does this.
 */
export function workFor(clock: () => number, budgetMs: number, step: () => boolean): boolean {
  let before = clock();
  const until = before + budgetMs;
  for (;;) {
    if (step()) return true;
    const after = clock();
    if (after + (after - before) > until) return false;
    before = after;
  }
}
