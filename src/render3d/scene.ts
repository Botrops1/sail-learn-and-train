import * as THREE from 'three';
import type { GhostNow } from '../app/ghost';
import type { AppState, Store } from '../app/store';
import { circleFromBoat, exerciseDef, twaSignedDeg } from '../model/exercises';
import { crewAboard } from '../model/crew';
import { highlightIds } from '../model/panelEntries';
import { travellerPicture } from '../model/pictures';
import { handlePose } from '../model/handlePose';
import { panelReadings } from '../model/helmPanel';
import { runningRopes, winchWraps } from '../model/realistic';
import { smoothstep } from '../model/angles';
import { hasFeature, isDinghy } from '../model/boat';
import type { RigState } from '../model/sim';
import { capsizeBoomYawDeg } from '../model/dinghy';
import {
  captainPlacement,
  capsizeSailor,
  crossingSailor,
  sailorPlacement,
  type CaptainPlacement,
  type SailorPlacement,
} from '../model/people';
import { boat } from '../model/boat';
import { halfBeamAt } from '../model/hullShape';
import { labelAnchors } from '../model/labels3d';
import { DEG, knToMps } from '../model/angles';
import { area } from '../model/area';
import { sunPosition } from '../model/sun';
import { waveTrains } from '../model/waves';
import { HORIZON_LAYERS, type HorizonLayer } from '../model/horizonLand';
import { chainPoints } from '../model/anchor';
import { SEABED_ENV } from '../model/harbourForces';
import { mapToBoat, modulo } from '../model/mapFrame';
import type { Vec3 } from '../model/vec3';
import type { Detail } from '../model/settings';
import type { RenderStats } from '../ui/debugOverlay';
import { onPointing, point, pointingNow, unpoint } from '../ui/pointing';
import { tapTaken } from '../ui/viewTap';
import { endSpotlight, onSpotlight, spotlightNow, type Spotlight } from '../ui/spotlight';
import { buildBoat } from './boat';
import { daylighting } from './daylight';
import { cloudTexture, rippleNormalMap } from './environment';
import { buildAnchorChain } from './anchorChain';
import { navLightsShown } from '../model/navLights';
import { buildBay } from './bay';
import { buildBayPlants } from './bayPlants';
import { townNight } from './facade';
import { buildHarbourDetail } from './harbourDetail';
import { buildExerciseTarget } from './exerciseTarget';
import { createGhostBoat } from './ghostBoat';
import { buildGoalWay } from './goalWay';
import { buildMarina } from './marina';
import { realHorizonProfile, REAL, type SeamarkKind } from '../model/realArea';
import { buildSeabed } from './seabed';
import { placeKind } from '../model/places';
import { buildLandObjects } from './landObjects';
import { buildRealPiers } from './realPiers';
import { buildMooringLines } from './mooringLines';
import { buildCrew, type CrewModel } from './people/crew';
import { buildMarks } from './marks';
import { buildSeamarks } from './seamarks';
import { buildHorizonLand } from './horizonLand';
import { buildSkyDome } from './skyDome';
import { skyColours } from './skyColours';
import { buildWaterSurface } from './waterSurface';
import { createCameraRig } from './cameraRig';
import { asternAngleDeg, helmPose } from './cameraPresets';
import { createPicker, isDoubleTap, type TapMark } from './picking';
import { createFinish, type Finish } from './finish';
import { drawnByProcessor, pageWantsFullPicture } from './graphicsPower';
import { createWaterMirror } from './waterMirror';
import { cabinLight, sailAir, shimmerTime } from './boat/shading';
import { buildGulls } from './gulls';
import { motionTime } from './motionTime';
import { buildSpray } from './spray';
import { buildRain } from './rain';
import { coverSky, createWeatherLook } from './weatherLook';
import { skyKind } from '../model/weather';
import { SCENE } from './sceneConfig';
import { buildDangerZone } from './dangerZone';
import { buildForceArrows, type PushId } from './forceArrows';
import { viewDirection } from './cameraPresets';
import type { Pushes } from '../app/pushes';
import { createRest, createRopeGlow } from './pointer';
import { buildWindRose, roseNames, roseRadiusM } from './windRose';
import { t, type StringKey } from '../ui/i18n';
import { NARROW_TENT, useSmoothShadows, WIDE_TENT } from './shadowFilter';
import { createCloseUp, type CloseUpRequest } from './closeUp';
import { buildWake } from './wake';
import { buildWindStreaks } from './wind';
import { createWorld } from './world';

export interface SceneView {
  /** The 3D view's canvas (the app listens for a lost graphics context). */
  readonly canvas: HTMLCanvasElement;
  /** The device pixel ratio the renderer uses (capped; lower at low detail). */
  readonly pixelRatio: number;
  /**
   * Resizes the drawing buffer; `bottomInset` CSS px at the bottom are covered by buttons and
   * `topInset` at the top by the time bar (M10), `rightInset` at the right by the console's step
   * card or drawer. In the stacked (portrait) layout the Top view shows the bow pointing up.
   */
  resize(
    width: number,
    height: number,
    bottomInset: number,
    stacked: boolean,
    topInset?: number,
    rightInset?: number,
  ): void;
  render(now: number): void;
  /** M143: the small second picture, or none; called every frame before `render`. */
  showCloseUp(request: CloseUpRequest | null): void;
  /** M148: whether this part is on the boat now; a mainsail rolled into the mast is not. */
  isDrawn(partId: string): boolean;
  /** The arrows of "Why?" (M142); null: none. The camera goes to where they are seen best, and back. */
  showPushes(pushes: Pushes | null): void;
  /** M146: the last try as a see-through boat (`app/ghost.ts`), or none. */
  showGhost(ghost: GhostNow | null): void;
  /** Where its words belong on the canvas now, CSS px; null: out of the picture. */
  ghostTip(): { x: number; y: number } | null;
  /** Where the arrows end on the canvas now, CSS px. */
  pushTips(): { id: PushId; x: number; y: number }[];
  /**
   * Whether the ring of courses lies on the water now (M140, `app/windRose.ts`), and whether the
   * learner has it switched on at all: then the Top view stands back far enough to show it.
   */
  showWindRose(shown: boolean, on: boolean): void;
  /** Draw calls and triangles of the last frame (debug overlay). */
  stats(): RenderStats;
  /**
   * Where each label of the labels in 3D sits on the canvas now (CSS px, M5), in priority order;
   * points behind the camera are left out.
   */
  labelPoints(): ScreenPoint[];
  /**
   * The captain's head on the canvas now (CSS px), and the mast's x (`midX`); null when he is
   * hidden, behind the camera or outside the picture, and on the map.
   */
  captainPoint(): { x: number; y: number; midX: number } | null;
}

export interface ScreenPoint {
  id: string;
  x: number;
  y: number;
}

/**
 * The 3D view (PHASE1_SPEC 6): sky, semi-transparent water with a scale grid, the Hanse 508
 * with its moving boom, mainsail and ropes, wind streaks, the orbit camera with presets, and
 * tap-to-identify. Each frame draws the rig as the store holds it.
 * Boat frame = three.js frame: x forward, y up, z starboard (PHASE1_SPEC 4).
 *
 * M3b: a procedural sky that the boat and the water reflect, rippled water and, at high detail,
 * soft sun shadows. Changing the detail rebuilds the boat with the other materials.
 */
