/**
 * Look of the 3D scene: colours, sizes and camera framing.
 * These are presentation choices, not boat geometry (boat numbers live in hanse508.json).
 */
export const SCENE = {
  /** PHASE1_SPEC 10: cap the device pixel ratio at 2. */
  maxPixelRatio: 2,
  skyColor: '#cfe5f3',
  /** Fog fades the water into the horizon so the edge of the water plane is not visible. */
  fogNear: 150,
  fogFar: 900,
  /**
   * The sky dome (M3b, M18): colours come from `skyByElevation`, clouds from a procedural
   * texture; the dome is the background and, rendered into a small cube map, the reflections.
   */
  sky: {
    /** What shows through the see-through water: deep water, not sky. */
    belowHorizon: '#14495a',
    cloudOpacity: 0.55,
    /** The cloud texture, pixels. */
    width: 1024,
    height: 512,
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
    far: { radiusM: 840, dayColour: '#6b7d8c', haze: 0.5 }, // dayColour, haze tunable
    near: { radiusM: 800, dayColour: '#4f5f4c', haze: 0.25 }, // dayColour, haze tunable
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
      zenith: '#2c4a7a',
      horizon: '#f0a070',
      glow: '#ffb070',
      cloud: '#e0a090',
      glowStrength: 1,
      haloStrength: 1,
      stars: 0,
    },
    {
      elevDeg: 6,
      zenith: '#4a7ab0',
      horizon: '#f2c9a0',
      glow: '#ffd9a0',
      cloud: '#f4e0d0',
      glowStrength: 0.9,
      haloStrength: 0.6,
      stars: 0,
    },
    {
      elevDeg: 20,
      zenith: '#5f97c8',
      horizon: '#d6e7f2',
      glow: '#fff6e0',
      cloud: '#ffffff',
      glowStrength: 0.8,
      haloStrength: 0,
      stars: 0,
    },
    {
      elevDeg: 90,
      zenith: '#5f97c8',
      horizon: '#d6e7f2',
      glow: '#fff6e0',
      cloud: '#ffffff',
      glowStrength: 0.8,
      haloStrength: 0,
      stars: 0,
    },
  ],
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
    nightWhitecapDim: 0.7,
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
    color: '#1f7a8c',
    /** Low detail (no reflections): a lighter, flat colour. */
    lowColor: '#3f8fae',
    opacity: 0.78,
    lowOpacity: 0.6,
    roughness: 0.12,
    /** Ripples: a tiling normal map, `rippleTileM` metres, drifting slowly. */
    rippleTileM: 9,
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
    windyColor: '#16586a',
    windDarkFromKn: 4,
    windDarkToKn: 24,
    windDarkAmount: 0.5,
    gustColor: '#06202c',
    gustAmount: 0.8,
    lullColor: '#5aa7bd',
    lullAmount: 0.3,
    whitecapColor: '#f2f6f7',
    /** Foam never covers the water completely: the most a vertex turns white (owner, M16 PR). */
    whitecapMax: 0.85,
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
  exerciseTarget: { colour: '#d63cff', opacity: 0.85, lineM: 0.3, aboveM: 0.12 },
  /** The marina (M42, PHASE7_SPEC 8.6): quay, pontoon, rings, our berth's stripe and the moored yachts. */
  harbour: {
    quayColour: '#b9b4a8',
    pontoonColour: '#8a6a4a',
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
    breakwater: { colour: '#8f887b', topAboveM: 2.5, belowM: 3, shade: 0.08 },
    light: {
      towerRadiusM: 0.6,
      towerM: 4,
      topM: 1,
      white: '#f2f2ee',
      red: '#d62828',
      green: '#1f9d55',
      emissive: 0.8,
    },
    land: { colour: '#cfc8b8' },
    building: {
      wall: '#efe9df',
      roof: '#b5523b',
      roofM: 2.2,
      windowColour: '#4a4f55',
      floorM: 3,
      windowEveryM: 3,
      windowWidthM: 1.2,
      windowHeightM: 1.0,
      windowSillM: 1.0,
    },
    lamp: { everyM: 20, insetM: 8, postM: 4.5, postRadiusM: 0.08, headM: 0.4, colour: '#3a3f44' },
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
      deckColour: '#c9c5bb',
      rigColour: '#9aa3ab',
      sailColour: '#ecebe4',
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
  /** The anchor chain on the seabed (M46, PHASE7_SPEC 12.6): a dark grey tube of `chainRadiusM` through `points` points. */
  anchor: { chainColour: '#3b4046', chainRadiusM: 0.03, points: 24 },
  /** The real area's land and bottom round the boat (M126, PHASE_REAL_AREA_SPEC 7.2). */
  realTerrain: { sizeM: 2000, stepM: { high: 10, low: 20 }, recentreM: 250, highLandM: 60 },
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
  /** The real area's land objects (PHASE_REAL_AREA_SPEC 7b.4): colours and shapes; where they stand is `model/landObjects.ts`. */
  landObjects: {
    wall: '#ece4d4',
    bigWall: '#d9d6cf',
    flatRoof: '#b9b4aa',
    roof: '#b5523b',
    /** A small building's roof: its ridge height as a share of the building's width. */
    roofPitch: 0.35,
    trunk: '#6b5440',
    crown: '#4f7a34',
    pine: '#3f6630',
    cypress: '#2c4a26',
    bush: '#738a40',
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
    sandColour: '#d8c79a',
    weedColour: '#4f6b3a',
    rockColour: '#7a7066',
    landColour: '#8f9a5b',
    /** Land higher than this above the water is rock-grey. */
    highLandM: 6,
    highLandColour: '#a39c8a',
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
    /** Beyond this distance from the boat a part of the bay is not drawn or tappable, metres (the camera's far plane). */
    maxDrawM: 1000,
  },
  /** The scale grid is the wave mesh's lines, 2 m apart (4 m at Low detail). */
  grid: {
    color: '#ffffff',
    opacity: 0.18,
    /** High detail: fainter, the ripples show the water surface. */
    opacityHigh: 0.07,
  },
  /**
   * Colours of the boat (M3b: from the reference photos). Neutral, so the teaching colours of
   * the ropes stand out.
   */
  boat: {
    hull: '#f3f4f1',
    deck: '#e6e9e8',
    gelcoat: '#f1f2ef',
    channelCover: '#bfc6cb',
    clearcoatRoughness: 0.12,
    dark: '#26292d',
    appendage: '#3b4148',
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
    fabric: '#3d4248',
    glass: '#1c2a33',
    glassOpacity: 0.55,
    sail: '#f8f6ef',
    sailOpacity: 0.93,
    /** Anti-fouling below the waterline and a thin boot stripe above it (heights in metres). */
    waterline: {
      antifouling: '#2c3137',
      antifoulingTopY: 0.03,
      stripe: '#47525e',
      stripeTopY: 0.1,
    },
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
      color: '#a8733e',
      caulkColor: '#231d19',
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
    /** M60: sides of a rope tube at High and at Low. */
    radialSegmentsHigh: 12,
    radialSegmentsLow: 6,
    /** M60: the whipping at each rope's tail (multiplied with the rope's colour). */
    whipColour: '#2b2724',
    /** M60: braided surface at High: one braid repeat along the rope, in metres, and the bump strength. */
    braid: { periodM: 0.025, aroundRepeats: 2, strength: 2.0, texelsAlong: 32, texelsAround: 16 },
    /** Length of one stripe pattern along the rope, metres; it slides as the rope moves. */
    stripePeriodM: 0.3,
    stripeTexels: 8,
    stripeDarkTexels: 3,
    stripeDarkness: 0.55,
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
    baseHalfWidthM: 0.6,
    /** The ribbon widens by this much per side per second of age, metres. */
    widthPerS: 0.075,
    opacity: 0.6,
    /** Full strength at this speed; nothing is drawn below `minKn`. */
    fullOpacityKn: 8,
    minKn: 0.3,
    /** A jump larger than this (Reset, a link) starts a new wake, metres. */
    restartDistanceM: 10,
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
  /** M49 (issue #77): the spotlight of "Where is it?" and "Show it working". */
  spotlight: {
    /** The veil over everything else. */
    dimColor: '#06121c',
    dimOpacity: 0.62,
    /** Share of the free view the part's box takes: "Where is it?" (closer) and "Show it working". */
    whereFill: 0.8,
    showFill: 0.25,
    /** Never closer than this, metres (the orbit's own limit is SCENE.camera.minDistance, 3 m). */
    minDistanceM: 1.2,
    /** A part drawn several times in one mesh (cleats, fenders): the box around the nearest one, half-size in metres. */
    instanceHalfM: 0.15,
    /** Labels in 3D of other parts fade to this opacity. */
    otherLabelOpacity: 0.25,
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
    maxRightInsetShare: 0.45,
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
    skyColor: '#ffffff',
    groundColor: '#4d6b80',
    hemisphereIntensity: 2.2,
    /** High detail: the sky's reflections light the boat too, so the sky light is weaker. */
    hemisphereIntensityHigh: 0.6,
    environmentIntensity: 0.9,
    sunIntensity: 1.6,
    sunIntensityHigh: 2.6,
    /** A weaker light from the other side, so the starboard side and sails are not grey. */
    fillIntensity: 0.9,
    fillIntensityHigh: 0.35,
    fillDirection: [-0.3, 0.6, 0.8] as const,
    toneMappingExposure: 1.0,
  },
  /** Centre of the sun's shadow box: the middle of the boat, a third of the way up the mast. */
  shadowCentre: [-1, 6, 0] as const,
  /** Soft sun shadows, high detail only (M3b, owner request). */
  shadows: {
    mapSize: 2048,
    /** Half-size of the square the shadow covers around the boat, metres (boat and mast). */
    halfExtent: 15,
    /** Softness: PCF filter radius in shadow-map texels. */
    radius: 3,
    bias: -0.0004,
    normalBias: 0.03,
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
      jacket: 0x1b2946,
      jacketLight: 0x273a60,
      trousers: 0x272b34,
      shoe: 0x35261c,
      sole: 0xe6e0d0,
      gold: 0xd2ab4c,
      zip: 0x8d96a6,
      hair: 0x121110,
      capWhite: 0xf1efe8,
      capBand: 0x1b2946,
      visor: 0x0e0f13,
    },
    body: { ankleY: 0.08, shin: 0.4, thigh: 0.45, neckUp: 0.545, headUp: 0.155 },
    head: { a: 0.078, b: 0.112, c: 0.098 },
    /** He is hidden in the Helm view when his feet are this close (m) to the eye, horizontally. */
    hideNearEyeM: 0.9,
    /** The joints ease to a new pose by 1 − exp(−smoothingPerS · dt). */
    smoothingPerS: 10,
    /** How fast the body turns to a new facing, degrees per second. */
    turnDegPerS: 360,
    /** The tap area round him: radius and height of the invisible cylinder, metres. */
    pick: { radiusM: 0.2, heightM: 1.8, segments: 8 },
  },
} as const;
