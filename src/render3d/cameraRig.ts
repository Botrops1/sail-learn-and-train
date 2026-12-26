import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { CameraPreset, HelmView } from '../model/settings';
import type { Vec3 } from '../model/vec3';
import {
  clampCameraPosition,
  clampTarget,
  centrePose,
  focusPose,
  maxPolarAngle,
  presetPose,
  type CameraPose,
  type Lens,
  type PresetOptions,
} from './cameraPresets';
import { SCENE } from './sceneConfig';

export interface CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  /** The preset the camera is at or moving to; `free` after a hand move. */
  readonly preset: CameraPreset;
  /** Moves to a preset with a short transition (or jumps there if `animate` is false). */
  goTo(preset: CameraPreset, animate?: boolean): void;
  /**
   * Call when the drawing size or layout changes. `bottomInset` (CSS px) is covered by the
   * camera buttons: presets frame the boat in the area above it.
   */
  /**
   * `bottomInset` CSS px at the bottom are covered by buttons; `topInset` at the top by the time
   * bar (M10); `rightInset` at the right by the console's step card or drawer: the camera aims at
   * the middle of the free area between them.
   */
  setViewport(
    width: number,
    height: number,
    bottomInset: number,
    options: PresetOptions,
    topInset?: number,
    rightInset?: number,
  ): void;
  /**
   * M140: how much sea the Top view shows (half its width, metres; 0: the boat fills it) from the
   * next `goTo` on, and at once when it is standing too close.
   */
  setTopSea(halfM: number, animate: boolean): void;
  /** M80: the eased free area now shown, as y in CSS px from the view's top. */
  freeArea(): { top: number; bottom: number };
  /** Call once per frame before rendering. */
  update(now: number): void;
  /** Called when the user moves the camera by hand (drag, pinch, wheel). */
  onUserMove(listener: () => void): void;
  /** Debug only (screenshots of close-ups): puts the camera at a pose as if moved by hand. */
  setPose(pose: CameraPose): void;
  /**
   * M49: glides (SCENE.camera.transitionS) to focusPose(box, from, lens, fill, maxDistanceM); `from` is the pose the
   * camera is at or gliding to. Stores box, fill and maxDistanceM while the focus lasts. Lets the orbit come as close as
   * the focus distance (controls.minDistance = min(SCENE.camera.minDistance, d · 0.999)). `onlyCloser` (decided in the M49 PR):
   * maxDistanceM is also capped at the distance of `from`, so the camera only ever comes closer ("Show it working").
   */
  focus(
    box: { min: Vec3; max: Vec3 },
    fill: number,
    maxDistanceM: number,
    onlyCloser?: boolean,
    /** M142: from this side (a unit vector) instead of the side the camera is on. */
    direction?: Vec3,
  ): void;
  /** M143: the box of the focus has moved (a heeling sail, the berth as she turns): the camera keeps to it. */
  follow(box: { min: Vec3; max: Vec3 }, direction: Vec3): void;
  /** M143: where the camera would stand for its preset in a picture of this shape (the close-up window). */
  presetFor(preset: CameraPreset, aspect: number): CameraPose;
  /**
   * M49: ends the focus. glide = true: glides back to the pose of the current preset recomputed for the current lens
   * (presetPose, or lastFreePose for a free camera), then puts the orbit limits back. glide = false (the user dragged):
   * stays; controls.minDistance goes back to SCENE.camera.minDistance only once the camera is that far out (until then it
   * stays at the current distance). No-op without a focus.
   */
  endFocus(glide: boolean): void;
  /** M49: runs once per hand gesture, on its first real movement (the first OrbitControls 'change' while interacting), whatever the preset. */
  onUserDrag(listener: () => void): void;
  /** M49: the pose now (position, target, field of view); the debug hooks read it. */
  pose(): CameraPose;
  /**
   * M64: stores the Helm camera's wheel and direction; never changes the current preset. While the preset is Helm it
   * drops any spotlight focus (no glide back), lets the camera come close, and glides (`animate`, in straight lines: the
   * eye stays, the head turns) or jumps to the new pose.
   */
  setHelmView(view: HelmView, animate: boolean): void;
  /** The free camera's own start is the view from the pier (the real marina), not the side view. */
  setBerthView(on: boolean): void;
  /**
   * M161: the free camera's own start is behind the boat, `deg` to starboard of dead astern, or no
   * longer (undefined). Every call with an angle glides there, also when the learner had moved the
   * camera: a lesson's step begins with the view it speaks of. Leaving moves nothing.
   */
  setAsternView(deg: number | undefined): void;
  /**
   * M115: where the dinghy sailor's pelvis is as drawn and his side (−1…1); the Sailor view's eye follows it. While the
   * preset is Helm the camera moves with it (a glide under way is redirected).
   */
  setSailorEye(sailor: { hip: Vec3; side: number }): void;
  /** M99: glides (SCENE.camera.transitionS, straight) so the orbit turns round `point` (centrePose); a hand move: the preset becomes free. Drops a spotlight focus without gliding back. */
  centreOn(point: Vec3): void;
}