export function createScene(host: HTMLElement, store: Store): SceneView {
  // Without a graphics chip the picture is plainer, or the app would crawl: no mirror and finish,
  // no smoothed edges, no shadows at Low, a sea without ripples and plain hills.
  const fullPicture = !drawnByProcessor() || pageWantsFullPicture();
  const renderer = new THREE.WebGLRenderer({
    antialias: fullPicture,
    powerPreference: 'high-performance',
  });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = SCENE.light.toneMappingExposure;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  useSmoothShadows();
  // M49: the spotlight draws a frame in three passes; the debug overlay counts all of them.
  renderer.info.autoReset = false;
  renderer.domElement.classList.add('scene-canvas');
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  // The dome draws the sky; `render` sets the fog colour every frame.
  const dome = buildSkyDome(cloudTexture());
  scene.add(dome.object);
  // M104: the distant land. A child of the scene, not of the world group (which is shifted with
  // the map): it follows the camera, so it is never reached. Not in the picker or reflections.
  const horizonLand = buildHorizonLand(undefined, fullPicture);
  // The real area has no made-up horizon land, marina or bay (PHASE_REAL_AREA_SPEC 4.4): their
  // objects are built from the Adriatic's numbers but never added (M126 draws the real land).
  const madeUp = area.real === undefined;
  if (madeUp) scene.add(horizonLand.object);
  else {
    // M126: the real horizon: the far layer follows the boat's position, the near one is off.
    scene.add(horizonLand.object);
    horizonLand.layers.near.visible = false;
    horizonLand.setProfile('near', new Array(360).fill(0));
  }
  let horizonAt: { e: number; n: number } | null = null;
  /** The heading the land was last drawn with (the debug probe reads it). */
  let drawnHeadingDeg = 0;
  scene.fog = new THREE.Fog(0xffffff, SCENE.fogNear, SCENE.fogFar);
  // The reflections: the dome seen from the boat, blurred by three.js (PMREM). Made at High
  // detail only, the first time they are needed (phones start on Low and skip the work), and
  // again when the sky has changed (PHASE3_SPEC 10.5).
  const skyScene = new THREE.Scene();
  const reflectionDome = new THREE.Mesh(dome.object.geometry, dome.object.material);
  reflectionDome.frustumCulled = false;
  skyScene.add(reflectionDome);
  let pmrem: THREE.PMREMGenerator | undefined;
  let reflections: THREE.WebGLRenderTarget | undefined;
  let reflectionsStale = true;
  let reflectionsAtMs = -Infinity;
  const reflectionsSun = new THREE.Vector3();
  scene.environmentIntensity = SCENE.light.environmentIntensity;

  const hemisphere = new THREE.HemisphereLight(
    SCENE.light.skyColor,
    SCENE.light.groundColor,
    SCENE.light.hemisphereIntensity,
  );
  const sun = new THREE.DirectionalLight(0xffffff, SCENE.light.sunIntensity);
  const fill = new THREE.DirectionalLight(0xffffff, SCENE.light.fillIntensity);
  // The detail's base light levels; `render` scales them by the time of day every frame.
  const baseLight = { hemisphere: 0, sun: 0, fill: 0 };
  const middaySun = new THREE.Color(SCENE.light.sunColour);
  const warmSun = new THREE.Color(SCENE.daylight.warmSun);
  const moonColour = new THREE.Color(SCENE.daylight.moonColour);
  const belowColour = new THREE.Color();
  const belowNight = new THREE.Color(SCENE.daylight.nightBelow);
  const belowDay = new THREE.Color(SCENE.sky.belowHorizon);
  fill.position.set(...SCENE.light.fillDirection);
  configureSunShadow(sun);
  scene.add(hemisphere, sun, sun.target, fill);

  const initial = store.getState();
  const holder = new THREE.Group();
  holder.name = 'boatHolder';
  // M116: the capsized dinghy's sailor is drawn in this group: the boat's frame without the roll,
  // so he floats upright while the hull lies over.
  const levelHolder = new THREE.Group();
  levelHolder.name = 'boatHolderLevel';
  let captainLevel = false;
  let detail: Detail = initial.settings.detail;
  let boatModel = buildBoat(initial.controls, initial.rig, detail);
  let fendersOut = initial.harbour.fendersOut;
  boatModel.setFendersOut(fendersOut);
  let thrusters = initial.thrusters;
  boatModel.setThrusters(thrusters);
  let anchorStowed = initial.anchor.phase === 'stowed';
  // M111: the captain's last placement (the debug hook reads it) and the frame time of the last
  // call, for the pose's easing; reset when the boat is rebuilt.
  let captainAtMs: number | null = null;
  let captainLast: { placement: CaptainPlacement; hidden: boolean } | null = null;
  // M115: the dinghy sailor's side as drawn (he takes a moment to cross the boat), how long the
  // crossing has run, the simulation time of the last frame (a Reset puts it back) and the eye
  // last handed to the camera.
  let shownSide: 1 | -1 | null = null;
  let crossT = 0;
  let sailorTimeS = 0;
  let sailorEyeKey = '';
  type SailorDrawn = { placement: SailorPlacement; side: number };
  boatModel.setAnchorStowed(anchorStowed);
  // M50: the winch handle is drawn in Realistic ropes only; the check is on the handle's identity.
  let drawnHandle: AppState['realistic']['handle'] | null = null;
  let drawnHandleShown: boolean | null = null;
  const syncHandle = (state: AppState, force = false) => {
    const show = state.settings.ropesMode === 'realistic';
    if (!force && state.realistic.handle === drawnHandle && show === drawnHandleShown) return;
    drawnHandle = state.realistic.handle;
    drawnHandleShown = show;
    boatModel.setHandle(show ? handlePose(state.realistic) : null, show);
  };
  syncHandle(initial, true);
  holder.add(boatModel.root);
  const dangerZone = buildDangerZone();
  holder.add(dangerZone.object);
  const forces = buildForceArrows();
  holder.add(forces.object);
  let pushes: Pushes | null = null;
  const windRose = buildWindRose(
    new Map(
      roseNames().map(({ word }) => {
        const key =
          word === 'wind' ? 'autopilot.wind' : word === 'no_go' ? 'map.noGo' : `pos.${word}`;
        return [word, t(key as StringKey)] as const;
      }),
    ),
  );
  let roseWanted = false;
  let roseOn: boolean | null = null;
  const ripples = rippleNormalMap();
  const mirror = createWaterMirror();
  const water = buildWaterSurface(ripples, mirror.uniforms, fullPicture);
  const streaks = buildWindStreaks();
  const world = createWorld(water.object);
  const marks = buildMarks();
  world.group.add(marks.object);
  const marina = buildMarina();
  if (madeUp) world.group.add(marina.object);
  const exerciseTarget = buildExerciseTarget();
  world.group.add(exerciseTarget.object);
  const goalWay = buildGoalWay();
  world.group.add(goalWay.object);
  const harbourDetail = buildHarbourDetail();
  if (madeUp) world.group.add(harbourDetail.object);
  const seabed = buildSeabed(undefined, detail);
  world.group.add(seabed.object);
  const landObjects = buildLandObjects();
  if (!madeUp) world.group.add(landObjects.object);
  const realPiers = buildRealPiers();
  if (!madeUp) world.group.add(realPiers.object);
  const seamarks = buildSeamarks();
  if (!madeUp) world.group.add(seamarks.object);
  const bay = buildBay();
  if (madeUp) world.group.add(bay.object);
  const bayPlants = buildBayPlants();
  if (madeUp) world.group.add(bayPlants.object);
  // The crew (High): built when first seen, and carried by the boat of the day.
  let crew: CrewModel | undefined;
  const mooringLines = buildMooringLines();
  world.group.add(mooringLines.object);
  const anchorChain = buildAnchorChain(detail);
  world.group.add(anchorChain.object);
  const ghostBoat = createGhostBoat();
  let ghostNow: GhostNow | null = null;
  world.group.add(ghostBoat.object);
  const wake = buildWake();
  scene.add(holder, levelHolder, world.group, wake.object, streaks.object, windRose.object);
  // Movement for the look alone; left out for someone who asked their device for less motion.
  const lively = fullPicture && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const spray = lively ? buildSpray() : undefined;
  const gulls = lively ? buildGulls() : undefined;
  const rain = buildRain();
  for (const moving of [spray, gulls, rain]) if (moving) scene.add(moving.object);
  // The weather: the picture only (`model/weather.ts`).
  const weather = createWeatherLook();
  let weatherAt = 0;
  let weatherTimeS = 0;
  const reflectionsWeather = { cover: 0, heaps: 0 };
  const rainLight = new THREE.Color();
  const whiteRain = new THREE.Color(0xffffff);

  // What the sea mirrors at High detail. The real area's land has too many triangles to draw twice.
  mirror.setSources([
    holder,
    levelHolder,
    marks.object,
    ...(madeUp
      ? [marina.object, harbourDetail.object, bay.object, bayPlants.object]
      : [seamarks.object, realPiers.object]),
  ]);
  let finish: Finish | undefined;
  const sizeExtras = () => {
    const width = Math.max(1, Math.round(size.width * pixelRatio));
    const height = Math.max(1, Math.round(size.height * pixelRatio));
    mirror.resize(width, height);
    finish?.resize(width, height);
  };

  const rig = createCameraRig(renderer.domElement);
  const camera = rig.camera;
  rig.setHelmView(store.getState().camera.helm, false);
  rig.setBerthView(!madeUp && placeKind(store.getState().harbour.place) === 'marina');
  let asternKey = '';
  /** M161: a lesson seen from behind: where the camera stands, decided when a step begins. */
  const syncAstern = (state: AppState): void => {
    const run = state.exercise;
    const key = run === null ? '' : `${run.id}|${run.step}`;
    if (key === asternKey) return;
    asternKey = key;
    const lesson = run === null ? undefined : exerciseDef(run.id);
    if (!lesson?.fromBehind) {
      rig.setAsternView(undefined);
      return;
    }
    const target = circleFromBoat(lesson.targets?.[0], state.boat);
    rig.setAsternView(asternAngleDeg(twaSignedDeg(state) < 0 ? -1 : 1, target?.starboardDeg));
  };
  syncAstern(store.getState());
  rig.goTo(store.getState().camera.preset, false);
  rig.onUserMove(() => store.dispatch({ type: 'setCameraPreset', preset: 'free' }));

  const picker = createPicker(camera, holder, water.pickTarget, [
    marks.object,
    seabed.object,
    ...(madeUp ? [] : [landObjects.object, seamarks.object, realPiers.object]),
    ...(madeUp ? [marina.object, harbourDetail.object, bay.object] : []),
    mooringLines.object,
    anchorChain.object,
    goalWay.object,
  ]);
  // M99 (review of the PR): the info card a tap opens sits over the lower part of the 3D view on a phone,
  // so for the double-tap window after a tap it lets taps through to the 3D view (style.css, data-tap-through).
  let tapThroughTimer: ReturnType<typeof setTimeout> | undefined;
  const setTapThrough = (on: boolean) => {
    clearTimeout(tapThroughTimer);
    const view = renderer.domElement.closest<HTMLElement>('.view');
    if (!view) return;
    if (on) {
      view.dataset.tapThrough = '1';
      tapThroughTimer = setTimeout(() => setTapThrough(false), SCENE.picking.doubleTapMs);
    } else delete view.dataset.tapThrough;
  };
  listenForTaps(
    renderer.domElement,
    (x, y) => {
      setTapThrough(true);
      // A tap on the 3D view ends the spotlight; its glide back starts after OrbitControls' 'start'.
      // (The phone's part card ends its own, once the tap has chosen another part or none.)
      if (!spot?.stays) stopSpotlight(true);
      const rect = renderer.domElement.getBoundingClientRect();
      const partId = picker.pick(x, y, rect.width, rect.height);
      // M148: the quiz asks for a part.
      if (tapTaken(partId)) return;
      const state = store.getState();
      // M50: the first tap on the handle selects it; the second walks to its station (M112: it takes
      // time) and the next one, once he stands there, takes it (not in Learn, where the Ropes
      // section has no stations to put it back).
      if (
        partId === 'part_winch_handle' &&
        state.selection === 'part_winch_handle' &&
        state.settings.ropesMode === 'realistic' &&
        state.appMode !== 'learn' &&
        state.realistic.handle.place !== 'carried'
      ) {
        const real = state.realistic;
        if (real.station !== real.handle.station || real.walk !== null) {
          store.dispatch({
            type: 'realistic',
            action: { type: 'station', station: real.handle.station },
          });
        } else {
          store.dispatch({ type: 'realistic', action: { type: 'handle', to: 'carry' } });
        }
        return;
      }
      store.dispatch({ type: 'select', partId });
    },
    (x, y) => {
      // M99: a double tap turns the orbit round the spot; the first tap already selected.
      setTapThrough(false);
      if (rig.preset === 'map') return;
      const rect = renderer.domElement.getBoundingClientRect();
      const point = picker.point(x, y, rect.width, rect.height);
      if (point) rig.centreOn(point);
    },
  );

  // M141: the mouse resting on a part names it (the console layout only; a finger does not rest).
  const { restMs, slackPx, ignored } = SCENE.pointing;
  const rest = createRest(restMs, slackPx);
  let stackedLayout = false;
  const restedEye = new THREE.Vector3();
  const leave = () => {
    rest.stop();
    unpoint('view');
  };
  renderer.domElement.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || event.buttons !== 0 || stackedLayout) return;
    if (rest.move(event.clientX, event.clientY)) unpoint('view');
  });
  for (const type of ['pointerleave', 'pointerdown', 'wheel'] as const) {
    renderer.domElement.addEventListener(type, leave, { passive: true });
  }
  const lookUnderMouse = (now: number) => {
    // A camera that moves takes the part away from under the mouse.
    if (pointingNow()?.from === 'view' && restedEye.distanceTo(camera.position) > 0.01) leave();
    const at = rest.frame(now);
    if (!at) return;
    const rect = renderer.domElement.getBoundingClientRect();
    const partId = picker.pick(at.x - rect.left, at.y - rect.top, rect.width, rect.height);
    if (partId === null || (ignored as readonly string[]).includes(partId)) return;
    restedEye.copy(camera.position);
    point({ partId, from: 'view', x: at.x, y: at.y });
  };

  // Debug only (`?debug=1`): lets the screenshot script aim taps at small and thin parts.
  if (store.getState().settings.debug) {
    Object.assign(window, {
      __sailDebug: {
        /** M130: how many dots of the way are drawn, and whether the goal's flag is. */
        goalWay: () => goalWay.shown(),
        /** M141: the ropes that shine because the mouse or the keyboard points at them. */
        pointedRopes: () => ropeGlow.lit(),
        /** M140: the course lit on the ring on the water, and where its arrow stands; null when hidden. */
        windRose: () => windRose.shown(),
        /** M128: how many sea marks are built now. */
        seamarkCount: () => seamarks.count(),
        /** M128: how many sea-mark lights are showing now. */
        seamarkLights: () => seamarks.lightsShowing(),
        /** M141: the part a tap at this place would find (CSS px in the canvas). */
        partAt: (x: number, y: number) => {
          const rect = renderer.domElement.getBoundingClientRect();
          return picker.pick(x, y, rect.width, rect.height);
        },
        hitCentres: () => {
          const rect = renderer.domElement.getBoundingClientRect();
          return picker.hitCentres(rect.width, rect.height);
        },
        /** M105: true when a mesh of the boat with this part id is visible together with all its parents. */
        partVisible: (partId: string) => partDrawn(partId),
        /** M131: his head on the canvas, for the bubble's tail. */
        captainPoint: () => captainPoint(),
        /** M111: the captain's last placement and whether he was hidden; null before the first frame. */
        captain: () =>
          captainLast === null
            ? null
            : {
                x: captainLast.placement.feet[0],
                y: captainLast.placement.feet[1],
                z: captainLast.placement.feet[2],
                /** M115: the drawn pelvis (the dinghy sailor; during a crossing too). */
                hip: captainLast.placement.hip ?? null,
                faceDeg: captainLast.placement.faceDeg,
                pose: captainLast.placement.pose,
                hidden: captainLast.hidden,
                walkedM: captainLast.placement.walkedM,
              },
        /** True if the boat has a mesh with this part id (M58: a boat without a thruster has no tunnel). */
        hasPart: (partId: string) => {
          let found = false;
          boatModel.root.traverse((object) => {
            if (object.userData.partId === partId) found = true;
          });
          return found;
        },
        /**
         * M73: canvas position (CSS px) of a tap point on the first visible marina or harbour
         * detail mesh with this part id that is on screen (an instanced mesh: the first instance
         * that is) and that a tap would reach (the canvas is the top element there, not the sheet
         * or a chip, and the picker names this part, not a rope in front), or null when none is. The point is the middle of the mesh's box, no higher
         * than 1.5 m above its foot: a yacht's mast and a light's top are thin, so the middle of
         * the hull and of the tower is the point to tap.
         */
        marinaPartScreen: (partId: string) => {
          const rect = renderer.domElement.getBoundingClientRect();
          const instance = new THREE.Matrix4();
          let found: { x: number; y: number } | null = null;
          for (const root of [marina.object, harbourDetail.object]) {
            root.updateMatrixWorld(true);
            root.traverse((object) => {
              if (found || !(object instanceof THREE.Mesh)) return;
              if (object.userData.partId !== partId || !object.visible) return;
              object.geometry.computeBoundingBox();
              const box = object.geometry.boundingBox as THREE.Box3;
              const centre = box.getCenter(new THREE.Vector3());
              centre.y = Math.min(centre.y, box.min.y + 1.5);
              const count = object instanceof THREE.InstancedMesh ? object.count : 1;
              for (let i = 0; i < count && !found; i += 1) {
                const world = centre.clone();
                if (object instanceof THREE.InstancedMesh) {
                  object.getMatrixAt(i, instance);
                  world.applyMatrix4(instance);
                }
                const ndc = world.applyMatrix4(object.matrixWorld).project(camera);
                if (Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1 || ndc.z > 1) continue;
                const point = {
                  x: ((ndc.x + 1) / 2) * rect.width,
                  y: ((1 - ndc.y) / 2) * rect.height,
                };
                // Only a point a tap would reach: not under the sheet, the chips or a card.
                const top = document.elementFromPoint(rect.left + point.x, rect.top + point.y);
                if (top !== renderer.domElement) continue;
                // …and not behind a rope or another part that the tap would hit first.
                if (picker.pick(point.x, point.y, rect.width, rect.height) !== partId) continue;
                found = point;
              }
            });
          }
          return found;
        },
        /** Canvas position (CSS px) of a point in boat coordinates. */
        project: (x: number, y: number, z: number) => {
          const rect = renderer.domElement.getBoundingClientRect();
          const ndc = new THREE.Vector3(x, y, z).applyMatrix4(holder.matrixWorld).project(camera);
          return { x: ((ndc.x + 1) / 2) * rect.width, y: ((1 - ndc.y) / 2) * rect.height };
        },
        /** Canvas position (CSS px) of a point along a part's pick segments (e.g. a rope). */
        partPoint: (partId: string, fraction = 0.5) => {
          let found: THREE.Vector3 | undefined;
          boatModel.root.traverse((object) => {
            const segments = (object.userData as { partId?: string; pickSegments?: Vec3[][] })
              .pickSegments;
            if (found || object.userData.partId !== partId || !segments?.length) return;
            const segment = segments[Math.floor(fraction * (segments.length - 1))];
            if (!segment?.[0] || !segment[1]) return;
            found = new THREE.Vector3(...segment[0])
              .lerp(new THREE.Vector3(...segment[1]), 0.5)
              .applyMatrix4(object.matrixWorld);
          });
          if (!found) return null;
          const rect = renderer.domElement.getBoundingClientRect();
          const ndc = found.project(camera);
          return { x: ((ndc.x + 1) / 2) * rect.width, y: ((1 - ndc.y) / 2) * rect.height };
        },
        /** M63: what the helm panel last drew and posed. */
        panelStats: () => boatModel.panelStats(),
        /** M60: counts over the ropes as last drawn (points, whipped tails, sides, braid). */
        ropeStats: () => boatModel.ropeStats(),
        /**
         * M60: the box round every mesh with this part id that is visible together with all its
         * ancestors, in boat coordinates (the frame `project` takes), or null when none is.
         */
        partBox: (partId: string) => {
          const box = new THREE.Box3();
          let any = false;
          holder.updateMatrixWorld(true);
          const inverse = holder.matrixWorld.clone().invert();
          boatModel.root.traverse((object) => {
            if (!(object instanceof THREE.Mesh) || object.userData.partId !== partId) return;
            for (let up: THREE.Object3D | null = object; up; up = up.parent) {
              if (!up.visible) return;
            }
            const own = new THREE.Box3().setFromObject(object).applyMatrix4(inverse);
            box.union(own);
            any = true;
          });
          return any ? { min: box.min.toArray() as Vec3, max: box.max.toArray() as Vec3 } : null;
        },
        /** Puts the camera at a position looking at a target (close-up screenshots). */
        setView: (position: Vec3, target: Vec3, fovDeg: number = SCENE.camera.verticalFovDeg) =>
          rig.setPose({ position, target, fovDeg }),
        /** Sets the flogging damage of the sails (0…1), so a torn sail can be shot at once (M9). */
        setDamage: (main: number, jib: number) => {
          const state = store.getState();
          store.dispatch({ type: 'load', state: { ...state, sailDamage: { main, jib } } });
        },
        /** M49: the spotlight now and the camera's distance to its target. */
        spotlight: () => {
          const now = spotlightNow();
          if (!now) return null;
          const pose = rig.pose();
          const [p, t] = [pose.position, pose.target];
          return {
            partId: now.partId,
            kind: now.kind,
            distanceM: Math.hypot(p[0] - t[0], p[1] - t[1], p[2] - t[2]),
          };
        },
        /** M49: where the camera is now. */
        cameraPose: () => {
          const pose = rig.pose();
          return { position: pose.position, target: pose.target };
        },
        /** M126: the real terrain's centre and vertex count (null in the made-up area). */
        realTerrain: () => seabed.realTerrain(),
        /** M126b: how many land objects the real area drew round the terrain's centre (null in the made-up area). */
        landObjects: () => landObjects.counts(),
        /** M104: where the distant land is and how big it is. */
        horizonLandState: () => ({
          position: horizonLand.object.position.toArray() as Vec3,
          cameraPosition: camera.position.toArray() as Vec3,
          rotationYDeg: horizonLand.object.rotation.y / DEG,
          vertices: {
            far: horizonLand.layers.far.geometry.getAttribute('position').count,
            near: horizonLand.layers.near.geometry.getAttribute('position').count,
          },
        }),
        /**
         * M104: a ray from the camera towards a compass bearing and an elevation: which land layer
         * it meets, and where a point along it lands on the canvas (CSS px). The direction comes
         * from the model's `mapToBoat`, not from the land's own transform.
         */
        horizonLandProbe: (bearingDeg: number, elevationDeg: number) => {
          const b = bearingDeg * DEG;
          const [fwd, stbd] = mapToBoat(Math.sin(b), Math.cos(b), drawnHeadingDeg);
          const direction = new THREE.Vector3(fwd, Math.tan(elevationDeg * DEG), stbd).normalize();
          horizonLand.object.updateMatrixWorld(true);
          const raycaster = new THREE.Raycaster(camera.position.clone(), direction);
          // The nearer of the two rings that the ray meets.
          let hit: HorizonLayer | null = null;
          let nearest = Infinity;
          for (const layer of HORIZON_LAYERS) {
            const first = raycaster.intersectObject(horizonLand.layers[layer], false)[0];
            if (first && first.distance < nearest) {
              nearest = first.distance;
              hit = layer;
            }
          }
          const rect = renderer.domElement.getBoundingClientRect();
          const ndc = camera.position.clone().addScaledVector(direction, 100).project(camera);
          const x = ((ndc.x + 1) / 2) * rect.width;
          const y = ((1 - ndc.y) / 2) * rect.height;
          return {
            x,
            y,
            inside: x >= 0 && x <= rect.width && y >= 0 && y <= rect.height && ndc.z < 1,
            hit,
          };
        },
        /** Draw calls and triangles of the last frame. */
        stats: () => ({
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
        }),
      },
    });
  }

  // Debug only (`?debug=1`): the gust profile of the last frame and a buoy's place on the canvas.
  if (store.getState().settings.debug) {
    Object.assign(window, {
      /** M80: the free area the camera frames and the whole boat model's box on the screen (CSS px). */
      __sailCamera: {
        freeArea: () => rig.freeArea(),
        boatBox: () => {
          const box = new THREE.Box3().setFromObject(boatModel.root);
          const height = renderer.domElement.clientHeight;
          const width = renderer.domElement.clientWidth;
          let top = Infinity;
          let bottom = -Infinity;
          let left = Infinity;
          let right = -Infinity;
          for (const x of [box.min.x, box.max.x]) {
            for (const y of [box.min.y, box.max.y]) {
              for (const z of [box.min.z, box.max.z]) {
                const ndc = new THREE.Vector3(x, y, z).project(camera);
                const px = ((ndc.x + 1) / 2) * width;
                const py = ((1 - ndc.y) / 2) * height;
                top = Math.min(top, py);
                bottom = Math.max(bottom, py);
                left = Math.min(left, px);
                right = Math.max(right, px);
              }
            }
          }
          return { top, bottom, left, right };
        },
      },
      __sailWater: {
        gustProfile: () => water.gustProfile(),
        /** Where the drawn sun lies on the canvas (CSS px), or null while it is not drawn. */
        sunScreen: () => {
          if (!sunShown) return null;
          const rect = renderer.domElement.getBoundingClientRect();
          const ndc = sunPoint
            .copy(camera.position)
            .addScaledVector(lastSkyDirection, SCENE.sky.domeRadiusM)
            .project(camera);
          if (ndc.z > 1 || ndc.z < -1) return null;
          return { x: ((ndc.x + 1) / 2) * rect.width, y: ((1 - ndc.y) / 2) * rect.height };
        },
        /** M128: the screen position of the built sea mark of a kind nearest the boat that is in front of the camera. */
        seamarkScreen: (kind: SeamarkKind) => {
          const rect = renderer.domElement.getBoundingClientRect();
          for (const mark of seamarks.builtOfKind(kind)) {
            const ndc = mark.getWorldPosition(new THREE.Vector3()).project(camera);
            if (ndc.z > 1 || ndc.z < -1 || Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1) continue;
            return { x: ((ndc.x + 1) / 2) * rect.width, y: ((1 - ndc.y) / 2) * rect.height };
          }
          return null;
        },
        buoyScreen: (id: string) => {
          const buoy = marks.buoyObject(id);
          if (!buoy) return null;
          const rect = renderer.domElement.getBoundingClientRect();
          const ndc = buoy.getWorldPosition(new THREE.Vector3()).project(camera);
          if (ndc.z > 1 || ndc.z < -1) return null;
          return { x: ((ndc.x + 1) / 2) * rect.width, y: ((1 - ndc.y) / 2) * rect.height };
        },
      },
    });
  }

  // Ropes that share a control light up together (PHASE1_SPEC 7.2), e.g. the outhaul with the
  // main furling line, or the rudder with both wheels.
  let highlight = createHighlighter(boatModel.root);
  // M141: what the mouse rests on is tinted too, more weakly, and a rope shines from end to end.
  const ropeGlow = createRopeGlow();
  const pointedIds = () => highlightIds(pointingNow()?.partId ?? null);
  const light = (selection: string | null) => {
    highlight(highlightIds(selection), pointedIds());
    ropeGlow.show([boatModel.root, mooringLines.object], pointedIds());
  };
  onPointing(() => light(store.getState().selection));
  light(store.getState().selection);

  let size = { width: 1, height: 1 };
  let pixelRatio = 1;
  /** Puts the renderer, lights, water and materials in the given detail level. */
  const applyDetail = () => {
    const high = detail === 'high';
    pixelRatio = Math.min(
      window.devicePixelRatio || 1,
      high ? SCENE.maxPixelRatio : SCENE.maxPixelRatioLow,
    );
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(size.width, size.height, false);
    // Shadows at both details; at Low a smaller map and fewer casters (boat/index.ts).
    renderer.shadowMap.enabled = high || (SCENE.shadows.atLow && fullPicture);
    sun.shadow.radius = high && fullPicture ? WIDE_TENT : NARROW_TENT;
    sun.shadow.normalBias = high ? SCENE.shadows.normalBias : SCENE.shadows.normalBiasLow;
    const mapSize = high ? SCENE.shadows.mapSize : SCENE.shadows.mapSizeLow;
    if (sun.shadow.mapSize.x !== mapSize) {
      sun.shadow.mapSize.set(mapSize, mapSize);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    // The reflections (High only) are made in `render`, when stale or when the sky has turned.
    scene.environment = high ? (reflections?.texture ?? null) : null;
    reflectionsStale = true;
    mirror.setEnabled(high && fullPicture);
    if (high && fullPicture) finish ??= createFinish();
    else {
      finish?.dispose();
      finish = undefined;
    }
    sizeExtras();
    baseLight.hemisphere = high
      ? SCENE.light.hemisphereIntensityHigh
      : SCENE.light.hemisphereIntensity;
    baseLight.sun = high ? SCENE.light.sunIntensityHigh : SCENE.light.sunIntensity;
    baseLight.fill = high ? SCENE.light.fillIntensityHigh : SCENE.light.fillIntensity;
    water.setDetail(detail);
    seabed.setDetail(detail);
  };
  applyDetail();

  store.subscribe((state, previous) => {
    const preset = state.camera.preset;
    if (state.harbour.place !== previous.harbour.place) {
      rig.setBerthView(!madeUp && placeKind(state.harbour.place) === 'marina');
    }
    syncAstern(state);
    // M64: a new Helm view. Coming to Helm from another preset: stored first, the preset's own glide runs;
    // a change that also leaves Helm (reset, load, back): only stored; otherwise it turns on the spot.
    if (state.camera.helm !== previous.camera.helm) {
      if (preset !== 'helm' || (preset !== previous.camera.preset && rig.preset !== 'helm')) {
        rig.setHelmView(state.camera.helm, false);
      } else {
        stopSpotlight(null);
        rig.setHelmView(state.camera.helm, true);
      }
    }
    // The map leaves the 3D camera where it is: going back to the same view needs no move.
    if (preset !== 'map' && preset !== previous.camera.preset && preset !== rig.preset) {
      // (A preset chosen drops the focus itself: its own glide runs.)
      stopSpotlight(null);
      rig.goTo(preset);
    }
    // M49: the spotlight ends, and the camera stays, when something else is chosen.
    if (
      spot &&
      ((!spot.stays &&
        ((state.selection !== previous.selection && state.selection !== null) ||
          state.appMode !== previous.appMode)) ||
        state.settings.detail !== previous.settings.detail)
    ) {
      stopSpotlight(false);
      // The boat is built anew: what was lit is gone, whoever holds it.
      endSpotlight();
    }
    if (state.settings.detail !== detail) {
      detail = state.settings.detail;
      crew?.object.removeFromParent();
      holder.remove(boatModel.root);
      dispose(boatModel.root);
      boatModel.dispose();
      boatModel = buildBoat(state.controls, state.rig, detail);
      captainAtMs = null;
      captainLevel = false;
      boatModel.setFendersOut(state.harbour.fendersOut);
      boatModel.setThrusters(state.thrusters);
      boatModel.setAnchorStowed(anchorStowed);
      syncHandle(state, true);
      holder.add(boatModel.root);
      highlight = createHighlighter(boatModel.root);
      light(state.selection);
      applyDetail();
    } else if (state.selection !== previous.selection) light(state.selection);
    // The fenders: a check of its own, since a Show me changes the selection and the fenders at once.
    if (state.harbour.fendersOut !== fendersOut) {
      fendersOut = state.harbour.fendersOut;
      boatModel.setFendersOut(fendersOut);
    }
    // The boat's own anchor is hidden while the anchor is down (the chain draws it at its end).
    if ((state.anchor.phase === 'stowed') !== anchorStowed) {
      anchorStowed = state.anchor.phase === 'stowed';
      boatModel.setAnchorStowed(anchorStowed);
    }
    // The thrusters' water jets show while a joystick is held.
    if (state.thrusters !== thrusters) {
      thrusters = state.thrusters;
      boatModel.setThrusters(thrusters);
    }
  });

  const panelEye = new THREE.Vector3();
  const lastSkyDirection = new THREE.Vector3(0, 1, 0);
  const sunPoint = new THREE.Vector3();
  let sunShown = false;
  /** Makes the reflections of the sky (PHASE3_SPEC 10.5) when stale or the sky has turned. */
  const updateReflections = (now: number, skyDirection: THREE.Vector3) => {
    const turnedDeg = reflectionsSun.angleTo(skyDirection) / DEG;
    const due = reflectionsStale || turnedDeg >= SCENE.reflections.minTurnDeg;
    if (!due || (now - reflectionsAtMs) / 1000 < SCENE.reflections.minIntervalS) return;
    pmrem ??= new THREE.PMREMGenerator(renderer);
    const previousTarget = reflections;
    reflections = pmrem.fromScene(skyScene, 0, 0.1, SCENE.sky.domeRadiusM + 10, {
      size: SCENE.reflections.size,
    });
    previousTarget?.dispose();
    scene.environment = reflections.texture;
    reflectionsSun.copy(skyDirection);
    reflectionsStale = false;
    reflectionsAtMs = now;
  };

  // M49 (issue #77): the spotlight of "Where is it?" and "Show it working" (PHASE8_SPEC 7.4).
  // The camera glides close to the part, a veil darkens the frame and the part is drawn again
  // over it. It lasts until a tap, Escape, a drag or another choice; the store never knows.
  interface ActiveSpot {
    meshes: THREE.Mesh[];
    lit: THREE.Object3D[];
    /** The phone's part card ends it. */
    stays: boolean;
    removeListeners: () => void;
  }
  let spot: ActiveSpot | null = null;
  let veil: { scene: THREE.Scene; camera: THREE.OrthographicCamera } | undefined;
  const SPOT_LAYER = 1;

  /** Ends the spotlight; `glide` true glides the camera back, false leaves it, null leaves the focus to the caller. */
  function stopSpotlight(glide: boolean | null): void {
    if (!spot) return;
    if (glide !== null) rig.endFocus(glide);
    // M171: the phone's card holds the fading until it closes; only the camera moves on.
    if (!spot.stays) endSpotlight();
  }

  function clearSpot(): void {
    if (!spot) return;
    boatModel.revealPanels(false);
    for (const object of spot.lit) object.layers.disable(SPOT_LAYER);
    spot.removeListeners();
    spot = null;
  }

  /** What belongs to the boat: herself, and the lines and the chain that hold her. */
  const gear = () => [boatModel.root, mooringLines.object, anchorChain.object];

  const outside = (object: THREE.Object3D) => {
    for (let o: THREE.Object3D | null = object; o; o = o.parent)
      if (o === boatModel.root) return false;
    return true;
  };

  function partDrawn(partId: string): boolean {
    let drawn = false;
    for (const root of gear())
      root.traverse((object) => {
        drawn ||= object.userData.partId === partId && visibleUpTree(object);
      });
    return drawn;
  }

  function visibleUpTree(object: THREE.Object3D): boolean {
    for (let o: THREE.Object3D | null = object; o; o = o.parent) if (!o.visible) return false;
    return true;
  }

  function startSpotlight(request: Spotlight): void {
    const ids = new Set([...highlightIds(request.partId), ...(request.also ?? [])]);
    // M62: the panel's instruments show from anywhere while a spotlight looks for them.
    boatModel.revealPanels(true);
    const meshes: THREE.Mesh[] = [];
    // The lines and the chain count where the spotlight is a card's (M171, M173).
    for (const root of request.stays ? gear() : [boatModel.root]) {
      root.updateWorldMatrix(true, true);
      root.traverse((object) => {
        const data = object.userData as { partId?: string };
        if (
          object instanceof THREE.Mesh &&
          data.partId &&
          ids.has(data.partId) &&
          visibleUpTree(object)
        ) {
          meshes.push(object);
        }
      });
    }
    if (meshes.length === 0) {
      // A part in the world group (the quay) or a hidden one: only today's selection.
      endSpotlight();
      return;
    }
    const box = new THREE.Box3();
    const instance = new THREE.Vector3();
    const half = SCENE.spotlight.instanceHalfM;
    const { gearReachM, watchRoomM } = SCENE.spotlight;
    for (const mesh of meshes) {
      if (outside(mesh)) {
        // A line or the chain runs far away and under the water: its end at the boat counts.
        const at = mesh.geometry.getAttribute('position');
        for (let i = 0; i < at.count; i += 1) {
          instance.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld);
          if (instance.y > 0 && Math.hypot(instance.x, instance.z) < gearReachM)
            box.expandByPoint(instance);
        }
        continue;
      }
      const points = (mesh.userData as { hitPoints?: Vec3[] }).hitPoints ?? [];
      if (points.length > 1) {
        // Drawn several times in one mesh (cleats, fenders): the instance nearest to the camera.
        let best = Infinity;
        const nearest = new THREE.Vector3();
        for (const point of points) {
          instance.set(...point).applyMatrix4(mesh.matrixWorld);
          const d = instance.distanceToSquared(camera.position);
          if (d < best) {
            best = d;
            nearest.copy(instance);
          }
        }
        box.expandByPoint(nearest.clone().subScalar(half));
        box.expandByPoint(nearest.clone().addScalar(half));
      } else {
        box.union(new THREE.Box3().setFromObject(mesh));
      }
    }
    if (request.also) box.expandByScalar(watchRoomM);
    const where = request.kind === 'where';
    if (request.still || box.isEmpty()) rig.endFocus(false);
    else
      rig.focus(
        { min: box.min.toArray() as Vec3, max: box.max.toArray() as Vec3 },
        where ? SCENE.spotlight.whereFill : SCENE.spotlight.showFill,
        SCENE.camera.maxDistance,
        // "Show it working" only ever comes closer than the pose the camera is at or gliding to.
        !where,
      );
    // The meshes and every light go on layer 1, so the part can be drawn again over the veil.
    const lit: THREE.Object3D[] = [...meshes];
    scene.traverse((object) => {
      if ((object as THREE.Light).isLight) lit.push(object);
    });
    for (const object of lit) object.layers.enable(SPOT_LAYER);
    // The tap that started it must not end it: the listeners come on the next frame.
    let armed = 0;
    let cancelled = false;
    const stays = request.stays === true;
    const onPointerDown = (event: PointerEvent) => {
      if (!stays && event.target !== renderer.domElement) stopSpotlight(true);
    };
    const onKey = (event: KeyboardEvent) => {
      if (!stays && event.key === 'Escape') stopSpotlight(true);
    };
    const onPopState = () => stopSpotlight(false);
    armed = requestAnimationFrame(() => {
      if (!cancelled) document.addEventListener('pointerdown', onPointerDown, true);
    });
    document.addEventListener('keydown', onKey);
    window.addEventListener('popstate', onPopState);
    spot = {
      meshes,
      lit,
      stays,
      removeListeners: () => {
        cancelled = true;
        cancelAnimationFrame(armed);
        document.removeEventListener('pointerdown', onPointerDown, true);
        document.removeEventListener('keydown', onKey);
        window.removeEventListener('popstate', onPopState);
      },
    };
  }

  onSpotlight((request) => {
    // The part's card was closed: back to the view it was opened from, unless a hand turned it.
    if (!request && spot?.stays) rig.endFocus(true);
    clearSpot();
    if (request) startSpotlight(request);
  });
  // M142: the camera stands where the arrows are seen best, until a hand moves it.
  let whyView = false;
  // M143: the close-up window, and whether the two pictures have changed places.
  const closeUp = createCloseUp();
  let closeUpNow: CloseUpRequest | null = null;
  let swapped = false;
  let homePreset: AppState['camera']['preset'] = 'side-port';
  const aboveWater = { color: new THREE.Color(), near: 0, far: 0 };
  let nightNow = 0;
  const closeUpOn = () => ({
    renderer,
    scene,
    size: { width: size.width, height: canvasHeight },
    root: boatModel.root,
    spot: boatModel.telltales.spot,
    throughCloth: boatModel.telltales.throughCloth,
    boat: store.getState().boat,
    hidden: [streaks.object, windRose.object, forces.object, rain.object, gulls?.object],
    ropes: () =>
      boatModel.root.children.filter(({ userData }) =>
        String((userData as { partId?: string }).partId ?? '').startsWith('rope_'),
      ),
    follow(eye: THREE.Camera) {
      dome.object.position.copy(eye.position);
      horizonLand.object.position.set(eye.position.x, 0, eye.position.z);
    },
    anchor() {
      const { anchor, boat: at } = store.getState();
      if (anchor.phase === 'stowed') return null;
      const points = chainPoints(anchor, at, SEABED_ENV, 2);
      const [bow, end] = points.map(([east, north, up]): Vec3 => {
        const [x, z] = mapToBoat(east - at.eastM, north - at.northM, at.headingDeg);
        return [x, up, z];
      });
      if (!bow || !end) return null;
      const reach = Math.hypot(bow[0] - end[0], bow[2] - end[2]);
      // Straight under the bow: the boat's own direction.
      const toBow: Vec3 =
        reach < 0.5 ? [-1, 0, 0] : [(bow[0] - end[0]) / reach, 0, (bow[2] - end[2]) / reach];
      const [e, n] = points[1] ?? [0, 0];
      return { at: end, toBow, bottomY: -SEABED_ENV.depthAt(e, n) };
    },
    underWater(on: boolean) {
      for (const object of [water.object, dome.object, horizonLand.object, seabed.object])
        object.visible = !on;
      anchorChain.showGround(on);
      const fog = scene.fog as THREE.Fog;
      if (!on) {
        fog.color.copy(aboveWater.color);
        fog.near = aboveWater.near;
        fog.far = aboveWater.far;
        scene.background = null;
        return;
      }
      aboveWater.color.copy(fog.color);
      aboveWater.near = fog.near;
      aboveWater.far = fog.far;
      const { waterColor, nightShare, fadeM } = SCENE.closeUp.anchor;
      fog.color.set(waterColor).multiplyScalar(1 - (1 - nightShare) * nightNow);
      [fog.near, fog.far] = fadeM;
      scene.background = fog.color;
    },
    home: (aspect: number) => rig.presetFor(homePreset, aspect),
  });
  /** The winch in the small picture, for the ropes round it. */
  const closeUpWinch = (): { closeUp?: Vec3 } => {
    const subject = closeUpNow?.swapped ? null : closeUpNow?.subject;
    if (subject?.kind !== 'winch') return {};
    const winch = boat.cockpitHardware.winches.find(({ id }) => id === subject.winchId);
    return winch ? { closeUp: [winch.x, winch.y, winch.z] } : {};
  };
  const syncSwap = () => {
    const wanted = closeUpNow?.swapped === true && !spot;
    const aim = wanted && closeUpNow ? closeUp.aim(closeUpNow.subject, closeUpOn()) : null;
    if (wanted && !swapped && aim) {
      swapped = true;
      homePreset = rig.preset;
      rig.focus(aim.box, SCENE.closeUp.swapFill, SCENE.camera.maxDistance, false, aim.direction);
    } else if (!wanted && swapped) {
      swapped = false;
      // A hand has taken the camera, or another view was chosen: that one stays.
      if (!spot) rig.endFocus(true);
    } else if (swapped && aim) rig.follow(aim.box, aim.direction);
  };
  rig.onUserDrag(() => {
    if (spot?.stays) rig.endFocus(false);
    else stopSpotlight(false);
    if (swapped) rig.endFocus(false);
    if (whyView) rig.endFocus(false);
    whyView = false;
  });

  /** A frame with the spotlight: the scene, the veil, then the spotlit meshes again (7.4). */
  function renderSpotlit(): void {
    if (!veil) {
      const quad = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.MeshBasicMaterial({
          color: SCENE.spotlight.dimColor,
          transparent: true,
          opacity: SCENE.spotlight.dimOpacity,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      quad.frustumCulled = false;
      const veilScene = new THREE.Scene();
      veilScene.add(quad);
      veil = { scene: veilScene, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
    }
    renderer.autoClear = false;
    renderer.clear();
    renderer.render(scene, camera);
    renderer.render(veil.scene, veil.camera);
    camera.layers.set(SPOT_LAYER);
    const shadowAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.render(scene, camera);
    camera.layers.set(0);
    renderer.shadowMap.autoUpdate = shadowAuto;
    renderer.autoClear = true;
  }

  let canvasHeight = 1;
  /** A point of the boat on the canvas, CSS px; null behind the camera. */
  const onCanvas = (x: number, y: number, z: number): { x: number; y: number } | null => {
    projected.set(x, y, z).applyMatrix4(holder.matrixWorld).project(camera);
    if (projected.z > 1 || projected.z < -1) return null;
    return {
      x: ((projected.x + 1) / 2) * size.width,
      y: ((1 - projected.y) / 2) * canvasHeight,
    };
  };
  const captainPoint = () => {
    if (!captainLast || captainLast.hidden || store.getState().camera.preset === 'map') return null;
    const [x, y, z] = captainLast.placement.feet;
    const head = onCanvas(x, y + SCENE.people.speakHeightM, z);
    if (!head || head.x < 0 || head.x > size.width || head.y < 0 || head.y > canvasHeight) {
      return null;
    }
    const { mast } = boat.rig;
    return { ...head, midX: (onCanvas(mast.x, mast.footY, 0) ?? head).x };
  };
  return {
    canvas: renderer.domElement,
    get pixelRatio() {
      return pixelRatio;
    },
    resize(width, height, bottomInset, stacked, topInset = 0, rightInset = 0) {
      if (width <= 0 || height <= 0) return;
      size = { width, height };
      stackedLayout = stacked;
      renderer.setSize(width, height, false);
      sizeExtras();
      canvasHeight = height;
      rig.setViewport(width, height, bottomInset, { topBowUp: stacked }, topInset, rightInset);
    },
    showCloseUp(request) {
      closeUpNow = request;
    },
    isDrawn: partDrawn,
    render(now) {
      const state = store.getState();
      syncSwap();
      rig.update(now);
      syncHandle(state);
      camera.updateMatrixWorld();
      lookUnderMouse(now);
      ropeGlow.update(camera.position.length());
      // Pixel size at 1 m: the projection's vertical scale over the canvas height (CSS px).
      const ropeView = {
        eye: camera.position.toArray() as [number, number, number],
        metresPerPixelAt1m: 2 / (camera.projectionMatrix.elements[5] * canvasHeight),
        ...closeUpWinch(),
      };
      // The captain's idle movement and the sailor's crossing run on the frame time, not at all
      // while paused.
      const captainDt =
        captainAtMs === null ? 0 : Math.min(0.1, Math.max(0, (now - captainAtMs) / 1000));
      captainAtMs = now;
      // M115: the dinghy's sailor sits opposite the boom; when the boom crosses, he crosses the
      // boat over `dinghy.crossS` seconds (drawing only). A link, Reset or a boat start shows
      // him at once on the state's side.
      let sailor: SailorDrawn | null = null;
      if (isDinghy()) {
        const crossS = boat.dinghy?.crossS ?? 1;
        const side = state.dinghy.sailorSide;
        if (shownSide === null || state.rig.timeS < sailorTimeS - 1e-6) {
          shownSide = side;
          crossT = 0;
        }
        sailorTimeS = state.rig.timeS;
        if (side !== shownSide) {
          crossT += state.paused ? 0 : captainDt;
          if (crossT >= crossS) {
            shownSide = side;
            crossT = 0;
          }
        } else crossT = 0;
        if (side !== shownSide) {
          const u = smoothstep(0, crossS, crossT);
          sailor = {
            placement: crossingSailor(state.dinghy.sit, shownSide, u),
            side: shownSide * (1 - 2 * u),
          };
        } else {
          sailor = {
            placement: sailorPlacement(state.dinghy.sit, shownSide),
            side: shownSide,
          };
        }
      }
      // M116: in a capsize the sailor is in the water or on the board, in the unrolled frame.
      const swimmer = isDinghy() ? capsizeSailor(state.dinghy.capsize) : null;
      if (captainLevel !== (swimmer !== null)) {
        captainLevel = swimmer !== null;
        boatModel.setCaptainFrame(captainLevel ? levelHolder : null);
      }
      // The sheet and the tiller extension keep to his seat; he himself and the Sailor view's eye follow the swimmer.
      const drawn: SailorDrawn | null = swimmer
        ? { placement: swimmer, side: state.dinghy.capsize.side }
        : sailor;
      if (drawn) {
        const key = `${drawn.placement.hip.join(',')}|${drawn.side}`;
        if (key !== sailorEyeKey) {
          sailorEyeKey = key;
          rig.setSailorEye({ hip: drawn.placement.hip, side: drawn.side });
        }
      }
      boatModel.update(
        state.rig,
        state.controls,
        ropeView,
        flashingRopes(state),
        state.settings.ropesMode === 'realistic' ? winchWraps(state.realistic) : undefined,
        state.sailDamage,
        state.gennaker,
        {
          picture: state.picture,
          travellerCarPct: state.travellerCarPct,
          boomYawDeg: drawnBoomYaw(state),
          boardPct: state.dinghy.boardPct,
          sailor:
            sailor && shownSide !== null
              ? {
                  sit: state.dinghy.sit,
                  sailorSide: shownSide,
                  handFwd: sailor.placement.hand.fwd,
                  handAft: sailor.placement.hand.aft,
                }
              : undefined,
        },
      );
      // M111: the captain stands where the mode, the station and the wheel put him; in the Helm
      // view of his own wheel the camera is at his eyes, so he is not drawn.
      const placement: CaptainPlacement = drawn
        ? drawn.placement
        : captainPlacement({
            ropesMode: state.settings.ropesMode,
            realistic: state.realistic,
            helmWheel: state.camera.helm.wheel,
          });
      // On the dinghy the camera of the Sailor view sits at his eyes, so he is not drawn there.
      const eye = drawn ? null : helmPose(state.camera.helm).position;
      const captainHidden =
        state.camera.preset === 'helm' &&
        (eye === null ||
          Math.hypot(placement.feet[0] - eye[0], placement.feet[2] - eye[2]) <
            SCENE.people.hideNearEyeM);
      // His idle movement runs on the simulation clock, so Pause freezes him with the rest (issue #32);
      // his easing to it gets no frame time while paused, or he would still settle (issue #308).
      boatModel.setCaptain(placement, captainHidden, state.rig.timeS, state.paused ? 0 : captainDt);
      captainLast = { placement, hidden: captainHidden };
      if (fullPicture && detail === 'high' && hasFeature('winches')) {
        crew ??= buildCrew();
        if (crew.object.parent !== boatModel.root) boatModel.root.add(crew.object);
        crew.update(
          crewAboard(
            state.settings.ropesMode,
            state.exercise === null ? null : state.exercise.options.crew,
          ),
          mooringLines.crewWalk(),
          state.rig.timeS,
          state.paused ? 0 : captainDt,
        );
      }
      dangerZone.update(state.rig);
      forces.update(pushes);
      // The sails and the streaks feel the apparent wind (PHASE2_SPEC 6.6).
      // They move with the simulation clock, so they stand still while paused (issue #32).
      streaks.update(state.rig.wind.awaDeg, state.rig.wind.awsKn, state.rig.timeS);
      const { boat: boatState } = state;
      // She heels about her centreline at the waterline (+ = starboard rail down) and rides the
      // waves: lifted by the heave, bow up by the pitch, rolled further by the waves. The water,
      // the wake and the camera stay level.
      holder.position.y = boatState.waves.heaveM;
      holder.rotation.set(
        (boatState.heelDeg + boatState.waves.rollDeg) * DEG,
        0,
        boatState.waves.pitchDeg * DEG,
      );
      boatModel.followShade();
      shimmerTime.value = modulo(
        state.rig.timeS * SCENE.shimmer.driftMPerS,
        10 * SCENE.shimmer.tileM,
      );
      if (lively) {
        motionTime.value = state.rig.timeS;
        const { fromKn, fullKn } = SCENE.motion.flutter;
        sailAir.value.set(state.rig.timeS, smoothstep(fromKn, fullKn, state.rig.wind.awsKn));
      }
      levelHolder.position.y = boatState.waves.heaveM;
      levelHolder.rotation.set(0, 0, boatState.waves.pitchDeg * DEG);
      // M62/M63: the helm panels: instruments hide when the camera is far, the lever and joysticks
      // follow the state, the faces redraw when near and changed (the last frame's matrices do).
      panelEye.copy(camera.position);
      boatModel.root.worldToLocal(panelEye);
      boatModel.updatePanel(panelReadings(state), panelEye.toArray() as Vec3, now);
      // The sun from the clock: its light, the night and the sky light (PHASE3_SPEC 9.6).
      const { elevationDeg, azimuthDeg } = sunPosition(
        state.clock.utcMs,
        area.position.latitudeDeg,
        area.position.longitudeDeg,
      );
      const light = daylighting(elevationDeg, azimuthDeg, boatState.headingDeg);
      sun.position
        .set(...SCENE.shadowCentre)
        .addScaledVector(light.sunDirection, SCENE.shadows.distance);
      const w = SCENE.weather;
      const { now: air } = weather;
      weather.update(
        skyKind(state.settings.sky, state.windMode.mode),
        Math.min(0.1, (now - weatherAt) / 1000),
      );
      weatherAt = now;
      const rainDt = Math.min(0.1, Math.max(0, state.rig.timeS - weatherTimeS));
      weatherTimeS = state.rig.timeS;
      sun.intensity = baseLight.sun * light.sun * (1 - (1 - w.sunLeft) * air.cover);
      sun.color.copy(middaySun).lerp(warmSun, light.warm * (1 - air.cover));
      sun.castShadow = light.sun * (1 - (1 - w.sunLeft) * air.cover) > SCENE.daylight.shadowMinSun;
      const skyLight = light.sky * (1 + w.skyGain * air.cover);
      hemisphere.intensity = baseLight.hemisphere * skyLight;
      fill.intensity = baseLight.fill * light.sky * (1 - 0.6 * air.cover);
      fill.color.set(0xffffff).lerp(moonColour, light.night);
      scene.environmentIntensity = SCENE.light.environmentIntensity * skyLight;
      // The sky for this sun height: the dome, the fog that meets it and the reflections.
      const colours = coverSky(skyColours(elevationDeg), air);
      belowColour.copy(belowDay).lerp(belowNight, light.night);
      const windFrom = state.controls.ctl_wind_dir * DEG;
      const drift = state.rig.timeS * SCENE.weather.driftPerS;
      dome.update(camera, colours, light.skyDirection, boatState.headingDeg, belowColour, {
        heaps: air.heaps,
        cover: air.cover,
        driftNorth: Math.cos(windFrom) * drift,
        driftEast: Math.sin(windFrom) * drift,
      });
      if (
        Math.abs(air.cover - reflectionsWeather.cover) > 0.05 ||
        Math.abs(air.heaps - reflectionsWeather.heaps) > 0.05
      ) {
        reflectionsStale = true;
        reflectionsWeather.cover = air.cover;
        reflectionsWeather.heaps = air.heaps;
      }
      const fog = scene.fog as THREE.Fog;
      fog.near = SCENE.fogNear + (w.fogNear - SCENE.fogNear) * air.rain;
      fog.far = SCENE.fogFar + (w.fogFar - SCENE.fogFar) * air.rain;
      rainLight.copy(colours.horizon).lerp(whiteRain, 0.45);
      rain.setDetail(detail);
      rain.update(
        camera,
        air.rain,
        state.rig.wind.awaDeg,
        knToMps(state.rig.wind.awsKn),
        rainDt,
        rainLight,
      );
      if (!madeUp) {
        const moved = horizonAt
          ? Math.hypot(boatState.eastM - horizonAt.e, boatState.northM - horizonAt.n)
          : Infinity;
        if (moved > REAL.horizonRecomputeM) {
          horizonAt = { e: boatState.eastM, n: boatState.northM };
          horizonLand.setProfile(
            'far',
            realHorizonProfile(boatState.eastM, boatState.northM, area, SCENE.horizonLand.stepDeg),
          );
        }
      }
      horizonLand.update(
        camera,
        boatState.headingDeg,
        colours.horizon,
        light.night,
        w.landHaze * air.cover + w.landHazeRain * air.rain,
      );
      townNight.value = light.night;
      const linesOn = state.lines.lines.length;
      const atRest = linesOn > 0 || ['bottom', 'set'].includes(state.anchor.phase);
      const { cabin } = SCENE.night;
      boatModel.setNightLights(
        navLightsShown({
          sunElevationDeg: elevationDeg,
          engineRunning: state.engine.running,
          anchorPhase: state.anchor.phase,
          linesOn,
        }),
        panelEye.toArray() as Vec3,
      );
      cabinLight.value = light.night * (atRest ? cabin.atRest : cabin.underWay);
      drawnHeadingDeg = boatState.headingDeg;
      (scene.fog as THREE.Fog).color.copy(colours.horizon);
      lastSkyDirection.copy(light.skyDirection);
      sunShown = elevationDeg > SCENE.sky.sunCore.fadeFromDeg && air.cover < 0.5;
      const shift = world.update(boatState.eastM, boatState.northM, boatState.headingDeg);
      water.update(state, shift, waveTrains(state.sea), light.night, colours.horizon, air);
      marks.update(state, water.heightAt);
      if (madeUp) {
        marina.update(state);
        harbourDetail.update(state);
        bay.update(state, water.heightAt);
        bayPlants.update(state);
      }
      seabed.update(state);
      if (!madeUp) landObjects.update(state, seabed.realGround());
      if (!madeUp) realPiers.update(state);
      if (!madeUp) seamarks.update(state, water.heightAt, elevationDeg);
      exerciseTarget.update(state);
      goalWay.update(state, water.heightAt);
      // Sail to is on the larger screens (PHASE_PHONE_SPEC 10.3).
      goalWay.object.visible = !stackedLayout;
      mooringLines.update(state, ropeView);
      anchorChain.update(state, ropeView);
      ghostBoat.update(ghostNow, boatState);
      wake.update(state, state.rig.timeS, water.heightAt);
      // At night the wake and the wind streaks are dimmed (they ignore the light).
      const dim = 1 - SCENE.daylight.nightLineDim * light.night;
      (wake.object.material as THREE.MeshBasicMaterial).color.setScalar(
        dim * (1 - SCENE.night.wakeDim * light.night),
      );
      windRose.update(state, roseWanted, camera, water.heightAt, dim);
      spray?.update(state, holder, water.heightAt, dim);
      gulls?.update(state.rig.timeS, boatState.headingDeg, light.night);
      (streaks.object.material as THREE.LineBasicMaterial).color
        .set(SCENE.wind.color)
        .multiplyScalar(dim);
      if (detail === 'high') updateReflections(now, light.skyDirection);
      // (The first frame makes the shadows both the small picture and the mirror use.)
      if (!renderer.shadowMap.enabled || !sun.castShadow || sun.shadow.map) {
        const on = closeUpOn();
        nightNow = light.night;
        const mirrorOn = mirror.uniforms.uMirrorOn.value;
        mirror.uniforms.uMirrorOn.value = 0;
        closeUp.draw(now, closeUpNow, on);
        mirror.uniforms.uMirrorOn.value = mirrorOn;
        on.follow(camera);
      }
      if (swapped && closeUpNow?.subject.kind === 'telltales') {
        boatModel.telltales.throughCloth(closeUpNow.subject.sail);
      }
      renderer.info.reset();
      // (The first frame makes the shadows the mirror uses.)
      if (!sun.castShadow || sun.shadow.map) mirror.render(renderer, scene, camera);
      const draw = () => {
        if (spot) renderSpotlit();
        else renderer.render(scene, camera);
      };
      if (finish) finish.render(renderer, draw);
      else draw();
      if (swapped) boatModel.telltales.throughCloth(null);
    },
    showPushes(next) {
      const began = next !== null && pushes === null;
      const ended = next === null && pushes !== null;
      pushes = next;
      // From above the arrows are seen as they are; a spotlight has the camera for itself.
      if (began && rig.preset !== 'top' && !spot) {
        const { azimuthDeg, elevationDeg, box, fill, maxDistanceM } = SCENE.forceArrows.view;
        const leans = next.sidewaysN > 0 ? -1 : 1;
        rig.focus(
          { min: [...box.min], max: [...box.max] },
          fill,
          maxDistanceM,
          false,
          viewDirection(leans * azimuthDeg, elevationDeg),
        );
        whyView = true;
      } else if (ended && whyView) {
        if (!spot) rig.endFocus(true);
        whyView = false;
      }
    },
    showGhost(ghost) {
      ghostNow = ghost;
    },
    ghostTip() {
      const tip = ghostBoat.tip()?.project(camera);
      if (!tip || Math.abs(tip.x) > 1 || Math.abs(tip.y) > 1 || Math.abs(tip.z) > 1) return null;
      return { x: ((tip.x + 1) / 2) * size.width, y: ((1 - tip.y) / 2) * canvasHeight };
    },
    pushTips() {
      return forces.tips().flatMap(({ id, tip }) => {
        projected
          .set(...tip)
          .applyMatrix4(holder.matrixWorld)
          .project(camera);
        if (projected.z > 1 || projected.z < -1) return [];
        return [
          {
            id,
            x: ((projected.x + 1) / 2) * size.width,
            y: ((1 - projected.y) / 2) * canvasHeight,
          },
        ];
      });
    },
    showWindRose(shown, on) {
      roseWanted = shown;
      // At the start without a glide.
      const glide = roseOn !== null;
      rig.setTopSea(shown ? roseRadiusM() * SCENE.windRose.topFit : 0, glide);
      if (on === roseOn) return;
      // Switched off in the Top view: she comes closer again. While the ring only rests (tied up, no
      // wind), the camera stays where it is.
      if (!on && roseOn !== null && rig.preset === 'top') rig.goTo('top');
      roseOn = on;
    },
    stats() {
      return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
    },
    captainPoint,
    labelPoints() {
      const rect = { width: size.width, height: canvasHeight };
      const points: ScreenPoint[] = [];
      const eye = camera.position;
      // Standing on board (e.g. the Helm view) the deck hides what is under the water.
      const onBoard =
        eye.y > 0 &&
        eye.x > boat.hull.transomX &&
        eye.x < boat.hull.stemX &&
        Math.abs(eye.z) < halfBeamAt(eye.x);
      // The labels follow the boom as drawn: the traveller picture and a capsized dinghy draw
      // their own swing, not the model's (issue 271).
      const labelState = store.getState();
      const yaw = drawnBoomYaw(labelState);
      const labelRig: RigState =
        yaw === null
          ? labelState.rig
          : {
              ...labelState.rig,
              theta: { value: yaw, velocity: 0 },
              psi: { value: 0, velocity: 0 },
            };
      for (const anchor of labelAnchors(labelRig, boatModel.ropeDrawings(), boat, {
        picture: labelState.picture !== null,
      })) {
        if (onBoard && anchor.point[1] < 0) continue;
        projected
          .set(...anchor.point)
          .applyMatrix4(holder.matrixWorld)
          .project(camera);
        // Behind the camera (or beyond the far plane): no label.
        if (projected.z > 1 || projected.z < -1) continue;
        points.push({
          id: anchor.id,
          x: ((projected.x + 1) / 2) * rect.width,
          y: ((1 - projected.y) / 2) * rect.height,
        });
      }
      return points;
    },
  };
}

const projected = new THREE.Vector3();

const NO_ROPES: ReadonlySet<string> = new Set();

/**
 * The boom's swing the boat is drawn with when it is not the model's: the traveller picture's, or a
 * capsized dinghy's; null when the model's boom is drawn.
 */
function drawnBoomYaw(state: AppState): number | null {
  if (state.picture === 'traveller') return travellerPicture(state.travellerCarPct).boomDeg;
  return isDinghy() ? capsizeBoomYawDeg(state.dinghy.capsize, state.rig.theta.value) : null;
}

/**
 * Ropes running out in Realistic mode flash (PHASE1_SPEC 7.2.2): on for half of each period of
 * the simulation clock, so they stand still while paused.
 */
function flashingRopes(state: AppState): ReadonlySet<string> {
  if (state.settings.ropesMode !== 'realistic') return NO_ROPES;
  const running = runningRopes(state.realistic);
  if (running.size === 0) return NO_ROPES;
  const phase = (state.rig.timeS * SCENE.ropes.runningFlashHz) % 1;
  return phase < 0.5 ? running : NO_ROPES;
}

/**
 * Sun shadows (high detail): an orthographic shadow camera over the boat and its mast, along
 * the sun direction, soft-edged (PCF filter).
 */
function configureSunShadow(sun: THREE.DirectionalLight): void {
  const s = SCENE.shadows;
  const centre = new THREE.Vector3(...SCENE.shadowCentre);
  sun.target.position.copy(centre);
  sun.shadow.mapSize.set(s.mapSize, s.mapSize);
  const cam = sun.shadow.camera;
  cam.left = -s.halfExtent;
  cam.right = s.halfExtent;
  cam.top = s.halfExtent;
  cam.bottom = -s.halfExtent;
  cam.near = 1;
  cam.far = 2 * s.distance;
  cam.updateProjectionMatrix();
  sun.shadow.bias = s.bias;
  sun.shadow.normalBias = s.normalBias;
}

/** Frees the GPU memory of a removed boat (geometries and the cloned materials). */
function dispose(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (object instanceof THREE.SkinnedMesh) object.skeleton.dispose();
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) (material as THREE.Material).dispose();
  });
}

