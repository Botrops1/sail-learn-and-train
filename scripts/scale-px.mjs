// Sizes that follow the monitor (PHASE_DESKTOP_SPEC 6.8). The style sheet is written in plain px;
// this PostCSS plugin (vite.config.ts) turns every size in a declaration into a multiple of the
// custom property `--px`, which is 1px unless src/ui/layout.ts makes it larger on a large monitor.
// The conditions of @media and @container keep their px: they ask about the real window.

/** Strings and url() keep what they say; the third part is a size in px. */
const SIZE = /("[^"]*"|'[^']*'|url\([^)]*\))|(^|[^\w.#-])(-?(?:\d+\.?\d*|\.\d+))px\b/g;

/** Pure: `4px 16px` becomes `calc(4 * var(--px)) calc(16 * var(--px))`; a zero stays as it is. */
export function scalePx(value) {
  return value.replace(SIZE, (all, kept, before, number) => {
    if (kept !== undefined || Number(number) === 0) return all;
    return `${before}calc(${number} * var(--px))`;
  });
}

export function scalePxPlugin() {
  return {
    postcssPlugin: 'scale-px',
    Declaration(decl) {
      if (decl.prop === '--px' || !decl.value.includes('px')) return;
      const scaled = scalePx(decl.value);
      if (scaled !== decl.value) decl.value = scaled;
    },
  };
}