/**
 * Orbit camera with presets (PHASE1_SPEC 6.2): one-finger / left drag rotates, pinch / wheel
 * zooms, two-finger / right drag pans, with damping. Presets glide there in 0.5 s. The camera is
 * kept above the water and outside the hull.
 *
 * `free` is what the camera becomes when moved by hand. Choosing Free again returns to where the
 * user last left it in this session (it is not stored in the URL); before that it is the default
 * view.
 */
export function createCameraRig(domElement: HTMLElement): CameraRig {
  const cam = SCENE.camera;
  const camera = new THREE.PerspectiveCamera(cam.verticalFovDeg, 1, cam.near, cam.far);
  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = cam.dampingFactor;
  controls.minDistance = cam.minDistance;
  controls.maxDistance = cam.maxDistance;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  // M99: left turns, middle and right slide, the wheel and the pinch zoom towards the pointer.
  controls.mouseButtons = {
    LEFT: THREE.MOUSE.ROTATE,
    MIDDLE: THREE.MOUSE.PAN,
    RIGHT: THREE.MOUSE.PAN,
  };
  controls.zoomToCursor = true;
  controls.rotateSpeed = cam.rotateSpeed;
  controls.zoomSpeed = cam.zoomSpeed;
  controls.panSpeed = cam.panSpeed;
  controls.cursorStyle = 'grab';

  let currentPreset: CameraPreset = 'free';
  let movedByHand = false;
  let lastFreePose: CameraPose | undefined;
  let interacting = false;
  let tween:
    { from: CameraPose; to: CameraPose; start: number; mode: 'orbit' | 'straight' } | undefined;
  const listeners: (() => void)[] = [];
  const dragListeners: (() => void)[] = [];
  /** M49: set while a spotlight's focus lasts. */
  let focus:
    | { box: { min: Vec3; max: Vec3 }; fill: number; maxDistanceM: number; direction?: Vec3 }
    | undefined;
  /** M49: the gesture in progress has not reported its first movement yet. */
  let dragReported = true;
  /** M49: after a drag ended a focus, the orbit's own near limit returns once the camera is that far out. */
  let pendingMinDistance = false;

  /**
   * The gesture in progress has really moved: a pointer moved while pressed, or the wheel turned.
   * OrbitControls also reports 'change' when its update only catches up with a pose the rig set
   * (a glide, a preset fitted again, the keep-out push); inside a still tap that is not a hand move
   * and must not turn the camera to Free (issues #203, #205). Capture listeners, so they run before
   * OrbitControls' own handlers of the same event.
   */
  let handMoved = false;
  domElement.addEventListener('pointerdown', () => (handMoved = false), { capture: true });
  domElement.addEventListener(
    'pointermove',
    (event) => {
      if (event.buttons !== 0) handMoved = true;
    },
    { capture: true },
  );
  domElement.addEventListener('wheel', () => (handMoved = true), { capture: true, passive: true });

  controls.addEventListener('start', () => {
    // A glide moves the camera without OrbitControls' update, which then still holds the pose from
    // before it: caught up here, before the gesture starts.
    if (tween) {
      tween = undefined;
      controls.update();
    }
    interacting = true;
    dragReported = false;
  });
  controls.addEventListener('end', () => {
    interacting = false;
  });
  controls.addEventListener('change', () => {
    if (!interacting || !handMoved) return;
    if (!dragReported) {
      dragReported = true;
      dragListeners.forEach((listener) => listener());
    }
    movedByHand = true;
    if (currentPreset !== 'free') {
      currentPreset = 'free';
      listeners.forEach((listener) => listener());
    }
  });

  /** M140: taken over by the next `goTo`, so that the view does not jump by itself. */
  let seaHalfM = 0;
  let viewport = { width: 1, height: 1, inset: 0, top: 0, right: 0 };
  let applied = false;
  type Insets = { inset: number; top: number; right: number };
  let ease: { from: Insets; to: Insets; start: number } | undefined;
  let options: PresetOptions = {};
  /** The lens the whole-boat presets are fitted with: the area above the buttons. */
  let lens: Lens = { verticalFovDeg: cam.verticalFovDeg, aspect: 1 };

  /**
   * Renders a window of a taller virtual image whose centre is the centre of the free area
   * between the bar at the top (`top`) and the buttons at the bottom (`inset`), so the camera
   * aims at the middle of the free area.
   */
  function updateProjection(): void {
    const { width, height, inset, top, right } = viewport;
    // Window coordinates: the free area is [top, height − inset], its centre `c`. The virtual
    // image is as tall as needed to put that centre in its middle.
    const centre = (top + height - inset) / 2;
    const offset = Math.max(0, height - 2 * centre);
    const virtualHeight = 2 * (offset + centre);
    // Across: the free area is [0, width − right]; a virtual image `right` wider, the window at its
    // right end, puts that area's centre in the image's middle.
    const virtualWidth = width + right;
    camera.aspect = virtualWidth / virtualHeight;
    camera.setViewOffset(virtualWidth, virtualHeight, right, offset, width, height);
    camera.updateProjectionMatrix();
  }

  const currentPose = (): CameraPose => ({
    position: camera.position.toArray() as [number, number, number],
    target: controls.target.toArray() as [number, number, number],
    fovDeg: camera.fov,
  });
  /**
   * A preset must be able to stand as far away as it needs to fit the boat in a small free area
   * (a phone at half height), also beyond the orbit limit; the limit holds for hand zooming
   * again as soon as a preset needs less.
   */
  const allowDistanceOf = (pose: CameraPose) => {
    const distance = Math.hypot(
      pose.position[0] - pose.target[0],
      pose.position[1] - pose.target[1],
      pose.position[2] - pose.target[2],
    );
    controls.maxDistance = Math.max(cam.maxDistance, distance * 1.001);
  };
  const apply = (pose: CameraPose) => {
    camera.position.set(...pose.position);
    controls.target.set(...pose.target);
    camera.lookAt(controls.target);
    if (camera.fov !== pose.fovDeg) {
      camera.fov = pose.fovDeg;
      updateProjection();
    }
  };

  function poseFor(preset: CameraPreset): CameraPose {
    if (preset === 'free' && lastFreePose) return lastFreePose;
    return presetPose(preset, lens, options);
  }

  /** The focus pose from the pose the camera would go back to. */
  function focusTarget(from: CameraPose): CameraPose {
    if (!focus) return from;
    const { direction: d } = focus;
    if (d) from = { ...from, position: d, target: [0, 0, 0] };
    return focusPose(focus.box, from, lens, focus.fill, focus.maxDistanceM);
  }
  /** Lets the orbit come as close as `to` (M49). */
  function allowFocusDistance(to: CameraPose): void {
    const distance = Math.hypot(
      to.position[0] - to.target[0],
      to.position[1] - to.target[1],
      to.position[2] - to.target[2],
    );
    controls.minDistance = Math.min(cam.minDistance, distance * 0.999);
  }

  /** M64: the Helm poses are closer than the orbit's near limit: it comes back once the camera is 3 m out. */
  function allowCloseHelm(to: CameraPose): void {
    allowFocusDistance(to);
    pendingMinDistance = true;
  }

  function applyViewport(
    width: number,
    height: number,
    inset: number,
    top: number,
    right = 0,
  ): void {
    applied = true;
    viewport = { width, height, inset, top, right };
    updateProjection();
    const tanHalf = Math.tan((cam.verticalFovDeg * Math.PI) / 360);
    const free = height - inset - top;
    const virtualHeight =
      2 * (Math.max(0, height - (top + height - inset)) + (top + height - inset) / 2);
    lens = {
      verticalFovDeg: (Math.atan((tanHalf * free) / virtualHeight) * 360) / Math.PI,
      aspect: (width - right) / free,
    };
    // A preset keeps the whole boat in view when the screen rotates or folds; so does the
    // default view opened by a `cam=free` link until the user moves the camera.
    if (focus && !interacting) {
      // The focus is fitted again from the pose the camera would go back to.
      const to = focusTarget(poseFor(currentPreset));
      allowDistanceOf(to);
      allowFocusDistance(to);
      if (tween) tween.to = to;
      else apply(to);
    } else if ((currentPreset !== 'free' || !movedByHand) && !interacting) {
      const to = presetPose(currentPreset, lens, options);
      allowDistanceOf(to);
      if (currentPreset === 'helm') allowCloseHelm(to);
      if (tween) tween.to = to;
      else apply(to);
    }
  }

  return {
    camera,
    get preset() {
      return currentPreset;
    },
    goTo(preset, animate = true) {
      pendingMinDistance = false;
      controls.minDistance = cam.minDistance;
      // A preset chosen drops the focus without gliding back: its own glide runs.
      if (focus) focus = undefined;
      else if (currentPreset === 'free' && movedByHand) lastFreePose = currentPose();
      currentPreset = preset;
      options.seaHalfM = seaHalfM;
      const to = poseFor(preset);
      allowDistanceOf(to);
      if (preset === 'helm') allowCloseHelm(to);
      if (animate) tween = { from: currentPose(), to, start: performance.now(), mode: 'orbit' };
      else {
        tween = undefined;
        apply(to);
        controls.update();
      }
    },
    setViewport(width, height, bottomInset, presetOptions, topInset = 0, rightInset = 0) {
      let inset = Math.min(Math.max(0, bottomInset), height * cam.maxBottomInsetShare);
      let top = Math.min(Math.max(0, topInset), height * cam.maxTopInsetShare);
      const right = Math.round(Math.min(Math.max(0, rightInset), width * cam.maxRightInsetShare));
      // A small phone at half height: the boat still gets `minFreePx`; the top gives way first.
      const shortBy = cam.minFreePx - (height - inset - top);
      if (shortBy > 0) {
        const fromTop = Math.min(top, shortBy);
        top -= fromTop;
        inset = Math.max(0, inset - (shortBy - fromTop));
      }
      options = {
        ...presetOptions,
        helm: options.helm,
        sailor: options.sailor,
        berth: options.berth,
        asternDeg: options.asternDeg,
        seaHalfM: options.seaHalfM,
      };
      if (!applied || width !== viewport.width || height !== viewport.height) {
        ease = undefined;
        applyViewport(width, height, inset, top, right);
      } else if (
        ease
          ? ease.to.inset === inset && ease.to.top === top && ease.to.right === right
          : viewport.inset === inset && viewport.top === top && viewport.right === right
      ) {
        // Nothing new: a glide under way keeps its course, an empty one is not started.
      } else {
        // M80: the framing follows a change of the free area softly (SCENE.camera.viewportEaseS).
        ease = {
          from: { inset: viewport.inset, top: viewport.top, right: viewport.right },
          to: { inset, top, right },
          start: performance.now(),
        };
      }
    },
    setTopSea(halfM, animate) {
      seaHalfM = halfM;
      // Shown while the Top view stands too close for it: the camera steps back.
      if (currentPreset === 'top' && halfM > (options.seaHalfM ?? 0)) this.goTo('top', animate);
    },
    freeArea() {
      return { top: viewport.top, bottom: viewport.height - viewport.inset };
    },
    update(now) {
      if (ease) {
        const k = easeInOut(Math.min(1, (now - ease.start) / (cam.viewportEaseS * 1000)));
        applyViewport(
          viewport.width,
          viewport.height,
          ease.from.inset + (ease.to.inset - ease.from.inset) * k,
          ease.from.top + (ease.to.top - ease.from.top) * k,
          ease.from.right + (ease.to.right - ease.from.right) * k,
        );
        if (k >= 1) ease = undefined;
      }
      if (tween) {
        const t = Math.min(1, (now - tween.start) / (cam.transitionS * 1000));
        apply(interpolatePose(tween.from, tween.to, easeInOut(t), tween.mode));
        if (t >= 1) tween = undefined;
        return;
      }
      // M99: the polar limit keeps the camera above the water; it is worked out from the target and
      // distance as they are before the update.
      const distance = camera.position.distanceTo(controls.target);
      controls.maxPolarAngle = maxPolarAngle(controls.target.y, distance, cam.minHeightAboveWater);
      controls.update();
      if (pendingMinDistance && camera.position.distanceTo(controls.target) >= cam.minDistance) {
        controls.minDistance = cam.minDistance;
        pendingMinDistance = false;
      }
      // M99: when the target is held back, the camera moves by the same amount (no twist).
      const raw = controls.target.toArray() as Vec3;
      const target = clampTarget(raw);
      const delta: Vec3 = [target[0] - raw[0], target[1] - raw[1], target[2] - raw[2]];
      if (delta[0] !== 0 || delta[1] !== 0 || delta[2] !== 0) {
        camera.position.add(new THREE.Vector3(...delta));
      }
      controls.target.set(...target);
      const position = clampCameraPosition(camera.position.toArray() as Vec3, target);
      camera.position.set(...position);
      camera.lookAt(controls.target);
      if (!focus && currentPreset === 'free' && movedByHand) lastFreePose = currentPose();
    },
    onUserMove(listener) {
      listeners.push(listener);
    },
    focus(box, fill, maxDistanceM, onlyCloser = false, direction) {
      // `from`: the pose the camera is at, or gliding to.
      const from = tween ? tween.to : currentPose();
      if (onlyCloser) {
        maxDistanceM = Math.min(
          maxDistanceM,
          Math.hypot(
            from.position[0] - from.target[0],
            from.position[1] - from.target[1],
            from.position[2] - from.target[2],
          ),
        );
      }
      if (!focus && currentPreset === 'free' && movedByHand) lastFreePose = currentPose();
      focus = { box, fill, maxDistanceM, ...(direction ? { direction } : {}) };
      const to = focusTarget(from);
      allowDistanceOf(to);
      allowFocusDistance(to);
      tween = { from: currentPose(), to, start: performance.now(), mode: 'orbit' };
    },
    follow(box, direction) {
      if (!focus || interacting) return;
      focus = { ...focus, box, direction };
      const to = focusTarget(poseFor(currentPreset));
      allowDistanceOf(to);
      allowFocusDistance(to);
      if (tween) tween.to = to;
      else apply(to);
    },
    presetFor(preset, aspect) {
      if (preset === 'free' && lastFreePose) return lastFreePose;
      return presetPose(preset, { verticalFovDeg: cam.verticalFovDeg, aspect }, options);
    },
    endFocus(glide) {
      if (!focus) return;
      focus = undefined;
      pendingMinDistance = false;
      if (glide) {
        const to = poseFor(currentPreset);
        allowDistanceOf(to);
        controls.minDistance = cam.minDistance;
        tween = { from: currentPose(), to, start: performance.now(), mode: 'orbit' };
      } else {
        // Stays where the hand left it; the orbit's own limit returns once the camera is that far out.
        const distance = camera.position.distanceTo(controls.target);
        controls.minDistance = Math.min(cam.minDistance, distance * 0.999);
        pendingMinDistance = true;
      }
    },
    onUserDrag(listener) {
      dragListeners.push(listener);
    },
    pose: currentPose,
    setBerthView(on) {
      options = { ...options, berth: on };
    },
    setAsternView(deg) {
      options = { ...options, asternDeg: deg };
      if (deg === undefined) return;
      lastFreePose = undefined;
      movedByHand = false;
      if (currentPreset !== 'free' || focus) return;
      const to = presetPose('free', lens, options);
      allowDistanceOf(to);
      tween = { from: currentPose(), to, start: performance.now(), mode: 'orbit' };
    },
    setHelmView(view, animate) {
      options = { ...options, helm: view };
      if (currentPreset !== 'helm') return;
      focus = undefined;
      const to = presetPose('helm', lens, options);
      allowDistanceOf(to);
      allowCloseHelm(to);
      if (animate) tween = { from: currentPose(), to, start: performance.now(), mode: 'straight' };
      else {
        tween = undefined;
        apply(to);
        controls.update();
      }
    },
    setSailorEye(sailor) {
      options = { ...options, sailor };
      if (currentPreset !== 'helm' || interacting) return;
      const to = presetPose('helm', lens, options);
      if (tween) tween.to = to;
      else {
        apply(to);
        controls.update();
      }
    },
    centreOn(point) {
      focus = undefined;
      pendingMinDistance = false;
      controls.minDistance = cam.minDistance;
      const from = tween ? tween.to : currentPose();
      const to = centrePose(from, point, cam.minDistance, controls.maxDistance);
      allowDistanceOf(to);
      tween = { from: currentPose(), to, start: performance.now(), mode: 'straight' };
      movedByHand = true;
      if (currentPreset !== 'free') {
        currentPreset = 'free';
        listeners.forEach((listener) => listener());
      }
    },
    setPose(pose) {
      tween = undefined;
      movedByHand = true;
      currentPreset = 'free';
      apply(pose);
      controls.update();
      lastFreePose = currentPose();
    },
  };
}

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Glides the orbit centre in a straight line and the camera around it (distance, height angle
 * and the shorter way round), so a preset change never cuts through the boat. `straight` (M64, Helm
 * views): position, target and field of view each in a straight line.
 */
