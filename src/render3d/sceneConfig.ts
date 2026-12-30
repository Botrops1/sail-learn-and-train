/**
 * Look of the 3D scene: colours, sizes and camera framing.
 * These are presentation choices, not boat geometry (boat numbers live in hanse508.json).
 */
export const SCENE = {
  /** PHASE1_SPEC 10: cap the device pixel ratio at 2. */
  maxPixelRatio: 2,
  skyColor: '#cfe5f3',
  /** Fog fades the water into the horizon so the edge of the water plane is not visible. */
  fogNear: 260,
  fogFar: 900,
  /**
   * The sky dome (M3b, M18): colours come from `skyByElevation`, clouds from a procedural
   * texture; the dome is the background and, rendered into a small cube map, the reflections.
   */
  sky: {
    /** What shows through the see-through water: deep water, not sky. */
    belowHorizon: '#14495a',
    cloudOpacity: 0.96,
    /** The cloud texture, pixels. */
    width: 2048,
    height: 1024,
    /** The heaps of cloud: how many, the lowest base, how much higher the others lie, the half width of the biggest (radians). */
    clouds: { count: 30, lowestRad: 0.05, spreadRad: 0.55, sizeRad: 0.3 },
    domeRadiusM: 900,
    domeWidthSegments: 48,
    domeHeightSegments: 24,
    /** A star is a cell whose hash is above this (about one cell in a hundred). */
    starThreshold: 0.99,
    starCellsPerDeg: 2,
    /**
     * The sun itself (the soft disc M17 drew on a sprite, now in the dome): a bright core between
     * these two angular radii; it fades out between these sun heights (it sets behind the horizon).
     */
    sunCore: { innerDeg: 0.8, outerDeg: 1.8, fadeFromDeg: -1.5, fadeToDeg: 1 },
    /** Only the model-vs-sketch comparison (`scripts/compare`) still lights from here. */
    glowDirection: [0.4, 1, -0.6] as const,
  },
  /**
   * The distant land (M104, PHASE_HORIZON_SPEC 1.5): two rings of hills round the horizon, fixed
   * to the compass and following the camera, so they are never reached.
   */
  horizonLand: {
    /** Degrees between outline points (must divide 360). */
    stepDeg: 1,
    /** Inside the 1000 m far plane (`camera.far`) and the water's reach: the water is a 2000 m square centred on the boat (`water.size`), the orbit camera stays within 140 m of her (`maxDistance`), so water lies at least 1000 − 140 = 860 m from the camera in every direction. */
    far: {
      radiusM: 840,
      dayColour: '#5b8590',
      haze: 0.36,
      /** How strongly the ridges are lit, how much bare rock, how rough with trees, villages or not (0 … 1). */
      relief: 0.68,
      rock: 0.75,
      /** Where up the slope the bare rock begins (0 at the sea, 1 at the outline). */
      rockFrom: 0.4,
      trees: 0.35,
      houses: 0,
      ridgesPerDeg: 0.75,
    }, // dayColour, haze tunable
    near: {
      radiusM: 800,
      dayColour: '#4d7446',
      haze: 0.16,
      relief: 1,
      rock: 0.5,
      rockFrom: 0.75,
      trees: 1,
      houses: 1,
      ridgesPerDeg: 0.8,
    }, // dayColour, haze tunable
    rockColour: '#b5ad93',
    wallColour: '#f3ead8',
    roofColour: '#c0664b',
    /** At full night the land is this fraction of the horizon colour: a dark shape just visible against the sky. Tunable. */
    nightShade: 0.6,
  },
  /**
   * The sky for each sun height (M18, PHASE3_SPEC 10.2), sorted by `elevDeg`. Colours are mixed
   * in the linear working space, numbers linearly; outside the rows the end row is used. The
   * rows at 20° and 90° are the old fixed daytime sky.
   */
  skyByElevation: [
    {
      elevDeg: -18,
      zenith: '#03060f',
      horizon: '#0b1424',
      glow: '#1a2440',
      cloud: '#141a26',
      glowStrength: 0,
      haloStrength: 0,
      stars: 1,
    },
    {
      elevDeg: -6,
      zenith: '#0e1a3a',
      horizon: '#3a3f63',
      glow: '#7a5a7a',
      cloud: '#3a3a55',
      glowStrength: 0.3,
      haloStrength: 0.3,
      stars: 0.6,
    },
    {
      elevDeg: 0,
      zenith: '#34457f',
      horizon: '#f2925f',
      glow: '#ff9a52',
      cloud: '#f08f86',
      glowStrength: 1,
      haloStrength: 1,
      stars: 0,
    },
    {
      elevDeg: 6,
      zenith: '#4a7fbf',
      horizon: '#f6bf8c',
      glow: '#ffcf86',
      cloud: '#ffd3b0',
      glowStrength: 0.9,
      haloStrength: 0.6,
      stars: 0,
    },
    {
      elevDeg: 20,
      zenith: '#2f86d2',
      horizon: '#c3e6f7',
      glow: '#fff6e0',
      cloud: '#ffffff',
      glowStrength: 0.8,
      haloStrength: 0,
      stars: 0,
    },
    {
      elevDeg: 90,
      zenith: '#2f86d2',
      horizon: '#c3e6f7',
      glow: '#fff6e0',
      cloud: '#ffffff',
      glowStrength: 0.8,
      haloStrength: 0,
      stars: 0,
    },
  ],
  /**
   * The weather (`src/model/weather.ts`): what each sky looks like, and what a grey cover does to
   * the light, the air and the sea. Presentation only.
   */
  weather: {
    kinds: {
      clear: { heaps: 0.12, cover: 0, rain: 0 },
      fair: { heaps: 1, cover: 0, rain: 0 },
      cloudy: { heaps: 0.6, cover: 0.86, rain: 0 },
      rain: { heaps: 0.2, cover: 1, rain: 1 },
    },
    /** How fast a new sky comes in (time constant, seconds). */
    changeS: 2.5,
    /** How fast the grey cover drifts with the wind (cloud-noise units a second). */
    driftPerS: 0.012,
    tint: '#dfe8ee',
    greyShare: 0.92,
    /** How light the cover is, low and overhead: dry, and in rain. */
    horizonLight: [0.8, 0.6],
    zenithLight: [0.34, 0.2],
    /** Under a full cover: the sun's light left, and the sky's light gained. */
    sunLeft: 0.1,
    skyGain: 0.12,
    /** The fog's near and far distance in full rain, metres, and how much of the land it hides. */
    fogNear: 60,
    fogFar: 720,
    landHaze: 0.35,
    landHazeRain: 0.4,
    /** The sea turns this grey under the cover, and this dark in strong wind, between these wind speeds (knots). */
    sea: {
      colour: '#1f5262',
      share: 0.62,
      stormColour: '#0a3a52',
      stormFromKn: 14,
      stormToKn: 30,
      stormShare: 0.8,
    },
    rain: {
      drops: 1500,
      /** Low detail: a busy marina leaves room for this many. */
      dropsLow: 600,
      boxM: [26, 16, 26] as [number, number, number],
      lengthM: 0.42,
      widthM: 0.0035,
      fallMps: 9,
      windShare: 0.7,
      opacity: 0.5,
      /** Rings on the water: cells of this size, metres, and how long a ring lives, seconds. */
      ringCellM: 0.7,
      ringS: 0.9,
    },
  },
  /** The reflections of the sky on the boat and the water (High detail only, M18). */
  reflections: {
    /** Regenerated when the sun has turned this much in the boat frame, degrees … */
    minTurnDeg: 5,
    /** … but never more often than this, seconds of real time. */
    minIntervalS: 2,
    /** Cube-map face size, pixels. */
    size: 128,
  },
  /** The sun's light through the day and night (M17, PHASE3_SPEC 9.6). */
  daylight: {
    /** `sun` rises from 0 to 1 between these sun heights, degrees. */
    sunFromDeg: -1,
    sunToDeg: 8,
    /** The sky light never goes below this share; it rises to 1 between the two heights. */
    skyFloor: 0.65,
    skyFromDeg: -12,
    skyToDeg: 10,
    /** The sun's light turns warm below `warmToDeg` and is fully warm at `warmFromDeg`. */
    warmFromDeg: 2,
    warmToDeg: 25,
    /** Night: fully on below `nightFromDeg`, off above `nightToDeg`. */
    nightFromDeg: -12,
    nightToDeg: 0,
    warmSun: '#ffb46b',
    moonColour: '#9fb3ff',
    nightWater: '#0b2230',
    /** What shows below the horizon at night. */
    nightBelow: '#030a10',
    /** The wake, wind streaks and grid lines are this much darker at full night (0 … 1). */
    nightLineDim: 0.8,
    /** The light and the shadow camera never come from below this height, degrees. */
    minLightElevationDeg: 2,
    /** The sun casts a shadow only while `sun` is above this. */
    shadowMinSun: 0.05,
  },
  water: {
    color: '#0d86a8',
    /** Low detail (no reflections): a lighter, flat colour. */
    lowColor: '#1690b2',
    opacity: 0.7,
    lowOpacity: 0.72,
    roughness: 0.12,
    /** Ripples: three crossing layers of a tiling normal map (`waterShading.ts`), drifting slowly. */
    rippleStrength: 0.35,
    /** The ripples scale with the true wind now: × (wind / this), kept between the two limits (M10). */
    rippleReferenceKn: 12,
    rippleScaleMin: 0.3,
    rippleScaleMax: 2,
    rippleDriftMPerS: 0.25,
    /** Side length of the square outer water, metres (M16: out to the fogged horizon). */
    size: 2000,
    /**
     * The water group steps by this many metres along the map as the boat sails, so every vertex
     * of both meshes sits on a fixed map point (M14); a multiple of both cell sizes.
     */
    stepM: 20,
    /** Cell of the flat outer water (the part beyond the wave mesh), metres. */
    outerCellM: 20,
    /**
     * The wave mesh (M14): a square of vertices around the boat, `cellM` apart (`cellLowM` at Low
     * detail). The waves fade to flat between `fadeStartM` and `halfSizeM` from the boat.
     */
    waves: { cellM: 2, cellLowM: 4, halfSizeM: 100, fadeStartM: 70 },
    /**
     * Wind on the water (M16, PHASE3_SPEC 8.4): the water darkens between `windDarkFromKn` and
     * `windDarkToKn` of true wind, a gust darkens the patch it will arrive in, a lull lightens
     * it, and the crests of the waves go white.
     */
    windyColor: '#0d5876',
    windDarkFromKn: 4,
    windDarkToKn: 24,
    windDarkAmount: 0.5,
    gustColor: '#06202c',
    gustAmount: 0.8,
    lullColor: '#5aa7bd',
    lullAmount: 0.3,
    /** Foam never covers the water completely: the most a vertex turns white (owner, M16 PR). */
    whitecapMax: 0.85,
  },
  /** The sea's foam, crests and glints (`waterShading.ts`). */
  waterFoam: {
    colour: '#ffffff',
    /** The light, green-blue water in the top of a wave. */
    crestColour: '#4cc3c9',
    /** The wake's water between the foam, full of bubbles. */
    bubbles: '#8fdbe2',
    /** The bow wave builds up between these two speeds, knots. */
    fromKn: 0.5,
    toKn: 7,
    /** The height the hull's outline is taken at, and the room round it in the map, metres. */
    waterlineY: 0.03,
    mapMarginM: 3,
    glint: 1.1,
  },
  /** Big waves in the picture (`seaChop.ts`). */
  seaChop: {
    /** Short waves come in between these significant heights, metres. */
    fromM: 0.7,
    fullM: 2,
    trains: [
      { lengthM: 24, offsetDeg: 18, share: 0.09 },
      { lengthM: 15, offsetDeg: -27, share: 0.06 },
      { lengthM: 10, offsetDeg: 41, share: 0.035 },
    ],
    maxSteepness: 0.16,
    /** White horses come between these significant heights, metres; their patches are stretched across and along the wind. */
    breaksM: [0.2, 0.55],
    whitecapStretch: [2.4, 0.9],
    /** Waves run in groups: how much taller and lower than the mean, and a group's width in wave lengths. */
    groups: 0.55,
    groupWidth: 4.5,
    /** How much sharper crests are than troughs (1: a real steep wave; more for the cartoon). */
    sharpness: 2.2,
    /** No short waves within this distance of the boat's middle; full from the second, metres. */
    clearM: [8, 26],
    /** The mirror image breaks up between these heights, and foam streaks lie along the wind between these speeds. */
    roughM: [0.3, 2],
    streaksKn: [19, 30],
  },
  /** High detail: the yacht and the harbour mirrored in the sea (`waterMirror.ts`). */
  waterMirror: {
    /** Size of the mirror's picture, a share of the screen's. */
    resolution: 0.5,
    /** Meshes with a smaller diagonal are left out, metres. */
    minSizeM: 0.8,
    /** What hangs less than this below the still water is mirrored too, so no gap shows in a wave. */
    keepBelowM: 0.12,
    /** How strong the mirror is seen straight down and at a flat angle (0 … 1). */
    strength: [0.2, 0.75],
    /** How far the ripples push the picture about, a share of the screen. */
    breakUp: 0.09,
  },
  /** Lights at night (`glowPoints.ts`, `boat/navLamps.ts`, `harbourDetail.ts`). */
  night: {
    navLights: { red: '#ff2a1c', green: '#1dff6a', white: '#fff3d6', glowM: 1.6 },
    /** Light behind the cabin's windows: full at rest (tied up or at anchor), low under way, so the crew can see out. */
    cabin: { colour: '#ffc58a', atRest: 1.5, underWay: 0.35 },
    quayLamp: { colour: '#ffc27a', glowM: 3.4, poolM: 6.5, poolStrength: 0.5 },
    pedestal: { colour: '#8fd0ff', glowM: 0.9 },
    harbourLight: { glowM: 6 },
    /** The wake is this much darker still at night: nothing lights it. */
    wakeDim: 0.65,
    /** Bright lamps are drawn out into streaks on dark water: how far (a share of the screen) and how strong. */
    streaks: { reach: 0.045, strength: 0.5 },
    /** This share of the moored yachts has someone aboard with the light on. */
    yachtsLit: 0.45,
  },
  /** What moves for the look alone, on the simulation clock (`spray.ts`, `gulls.ts`, `strollers.ts`, `motionTime.ts`). */
  motion: {
    /** Water thrown up at the bow: drops from `fromKn`, most when the bow falls at `fullPlungeMps`. */
    spray: {
      colour: '#ffffff',
      maxDrops: 1400,
      fromKn: 4,
      fullKn: 8,
      steadyPerS: 320,
      plungePerS: 2600,
      fullPlungeMps: 0.8,
      /** After a slam: this many drops a second more at full strength, for this long. */
      slamPerS: 900,
      slamS: 0.3,
      lifeS: 0.85,
      upMps: 3.9,
      outMps: 2.1,
      /** Drops start up to this far aft of the stem, metres. */
      alongM: 2.6,
      dropM: 0.05,
      puffM: 0.75,
      puffShare: 0.35,
    },
    /** The sails' cloth in the wind on board: folds that run along the leech, metres and per second. */
    flutter: {
      fromKn: 5,
      fullKn: 20,
      moveM: 0.035,
      light: 0.09,
      reachM: 0.9,
      waveM: 1.7,
      perS: 5.5,
    },
    gulls: {
      count: 7,
      wingspanM: 2.3,
      radiusM: [11, 30],
      heightM: [6, 17],
      offCentreM: 9,
      riseM: 1.6,
      speedMps: 8,
      bankDeg: 24,
      beatsPerS: 2.6,
      white: '#f7f8f6',
      grey: '#c3cad1',
      tip: '#2b2f36',
      beak: '#e8a13a',
    },
    /** People on the quay (High): lanes are metres from the quay's face, clear of lamps, benches and palms. */
    strollers: {
      walkers: 16,
      pairs: 5,
      lanesM: [5, 6.4, 9.8, 14, 15.6],
      pairLaneM: 14.6,
      walkM: [18, 60],
      speedMps: [0.8, 1.4],
      strideM: 1.35,
      swing: 0.5,
      skin: '#c98f6c',
      hair: '#3a2a20',
      shoes: '#3b3430',
      shirts: [
        '#e4573d',
        '#f2f0e8',
        '#3f8fb0',
        '#f0b942',
        '#5b9a5f',
        '#d98aa0',
        '#27466f',
        '#f7d9b0',
      ],
      trousers: ['#2e3a4f', '#c9b48d', '#5a6472', '#8b4f3c', '#e6e0d2'],
    },
    /** Trees: how far a crown moves, a share of the height, and how fast. */
    sway: { share: 0.018, perS: 1.3 },
  },
  /** High detail: the finish of the whole picture (`finish.ts`). */
  finish: {
    /** Brightness (1 = white) where the glow starts and where it is full. */
    glowRange: [0.95, 1.7],
    glowNear: 0.22,
    glowWide: 0.2,
    contrast: 1.06,
    colour: 1.08,
    /** How much darker the corners of the picture are. */
    corners: 0.16,
  },
  /** Light off the water that plays on the lower topsides (`boat/shading.ts`). */
  shimmer: {
    colour: '#8fe6ea',
    /** The dancing net of light and the even tint from the sea. */
    net: 0.3,
    bounce: 0.12,
    /** It fades out at this height above the water, metres. */
    topM: 1.1,
    tileM: 5,
    driftMPerS: 0.22,
  },
  /**
   * Frame-rate keys (M19, PHASE3_SPEC 11.2). The values below change nothing visible: the owner
   * measures on the phone and, if it misses 50 FPS, the steps are applied one per comment (the
   * spec's order): `outerColoursEveryNthFrame: 2`; `innerHalfSizeLowM: 80` with
   * `fadeStartLowM: 56`; `SCENE.reflections.minIntervalS: 5`.
   */
  performance: {
    /** The outer water's colours, when they are recomputed, are written every Nth rendered frame. */
    outerColoursEveryNthFrame: 1,
    /** Low detail: half the side of the wave mesh and where its waves start to fade, metres. */
    innerHalfSizeLowM: 100,
    fadeStartLowM: 70,
  },
  /** The practice buoys (M16, PHASE3_SPEC 8.4). */
  marks: {
    color: '#f5c400',
    roughness: 0.5,
    sphereRadiusM: 0.6,
    poleRadiusM: 0.04,
    poleBottomY: 0.5,
    poleTopY: 1.9,
    topmarkLengthM: 0.5,
    topmarkThicknessM: 0.08,
    floatY: 0.2,
    /** Beyond this distance from the boat a buoy is not drawn or tappable, metres. */
    maxDrawM: 1000,
  },
  /** M74: the magenta outline an exercise step shows (PHASE10_SPEC 16.5). */
  exerciseTarget: {
    colour: '#d63cff',
    opacity: 0.85,
    lineM: 0.3,
    aboveM: 0.12,
    /** M161: the arrow over a circle target that asks for one, seen from 200 m: metres above the water. Orange as the console's "you need this". */
    arrow: {
      colour: '#ff9f1c',
      tipAboveM: 5,
      headM: 4,
      headRadiusM: 2,
      shaftM: 4,
      shaftRadiusM: 0.7,
    },
  },
  /** M130: the dotted way to the goal and its flag (PHASE_GOAL_SPEC 6.6). */
  goal: {
    colour: '#ffd400',
    opacity: 0.9,
    dotRadiusM: 0.45,
    /** A far dot grows: metres of radius per metre from the boat. */
    dotPerM: 0.004,
    spacingM: 6,
    /** From this distance on every second dot is left out, from twice it three of four, and so on. */
    spacingFromM: 100,
    maxDots: 400,
    toM: 1000,
    aboveM: 0.15,
    flagToM: 3000,
    poleM: 7,
    flagM: [2.4, 1.5],
    ringM: 5,
    ringTubeM: 0.15,
    poleRadiusM: 0.08,
    doneColour: '#2e9e5b',
  },
  /** The marina (M42, PHASE7_SPEC 8.6): quay, pontoon, rings, our berth's stripe and the moored yachts. */
  /** The real marina's and the old town's shore (`realShore.ts`). */
  realShore: {
    quay: { colour: '#ddd2bd', belowM: 1.2 },
    palms: { everyM: 19, inlandM: 4.6, heightM: 7, minPieceM: 60 },
    castle: {
      colour: '#e3d3ae',
      towerColour: '#eee0c0',
      windowColour: '#4a4438',
      roofColour: '#c0664b',
      wallM: 2.4,
      toothM: 1,
      towerRadiusM: 4,
      keepRadiusM: 5.5,
    },
    /** The ground behind a quay: paved this far, a little below its top, then rising slowly (m per m). */
    ground: { pavedM: 45, belowTopM: 0.12, rise: 0.06, pavedColour: '#cdbfa4' },
    /** The paving: slabs (long, wide), a darker band every so often, how far the promenade goes before gardens begin, metres. */
    paving: {
      slabM: [1.5, 0.75],
      bandM: 9,
      promenadeM: 19,
      colour: '#d8d4c9',
      bandColour: '#aea692',
    },
    /** No loose stones or bushes this near a quay's edge, metres. */
    clearM: 19,
  },
  /** What stands on the real town's waterfront (`promenade.ts`, High detail): distances from the quay's edge and along it, metres. */
  promenade: {
    leastPieceM: 40,
    houseClearM: 1.4,
    bollards: { inlandM: 0.7, everyM: 9 },
    lamps: { inlandM: 3, everyM: 27, heightM: 4.1 },
    benches: { inlandM: 5.8, everyM: 19 },
    planters: { inlandM: 10, everyM: 11 },
    cafe: { inlandM: [12.2, 15.6], everyM: 3.5, lengthM: [14, 30], gapM: [12, 34] },
    walkerEveryM: 14,
    ironColour: '#39434a',
    stoneColour: '#d9d0bd',
    woodColour: '#a9784a',
    leafColour: '#4d7a3c',
    chairColour: '#dfe3e0',
    blossoms: ['#e87fa2', '#f6e9ea', '#d9577f'],
    parasols: ['#f6efdf', '#3f7fae', '#c8483c', '#f1e2b4', '#3f8f7a'],
  },
  /** The real marina's piers (`realPiers.ts`). */
  realPiers: {
    deckColour: '#cfa878',
    belowM: 0.4,
    /** The piers start this far up the shore, metres. */
    rootOnLandM: 4,
    post: { firstM: 12, everyM: 10.8, insetM: 0.3, heightM: 0.95 },
    arrowInsetM: 1.2,
    /** Yachts this near the boat are drawn in full; sorted again when she has moved this far. */
    fullWithinM: 110,
    fullWithinLowM: 55,
    sortAgainM: 15,
    plainMastM: 17,
    maxDrawM: 1600,
  },
  harbour: {
    quayColour: '#d3c9b6',
    pontoonColour: '#c39a6b',
    ringColour: '#2b2b2b',
    ringRadiusM: 0.12,
    ringTubeM: 0.025,
    berthColour: '#f2c94c',
    berthStripeM: 0.15,
    hullColour: '#f4f4f2',
    hullBelowM: 0.2,
    hullAboveM: 1.3,
    mastRadiusM: 0.075,
    quayBelowM: 1.0,
    pontoonBelowM: 0.3,
    /** M73 (PHASE10_SPEC 15.5): the breakwater, the lights, the land, the buildings and the quay furniture. */
    breakwater: { colour: '#e4dccb', topAboveM: 2.5, belowM: 3, shade: 0.08 },
    light: {
      towerRadiusM: 0.6,
      towerM: 4,
      topM: 1,
      white: '#f2f2ee',
      red: '#d62828',
      green: '#1f9d55',
      emissive: 0.8,
    },
    land: { colour: '#ddd3bf' },
    building: {
      /** The houses' walls take these in turn: the painted fronts of an Adriatic town. */
      walls: ['#f3e3c3', '#f0c9a4', '#f5efe2', '#e9b98f', '#dfe3d6', '#f2d58c'],
      roof: '#b0654c',
      awnings: ['#d9694f', '#3f7f8c', '#e9b44c', '#f0ebe0'],
      awningM: { everyM: 4.2, widthM: 3, depthM: 1.6, topM: 2.7, dropM: 0.5 },
      roofM: 2.2,
    },
    lamp: { everyM: 20, insetM: 8, postM: 4.5, postRadiusM: 0.08, headM: 0.4, colour: '#3a3f44' },
    /** High detail: stone edging, power posts, benches, palms before the houses and trees behind them. */
    furniture: {
      coping: { widthM: 0.45, proudM: 0.035, colour: '#e9e2d3' },
      pedestal: { everyBerths: 2, insetM: 2.2, colour: '#f1f3f4', cap: '#2f6f9f' },
      bench: { everyM: 20, insetM: 11.5, colour: '#a9713f', leg: '#3a3f44' },
      palms: { everyM: 13, insetM: 18.2, heightM: 6.2 },
      trees: { count: 70, fromM: 40, sizeM: [5, 9.5] },
    },
    bollard: { radiusM: 0.15, heightM: 0.5, insetM: 1.2, colour: '#2b2b2b' },
    float: { everyM: 4, lengthM: 1.2, widthM: 0.5, belowM: 0.5, outM: 0.2, colour: '#4a4f55' },
    yacht: {
      cabinFrom: 0.35,
      cabinTo: 0.7,
      cabinWidth: 0.6,
      cabinM: 0.6,
      mastAt: 0.55,
      mastShare: 1.45,
      boomShare: 0.35,
      boomAboveM: 2.2,
      jibRadiusM: 0.1,
      cabinColour: '#faf8f2',
      woodColour: '#bd9364',
      windowColour: '#24323f',
      /** Clear plastic and instruments: dark too, but never lit from inside. */
      windowColour2: '#2d3b47',
      rigColour: '#aeb6bd',
      wireRadiusM: 0.018,
      /** The outline: points added between the model's corners, bulged outwards by this share of the beam. */
      curveSteps: 2,
      bulge: 0.03,
      /** The hull's underwater edge: narrower than the deck by this share, and the bow this far back, metres. */
      narrowing: 0.3,
      bowRakeM: 0.45,
      antifoulingTopM: 0.08,
      stripeTopM: 0.2,
      coveM: 0.14,
      coveWidthM: 0.07,
      cabinSlopeM: 0.35,
      windowShare: [0.35, 0.78] as const,
      cockpitFrom: 0.05,
      cockpitWidth: 0.5,
      coamingM: 0.3,
      hoodM: 1.5,
      hoodTopM: 1.15,
      /** The covered mainsail on the boom: its radius at the mast and at the end. */
      coverM: [0.1, 0.17] as const,
      /** Each yacht has one of these sets of colours. */
      paints: [
        {
          hull: '#fbfaf5',
          stripe: '#2f4f86',
          bottom: '#7d3431',
          canvas: '#2a4a7c',
          jib: '#3c5f96',
          deck: '#dcd8cb',
        },
        {
          hull: '#27425f',
          stripe: '#f3efe4',
          bottom: '#8f3a36',
          canvas: '#d9c7a3',
          jib: '#efe9da',
          deck: '#c39a6a',
        },
        {
          hull: '#fdf9ee',
          stripe: '#b5443a',
          bottom: '#2f4a5c',
          canvas: '#a83f38',
          jib: '#f4f0e6',
          deck: '#d3d6d4',
        },
        {
          hull: '#fcfbf7',
          stripe: '#4b5661',
          bottom: '#2b3a48',
          canvas: '#8d969c',
          jib: '#e9e7de',
          deck: '#c39a6a',
        },
        {
          hull: '#f6f1e3',
          stripe: '#2f6f63',
          bottom: '#6f3230',
          canvas: '#2e7a6c',
          jib: '#2e7a6c',
          deck: '#dcd8cb',
        },
        {
          hull: '#8f9ba6',
          stripe: '#fbfaf5',
          bottom: '#26313b',
          canvas: '#2b333d',
          jib: '#d8dadb',
          deck: '#cfcfc8',
        },
      ],
    },
    /** The yachts near ours at High detail (`closeYacht.ts`): at most `most` within `withinM`; those within `shadowWithinM` cast shadows. */
    closeYacht: {
      withinM: 60,
      most: 22,
      shadowWithinM: 20,
      /** Chosen again when our boat has moved this far, metres. */
      againM: 5,
      stations: 18,
      bowRakeM: 0.28,
      narrowing: 0.16,
      /** Windows in the hull and in the cabin's side: from … to, a share of the length. */
      portlights: [
        [0.36, 0.45],
        [0.52, 0.61],
      ] as const,
      cabinWindows: [
        [0.0625, 0.3125],
        [0.375, 0.6875],
      ] as const,
      wellFrom: 0.045,
      wellHalf: 0.29,
      wellDeepM: 0.62,
      wheelM: 0.38,
      cabinTo: 0.78,
      cabinHalf: 0.33,
      posts: [0.16, 0.28, 0.4, 0.52, 0.64, 0.75, 0.85] as const,
      fenders: [0.24, 0.42, 0.6] as const,
      mastM: [0.09, 0.055] as const,
      spreaders: [0.36, 0.67] as const,
      biminiFromM: 12.5,
      radarFromM: 13,
      seamColour: '#6b5138',
      metalColour: '#7f8890',
      fenderColour: '#f1efe8',
    },
    /** M74 (owner, PR 157): each moored yacht's bow line runs from her bow `runM` ahead and `runM` down (45°), one instanced mesh. */
    bowLine: { runM: 8, radiusM: 0.025, colour: '#d8d2c0' },
    /** The arrow over our berth (owner, PR #101): it points down, floats over the quay (never over the water), metres. */
    arrowTipAboveM: 3,
    arrowHeadM: 2.5,
    arrowHeadRadiusM: 1.1,
    arrowShaftM: 2.5,
    arrowShaftRadiusM: 0.4,
    /** How far behind the quay's edge (towards the land) the arrow stands. */
    arrowInsetM: 3,
    /** M44, mooring lines: a slack line sags by `sagPerSlack` of its slack, at most `sagMaxM`; the lazy line waiting on the bottom is drawn at `waitingOpacity`; `segments` points along a curve. */
    lines: { sagPerSlack: 0.5, sagMaxM: 1.5, waitingOpacity: 0.5, segments: 14 },
    /** Beyond this distance from the boat the marina is not drawn or tappable, metres (the camera's far plane). */
    maxDrawM: 1000,
  },
  /** Patterns of the harbour's surfaces (`harbourTextures.ts`): tile and block sizes in metres and counts. */
  harbourTextures: {
    stone: {
      tileM: [2.4, 1.6],
      blocks: [2, 4],
      jointTexels: 2,
      jointShade: 0.62,
      spread: 0.2,
      grain: 0.08,
    },
    paving: {
      tileM: [3, 3],
      blocks: [3, 4],
      jointTexels: 1,
      jointShade: 0.76,
      spread: 0.1,
      grain: 0.05,
    },
    planks: {
      tileM: [1.2, 6],
      blocks: [6, 1],
      jointTexels: 2,
      jointShade: 0.4,
      spread: 0.22,
      grain: 0.08,
    },
  } as const,
  /** The anchor chain on the seabed (M46, PHASE7_SPEC 12.6): a dark grey tube of `chainRadiusM` through `points` points. */
  anchor: { chainColour: '#3b4046', chainRadiusM: 0.03, points: 24 },
  /** The real area's land and bottom round the boat (M126, PHASE_REAL_AREA_SPEC 7.2). */
  realTerrain: {
    sizeM: 2000,
    stepM: { high: 10, low: 20 },
    recentreM: 250,
    highLandM: 60,
    /** The unpaved ground (`wildGround.ts`); bare rock along the water up to these heights, metres. */
    wild: {
      grass: '#7d8c4c',
      dry: '#b5a468',
      scrub: '#556a37',
      rock: '#d3cab6',
      rockShoreM: [1.1, 2.4],
    },
  },
  /** The real area's sea marks (PHASE_REAL_AREA_SPEC 9.3, IALA region A); sizes tunable. */
  seamarks: {
    colours: {
      red: '#d0202a',
      green: '#1f9a3a',
      yellow: '#f2c400',
      black: '#1b1b1b',
      white: '#f2f2f2',
    },
    lightColours: { red: '#ff3020', green: '#30ff60', white: '#ffffff', yellow: '#ffd640' },
    roughness: 0.6,
    /** Built within this distance of the boat, removed beyond `removeM`, checked every `recheckM` moved, m. */
    buildM: 1000,
    removeM: 1200,
    recheckM: 100,
    can: { heightM: 1.2, diameterM: 0.8, topmarkM: 0.3 },
    cone: { heightM: 1.2, baseM: 0.8, topmarkM: 0.35 },
    pillar: { heightM: 2.0, diameterM: 0.6, floatDiameterM: 1.0, floatHeightM: 0.5 },
    cardinalCone: { baseM: 0.35, heightM: 0.3, gapM: 0.1 },
    ballM: 0.3,
    cross: { lengthM: 0.5, thicknessM: 0.08 },
    beacon: { heightM: 4, diameterM: 0.25 },
    tower: { heightM: 5, diameterM: 1.2, lanternM: 0.6 },
    /** The light: a sphere this wide at the top, with a glow sprite `glowM` wide, m. */
    lightM: 0.4,
    glowM: 3,
    /** The glow is at least this fraction of the distance wide, so a far light still shows. */
    glowPerM: 0.03,
    /** A buoy's waterline: the body starts this far below the water, m. */
    floatDepthM: 0.15,
  },
  /** Windows, shutters and roof tiles painted on the houses (`facade.ts`), metres. */
  facade: {
    eavesM: 0.75,
    storeyM: 2.9,
    windowEveryM: 3.1,
    windowM: [0.95, 1.35],
    windowMiddleM: 0.75,
    glass: '#2b3d4c',
    shutters: ['#3f7359', '#4a6f8f', '#7a5238', '#5f7f4b', '#8c9aa0'],
    lamp: '#ffb85c',
    tileM: [0.42, 0.34],
    /** The door stands this far above the wall's lowest edge (which is in the ground), metres. */
    doorFootM: 0.55,
    /** A block of cut stone, long and high, metres. */
    blockM: [1.15, 0.55],
  },
  /** The real area's land objects (PHASE_REAL_AREA_SPEC 7b.4): colours and shapes; where they stand is `model/landObjects.ts`. */
  landObjects: {
    wall: '#f3e6cc',
    /** The small houses take one of these each: stone, cream, ochre, rose. */
    walls: ['#f1e6d0', '#e8d9bd', '#f3dcae', '#eec9a6', '#e6bfa3', '#d9d0bf', '#f4eee0'],
    /** The roof stands out over the walls, metres. */
    eavesM: 0.35,
    bigWall: '#e6dac6',
    flatRoof: '#b9b4aa',
    roof: '#ad664f',
    balconyColour: '#d8d2c4',
    railColour: '#3b4248',
    /** Chimneys and balconies (High): the share of the small houses that have them. */
    chimneyShare: 0.8,
    balconyShare: 0.55,
    /** A small building's roof: its ridge height as a share of the building's width. */
    roofPitch: 0.35,
    trunk: '#6b5440',
    crown: '#4f7a34',
    pine: '#3f6630',
    cypress: '#2c4a26',
    palm: '#5f8f3e',
    bush: '#738a40',
    scrub: ['#4d6a35', '#5a7340', '#3f5a30', '#6d7c46', '#7f8450'],
    stone: '#a8a296',
    /** A plant's or stone's width as a share of its height, by shape. */
    crownWidth: 0.9,
    pineWidth: 1.0,
    cypressWidth: 0.22,
    /** A shape is darkened to `shadeBottom` at its foot and lightened to `shadeTop` at its top. */
    shadeBottom: 0.6,
    shadeTop: 1.15,
    /** Each object's shade varies by up to this share. */
    shadeSpread: 0.22,
  },
  /** The bay (M45, PHASE7_SPEC 11.5): the terrain over the bay, the marina basin's bottom, the shore rings and the mooring buoys. */
  bay: {
    /** The terrain's rectangle (east × north, metres), and its vertex spacing (High, Low). */
    terrain: { west: -2600, east: -1100, south: -1000, north: 1000 },
    cellM: { high: 10, low: 20 },
    sandColour: '#ecd9a6',
    weedColour: '#4f7a4a',
    rockColour: '#8a7f70',
    landColour: '#8a9a5b',
    /** Land up to this height is beach, metres; the greens and the rock vary by up to `patch` over about `patchM`. */
    beachM: 1.1,
    beachColour: '#e2d6b8',
    patch: 0.28,
    patchM: 55,
    /** Land higher than this above the water is rock-grey. */
    highLandM: 6,
    highLandColour: '#9da073',
    /** Water takes the red out of the bottom's colour first: what is left per metre of depth (r, g, b). */
    throughWater: [0.62, 0.95, 0.965],
    mudColour: '#6b5b45',
    /** The ring: a post as high as `bay.ringHeightM` with a torus on top. */
    ringColour: '#2b2b2b',
    postRadiusM: 0.04,
    ringRadiusM: 0.15,
    ringTubeM: 0.025,
    /** The buoy: a white sphere with a small ring on top, floating (the sphere's centre this far above the water). */
    buoyColour: '#ffffff',
    buoyRadiusM: 0.35,
    buoyFloatY: 0.1,
    buoyRingRadiusM: 0.1,
    buoyRingTubeM: 0.02,
    /** High detail: trees, bushes and a hamlet on the shores (`bayPlants.ts`); sizes in metres. */
    plants: {
      count: 1150,
      bushes: 520,
      stones: 260,
      depthM: 130,
      clearM: 9,
      treeM: [4.5, 9],
      houses: 34,
      houseM: [9, 7, 5.5],
    },
    /** Beyond this distance from the boat a part of the bay is not drawn or tappable, metres (the camera's far plane). */
    maxDrawM: 1000,
  },
  /** The scale grid is the wave mesh's lines, 2 m apart (4 m at Low detail). */
  grid: {
    color: '#ffffff',
    opacity: 0.18,
    /** High detail: fainter, the ripples show the water surface. */
    opacityHigh: 0.045,
  },
  /**
   * Colours of the boat (M3b: from the reference photos). Neutral, so the teaching colours of
   * the ropes stand out.
   */
  boat: {
    hull: '#fbfaf5',
    deck: '#e9e8e1',
    gelcoat: '#f7f5ef',
    channelCover: '#bfc6cb',
    clearcoatRoughness: 0.12,
    dark: '#26292d',
    appendage: '#7d3431',
    spar: '#c9ced3',
    spreader: '#41464c',
    wire: '#b9bec3',
    fitting: '#d8dce0',
    chrome: '#eef0f2',
    /** M50: the mast furling gearbox's mid-grey plate (the owner's photo). */
    gearboxPlate: '#8a9096',
    block: '#25282c',
    /** M61: the grey wheel a rope runs on inside a block. */
    sheave: '#6b7076',
    /** M62: the wheel's leather-wrapped rim. */
    leather: '#3a2b22',
    /** M61: sides of a rounded box's corners (High only). */
    roundedSegments: 3,
    /** M61: sides of a block's axle pin and shackle (tube, and arc). */
    blockSegments: { axle: 8, shackleTube: 6, shackleArc: 12 },
    /** The canvas of the sprayhood and the cushions: the boat's own navy. */
    fabric: '#2a4365',
    cushion: '#e9dfca',
    /** Windows in the hull and the cabin's side: dark, shiny glass. */
    window: '#17222d',
    glass: '#1c2a33',
    glassOpacity: 0.55,
    sail: '#fffdf8',
    sailOpacity: 0.95,
    /** The boat's accent: the stripe under the deck edge, the strip on the jib and the emblem's waves. */
    accent: '#2f4f86',
    emblem: '#f2a33a',
    /** Sunlight that comes through the sailcloth from behind: its colour and its strength. */
    /** The name on the stern (the owner's to choose). */
    name: { text: 'Aurora', font: 'Georgia, "Times New Roman", serif' },
    /** The flag hangs below the first wind on board and streams from the second, knots. */
    flag: { hangsKn: 2, fullKn: 10 },
    sailGlow: '#ffe8c6',
    sailGlowStrength: 1.05,
    /** The strip along the jib's leech and the emblem on the mainsail, metres. */
    jibStripM: 0.14,
    emblem3d: { heightShare: 0.5, fromLeechShare: 0.5, radiusM: 0.75 },
    /** The stripe that follows the deck edge, metres below it: from … to. */
    coveStripe: { belowSheerM: [0.085, 0.125] as const },
    /** Anti-fouling below the waterline and a thin boot stripe above it (heights in metres). */
    waterline: {
      antifouling: '#8f3a36',
      antifoulingTopY: 0.04,
      stripe: '#2f4f86',
      /** A thin white line lies between the bottom paint and the stripe. */
      stripeFromY: 0.075,
      stripeTopY: 0.17,
    },
  },
  /**
   * Soft shade in the corners of the deck and the cockpit (`boat/deckShade.ts`): the height map's
   * cell, the two distances over which things shade each other, how much of the sky's and of the
   * sun's light they take, and the tint of the shaded side.
   */
  deckShade: {
    cellM: 0.05,
    borderCells: 12,
    nearM: 0.35,
    farM: 1.1,
    skyShare: 0.9,
    sunShare: 0.25,
    tint: '#4a5c80',
  },
  /** The thrusters (M41, PHASE7_SPEC 7.6): the dark tunnels, and the jet shown while one runs. */
  thrusters: {
    tunnelColour: '#1d2329',
    jetColour: '#ffffff',
    jetOpacity: 0.5,
    jetLengthM: 0.8,
    jetRadiusM: 0.2,
  },
  /** Procedural textures (M3b), see boat/textures.ts. */
  textures: {
    teak: {
      color: '#bd9364',
      caulkColor: '#4a3524',
      planksPerTile: 8,
      plankWidthM: 0.065,
      tileLengthM: 2.4,
      caulkTexels: 2,
      plankShadeVariation: 0.22,
      grainStrength: 0.08,
    },
    nonSlip: { tileM: 0.12, dotsPerTile: 8 },
    sail: { seamShade: 0.86 },
  },
  /**
   * Teaching colours of the ropes (PHASE1_SPEC 7.3), one per function, from the Okabe–Ito
   * palette (distinguishable with the common kinds of colour blindness). A rope whose controls
   * fight each other turns red; the panel says "fighting" too, so colour is not the only signal.
   */
  /**
   * Telltales and the tear mark on a torn sail (M9, PHASE2_SPEC 9.3): presentation sizes and the
   * ribbons' movement (angle in degrees in the sail's plane, measured from the chord, + = up).
   */
  telltales: {
    lengthM: 0.35,
    widthM: 0.06,
    /** Distance aft of the luff along the chord, metres. */
    mainFromLuffM: 0.6,
    jibFromLuffM: 0.8,
    offFaceM: 0.03,
    /** The windward face changes once the apparent wind is this far over the other side. */
    changeSideAwaDeg: 8,
    /** In the close-up window: how strongly the ribbon behind the sail shines through it (tunable). */
    throughOpacity: 0.55,
    /** Port face red, starboard face green. */
    portColor: '#d32f2f',
    starboardColor: '#2e9d4a',
    streaming: { baseDeg: 0, wiggleDeg: 5, frequencyHz: 3 },
    lifting: { baseDeg: 60, wiggleDeg: 25, frequencyHz: 8 },
    stalled: { baseDeg: -70, wiggleDeg: 15, frequencyHz: 2 },
    /** How fast a ribbon moves to a new state (time constant, seconds). */
    changeTimeS: 0.15,
    tear: { color: '#2a2a2a', widthM: 0.06, liftM: 0.015, heightFraction: 0.5, zigzagRows: 0.5 },
  },
  ropes: {
    colors: {
      mainsheet: '#e69f00',
      jibsheet: '#009e73',
      control: '#cc79a7',
      furling: '#0072b2',
      halyard: '#4b545c',
      /** M44: the mooring lines of the marina (sky blue, from the same colour-blind-safe set; not in the boat's rope list). */
      mooring: '#56b4e9',
      /** M105: the gennaker's lines (vermilion, from the same colour-blind-safe set; the real sheets' tracer is red). */
      gennaker: '#d55e00',
    },
    fighting: '#e8112d',
    /** A rope running out (Realistic mode, PHASE1_SPEC 7.2.2) flashes between its colour and this. */
    running: '#fff36b',
    runningFlashHz: 4,
    /**
     * Ropes are never drawn thinner than this on screen (CSS px), so sag and colour show on a
     * phone at whole-boat zoom. Close up, the 3D radius from the data (visual.ropeRenderRadius)
     * is used.
     */
    minScreenWidthPx: 2.5,
    /** Sides of a rope tube at High and at Low: few, the bends have the points (ropeBend.arcPoints). */
    radialSegmentsHigh: 8,
    radialSegmentsLow: 6,
    /** M60: the whipping at each rope's tail (multiplied with the rope's colour). */
    whipColour: '#2b2724',
    /** Length of one repeat of the plait along the rope, metres; it slides as the rope moves. */
    stripePeriodM: 0.3,
    /**
     * The plait: strands per repeat along and round the rope (`along` a multiple of `around`, both
     * even, so it joins up), how many of the `around` strands are dark and how dark, the shade
     * between strands, and the relief (High).
     */
    plait: {
      along: 20,
      around: 10,
      marked: 3,
      markedShade: 0.38,
      shade: 0.26,
      strength: 3.2,
      texels: [512, 128] as [number, number],
    },
  },
  helmPanel: {
    /** M62: the panel's instruments are hidden when the camera is farther than this from the pod, metres. */
    showWithinM: 6.0,
    /** Canvas size of the round faces and the wind display, px (the keypad is 256 × 110). */
    facePx: 256,
    /** Sides of the round faces, the knobs (width, height segments) and the guard rail. */
    segments: { round: 32, knob: [12, 8] as [number, number], railHigh: 8, railLow: 6 },
    /** M63: the faces are redrawn at most this often, and only while the camera is within liveWithinM of a pod. */
    redrawHz: 5,
    liveWithinM: 4.0,
  },
  /** M65: soft dark patches under deck fittings (High only), so they sit on the deck. */
  contactShadow: {
    opacity: 0.35,
    texturePx: 64,
    liftM: 0.002,
    stanchionM: 0.16,
    winchM: 0.45,
    cleatM: [0.34, 0.16] as [number, number],
    deckBlockM: 0.2,
    pedestalM: [0.32, 0.36] as [number, number],
  },
  /** M65: rounding of the strap and the hatch frame (High only), metres. */
  smallFittings: { strapEdgeM: 0.003, hatchEdgeM: 0.008 },
  /** Wind streaks (PHASE1_SPEC 6.1): light lines drifting with the test wind. */
  wind: {
    streakCount: 90,
    /** Streaks fill a square of this size around the boat, metres, from low to high. */
    areaSize: 70,
    minHeight: 0.6,
    maxHeight: 24,
    /** Drift speed on screen per knot of wind, metres per second (slower than real). */
    metresPerSecondPerKnot: 0.35,
    /** Streak length: base plus per knot, metres. */
    streakBaseLength: 0.8,
    streakLengthPerKnot: 0.12,
    color: '#ffffff',
    opacity: 0.55,
  },
  /** The wake (PHASE2_SPEC 6.6): a ribbon behind the transom. Presentation only. */
  wake: {
    /** Positions kept: one every `sampleS` of simulation time, so 48 × 0.25 s = 12 s. */
    maxPoints: 48,
    sampleS: 0.25,
    lifeS: 12,
    y: 0.02,
    baseHalfWidthM: 1.15,
    /** The ribbon widens by this much per side per second of age, metres. */
    widthPerS: 0.11,
    opacity: 1,
    /** How strong the ribbon is right at the transom, a share of its full strength. */
    startShare: 0.15,
    /** Over this length (m) the foam's pattern eats into both ends of the ribbon, so it has no straight end. */
    endM: 2.2,
    /** The end at the boat is this many times shorter. */
    nearEnd: 3,
    /** Full strength at this speed; nothing is drawn below `minKn`. */
    fullOpacityKn: 8,
    minKn: 0.3,
    /** A jump larger than this (Reset, a link) starts a new wake, metres. */
    restartDistanceM: 10,
  },
  /** The last try as a see-through boat (PHASE_PRACTISE_SPEC 9): its big shapes only. */
  ghost: {
    parts: [
      'part_hull',
      'part_deck',
      'part_coachroof',
      'part_cockpit',
      'part_stern',
      'part_bow',
      'part_mast',
      'part_boom',
      'fit_sprayhood',
      'sail_main',
      'sail_jib',
      'sail_gennaker',
    ],
    color: '#e6f6ff',
    opacity: 0.26,
    renderOrder: 30,
    /** Its words stand this high above the water, metres. */
    labelUpM: 7,
  },
  /** The ring of courses on the water (PHASE_DESKTOP_SPEC 9). Lengths are shares of its radius unless said. */
  windRose: {
    /** The radius, in lengths of the boat. */
    radiusLengths: 0.88,
    /** The Top view is far enough away to show this much of it, a share of the radius. */
    topFit: 1.52,
    ring: [0.965, 1.035],
    ringLit: [0.93, 1.07],
    gapDeg: 1,
    segmentDeg: 5,
    /** The red sector: from near the hull to the ring. */
    noGo: { from: 0.3, rows: 4 },
    /** The wind's arrow, outside the ring and pointing at the boat: tip, neck, tail; half-widths. */
    arrow: { tip: 1.09, neck: 1.24, tail: 1.4, headHalf: 0.16, shaftHalf: 0.085, edge: 0.018 },
    /** The small mark of where the bow points, inside the ring. */
    bow: { tip: 0.91, base: 0.82, half: 0.04 },
    /** Letters: their height, the clear space round a name, where the red sector's name lies. */
    letters: 0.115,
    lettersLit: 0.15,
    clear: 0.05,
    noGoNameAt: 0.66,
    /** Seen flat, the letters are drawn this much longer at most, as words painted on a road. */
    maxStretch: 3.2,
    /** Metres above the water. */
    aboveM: 0.12,
    colours: {
      wind: '#1f7fe0',
      windEdge: '#ffffff',
      noGo: '#e2433a',
      ring: '#ffffff',
      lit: '#46d08a',
      bow: '#ffffff',
    },
    opacity: { ring: 0.5, lit: 0.97, noGo: 0.26, noGoLit: 0.42, noGoRing: 0.9, name: 0.92 },
    /** From the deck the ring is all round the eye: this much of its strength. */
    onDeck: 0.4,
  },
  /** The boom's danger zone (PHASE2_SPEC 11.3). Presentation only. */
  dangerZone: {
    color: '#ff2d20',
    /** Fill while the boom crosses, and the faint outline while it is by the lee. */
    fillOpacity: 0.45,
    outlineOpacity: 0.55,
    /** The faint fill under the outline while the boom is by the lee (a 1 px line is hard to see on a phone). */
    riskFillOpacity: 0.14,
    /** Straight edges of the fan: one per this many degrees. */
    segmentDeg: 3,
    /** Height above the gooseneck, metres (so the fill does not flicker against the boom). */
    liftM: -0.05,
  },
  /** Tint of the part shown in the info card. */
  highlight: { color: '#ff9f1c', intensity: 0.55 },
  /** The three arrows of "Why?" (PHASE_DESKTOP_SPEC 11). */
  forceArrows: {
    /** Metres of arrow per 1000 N; the hardest sideways push, about 11 kN, just fits the picture. */
    mPerKn: 0.85,
    /** A shorter arrow is not drawn. */
    minM: 0.35,
    radiusM: 0.2,
    headRadiusM: 0.52,
    headM: 1.3,
    opacity: 0.95,
    colours: { forward: '#46d08a', sideways: '#ff9f1c', keel: '#56b4e9' },
    /** From where they are best seen: over the quarter on the side she leans to; what must be in the picture. */
    view: {
      azimuthDeg: 140,
      elevationDeg: 24,
      box: { min: [-8, -5, -9], max: [8, 14, 9] },
      fill: 1,
      maxDistanceM: 60,
    },
  },
  /** The mouse resting on a part (PHASE_DESKTOP_SPEC 10). */
  pointing: {
    restMs: 150,
    /** A hand is never quite still: this much is no move, px. */
    slackPx: 3,
    /** Weaker than the tint of a chosen part. */
    intensity: 0.28,
    /** Everywhere, so no part: the water and what is under it. */
    ignored: ['env_water', 'env_seabed'],
    /** The rope's glow: added to its radius, metres, at least and per metre from the eye; the halo is so many times wider. */
    glow: { color: '#ffc533', minM: 0.012, perM: 0.0009, halo: 2.6, haloOpacity: 0.24 },
  },
  /** M49 (issue #77): the spotlight of "Where is it?" and "Show it working". */
  spotlight: {
    /** The veil over everything else. */
    dimColor: '#06121c',
    dimOpacity: 0.62,
    /** Share of the free view the part's box takes: "Where is it?" (closer) and "Show it working". */
    whereFill: 0.8,
    showFill: 0.25,
    /** M173, watching: the lines and the chain count this near to the boat's middle, above the water, metres. */
    gearReachM: 11,
    /** M173: room round what works, metres, so that its place on the boat is seen. */
    watchRoomM: 1.5,
    /** Never closer than this, metres (the orbit's own limit is SCENE.camera.minDistance, 3 m). */
    minDistanceM: 1.2,
    /** A part drawn several times in one mesh (cleats, fenders): the box around the nearest one, half-size in metres. */
    instanceHalfM: 0.15,
    /** Labels in 3D of other parts fade to this opacity. */
    otherLabelOpacity: 0.25,
  },
  /** M143: the second, small picture (PHASE_PRACTISE_SPEC 6). Tunable. */
  closeUp: {
    /** The telltales: from this far off the sail, this much sail each way from the middle, metres. */
    telltaleDistanceM: 4.2,
    telltaleHalfWidthM: 1.1,
    /** How fast the camera follows a flapping sail, and the frame round the berth (seconds). */
    followS: 0.4,
    berthFollowS: 0.8,
    /** The berth from above: the camera's height, how much quay shows, and the room round the boat, metres. */
    berthHeightM: 60,
    /** What is higher than this above the water is left out, so masts do not cover the decks. */
    berthCutM: 12,
    berthQuayM: 3,
    berthRoomM: 2,
    /** The berth's outline while she is not in it: the yellow of the stripe on its quay. */
    berthColor: '#ffd23f',
    /**
     * The anchor from beside its chain: the anchor with this much behind it and of its chain, the
     * room over a hanging one, the ground at the picture's foot, metres; the camera looks down by
     * this share. Water as seen from inside: its colour by day, and where things fade.
     */
    anchor: {
      behindM: 1.2,
      chainM: 4.8,
      overM: 1.5,
      groundM: 0.7,
      tallestM: 10,
      fovDeg: 34,
      lookDown: 0.16,
      waterColor: '#2b8796',
      nightShare: 0.35,
      fadeM: [7, 45],
    },
    /** The bottom under it: its size, the pattern's, how its slope is measured, metres; by kind. */
    ground: {
      sizeM: 120,
      tileM: 3,
      slopeOverM: 5,
      underM: 0.02,
      dugInDeg: 14,
      colours: { sand: '#d8c79a', mud: '#9a8f72', weed: '#7f9a5c', rock: '#a3a39b' },
    },
    /** The winch: the eye from the drum (forward, up, towards the boat's middle is minus), metres. */
    winch: { eye: [0.1, 1.3, 0.8], targetUpM: 0.12, halfWidthM: 0.5 },
    /** Pictures a second: as a rule, and once a frame takes longer than each limit (milliseconds). */
    everyMs: 33,
    slower: [
      { aboveMs: 24, everyMs: 100 },
      { aboveMs: 50, everyMs: 250 },
    ],
    /** While the two pictures have changed places: the share of the view the close-up fills. */
    swapFill: 0.85,
  },
  camera: {
    verticalFovDeg: 40,
    near: 0.1,
    far: 1000,
    /** Extra room around the framed boat in the presets. */
    framingMargin: 1.12,
    /** The camera keeps the boat above at most this share of the view's height at the bottom (a half sheet and the chip row cover 57 % on a phone, PHASE5_SPEC 3.3). */
    maxBottomInsetShare: 0.62,
    /** The same at the top (the instrument strip and the time bar), as before. */
    maxTopInsetShare: 0.4,
    /** The same at the right (the console's step card and drawer, owner PR #311): the boat is framed left of it. */
    maxRightInsetShare: 0.62,
    /** The boat is always framed in at least this much height (small phones at half height). */
    minFreePx: 120,
    /** M80 (tunable, 0.25–0.5): seconds the framing takes to follow a change of the free area. */
    viewportEaseS: 0.35,
    /** Preset transition, seconds (PHASE1_SPEC 6.2). */
    transitionS: 0.5,
    /** Elevation of the side presets above the horizontal, degrees. */
    sideElevationDeg: 6,
    /** Elevation of the bow preset, degrees. */
    bowElevationDeg: 10,
    /** The top preset looks almost straight down (exactly 90° has no defined "up"). */
    topElevationDeg: 89.5,
    /** The top camera is at least this many times the masthead height above the orbit centre. */
    topAboveMastFactor: 1.6,
    /** Helm preset: standing eye height above the cockpit sole, distance behind the wheel (m). */
    helmEyeHeight: 1.65,
    helmBehindWheel: 1.0,
    /** Helm preset looks down and a little towards the wheel's own side (to port at the port wheel), so wheel, winch and clutch bank show. */
    helmLookDownDeg: 20,
    helmYawToPortDeg: 12,
    /**
     * On a wide screen (the free part this much wider than high) the Helm view has its head up:
     * the sea ahead, the sails above, the wheel at the foot. A narrow one needs the look down.
     */
    helmWide: {
      fromAspect: 1.5,
      eyeHeight: 2,
      behindWheel: 1.5,
      lookDownDeg: 6,
      yawInboardDeg: 5,
      verticalFovDeg: 60,
    },
    /** Distance of the helm view's orbit centre in front of the eye, metres. */
    helmTargetDistance: 5,
    /** Wider lens for the helm view, so the cockpit fits on a portrait phone. */
    helmVerticalFovDeg: 64,
    /** M64: the Helm camera looking at the panel / at the winch of its side (tunable). */
    helmPanelFovDeg: 44,
    helmRopesFovDeg: 56,
    /** M64: the Ropes look aims this far ahead of and above the winch (m, tunable). */
    helmRopesAheadOfWinchM: 0.35,
    helmRopesAboveWinchM: 0.05,
    /** The opening view in the real marina: from over the pier, past our stern towards the channel; up to this height above the water is framed. */
    berthView: { azimuthDeg: 146, elevationDeg: 24, topM: 7 },
    /**
     * M161 (tunable): the view from behind for a first lesson: so far to the wind's side, so high,
     * and the lesson's target at most so far from the middle of the picture.
     */
    asternView: { offsetDeg: 5, elevationDeg: 9, targetMaxDeg: 11 },
    /** Orbit limits, metres. */
    minDistance: 3,
    maxDistance: 140,
    /** The camera never goes lower than this above the water, metres. */
    minHeightAboveWater: 0.3,
    /** M99 (tunable, 0.1–0.3): the camera keeps this far outside the hull's sides, ends and deck edge, metres. */
    hullClearanceM: 0.15,
    /** M99: the keep-out push marches outwards from the target in steps of this many metres, at most hullPushMaxM. */
    hullPushStepM: 0.02,
    hullPushMaxM: 20,
    /** M99 (tunable, 0.5–2): OrbitControls speeds (1 = three.js default). */
    rotateSpeed: 1,
    zoomSpeed: 1,
    panSpeed: 1,
    /** How far the orbit centre may be panned away from the boat, metres. */
    maxTargetOffset: 25,
    dampingFactor: 0.12,
  },
  /** Tap-to-identify: what counts as a tap, and how close to a thin part a tap may land. */
  picking: {
    tapMaxMovePx: 8,
    tapMaxDurationMs: 700,
    tolerancePx: 22,
    /**
     * Radius of the invisible hit area around each small fitting, CSS px: 48 px across, a
     * fingertip (touch targets ≥ 44 px, PHASE1_SPEC 5.1).
     */
    smallPartRadiusPx: 24,
    /** A thin part counts as visible if it is at most this far behind the surface hit, metres. */
    depthSlack: 1.0,
    /** M99: a second tap within this time (ms, from the first tap's release) and distance (CSS px) is a double tap. */
    doubleTapMs: 350,
    doubleTapMaxPx: 24,
  },
  light: {
    skyColor: '#dcefff',
    groundColor: '#8cc3d4',
    hemisphereIntensity: 1.7,
    /** High detail: the sky's reflections light the boat too, so the sky light is weaker. */
    hemisphereIntensityHigh: 1.05,
    environmentIntensity: 0.62,
    sunIntensity: 2.6,
    sunIntensityHigh: 3.3,
    /** The sun's colour at midday: a touch of yellow against the blue sky light. */
    sunColour: '#fff1d6',
    /** A weaker light from the other side, so the starboard side and sails are not grey. */
    fillIntensity: 0.4,
    fillIntensityHigh: 0.25,
    fillDirection: [-0.3, 0.6, 0.8] as const,
    toneMappingExposure: 1.0,
  },
  /** Centre of the sun's shadow box: the middle of the boat, a third of the way up the mast. */
  shadowCentre: [-1, 6, 0] as const,
  /** Soft sun shadows (M3b; at both details since the look pass). */
  shadows: {
    mapSize: 2048,
    /** Low detail (phones) has the sun's shadows too, with a smaller map; false is the first thing to try if a phone is too slow. */
    atLow: true,
    mapSizeLow: 1024,
    /** Half-size of the square the shadow covers around the boat, metres (boat and mast). */
    halfExtent: 15,
    bias: -0.0012,
    normalBias: 0.05,
    normalBiasLow: 0.09,
    /** Low detail: pieces thinner than this (metres) cast no shadow of their own. */
    minThicknessLow: 0.1,
    /** Distance of the shadow camera from the boat along the sun direction, metres. */
    distance: 45,
  },
  /** Low detail: largest device pixel ratio used (high detail: maxPixelRatio). */
  maxPixelRatioLow: 1.5,
  /**
   * The captain (M111, PHASE_PEOPLE_SPEC 7.6): the owner's mockup, value for value. Picture
   * numbers, not boat geometry. Colours are hex; proportions in metres (`body` the mockup's `D`,
   * `head` its `HD`: half width, half height, half depth).
   */
  people: {
    colours: {
      skin: 0xc98f6c,
      skinShade: 0x93614a,
      jacket: 0x1c2f54,
      jacketLight: 0x284070,
      /** The ribbed hem; the lifejacket (the crew's). */
      trim: 0x16233f,
      vest: 0xe4572e,
      trousers: 0x2c313d,
      shoe: 0x35261c,
      sole: 0xe6e0d0,
      gold: 0xd2ab4c,
      zip: 0x8d96a6,
      hair: 0x121110,
      capWhite: 0xf1efe8,
      capBand: 0x16233f,
      visor: 0x0e0f13,
    },
    body: { ankleY: 0.08, shin: 0.4, thigh: 0.45, neckUp: 0.545, headUp: 0.155 },
    head: { a: 0.078, b: 0.112, c: 0.098 },
    /** The half-closed hand: what it holds runs through this point below the elbow (m), at this slope (rad). */
    hands: { gripY: -0.335, gripZ: -0.002, slope: 0.6 },
    /**
     * Soft shade where parts of the body are close to each other, painted into the colours: each
     * ball (bone, middle, radius, metres, at rest) shades the parts of the other bones near it.
     */
    shade: {
      strength: 0.85,
      least: 0.42,
      balls: [
        ['neck', 0, 1.64, 0.02, 0.105],
        ['torso', 0, 1.33, 0, 0.13],
        ['torso', 0, 1.2, 0, 0.13],
        ['torso', 0, 1.02, 0, 0.13],
        ['torso', 0, 0.9, 0, 0.12],
        ['hip_l', 0.09, 0.72, 0, 0.075],
        ['hip_r', -0.09, 0.72, 0, 0.075],
        ['knee_l', 0.09, 0.35, 0, 0.06],
        ['knee_r', -0.09, 0.35, 0, 0.06],
      ],
    },
    /** The cloth at High: folds (depth m, how many per m along and round) and a light edge against the sky. */
    cloth: { foldM: 0.006, foldsPerM: [22, 9], edge: 0.35, edgeColour: '#9fc4ff', seam: 0.35 },
    /** He is hidden in the Helm view when his feet are this close (m) to the eye, horizontally. */
    hideNearEyeM: 0.9,
    /** Where his speech bubble points: this far above his feet, a little over his head, metres. */
    speakHeightM: 1.95,
    /** The joints ease to a new pose by 1 − exp(−smoothingPerS · dt). */
    smoothingPerS: 10,
    /** How fast the body turns to a new facing, degrees per second. */
    turnDegPerS: 360,
    /** The crew (High): what each wears; colours not named are the captain's. */
    crew: {
      looks: [
        {
          shorts: true,
          shortSleeves: true,
          hat: 'cap',
          colours: {
            skin: 0xb97a54,
            jacket: 0xe9e6dc,
            jacketLight: 0xd6d2c4,
            trim: 0xc9c4b4,
            trousers: 0x5d6b7d,
            hair: 0x3a2417,
            capWhite: 0xd9483b,
            capBand: 0xa83228,
            shoe: 0xdfe4e8,
          },
        },
        {
          hat: 'sunhat',
          ponytail: true,
          colours: {
            skin: 0xe0ac86,
            jacket: 0x3f9c98,
            jacketLight: 0x2f7f7c,
            trim: 0x2f7f7c,
            trousers: 0xd9cdb4,
            hair: 0x8a4b22,
            capWhite: 0xe7cf9b,
            capBand: 0x2c5f78,
            shoe: 0x5a4636,
          },
        },
      ],
      /** Their share of the captain's segments: there are two of them, in the most crowded pictures too. */
      segments: 0.7,
      /** Walking back from the bow after a job there, m/s. */
      walkBackMps: 1.2,
    },
    /** The tap area round him: radius and height of the invisible cylinder, metres. */
    pick: { radiusM: 0.2, heightM: 1.8, segments: 8 },
  },
} as const;
