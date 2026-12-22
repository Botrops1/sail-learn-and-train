import * as THREE from 'three';
import { SCENE } from './sceneConfig';

/** The layer of everything the sea mirrors (0 is the picture itself, 1 the spotlight's). */
const MIRROR_LAYER = 2;

/**
 * The sea as a mirror, at High detail: the larger things above the water (the yacht, her crew, the
 * moored yachts, the quay) drawn once more, upside down about y = 0, into a smaller picture with a
 * clear background. `waterShading.ts` lays it over the water, broken up by the ripples.
 */
export interface WaterMirror {
  /** The picture, and where a point of the scene lies in it; shared with the water's shader. */
  uniforms: {
    uMirror: { value: THREE.Texture | null };
    uMirrorMatrix: { value: THREE.Matrix4 };
    /** 0 = no mirror (Low detail). */
    uMirrorOn: { value: number };
  };
  /** The objects whose meshes are mirrored. */
  setSources(sources: readonly THREE.Object3D[]): void;
  setEnabled(on: boolean): void;
  resize(width: number, height: number): void;
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void;
}

export function createWaterMirror(): WaterMirror {
  const uniforms = {
    uMirror: { value: null as THREE.Texture | null },
    uMirrorMatrix: { value: new THREE.Matrix4() },
    uMirrorOn: { value: 0 },
  };
  let target: THREE.WebGLRenderTarget | undefined;
  let enabled = false;
  let size = { width: 1, height: 1 };
  let sources: readonly THREE.Object3D[] = [];
  const mirrored = new THREE.PerspectiveCamera();
  mirrored.layers.set(MIRROR_LAYER);
  const eye = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const turn = new THREE.Matrix4();
  const water = new THREE.Plane();
  const clip = new THREE.Vector4();
  const corner = new THREE.Vector4();
  const clearColour = new THREE.Color();
  const box = new THREE.Vector3();

  /** Ropes and small fittings are lost between the ripples: only larger meshes are mirrored. */
  const largeEnough = (mesh: THREE.Mesh) => {
    // People are lost between the ripples too, and they have many small faces.
    if (mesh instanceof THREE.SkinnedMesh || mesh.userData.noMirror === true) return false;
    if (mesh instanceof THREE.InstancedMesh) return true;
    const { partId = '' } = mesh.userData as { partId?: string };
    if (partId.startsWith('sail_')) return true;
    if (partId.startsWith('rope_')) return false;
    // Fittings on the deck stand behind the hull's side as the water sees them; the sprayhood is
    // taller and the fenders hang outside.
    if (partId.startsWith('fit_') && !/sprayhood|fender/.test(partId)) return false;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    return (mesh.geometry.boundingBox?.getSize(box).length() ?? 0) > SCENE.waterMirror.minSizeM;
  };
  const tag = () => {
    for (const source of sources) {
      source.traverse((object) => {
        const data = object.userData as { mirrorSeen?: boolean };
        if (data.mirrorSeen) return;
        data.mirrorSeen = true;
        const glows = (object.userData as { glows?: boolean }).glows === true;
        if (glows || (object instanceof THREE.Mesh && largeEnough(object))) {
          object.layers.enable(MIRROR_LAYER);
        }
      });
    }
  };

  return {
    uniforms,
    setSources(next) {
      sources = next;
    },
    setEnabled(on) {
      enabled = on;
      uniforms.uMirrorOn.value = 0;
      if (on) return;
      target?.dispose();
      target = undefined;
      uniforms.uMirror.value = null;
    },
    resize(width, height) {
      const share = SCENE.waterMirror.resolution;
      size = {
        width: Math.max(1, Math.round(width * share)),
        height: Math.max(1, Math.round(height * share)),
      };
      target?.setSize(size.width, size.height);
    },
    render(renderer, scene, camera) {
      if (!enabled) return;
      eye.setFromMatrixPosition(camera.matrixWorld);
      // From under the water there is nothing to mirror.
      uniforms.uMirrorOn.value = eye.y > 0 ? 1 : 0;
      if (eye.y <= 0) return;
      if (!target) {
        target = new THREE.WebGLRenderTarget(size.width, size.height, {
          type: THREE.HalfFloatType,
          samples: 4,
        });
        uniforms.uMirror.value = target.texture;
      }
      tag();
      scene.traverseVisible((object) => {
        if ((object as THREE.Light).isLight) object.layers.enable(MIRROR_LAYER);
      });
      // The camera's mirror image about y = 0: it looks at the scene from under the water.
      turn.extractRotation(camera.matrixWorld);
      ahead.set(0, 0, -1).applyMatrix4(turn).add(eye);
      mirrored.up.set(0, 1, 0).applyMatrix4(turn);
      mirrored.up.y *= -1;
      mirrored.position.set(eye.x, -eye.y, eye.z);
      mirrored.lookAt(ahead.x, -ahead.y, ahead.z);
      mirrored.updateMatrixWorld();
      mirrored.projectionMatrix.copy(camera.projectionMatrix);
      uniforms.uMirrorMatrix.value
        .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        .multiply(mirrored.projectionMatrix)
        .multiply(mirrored.matrixWorldInverse);
      // The near plane is laid along the water, so nothing below it (keel, rudder) is mirrored
      // (E. Lengyel, "Oblique View Frustum Depth Projection and Clipping").
      water.normal.set(0, 1, 0);
      water.constant = SCENE.waterMirror.keepBelowM;
      water.applyMatrix4(mirrored.matrixWorldInverse);
      clip.set(water.normal.x, water.normal.y, water.normal.z, water.constant);
      const p = mirrored.projectionMatrix.elements;
      corner.set(
        (Math.sign(clip.x) + (p[8] ?? 0)) / (p[0] ?? 1),
        (Math.sign(clip.y) + (p[9] ?? 0)) / (p[5] ?? 1),
        -1,
        (1 + (p[10] ?? 0)) / (p[14] ?? 1),
      );
      clip.multiplyScalar(2 / clip.dot(corner));
      p[2] = clip.x;
      p[6] = clip.y;
      p[10] = clip.z + 1;
      p[14] = clip.w;
      mirrored.projectionMatrixInverse.copy(mirrored.projectionMatrix).invert();

      const before = renderer.getRenderTarget();
      const shadowAuto = renderer.shadowMap.autoUpdate;
      const alpha = renderer.getClearAlpha();
      renderer.getClearColor(clearColour);
      // The shadows of the last frame will do; making them here would only see this layer.
      renderer.shadowMap.autoUpdate = false;
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, mirrored);
      renderer.setRenderTarget(before);
      renderer.setClearColor(clearColour, alpha);
      renderer.shadowMap.autoUpdate = shadowAuto;
    },
  };
}
