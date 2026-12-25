/**
 * Layout rule (PHASE_CONSOLE_SPEC 7.3): the console layout (a computer, a tablet held sideways, an
 * unfolded foldable) needs a window of at least 800 × 480 CSS px (560 high until M160) that is not
 * taller than 1.25 times its width; every other window gets the phone layout (`stacked`).
 */
export const CONSOLE_MIN_WIDTH_PX = 800;
export const CONSOLE_MIN_HEIGHT_PX = 480;
export const CONSOLE_MIN_ASPECT = 0.8;
/** From this width the console is wide; below it narrow. */
export const CONSOLE_WIDE_MIN_PX = 1280;

export type LayoutMode = 'stacked' | 'console';

export function layoutModeFor(width: number, height: number): LayoutMode {
  if (!(width > 0) || !(height > 0)) return 'stacked';
  if (width < CONSOLE_MIN_WIDTH_PX || height < CONSOLE_MIN_HEIGHT_PX) return 'stacked';
  if (width / height < CONSOLE_MIN_ASPECT) return 'stacked';
  return 'console';
}

export function consoleWidthOf(width: number): 'narrow' | 'wide' {
  return width < CONSOLE_WIDE_MIN_PX ? 'narrow' : 'wide';
}

/**
 * Text and buttons grow on a large monitor (PHASE_DESKTOP_SPEC 6.8): from a window of 1,664 × 820
 * on, in step with the smaller of its two sides, up to 1.3 times. 1,920 × 1,080 gives 1.15.
 */
export const VIEW_SCALE = { fromWidthPx: 1664, fromHeightPx: 820, most: 1.3 } as const;
/** The band of controls needs this width at its own scale for its lines to stand two across. */
export const BAND_MIN_WIDTH_PX = 1920;

/** Pure: how much larger than written the sizes over the 3D view are; 1 on the phone layout. */
export function viewScaleFor(width: number, height: number): number {
  if (layoutModeFor(width, height) !== 'console') return 1;
  const { fromWidthPx, fromHeightPx, most } = VIEW_SCALE;
  return Math.max(1, Math.min(width / fromWidthPx, height / fromHeightPx, most));
}

/** Pure: the band's own scale: as the view's, but never so large that its lines lose their room. */
export function bandScaleFor(width: number, height: number): number {
  return Math.max(1, Math.min(viewScaleFor(width, height), width / BAND_MIN_WIDTH_PX));
}