function interpolatePose(
  from: CameraPose,
  to: CameraPose,
  t: number,
  mode: 'orbit' | 'straight' = 'orbit',
): CameraPose {
  if (mode === 'straight') {
    const lerp = (a: Vec3, b: Vec3): Vec3 => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ];
    return {
      position: lerp(from.position, to.position),
      target: lerp(from.target, to.target),
      fovDeg: from.fovDeg + (to.fovDeg - from.fovDeg) * t,
    };
  }
  const target = new THREE.Vector3(...from.target).lerp(new THREE.Vector3(...to.target), t);
  const a = new THREE.Spherical().setFromVector3(
    new THREE.Vector3(...from.position).sub(new THREE.Vector3(...from.target)),
  );
  const b = new THREE.Spherical().setFromVector3(
    new THREE.Vector3(...to.position).sub(new THREE.Vector3(...to.target)),
  );
  let dTheta = b.theta - a.theta;
  if (dTheta > Math.PI) dTheta -= 2 * Math.PI;
  if (dTheta < -Math.PI) dTheta += 2 * Math.PI;
  const s = new THREE.Spherical(
    a.radius + (b.radius - a.radius) * t,
    a.phi + (b.phi - a.phi) * t,
    a.theta + dTheta * t,
  );
  const position = new THREE.Vector3().setFromSpherical(s).add(target);
  return {
    position: position.toArray() as [number, number, number],
    target: target.toArray() as [number, number, number],
    fovDeg: from.fovDeg + (to.fovDeg - from.fovDeg) * t,
  };
}