/**
 * Calls `onTap` with canvas coordinates for a short single-finger press that did not move
 * (a drag rotates the camera instead). M99: a second such tap close in time and place calls
 * `onDoubleTap` instead (and not `onTap`); a third tap is a new single tap.
 */
function listenForTaps(
  canvas: HTMLElement,
  onTap: (x: number, y: number) => void,
  onDoubleTap: (x: number, y: number) => void,
): void {
  const { tapMaxMovePx, tapMaxDurationMs } = SCENE.picking;
  const down = new Map<number, { x: number; y: number; time: number }>();
  let multiTouch = false;
  let lastTap: TapMark | null = null;
  canvas.addEventListener('pointerdown', (event) => {
    down.set(event.pointerId, { x: event.clientX, y: event.clientY, time: event.timeStamp });
    if (down.size > 1) multiTouch = true;
  });
  const finish = (event: PointerEvent, cancelled: boolean) => {
    const start = down.get(event.pointerId);
    down.delete(event.pointerId);
    const wasMulti = multiTouch;
    if (down.size === 0) multiTouch = false;
    if (!start || cancelled || wasMulti || event.button > 0) {
      lastTap = null;
      return;
    }
    const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y);
    if (moved > tapMaxMovePx || event.timeStamp - start.time > tapMaxDurationMs) {
      lastTap = null;
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const mark: TapMark = {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      time: event.timeStamp,
    };
    if (isDoubleTap(lastTap, mark)) {
      lastTap = null;
      onDoubleTap(mark.x, mark.y);
    } else {
      lastTap = mark;
      onTap(mark.x, mark.y);
    }
  };
  canvas.addEventListener('pointerup', (event) => finish(event, false));
  canvas.addEventListener('pointercancel', (event) => finish(event, true));
}

