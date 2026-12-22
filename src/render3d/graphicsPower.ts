import type * as THREE from 'three';

/** Names of renderers that draw with the processor alone (Chromium, Mesa, Windows). */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

export function isSoftwareRenderer(name: string): boolean {
  return SOFTWARE.test(name);
}

/** Whether this computer has no graphics chip the browser can use, so every pixel is worked out by the processor. */
export function drawnByProcessor(renderer: THREE.WebGLRenderer): boolean {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name: unknown = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  return typeof name === 'string' && isSoftwareRenderer(name);
}

/** `fx=1` in the address draws the extras anyway: the browser checks run without a graphics chip. */
export function wantsExtras(search: string): boolean {
  return new URLSearchParams(search).get('fx') === '1';
}
