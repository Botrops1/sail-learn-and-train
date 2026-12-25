import * as THREE from 'three';
import { SCENE } from './sceneConfig';

/**
 * When the mouse rests (PHASE_DESKTOP_SPEC 10), worked out from the frames: it says once where, after
 * `restMs` without a move, so that a part is looked up once for each rest and never while the
 * mouse moves or a button is down. Pure.
 */
export function createRest(restMs: number, slackPx: number) {
  let at: { x: number; y: number } | null = null;
  let since: number | null = null;
  let said = false;
  return {
    /** The mouse is at a place (px); returns true when it has left the place it rested at. */
    move(x: number, y: number): boolean {
      if (at && Math.hypot(x - at.x, y - at.y) <= slackPx) return false;
      const left = said;
      at = { x, y };
      since = null;
      said = false;
      return left;
    },
    /** It left the view, or a button went down: nothing until it moves again. */
    stop(): void {
      at = null;
      since = null;
      said = false;
    },
    frame(nowMs: number): { x: number; y: number } | null {
      if (!at || said) return null;
      since ??= nowMs;
      if (nowMs - since < restMs) return null;
      said = true;
      return at;
    },
  };
}

/**
 * Makes ropes shine through everything in front of them, from the sail to the winch: each rope's own
 * shape drawn again, thicker and without depth, a bright core in a soft halo. Being the rope's own
 * geometry it follows her as she moves.
 */
export function createRopeGlow() {
  const c = SCENE.pointing.glow;
  const thicker = { value: 0 };
  const layer = (share: number, opacity: number, order: number) => {
    const material = new THREE.MeshBasicMaterial({
      color: c.color,
      transparent: true,
      opacity,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uThicker = thicker;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uThicker;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\ntransformed += normal * uThicker * ${share.toFixed(2)};`,
        );
    };
    material.customProgramCacheKey = () => `rope-glow-${share}`;
    return { material, order };
  };
  const layers = [layer(c.halo, c.haloOpacity, 20), layer(1, 1, 21)];
  let shown: THREE.Mesh[] = [];
  return {
    /** Lights the ropes among `partIds` under these roots; an empty list puts them out. */
    show(roots: readonly THREE.Object3D[], partIds: readonly string[]): void {
      for (const mesh of shown) mesh.removeFromParent();
      shown = [];
      const ropes: THREE.Mesh[] = [];
      for (const root of roots) {
        root.traverse((object) => {
          const id = (object.userData as { partId?: string }).partId;
          if (!id?.startsWith('rope_') || !partIds.includes(id)) return;
          if (object instanceof THREE.Mesh) ropes.push(object);
        });
      }
      for (const rope of ropes) {
        for (const { material, order } of layers) {
          const mesh = new THREE.Mesh(rope.geometry as THREE.BufferGeometry, material);
          mesh.renderOrder = order;
          mesh.frustumCulled = false;
          mesh.raycast = () => undefined;
          rope.add(mesh);
          shown.push(mesh);
        }
      }
    },
    /** The ropes that shine now (for the browser checks). */
    lit(): string[] {
      return shown.map((mesh) => (mesh.parent?.userData as { partId?: string }).partId ?? '');
    },
    /** Every frame: the core stays about as wide on the screen from near and far. */
    update(eyeToBoatM: number): void {
      // A rope that is laid anew (a turn on the winch) gets a new geometry: the glow goes with it.
      for (const mesh of shown) {
        const rope = mesh.parent as THREE.Mesh | null;
        if (rope && mesh.geometry !== rope.geometry) mesh.geometry = rope.geometry;
      }
      thicker.value = Math.max(c.minM, eyeToBoatM * c.perM);
    },
  };
}
