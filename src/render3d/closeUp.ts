import * as THREE from 'three';
import { pointInBerth, type BerthFrame, type CloseUpSubject } from '../app/closeUp';
import { DEG } from '../model/angles';
import { boat } from '../model/boat';
import { mapToBoat } from '../model/mapFrame';
import type { BoatState } from '../model/motion';
import type { Vec3 } from '../model/vec3';
import type { CameraPose } from './cameraPresets';
import type { TelltaleSpot } from './boat/telltales';
import { SCENE } from './sceneConfig';

/** What the window asks for, once a frame (`ui/closeUpWindow.ts`). */
export interface CloseUpRequest {
  subject: CloseUpSubject;
  /** The window's own canvas and its size, CSS px. */
  canvas: HTMLCanvasElement;
  widthPx: number;
  heightPx: number;
  /** The close-up fills the view and this small picture shows the whole boat. */
  swapped: boolean;
}

/** A camera for one picture; `up` is the picture's own up. */
interface Shot {
  position: THREE.Vector3;
  target: THREE.Vector3;
  up: THREE.Vector3;
  fovDeg: number;
  near: number;
  far: number;
}

/** Where a berth and the boat lie in the berth's own directions: out from the quay, and across. */
export interface BerthRoom {
  outMin: number;
  outMax: number;
  acrossMin: number;
  acrossMax: number;
}

/**
 * Pure: what the picture of the berth must hold, metres: a strip of quay, the berth, and the boat
 * wherever she is.
 */
export function berthRoom(state: BoatState, berth: BerthFrame): BerthRoom {
  const { berthQuayM, berthRoomM } = SCENE.closeUp;
  const { transomX, stemX } = boat.hull;
  const half = boat.dimensions.beam / 2;
  const room: BerthRoom = {
    outMin: -berthQuayM,
    outMax: stemX - transomX + berthRoomM,
    acrossMin: -berth.widthM / 2 - 1,
    acrossMax: berth.widthM / 2 + 1,
  };
  for (const x of [transomX, stemX]) {
    for (const z of [-half, half]) {
      const { outM: out, acrossM: across } = pointInBerth(state, berth, x, z);
      room.outMin = Math.min(room.outMin, out - berthRoomM);
      room.outMax = Math.max(room.outMax, out + berthRoomM);
      room.acrossMin = Math.min(room.acrossMin, across - berthRoomM / 2);
      room.acrossMax = Math.max(room.acrossMax, across + berthRoomM / 2);
    }
  }
  return room;
}

export interface CloseUpScene {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  size: { width: number; height: number };
  /** The boat's own frame in the scene, and the telltales in it. */
  root: THREE.Object3D;
  spot(sail: 'main' | 'jib'): TelltaleSpot | null;
  throughCloth(sail: 'main' | 'jib' | null): void;
  boat: BoatState;
  /** What must not show in the small picture (wind streaks, rain). */
  hidden: readonly (THREE.Object3D | undefined)[];
  /** The lines: drawn thick enough to be seen from afar, they would stand before the telltales. */
  ropes(): readonly THREE.Object3D[];
  /** Puts what follows the camera (sky, far land) round this one. */
  follow(camera: THREE.Camera): void;
  /** The anchor's place in the scene and the way from it to the bow, or null while it is stowed. */
  anchor(): { at: Vec3; toBow: Vec3; bottomY: number } | null;
  /** Under water: no surface and no sky, and what is far off fades into the sea's colour. */
  underWater(on: boolean): void;
  /** The whole boat as the view showed her before the two changed places. */
  home(aspect: number): CameraPose;
}

export interface CloseUp {
  /** Draws the small picture into the window, at its own pace; call before the main picture. */
  draw(now: number, request: CloseUpRequest | null, on: CloseUpScene): void;
  /** What the main camera looks at while the two have changed places: a box, and from which side. */
  aim(
    subject: CloseUpSubject,
    on: Pick<CloseUpScene, 'root' | 'spot' | 'boat'>,
  ): { box: { min: Vec3; max: Vec3 }; direction: Vec3 } | null;
}

const UP = new THREE.Vector3(0, 1, 0);

