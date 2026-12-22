/** Names of renderers that draw with the processor alone (Chromium, Mesa, Windows). */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

export function isSoftwareRenderer(name: string): boolean {
  return SOFTWARE.test(name);
}

/**
 * Whether this computer has no graphics chip the browser can use, so every pixel is worked out by
 * the processor. Asked on a canvas of its own, before the renderer is made.
 */
export function drawnByProcessor(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return false;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name: unknown = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return typeof name === 'string' && isSoftwareRenderer(name);
}

/** `fx=1` in the address draws the full picture anyway: the browser checks run without a graphics chip. */
export function wantsFullPicture(search: string): boolean {
  return new URLSearchParams(search).get('fx') === '1';
}

/** The address the page was opened with: the app rewrites it (without `fx`) before the 3D view is made. */
const openedWith = typeof window === 'undefined' ? '' : window.location.search;

export function pageWantsFullPicture(): boolean {
  return wantsFullPicture(openedWith);
}