/**
 * Tints every mesh of the selected parts (each part has its own material, see partMesh). Works
 * with any material that has an emissive colour.
 */
function createHighlighter(
  root: THREE.Object3D,
): (partIds: string[], pointedIds: string[]) => void {
  type Emissive = THREE.Material & { emissive: THREE.Color; emissiveIntensity: number };
  const byPart = new Map<string, Emissive[]>();
  root.traverse((object) => {
    const id = (object.userData as { partId?: string }).partId;
    if (!id || !(object instanceof THREE.Mesh)) return;
    const material = object.material as THREE.Material;
    if ('emissive' in material && material.emissive instanceof THREE.Color) {
      byPart.set(id, [...(byPart.get(id) ?? []), material as Emissive]);
    }
  });
  let current: string[] = [];
  return (partIds, pointedIds) => {
    for (const id of current) {
      for (const material of byPart.get(id) ?? []) material.emissive.setHex(0x000000);
    }
    current = [...new Set([...partIds, ...pointedIds])];
    for (const id of current) {
      for (const material of byPart.get(id) ?? []) {
        material.emissive.set(SCENE.highlight.color);
        material.emissiveIntensity = partIds.includes(id)
          ? SCENE.highlight.intensity
          : SCENE.pointing.intensity;
      }
    }
  };
}