export function createCloseUp(): CloseUp {
  const c = SCENE.closeUp;
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, SCENE.camera.far);
  let drawnAt = -Infinity;
  let lastFrame = -Infinity;
  let frameMs = 0;
  /** What the last picture showed: another subject starts without gliding. */
  let key = '';

  // The sail's own directions, eased, in the boat's frame.
  const at = new THREE.Vector3();
  const chord = new THREE.Vector3();
  const up = new THREE.Vector3();
  const windward = new THREE.Vector3();
  let sailKey = '';
  let easedAt = 0;
  const easeSail = (sail: 'main' | 'jib', spot: TelltaleSpot, now: number) => {
    const next = `${sail}${spot.leeSide}`;
    const k = next === sailKey ? 1 - Math.exp(-Math.max(0, now - easedAt) / 1000 / c.followS) : 1;
    sailKey = next;
    easedAt = now;
    at.lerp(spot.position, k);
    chord.lerp(spot.chord, k).normalize();
    up.lerp(spot.up, k).normalize();
    windward.lerp(aside.copy(spot.normal).multiplyScalar(-spot.leeSide), k).normalize();
  };
  const aside = new THREE.Vector3();

  const shot: Shot = {
    position: new THREE.Vector3(),
    target: new THREE.Vector3(),
    up: new THREE.Vector3(),
    fovDeg: 40,
    near: 0.1,
    far: SCENE.camera.far,
  };

  const telltaleShot = (root: THREE.Object3D, spot: TelltaleSpot, aspect: number): Shot => {
    // From the luff to a little behind the ribbon's end.
    const end = SCENE.telltales.lengthM * 1.6;
    shot.target.copy(at).addScaledVector(chord, (end - spot.fromLuffM) / 2);
    shot.position.copy(shot.target).addScaledVector(windward, c.telltaleDistanceM);
    root.localToWorld(shot.target);
    root.localToWorld(shot.position);
    shot.up.copy(up).transformDirection(root.matrixWorld);
    shot.fovDeg = (2 * Math.atan(c.telltaleHalfWidthM / aspect / c.telltaleDistanceM)) / DEG;
    shot.near = 0.1;
    shot.far = SCENE.camera.far;
    return shot;
  };

  let room: BerthRoom | null = null;
  let roomAt = 0;
  const berthShot = (state: BoatState, berth: BerthFrame, aspect: number, now: number): Shot => {
    const next = berthRoom(state, berth);
    if (room) {
      const k = 1 - Math.exp(-Math.max(0, now - roomAt) / 1000 / c.berthFollowS);
      for (const side of ['outMin', 'outMax', 'acrossMin', 'acrossMax'] as const) {
        room[side] += (next[side] - room[side]) * k;
      }
    } else room = next;
    roomAt = now;
    const out = (room.outMin + room.outMax) / 2;
    const across = (room.acrossMin + room.acrossMax) / 2;
    const [x, z] = fromBerth(state, berth, out, across);
    const h = berth.headingDeg * DEG;
    // The quay at the left, the way out to the right.
    const [ux, uz] = mapToBoat(-Math.cos(h), Math.sin(h), state.headingDeg);
    shot.target.set(x, 0, z);
    shot.position.set(x, c.berthHeightM, z);
    shot.up.set(ux, 0, uz);
    const half = Math.max(
      (room.outMax - room.outMin) / 2 / aspect,
      (room.acrossMax - room.acrossMin) / 2,
    );
    shot.fovDeg = (2 * Math.atan(half / c.berthHeightM)) / DEG;
    shot.near = c.berthHeightM - c.berthCutM;
    shot.far = c.berthHeightM + 40;
    return shot;
  };

  const anchorShot = (
    { at: place, toBow, bottomY }: NonNullable<ReturnType<CloseUpScene['anchor']>>,
    aspect: number,
  ): Shot => {
    const a = c.anchor;
    // As wide as the anchor and the first metres of its chain; higher while it hangs above the
    // bottom, and without the bottom once that is too far down to see both.
    const above = place[1] - bottomY;
    const half = Math.max(
      (a.behindM + a.chainM) / 2 / aspect,
      Math.min(above + a.overM, a.tallestM) / 2,
    );
    const low = Math.max(bottomY - a.groundM, place[1] + a.overM - a.groundM - 2 * half);
    const along = above > 0.5 ? 0 : (a.chainM - a.behindM) / 2;
    const [x, , z] = place;
    shot.target.set(x + toBow[0] * along, low + half, z + toBow[2] * along);
    // Beside the chain, a little above the bottom, the bow to the right.
    const far = half / Math.tan((a.fovDeg * DEG) / 2);
    shot.position.set(
      shot.target.x - toBow[2] * far,
      shot.target.y + far * a.lookDown,
      shot.target.z + toBow[0] * far,
    );
    shot.up.copy(UP);
    shot.fovDeg = a.fovDeg;
    shot.near = 0.1;
    shot.far = SCENE.camera.far;
    return shot;
  };

  /** From outboard and above: the rope from its clutch, round the drum and off it, and no arm before it. */
  const winchView = (id: string, root: THREE.Object3D) => {
    const winch = boat.cockpitHardware.winches.find((one) => one.id === id);
    if (!winch) return null;
    const side = Math.sign(winch.z);
    const { eye, targetUpM } = c.winch;
    const target = new THREE.Vector3(winch.x, winch.y + targetUpM, winch.z);
    const from = new THREE.Vector3(eye[0], eye[1], eye[2] * side);
    return {
      target: root.localToWorld(target),
      from: from.transformDirection(root.matrixWorld),
      distanceM: Math.hypot(...eye),
      up: UP.clone().transformDirection(root.matrixWorld),
    };
  };
  const winchShot = (id: string, root: THREE.Object3D, aspect: number): Shot | null => {
    const view = winchView(id, root);
    if (!view) return null;
    shot.target.copy(view.target);
    shot.position.copy(view.target).addScaledVector(view.from, view.distanceM);
    shot.up.copy(view.up);
    shot.fovDeg = (2 * Math.atan(c.winch.halfWidthM / aspect / view.distanceM)) / DEG;
    shot.near = 0.05;
    shot.far = SCENE.camera.far;
    return shot;
  };

  const homeShot = (pose: CameraPose): Shot => {
    shot.position.set(...pose.position);
    shot.target.set(...pose.target);
    shot.up.copy(UP);
    shot.fovDeg = pose.fovDeg;
    shot.near = SCENE.camera.near;
    shot.far = SCENE.camera.far;
    return shot;
  };

  const projected = new THREE.Vector3();
  /**
   * Over the picture of the berth: the way from her stern to the quay as a white line once she is in
   * it; until then the berth's outline, whose yellow stripe on the quay is too thin from this high.
   */
  const drawOver = (
    ctx: CanvasRenderingContext2D,
    state: BoatState,
    berth: BerthFrame,
    width: number,
    height: number,
  ) => {
    const { outM: out, acrossM: across } = pointInBerth(state, berth, boat.hull.transomX, 0);
    const point = (o: number, sideways: number): [number, number] => {
      const [x, z] = fromBerth(state, berth, o, sideways);
      projected.set(x, 1, z).project(camera);
      return [((projected.x + 1) / 2) * width, ((1 - projected.y) / 2) * height];
    };
    const px = width / 400;
    const half = berth.widthM / 2;
    const { transomX, stemX } = boat.hull;
    if (Math.abs(across) > half || out > stemX - transomX) {
      ctx.strokeStyle = c.berthColor;
      ctx.lineWidth = 2.5 * px;
      ctx.beginPath();
      for (const side of [-half, half]) {
        ctx.moveTo(...point(0, side));
        ctx.lineTo(...point(stemX - transomX, side));
      }
      ctx.moveTo(...point(0, -half));
      ctx.lineTo(...point(0, half));
      ctx.stroke();
      return;
    }
    if (out < 0.2) return;
    const [a, b] = [point(0, across), point(out, across)];
    const line = (colour: string, wide: number) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = wide * px;
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      for (const [x, y] of [a, b]) {
        ctx.moveTo(x, y - 7 * px);
        ctx.lineTo(x, y + 7 * px);
      }
      ctx.stroke();
    };
    line('rgb(8 24 38 / 0.8)', 5);
    line('#ffffff', 2.5);
  };

  return {
    draw(now, request, on) {
      const took = now - lastFrame;
      lastFrame = now;
      if (took > 0 && took < 1000) frameMs += (took - frameMs) * 0.1;
      if (!request) {
        key = '';
        sailKey = '';
        room = null;
        return;
      }
      const { subject, canvas, swapped } = request;
      if (subject.kind !== 'berth') room = null;
      const next = swapped ? 'home' : subject.kind === 'telltales' ? subject.sail : subject.kind;
      const pace = c.slower.reduce<number>(
        (ms, limit) => (frameMs > limit.aboveMs ? limit.everyMs : ms),
        c.everyMs,
      );
      if (next === key && now - drawnAt < pace - 2) return;
      const spot = subject.kind === 'telltales' ? on.spot(subject.sail) : null;
      if (subject.kind === 'telltales' && !spot) return;
      const anchor = subject.kind === 'anchor' ? on.anchor() : null;
      if (subject.kind === 'anchor' && !anchor) return;
      const { renderer, scene, size } = on;
      const width = Math.min(Math.round(request.widthPx), size.width);
      const height = Math.min(Math.round(request.heightPx), size.height);
      const ctx = canvas.getContext('2d');
      if (width < 1 || height < 1 || !ctx) return;
      key = next;
      drawnAt = now;
      const aspect = width / height;
      let set: Shot | null;
      if (swapped) set = homeShot(on.home(aspect));
      else if (subject.kind === 'berth') set = berthShot(on.boat, subject.berth, aspect, now);
      else if (subject.kind === 'anchor') set = anchor && anchorShot(anchor, aspect);
      else if (subject.kind === 'winch') set = winchShot(subject.winchId, on.root, aspect);
      else {
        easeSail(subject.sail, spot as TelltaleSpot, now);
        set = telltaleShot(on.root, spot as TelltaleSpot, aspect);
      }
      if (!set) return;
      camera.fov = set.fovDeg;
      camera.aspect = aspect;
      camera.near = set.near;
      camera.far = set.far;
      camera.updateProjectionMatrix();
      camera.position.copy(set.position);
      camera.up.copy(set.up);
      camera.lookAt(set.target);
      camera.updateMatrixWorld();

      const telltales = !swapped && subject.kind === 'telltales';
      const away = [...on.hidden, ...(telltales ? on.ropes() : [])].filter(
        (object) => object?.visible,
      );
      for (const object of away) if (object) object.visible = false;
      if (telltales) on.throughCloth(subject.sail);
      on.follow(camera);
      const sunk = !swapped && subject.kind === 'anchor';
      if (sunk) on.underWater(true);
      const shadowAuto = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.info.reset();
      renderer.setRenderTarget(null);
      renderer.setScissorTest(true);
      renderer.setScissor(0, size.height - height, width, height);
      renderer.setViewport(0, size.height - height, width, height);
      renderer.render(scene, camera);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, size.width, size.height);
      renderer.shadowMap.autoUpdate = shadowAuto;
      if (telltales) on.throughCloth(null);
      if (sunk) on.underWater(false);
      for (const object of away) if (object) object.visible = true;

      // Copied in the same task, before the main picture takes its place.
      const ratio = renderer.getPixelRatio();
      const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.drawImage(renderer.domElement, 0, 0, w, h, 0, 0, w, h);
      if (!swapped && subject.kind === 'berth') drawOver(ctx, on.boat, subject.berth, w, h);
      canvas.dataset.shows = next;
      canvas.dataset.calls = String(renderer.info.render.calls);
    },
    aim(subject, on) {
      if (subject.kind === 'telltales') {
        const spot = on.spot(subject.sail);
        if (!spot) return null;
        easeSail(subject.sail, spot, performance.now());
        const centre = on.root.localToWorld(at.clone().addScaledVector(chord, -0.15));
        const from = windward.clone().transformDirection(on.root.matrixWorld);
        const half = c.telltaleHalfWidthM * 0.7;
        const reach = new THREE.Vector3(half, half, half);
        return {
          box: {
            min: centre.clone().sub(reach).toArray() as Vec3,
            max: centre.clone().add(reach).toArray() as Vec3,
          },
          direction: from.toArray() as Vec3,
        };
      }
      // The large view stays above the water.
      if (subject.kind === 'anchor') return null;
      if (subject.kind === 'winch') {
        const view = winchView(subject.winchId, on.root);
        if (!view) return null;
        const reach = new THREE.Vector3().setScalar(c.winch.halfWidthM * 0.6);
        return {
          box: {
            min: view.target.clone().sub(reach).toArray() as Vec3,
            max: view.target.clone().add(reach).toArray() as Vec3,
          },
          direction: view.from.toArray() as Vec3,
        };
      }
      const { berth } = subject;
      const r = berthRoom(on.boat, berth);
      const corners = [r.outMin, r.outMax].flatMap((out) =>
        [r.acrossMin, r.acrossMax].map((across) => fromBerth(on.boat, berth, out, across)),
      );
      const xs = corners.map(([x]) => x);
      const zs = corners.map(([, z]) => z);
      const h = berth.headingDeg * DEG;
      const [ux, uz] = mapToBoat(-Math.cos(h), Math.sin(h), on.boat.headingDeg);
      // A hair off straight down, towards the picture's foot, so that the quay stays at the left.
      const from = new THREE.Vector3(-ux * 0.03, 1, -uz * 0.03).normalize();
      return {
        box: {
          min: [Math.min(...xs), 0, Math.min(...zs)],
          max: [Math.max(...xs), 0, Math.max(...zs)],
        },
        direction: from.toArray() as Vec3,
      };
    },
  };
}

/** A point given in the berth's directions, in the boat's frame. */
function fromBerth(
  state: BoatState,
  berth: BerthFrame,
  out: number,
  across: number,
): [x: number, z: number] {
  const h = berth.headingDeg * DEG;
  const east = berth.eastM + out * Math.sin(h) + across * Math.cos(h);
  const north = berth.northM + out * Math.cos(h) - across * Math.sin(h);
  return mapToBoat(east - state.eastM, north - state.northM, state.headingDeg);
}
