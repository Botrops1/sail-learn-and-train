/** The lines of the rope map between its three rows, in px of the map (pure). */

export interface Ends {
  /** x at the lower row and at the upper row. */
  lower: number;
  upper: number;
}

/** Two x this near are one straight line. */
const STRAIGHT_PX = 2;
const CORNER_PX = 10;

/**
 * The height (0 at the lower row, 1 at the upper) at which each line runs across, so that no two
 * lines meet: of the lines that go up to the right, the one furthest left crosses highest, and the
 * other way round. `ends` is in order from left to right.
 */
export function crossings(ends: readonly Ends[]): number[] {
  const at = ends.map(() => 0.5);
  for (const way of [1, -1]) {
    const group = ends
      .map((end, index) => ({ ...end, index }))
      .filter(({ lower, upper }) =>
        way === 1 ? upper - lower > STRAIGHT_PX : lower - upper > STRAIGHT_PX,
      )
      .sort((a, b) => a.lower - b.lower);
    group.forEach((line, k) => {
      const share = (k + 1) / (group.length + 1);
      at[line.index] = way === 1 ? 1 - share : share;
    });
  }
  return at;
}

/** One line as an SVG path from the lower row (yLower) up to the upper one (yUpper < yLower). */
export function linePath(end: Ends, share: number, yLower: number, yUpper: number): string {
  const { lower, upper } = end;
  const n = (value: number) => Number(value.toFixed(1));
  if (Math.abs(upper - lower) <= STRAIGHT_PX)
    return `M${n(lower)} ${n(yLower)}L${n(upper)} ${n(yUpper)}`;
  const y = yLower + (yUpper - yLower) * share;
  const way = Math.sign(upper - lower);
  const r = Math.min(CORNER_PX, Math.abs(upper - lower) / 2, yLower - y, y - yUpper);
  return [
    `M${n(lower)} ${n(yLower)}`,
    `V${n(y + r)}`,
    `Q${n(lower)} ${n(y)} ${n(lower + way * r)} ${n(y)}`,
    `H${n(upper - way * r)}`,
    `Q${n(upper)} ${n(y)} ${n(upper)} ${n(y - r)}`,
    `V${n(yUpper)}`,
  ].join('');
}
