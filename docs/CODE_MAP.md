# Code map

Where things are, so a session can go straight to the right file instead of searching. One entry per file, saying what it does now (no history: `git log` has it; the file's own header comment has the details). **Keep it current:** a PR that adds, removes or renames a file, or moves a responsibility, updates this map in the same PR. `tests/docs.test.ts` checks that every file under `src/` is named here, that every path named here exists, and that no line is over 600 characters.

## How a frame runs

`src/main.ts` puts the chosen or linked boat (`useBoat`) and area (`useArea`; the real area's file loads as a chunk of its own) in place, then loads the app → `app/app.ts` builds the layout, the 3D scene and the panel, then runs the frame loop: each `requestAnimationFrame` dispatches `{ type: 'step', dt }` to the store (`app/store.ts`), which advances the pure model (`model/sim.ts` and the sailing modules, order in PHASE2_SPEC 4.2); then the renderers and panels read the new state.

The 3D view fills the page; over it sit the chip row, the mini-map, the time widget and the info card. On a phone the panel is a sheet with three places at its foot, Boat, Practise and Sail (`ui/sheet.ts`, `ui/panelTabs.ts`), replaced on a computer or tablet by the console, a band of blocks with a menu and a drawer (`ui/console.ts`, `ui/panel.ts`); its content is a list of sections ordered and opened by the mode (`ui/modes.ts`). UI code only dispatches actions; it never changes state directly. `src/style.css` holds all the styles. `app/urlSync.ts` writes the state into the address bar.

Store actions (see `store.ts`): `step`, `setControls`, `select`, `openLearn`, `reset`, `load`, `setCameraPreset`, `setDetail`, `setLabels`, `setDebug`, `setStep`, `setPaused`, `setRopesMode`, `realistic`, `setBoatMode`, `autopilot`, `engine`, `setWindMode`, `newWindPattern`, `setWindSize`, `setClock`, `setClockShown`, `setTimeBar`, `setTimeScale`, `setSeaSetting`, `setMiniMap`, `setFenders`, `thruster`, `line`, `clearPropeller`, `windlass`, `silenceAnchorAlarm`, `goToPlace`, `setMarinaLayout`, `setTraffic`, `setGoal`, `setShowWay`, `repairSails`, `dinghy`, `demo`.

## `content/` (data, no code)

| File | What |
|---|---|
| `exercises/exercises.json`, `lang/<code>/exercises.json` | The exercises (steps, checks, mistakes, start links; language-neutral) and their texts by the same ids (English source; German, Norwegian and Russian drafts). A step text marks the places it names (`{lines}`) for `ui/exercisePlaces.ts`. |
| `boat/hanse508.json` | All boat geometry, ropes, clutch banks, winches, stations, `physics`, `windModes`, tuning values, and the `features` the boat has. No numbers in code. |
| `boat/dinghy.json` | The Training dinghy as an overlay on the Hanse file: only the keys that differ, its features (all off) and its `dinghy` block (centreboard, tiller, toe straps, cockpit, the sailor's seats, hands, crossing and eye). |
| `audio/sounds.json` | Every number of the sound: group gains, smoothing, the wind, waves, hull, sails, engine, gear, marina, birds and the `music` block. No sound number in code. |
| `registry/parts.json` | Every id a mesh, rope or control may carry, with language-neutral facts only (kind, `group`, `boats`, fact status, sources, `controls`, `related`, `showMe`). Names and texts are in the glossaries. |
| `lang/<code>/ui.json` | UI strings of one language, read through `t()`; every language has the same keys as `en`, in the same order. |
| `lang/latin-words.json` | The Latin words allowed on a Russian screen (instrument letters, makers, quoted foreign words). |
| `lang/<code>/glossary.json` | The Learn entries of one language by registry id. `en` is the source; `ru` is an AI draft. A key `<id>@<boat>` is a boat's own text for an entry. Read through `model/glossary.ts`. |
| `areas/adriatic.json` | A sailing area: position, time zone, fetch per Waves setting, practice buoys, default clock, local winds, places (each with its kind), marina and bay. Loaded by id (`model/area.ts`). |
| `areas/trogir.json` | The real area round Trogir and Split, written by `npm run area:build -- trogir` (never by hand): places, and in `real` the coast rings, depth grids, rocks, sea marks and map credits. |
| `areas/trogir-land.json` | The real area's land objects, written by `npm run area:land -- trogir` (never by hand): building boxes, woods, scrub, orchards and bare rock as rings, and single trees, from OpenStreetMap. Loaded beside `trogir.json` by `main.ts`. |
| `areas/goals.json` | The goals offered in Sail to for each area (id, kind, position, place) and the way out of and into each marina (an empty way out: the way into our berth the other way round). Read through `model/route.ts`; the names are `goal.<area>.<id>` in `ui.json`. |
| `areas/trips.json` | The day out: its parts (a goal to sail to, or a time to wait for at anchor), the link each starts from, the wind of the day, and how fast time runs. Read through `model/trips.ts`. |
| `areas/names.json` | The names on the real area's chart: towns, villages, islands, waters (position, and up to which scale each shows), with their source. Read by `ui/mapNames.ts`. |
| `areas/bays.json` | The bays of the calm water map for the real area: name, a place to lie, whether it has a button on the card and is in the first view. Read by `model/calmWater.ts`. |

## `src/app/` (state and wiring)

| File | What |
|---|---|
| `app.ts` | Builds everything, runs the frame loop, FPS and frame times for the debug overlay; shows the note for a link to a boat not on this device. |
| `areaStore.ts` | The area to start in: the link's `ar` (none: the Adriatic), else with no link the one chosen last on this device (`localStorage`), else on a first visit Trogir. Imports only `model/area`, because `main.ts` reads it first. |
| `boatStore.ts` | The imported boats on this device (`localStorage`): `storedBoats`, `saveBoat`, `removeBoat`, `chosenBoat`, `setChosenBoat`, `linkBoatId`, `startBoatId`. Imports only `model/boat` and `model/boatProfile`, because `main.ts` reads it first. |
| `store.ts` | The single store: `AppState`, all actions, the `step` order. `reduce` cuts a fast time-lapse frame into slices and applies a step's speed-up; the `demo` action replays a pilot without logging it. |
| `activity.ts` | What you are doing (pure): `Activity` (Learn, Sail freely, Exercise), its mode for a ropes mode, `sailingInPlace` (Sail freely at the marina or in the bay) and the activities a boat offers. |
| `appMode.ts` | `AppMode` (`learn`, `easy`, `realistic`, `exercise`) and `modesForBoat`, the modes a boat offers. |
| `exerciseRun.ts` | The coach, pure: `ExerciseRun`, `newRun`, `startRun`, `stepExercise` (a step's check and hold), mistakes from alerts and held conditions, waypoints and `restoreWaypoint`, the action log, run events (tack, gybe, gusts), Help of an own try (`recipeHidden`), crew and level options, the demo and a step's speed-up, a step that begins afresh (`newStepStart`, `enterStepStart`). |
| `berthAdvice.ts` | Into our berth by the captain's advice, pure: `goalsHere` (the area's goals where they lie now), `stepBerth` (how far she has got, the seconds of a thruster push), `turnRound` (stop, then turn on the spot), `berthDraft` (what he says, with the short pushes), `turnInLane`, `laneSteer`, `laneThrust` (out between the made-up yachts in wind). |
| `captainAdvice.ts` | What the captain says on the way to the goal, pure: `adviseCaptain` (one instruction as id, data and parameters, by rules in a fixed order, from the sails to parking), `sheetFor`, `reefFor`; `gateFor`, `parkView` (the approach against the wind). |
| `trip.ts` | The day out, pure: which part she is in (`TripState`), the hours at anchor (`startWait`), the fast time while the captain asks for nothing, and what comes next after each step (`stepTrip`). |
| `tripLog.ts` | What happened in a part of the day out, pure: the moments with whether each went well, her track with engine or sails, the miles, and the one thing to repeat. |
| `logbook.ts` | The logbook's data, pure: the moments of all parts in order, the miles, the track in runs of engine and sails, where the numbers stand, and the chart's scale. |
| `tripMemory.ts` | The notes of each part sailed to its end, kept on this device (`readTrips`, `watchTrips`). |
| `goal.ts` | The goal, pure: `GoalState`, `newGoal`, `replan`, `stepGoal` (out of a marina, along `exitOf`, calm, next leg, off the plan, there, parking, watching the anchor), `tiedGoal`, `parkingPlace`, `goalAllowed`, `goalProblem`, and what the line and the texts read (`wayAhead`, `wayShown`, `turnsLeft`). |
| `exerciseBar.ts` | The step bar's pure part: which control rows a step shows (`barRowsFor`), which of them share a button (`barGroups`), when an upright phone can only go on watching (`needsMoreRoom`), which row an action works (`barRowOf`), the gennaker rows, the dinghy's rows (sit, centreboard, capsize steps), the Realistic-ropes rows that light up on the console. |
| `watching.ts` | Watching on a phone, pure: which step the card speaks of (`watchingNow`), its heading and text (`watchText`), the parts that stay bright (`watchedParts`). |
| `phoneSail.ts` | Sail on a phone, pure: what can be worked (`sailChoices`), when she needs a larger screen, the actions of a turn and of *Sail on open water*. |
| `phoneLimits.ts` | What an upright phone switches off: Realistic lines, the full map, a speed of time of your own; Realistic lines come back on unfolding. |
| `harbourGuide.ts` | The harbour card's rules, pure: the lines of the place, `nextGear` (which part glows as the next step: exercise, captain, or the parking order), the pull gauge's zones, `nextPush` (which side of a thruster glows), the chain needed (`chainAimM`, `chainCheck`) and its gauge. |
| `consoleTargets.ts` | What an exercise step outlines on the console (pure): the step's bar rows, Realistic rope rows turned into their clutches or winch leads, and the sails strip and wind compass for the trim and wind-angle checks. |
| `exerciseProgress.ts` | The ticks, best times, watched marks and own tries done without help (`doneAlone`, `nextOwnTry`) of the exercises on this device (`localStorage`). |
| `exercisePilots.ts` | The scripted learners of every exercise, the dinghy's four included (`pilotFor`, `pilotActions`), used by Watch and Show me and by the tests. |
| `urlState.ts` | URL parameters ↔ state: schema version, defaults, old links, place, boat, exercise and waypoint keys. |
| `urlSync.ts` | Debounced address-bar updates; Back loads the link (or reloads for another language or boat); `openScene` for Learn's "Show me". |
| `buildChannel.ts` | The build channel (`release`, `next`, `preview`) and version, the About line and the visitor counter's HTML (release only). Imported by `vite.config.ts`, so it imports nothing from the rest of `src/`. |
| `offlineBuild.ts` | Pure text for the build: the web app manifest (a name per channel) and the service worker that keeps this build's files and page, so the app opens without internet. `vite.config.ts` writes both. |
| `ownWindow.ts` | Listens for the browser's offer to install the app, registers the service worker a few seconds after the start, and says how far it is (`offlineState`). Started by `main.ts`. |
| `exerciseReturn.ts` | What was showing before the exercises: its link (kept for the tab, across a page load) and, in the same waters, the state itself. |
| `teaching.ts` | The switches of the teaching pictures (the green zones, the ring on the water, the close-up window), one for Easy and one for Realistic, and the count of good trims, kept on the device. |
| `closeUp.ts` | What the close-up window shows (the berth, the anchor, the winch at hand or a sail's telltales), the line under it, where the stern is from the quay, and when the window is open (pure). |
| `goodTrims.ts` | Counts the sheets a learner brings into the green by hand, for the offer to hide it (pure). |
| `pushes.ts` | What "Why?" shows: the sails' pushes from the model, the keel's as the sideways push turned round, in kilograms, smoothed, and which line is said (pure). |
| `windRose.ts` | When the ring of courses lies on the water, how it is turned and which course is lit (pure). |
| `trimZones.ts` | When the best ranges are worked out: what changes them, a share of every frame, and the result for the panel, with the possible speed and the one she settles at. |
| `ghost.ts` | The last try after a rewind: where it is at this second, how plainly it shows, and how far behind or ahead. |
| `rewindMarks.ts` | What stands on the rewind's bar: good trim, a sheet too tight or too loose, turns and mistakes. |
| `courseProgress.ts` | Where the learner is in the course: what is done, the exercise opened last (kept on this device), and what comes next. |
| `practiceMemory.ts` | What is worth doing again, kept on this device: names not found in the quiz, and the mistakes of the exercises. |
| `rewind.ts` | The last two minutes, moment by moment: showing one, sailing on from it, back to now, and the mistake that one click undoes; in an exercise the run's clock and log go on. |
| `runRecorder.ts` | The run as it is sailed, for its picture: a sample every second, judged a little in every frame; Back and Show me left out. |
| `speedPicture.ts` | The speed picture's data: the curve, worked out while the Sails drawer is open, and what the learner has sailed, kept on the device. |
| `workSlice.ts` | `workFor`: a sum cut into steps gets a part of a frame (the zones, the run's picture). |
| `buildInfo.ts` | Commit hash, date, channel and version for Settings → About and the debug overlay; `REPO_URL`, `ISSUES_URL`. |
| `remembered.ts` | The seven settings this device remembers (language, detail, step, names, mini-map, clock, speeds): stored on a choice in the settings, added to the start link where it says nothing (`withRemembered`), and written into the page's own address where a default would be read wrongly (`ownLink`). |
| `setupFile.ts` | The setup file, pure: `makeSetupFile`, `readSetupFile` (checks it), `setupFileName`, `DeviceSettings`. Holds the link and what this device remembers, never the alert history or damage. |

## `src/model/` (pure: no DOM, no three.js)

| File | What |
|---|---|
| `sim.ts` | Per-frame rig state and `step`: controls → boom, jib, sails, ropes. |
| `boat.ts` | The boat in use as live bindings (`boat`, `boatId`, `boatName`): the Hanse 508 unless `useBoat()` ran first. Read `boat` at call time, never copy it into a module constant. Also the built-in boats (`BUILT_IN_BOATS`, `DINGHY`) and `hasFeature`, `isDinghy`, `boatHasControl`. |
| `boatMerge.ts` | `mergeBoat`: a boat file written as an overlay on the Hanse's (objects merge, arrays replace, `controls.list` merges by id). |
| `dinghy.ts` | The Training dinghy: its types, starting state and the tiller's drawn angle; the sailor's weight (in the middle for a tack) and the hull's own righting moment, the centreboard's grip, the outhaul's power and the sailor's side; the capsize (its phases and timers, the learner's commands, the heel, the sailor's place and the boom's drawn swing while over). |
| `boatProfile.ts` | The boat profile file: `makeBoatProfile`, `checkBoatProfile` (shape against the Hanse 508, then ranges), `fillAddedKeys` for old profiles. Guide: `docs/BOAT_PROFILE.md`. |
| `rigGeometry.ts`, `hullShape.ts`, `deckVolumes.ts` | Boat data and the static geometry derived from it: hull sections, deck volumes, toerail, channel lanes, the coachroof outline. |
| `bowGear.ts` | The anchor's fluke, the chain's links and the windlass's deck height as numbers. |
| `mooringFittings.ts` | Where the mooring cleats, fairleads, fenders and the ball fender stand or hang. |
| `alerts.ts` | The alert history as numbers: `recordAlerts`, the kinds and their Learn entry and colour (`ALERT_INFO`), tags (`alertTag`), repeat gaps. |
| `exercises.ts` | The exercise data types and loader, `checkPasses` (every field of a check must hold, the dinghy's sit, board and capsize phase too), targets and their hint rows (`stepTargets`), a buoy seen from the boat (`circleFromBoat`), `exerciseText`, `feelItFor` (the exercise a Learn entry's Feel it plays). |
| `ownTry.ts` | An exercise once more, by yourself, pure: the ids (`tacking.own1`), and the exercise mirrored and in another wind (`ownTryDef`). |
| `debrief.ts` | The run's log as debrief rows (`debriefRows`, with the actions that caused a mistake) and `debriefSummary`. |
| `lowSpeed.ts` | Slow-speed handling: `ExternalForces` (the hook for thrusters, lines, anchor and contact), wind on the hull, prop walk and wash, sway and yaw inertia. |
| `thrusters.ts`, `harbourForces.ts` | The bow and stern thruster as numbers (a boat may have none, one or both); `harbourForces` builds the `external` force function `stepBoat` calls every substep (thrusters, contact, lines, ground, chain). |
| `contact.ts` | Contact as numbers: the hull's contact points, spring-damper `contactForces` (the push of one point, `pushOut` and `pushIn`, shared with the real coast), severity, one damage report per new contact (merged within 3 s), fenders torn off at speed. |
| `mooringLines.ts` | Mooring lines as numbers: springs that pull only when stretched, line commands (take, tighten, ease, let go), the crew task, a line round the propeller, the bay's bow and shore lines. |
| `seabed.ts` | Water depth and bottom kind at a map point (the made-up bay and marina, or the real area through `realArea.ts`), ground forces on a keel that is too deep, a hidden rock's mound, the bay's shore as obstacles. |
| `berth.ts` | Our berth as the captain sees it: `berthOf` (where it lies in either marina, the spot in front of it, the way in), `berthView` (metres to the quay and aside, degrees to turn), `nextOfWay`. |
| `route.ts` | The way to a goal as geometry: bearings and points, open water (`waterOk`, `clearWay`), the way round land (`around`, a search over 50 m cells), the zigzag legs for a wind (`legsBetween`), and the area's goals and the ways out of and into its marinas. |
| `trips.ts` | The trips of `areas/trips.json`: a part by its link (`tripPart`), the next moment of a local time, and where the clock starts to run before it. |
| `realCoast.ts` | Contact with the real area's coast: hull points on land pushed out along the nearest coast edge, coast vertices inside the hull pushed away (`coastContactForces`). |
| `mapEdge.ts` | The edge of the real map: how far the boat is inside the sail box, `keepOnMap` (holds her 0.5 m inside and stops her moving out) and the near notice's re-arming. |
| `realArea.ts` | A real area's data: the depth grids, the coast index (land or water, the nearest coast edge), the charted rocks near a point and the depth near the shore and over rocks; `REAL` holds its rules; also the horizon profile seen from a point. |
| `seamarks.ts` | The real area's sea marks as numbers: when a light is on in its rhythm (`lightOn`), when lights are lit, the Learn entry a mark opens and the marks near a point. |
| `landObjects.ts` | The real area's land objects as numbers: buildings standing on the drawn terrain, and trees, cypresses, bushes and stones scattered one per cell by the map's land kind, seeded by place (`landObjectsNear`, `gridGround`, `LAND`). |
| `anchor.ts` | The anchor and windlass as numbers: `AnchorState`, the chain's pull and curve, holding by bottom and scope, windlass motion, dragging and the alarm. |
| `navLights.ts` | Which navigation lights the boat shows (night, sail or engine, at anchor, tied up) and from which bearings each is seen. |
| `marina.ts`, `places.ts` | The marina as numbers (quay, pontoon, berths, rings, moored yachts, breakwater, buildings, bow lines) and its obstacles for contact; the places of the area in use, their kinds, and where the boat starts in each. |
| `harbour.ts` | `HarbourState`: fenders out or in, place, marina layout and traffic, fenders lost, and the hints for fenders and fenders-in. |
| `controls.ts`, `settings.ts`, `steering.ts`, `wind.ts` | Control targets, settings, wheel/rudder, test-wind helpers. |
| `boomSolver.ts`, `pitchLimits.ts`, `mainsheet.ts`, `mainFurl.ts` | Mainsail and boom: free angle, vang/topping-lift limits, German mainsheet, in-mast furling. |
| `trimZone.ts` | The best range of a sheet on this course and wind (`searchZone`) and the speed with both sheets at their best (`searchPossibleKn`), a setting at a time. |
| `course.ts` | The order of all exercises in six stages (`content/exercises/course.json`) and which comes next. |
| `findIt.ts` | The quiz Find it on the boat, pure: its names (`content/exercises/find-it.json`), what counts as right, and which eight come next. |
| `runPicture.ts` | A finished run judged: what the ropes allowed against the best speed, which sheet cost it (`judgeTrim`), the coloured parts of the way and the costliest one or two findings (`runPicture`). |
| `speedPicture.ts` | The best speed on every course (`searchCurve`), where she is fastest and slowest, and the share of it the learner has reached (`withSailed`). |
| `jib.ts` | Self-tacking jib: car, sheet, furling. |
| `sailShape.ts` | Sail surface grids for the main, the jib and the gennaker. |
| `ropePaths.ts`, `ropeLengths.ts` | Where each rope runs (polylines), the manual's rope lengths, wraps on winch drums, tails into the rope box, guide blocks on the channel's line. |
| `ropeSmooth.ts` | The ropes as drawn, for the picture only: rounded corners, whipped tails, steady tube frames. Rope lengths are unchanged. |
| `backstay.ts` | Where the backstay's block and its two ends stand. |
| `ropeBin.ts` | The rope tail box behind each winch as numbers, and the coil a rope held in the hand ends in. |
| `panelEntries.ts` | What the Ropes tab offers, derived from the boat data. |
| `handlePose.ts` | Where the winch handle is drawn: lying at a station, in a winch's or the gearbox's socket, or null while carried. |
| `smallFittings.ts` | Small fittings as numbers: hull width at a height, portlights, shroud feet, stanchion bases, hatches, contact shadows. |
| `helmPedestal.ts`, `helmPanel.ts` | The helm pedestal's places and frames; what the panel's instruments show (`panelReadings`, lever, joystick and needle angles). |
| `realistic.ts`, `winch.ts` | Realistic mode: stations, clutches, winch leads (the gennaker's clutch-less sheets), wraps, self-tailer, handle, gearbox; capstan rule and winch physics. |
| `labels3d.ts`, `registry.ts` | Where 3D labels sit; registry lookups (`partInfo`: name and one-liner from the glossary, words on the boat from `boatLabels.ts`; `partOnBoat`). |
| `boatLabels.ts` | The words printed on the boat for an id, from the clutch labels in the boat file (none on a boat without winches). |
| `languages.ts` | The available languages (from every `content/lang/*/ui.json`) and `latinAllowed`. |
| `glossary.ts` | The glossaries by language (a boat's own text `<id>@<boat>` first), `partOnBoat`, `learnEntry`, `NOT_DRAWN`, `FAR_AWAY`, `sourceLink`, groups and `searchGlossary`; all list only ids on the boat in use. |
| `horizonLand.ts` | The distant land's outline from the area's ridges (pure). |
| `people.ts`, `figurePose.ts` | The captain: the deck points he stands at, where the mode, station and wheel put him, the walk along the windward side deck between stations, the dinghy sailor's seats, hands, crossing and place in a capsize, and the poses' joint angles (pure). |
| `gennaker.ts` | The optional gennaker: rigging stage and side, the commands (rig, gybe), the sheets' route, what is drawn, and `solveGennaker` (foot angle, angle of attack, fill, the main hiding it) with its trim state. |
| `pictures.ts` | The pictures of things this boat does not carry: `PictureId`, the pole's angle, where the symmetric spinnaker's and the code 0's corners, pole and lines lie for a wind angle, and the traveller's car, boom swing and sheet for a car position. |
| `angles.ts`, `vec3.ts`, `random.ts` | Shared helpers: angles and units, vectors, seeded random. |
| `apparentWind.ts`, `sailForces.ts`, `hullResistance.ts`, `motion.ts` | Apparent wind, lift/drag, resistance, speed/heading/position, sideways motion and turning on the spot at low speed. `stepBoat` merges the contacts of its substeps. |
| `heel.ts`, `sheetLoads.ts` | Heel and weather helm; sheet loads from the sail forces. |
| `autopilot.ts` | Standby / heading / wind-angle autopilot. |
| `trim.ts` | Trim states (luffing, good, stalled, …), telltales, blanketing, flogging damage. |
| `engine.ts` | Engine: lever → rpm and gear (through neutral), thrust along the bow. |
| `gybe.ts` | Gybes: the boom's swing under the wind's push, impact energy and sheet load, the danger-zone sector to draw. |
| `windModes.ts`, `timeScale.ts` | Steady/gusty/shifty/building/dying/scripted wind and the local wind ids; the time scales (with the time-lapse ones), where the speed part shows and where Pause is replaced by "Held still". |
| `localWinds.ts` | The Adriatic's local winds as functions of the clock (`localWindMean`, `windMean`, `trueWind`, `localHourOf`) and the scripted wind's timetable (`scriptMean`). |
| `pointsOfSail.ts`, `mapFrame.ts`, `track.ts` | Map helpers: points of sail (and `pointOfSailArcs`, the mini-map's ring of arcs), map frame (`mapToBoat`/`boatToMap`, water shift), the track. |
| `realHarbour.ts` | The real marina at Trogir: the piers from `content/areas/trogir-harbour.json`, the yachts and our berth laid along them by rule, what the hull can bump into, the rings and weight for the lines, the quays and landmarks. |
| `weather.ts` | The sky setting and the sky that shows: the one chosen, or the wind's own. |
| `fetch.ts` | How far the wind blows over open water before it reaches the boat, measured on the real map (Automatic waves). |
| `ropeMap.ts` | The rope map's list: every clutch in its order from the wheel with its rope, side, winch, the place where it pulls and what pulling does; which are out of use now (`isParked`); the quiz's jobs. |
| `calmWater.ts` | The waves over the whole real map in a wind, worked out in slices with the rays of `fetch.ts` over a land map (`newFetchField`, `growFetchField`); the bays, winds and bands, the waves at one place (`wavesAt`), the strength a wind starts with (`startSizeKn`). |
| `waves.ts`, `waveMotion.ts`, `area.ts` | Wave size from wind and fetch, the wave trains and surface height; heave, pitch and roll and what the rocking does to sails, steering and speed; the area in use (`useArea`) and its data. |
| `clock.ts`, `sun.ts` | The on-board clock (UTC ms, local and summer time, the `clk` link form) and the sun (height, direction, sunrise and sunset). |
| `windOnWater.ts` | How many white horses a wind makes, the gust profile upwind, and where the practice buoys are relative to the boat. |

## `src/render3d/` (three.js; reads state, never changes it)

| File | What |
|---|---|
| `scene.ts`, `sceneConfig.ts` | Renderer, lights (the sun's from the clock), per-frame update; colours, sizes, camera framing, frame-rate keys (`SCENE.performance`). |
| `cameraRig.ts`, `cameraPresets.ts` | Camera control and the presets (Side, Top, Bow, Helm; on the dinghy the Sailor view from the drawn hip; Free starts from the port side, over the stern in the marina, from behind in First sail). Frames the boat in the area left by the sheet, chips and step stack (eased when only those change); the spotlight's close-up and way back; helm views; the hand camera (zoom to the pointer, slide, stop above the water, stay out of the hull, turn round a double-tapped point). |
| `picking.ts` | Tap-to-identify hit testing; double-tap detection and the surface point a tap's ray hits. |
| `realPiers.ts`, `realShore.ts`, `mooredYachts.ts` | The real marina's piers, posts, berth mark and yachts (plain shapes far from the boat); stone quays, palms, the castle and the bell tower; the moored yachts and bow lines both marinas share. |
| `seaChop.ts` | How waves are drawn: sharper crests, short waves on top of a big sea (picture only; none round the hull). |
| `wildGround.ts` | The real coast's ground, painted by the pixel: dry grass, scrub, pale rock on slopes and along the water; stone slabs and gardens behind the town's quays. |
| `promenade.ts` | What stands on the real town's waterfront (High detail): bollards, lamps, benches, oleanders, café tables under parasols, people walking. |
| `closeYacht.ts` | A neighbour's yacht seen from close by (High detail): cockpit, wheels, cabin, sprayhood, guard rails, full rig. |
| `rain.ts`, `weatherLook.ts` | Rain streaks round the camera, slanting with the wind on board; what each sky looks like (cover, rain, fair-weather clouds), eased in, and the sky's colours under a grey cover. |
| `spray.ts` | Water thrown up at the bow (drops and mist as points), more with speed and most when the bow falls into a wave (`sprayRate`). |
| `ghostBoat.ts` | The last try after a rewind as a see-through second boat of a few big shapes, and the point where its words stand. |
| `glowPoints.ts` | Lamps as soft glows in one drawn piece (the boat's lights, the quay's lamps, the harbour lights); a far one keeps a least size on the screen. |
| `gulls.ts` | A few gulls circling the boat by day; the shader beats their wings. Not tappable. |
| `strollers.ts` | High detail only: people walking and talking on the marina's quay, one instanced mesh whose shader walks them along free lanes (`strolls`). |
| `motionTime.ts` | The simulation-clock time that moves the scenery, and the sway of trees (`addSway`). The scene leaves all of it out on a computer without a graphics chip and for people who ask their device for less motion. |
| `environment.ts`, `world.ts`, `wake.ts`, `wind.ts` | The cloud and ripple textures, the world group (steps the water along the map), the wake's ribbon of foam, wind streaks. |
| `shadowFilter.ts` | Soft shadow edges without a dot pattern: replaces three.js's own softening (wide at High, narrow at Low). |
| `waterSurface.ts` | The water: wave mesh with its grid lines, flat outer water to the horizon, the tap plane; vertex colours (wind darkening, gust patch) and where the crests are white; `heightAt`. |
| `waterShading.ts` | How the water is painted (a patch on three.js's materials): ripples, lighter crests, sky sheen, sun glints, foam in crisp patches (white crests, a collar round the hull, the bow wave's arms), the wake's foam; the foam texture and the map of distances from the hull. |
| `waterMirror.ts` | High detail only: what the sea mirrors, a second picture of the yacht, the marks and the harbour from a camera under the water, half size, read by `waterShading.ts`. |
| `finish.ts` | High detail only: the last pass over the picture (smooth edges, a soft glow round bright spots, a little contrast and a darker rim, tone mapping). |
| `graphicsPower.ts` | Whether the browser draws without a graphics chip: the scene then draws a plainer picture (no mirror, finish, smoothed edges, ripples, painted hills or Low shadows); `fx=1` in the address draws the full one anyway, for the browser checks. |
| `daylight.ts` | The sun's light from the clock: its direction in the boat frame and at its true height for the sky, and how strong the sun, the sky light and the night are. |
| `skyDome.ts`, `skyColours.ts` | The sky as a shader on a sphere round the camera (gradient, clouds, sun, stars) and the sky colours for a sun height; also rendered into a small cube map for High detail's reflections. |
| `horizonLand.ts` | The distant land: two rings of hills round the horizon, fixed to the compass, following the camera so it is never reached; ridges, scrub, rock and villages (lit at night) are painted on by the shader; the real area's far ring takes its profile from the map data. |
| `people/figureMesh.ts`, `people/figure.ts` | A person as one skinned mesh with vertex colours, and the model that places and poses it each frame (seated and leaning people by the hip). |
| `people/captain.ts`, `people/crew.ts` | The captain with his invisible tap area; the crew (High, `src/model/crew.ts`): two people on the cockpit seats, one of whom walks the lazy line to the bow. |
| `people/figureLooks.ts`, `people/figureShading.ts` | Who wears what (the crew's hats, hair, sunglasses, lifejackets); the soft shade between the parts of a body, folds and seams in the cloth, the shine of gold and leather. |
| `mooredYacht.ts`, `harbourTextures.ts` | One moored yacht as a single vertex-coloured geometry (hull on the model's outline, cabin, sprayhood, rig, covered sail) in one of three paints; the stone, paving and plank textures and texture coordinates in metres. |
| `marina.ts` | The marina in 3D (quay, wall, pontoon, rings, our berth's stripe and arrow, moored yachts as instanced meshes), built at map positions in the world group and moved with the boat. |
| `harbourDetail.ts` | The marina's surroundings: the rock breakwater, entrance lights, paved land, buildings, lamp posts, bollards and the pontoon's floats; at High detail also awnings, stone edging, power posts, benches, palms and trees. |
| `facade.ts` | Windows with shutters and roof tiles painted on instanced houses by the shader, the hipped roof's shape, lamps and windows that glow at night (`townNight`, set by the scene). |
| `plantShapes.ts` | The low-poly plants and stones of every shore: broad tree, umbrella pine, cypress, palm, bush, stone. |
| `bayPlants.ts` | High detail only: the woods, stones and the hamlet on the made-up bay's shores (decoration, not tappable). |
| `exerciseTarget.ts` | The magenta outline of the current step's target, with an orange arrow over it when the target asks for one; hidden when no step shows one. |
| `goalWay.ts` | The dotted way to the goal (instanced dots that stand still on the map, thinned out with distance) and the goal's flag in a ring, green once there; both tappable. |
| `seabed.ts`, `bay.ts` | The bay in 3D: terrain (shore and bottom as vertex-coloured meshes), the marina basin's bottom, the shore rings and the mooring buoys; in the real area the terrain is a 2 km square that follows the boat. |
| `landObjects.ts` | The real area's buildings (tile or flat roofs), trees, cypresses, bushes and stones as instanced low-poly meshes on the terrain, rebuilt whenever the terrain is (`seabed.realGround()`). |
| `anchorChain.ts` | The anchor chain in 3D (hanging, lying or catenary) and the anchor at its end; the boat's own anchor hides while it is down. For the close-up under water also a piece of sea bottom under it. |
| `marks.ts` | The four practice buoys (sphere, pole, X topmark) floating on the drawn water, tappable. |
| `seamarks.ts` | The real area's buoys, beacons and light towers (IALA region A) within 1 km of the boat, tappable; their lights shown at night in their rhythm. |
| `forceArrows.ts` | The three arrows of "Why?" in the boat's frame, and where their tips are. |
| `closeUp.ts` | The close-up picture: a second camera on the telltales, over the berth, under water at the anchor or on the winch, drawn at its own pace into a corner of the canvas and copied into the window; where the main camera looks while the two have changed places. |
| `pointer.ts` | When the mouse rests on the 3D view, and the glow of a rope that is pointed at. |
| `windRose.ts` | The ring of courses on the sea: bands, red sector, wind arrow and words painted flat, on the drawn waves. |
| `dangerZone.ts` | The red sector the boom sweeps in a gybe, and its faint outline by the lee. |
| `mooringLines.ts` | The mooring lines in 3D: each line that is on as a tube from its cleat (slack ones sag), our berth's lazy line, and the one the crew walks. |
| `boat/index.ts` | Builds the boat and applies the solved rig each frame; each builder runs only when the boat has its feature. |
| `boat/dinghy.ts` | The Training dinghy's own parts: deck, open cockpit (floor out to the hull's side, a forward wall), centreboard and its case, tiller with its extension (aimed at the sailor's hand), toe straps and ratchet block. |
| `boat/hull.ts`, `boat/appendages.ts`, `boat/deckGear.ts`, `boat/cockpitHardware.ts`, `boat/rig.ts`, `boat/parts.ts` | Hull (toerail, coamings, roof lip, cabin windows, cockpit benches and table), keel/rudder, deck gear (sprayhood, lifelines, bow and stern rails) and rope-channel mouldings, wheels/winches/clutches/rope boxes, mast/boom/stays/backstay/guide blocks/furling gearbox, part helpers (blocks, rounded boxes). |
| `boat/bowGear.ts` | The bow roller, anchor, chain and windlass on the foredeck; static. |
| `boat/mooringFittings.ts` | The horn cleats and fairleads on the toerail; static. |
| `boat/thrusters.ts` | Each thruster's tunnel (only the ends the boat has) and the water jets shown while a joystick is held. |
| `boat/fenders.ts` | The eight fenders and the ball fender; hidden in the locker. |
| `boat/gennaker.ts` | The gennaker's bag, sock tube, sheet blocks and sail (gathered into the sock above its mouth), shown by rigging stage and solution; its lines come from `ropePaths.ts`. |
| `pictures.ts` | The three pictures drawn on the boat (spinnaker with pole and lines, code 0 with its drum and sheet, traveller with track, car and sheet); only the one shown is visible. |
| `boat/sailMesh.ts`, `boat/ropes.ts`, `boat/telltales.ts` | Sails, ropes (capped ends, smooth tubes, whipped tails, plait), telltales and the tear mark; `BoatModel.ropeStats()` reads what was drawn. |
| `boat/winchHandle.ts` | The one winch handle, placed from `handlePose`, hidden when carried or in Easy ropes. |
| `boat/smallFittings.ts` | High detail only: shroud feet, deck hatches, hull windows and soft contact patches (not pickable). |
| `boat/livery.ts` | High detail only: the closed bathing platform with its ladder and the boat's name on the stern, the steel strip along the topsides, the flag that streams with the wind on board, and the shape of the bow's short sprit. |
| `boat/navLamps.ts` | The boat's navigation lights as glows, each seen only from inside its own arc (`model/navLights.ts`). |
| `boat/helmPedestal.ts`, `boat/panelFaces.ts` | The column, pod, guard rail and instrument faces at each wheel (canvas textures redrawn only when readings change, only when near), the lever and joysticks; `panelFaces.ts` draws the compass, wind, tachometer and keypad faces. |
| `boat/materials.ts`, `boat/textures.ts` | Materials and procedural textures. |
| `boat/shading.ts` | What the boat's materials add to three.js's lighting: painted hull (anti-fouling, boot stripe, stripe under the deck edge), sailcloth (coloured leech, emblem, sunlight coming through, folds of light and a small flutter along the free edge in the wind on board, `sailAir`), darkening in corners. |
| `boat/deckShade.ts` | The soft darkening in corners at both details: a blurred height map of the deck, made once per boat, that the shading compares each point with. |

## `src/audio/` (sound made by the app; reads state, never changes it)

| File | What |
|---|---|
| `types.ts`, `soundData.ts`, `prefs.ts`, `pulses.ts`, `levels.ts`, `support.ts` | Pure: shared types and tables, `content/audio/sounds.json` typed (`SOUND`), the device setting (`localStorage`), pulse timing, `soundTargets` (gain, pitch and rate of each voice and group from the state), `soundSupported`. |
| `engine.ts` | `createSoundEngine(store)`: makes the `AudioContext` and the graph only inside a tap or key press once Sound is on, suspends it when off or hidden, and moves each voice towards `soundTargets` every frame. Sets `window.__sailSound` for the browser checks. Not imported by tests. |
| `boatVoices.ts` | The sail flaps and rushes, the engine, and the start and hull-contact one-shots. |
| `gearVoices.ts` | The winch motor and ratchet, the chain, a rope running out, the windlass, the thrusters, and the winch cut-out and anchor one-shots. |
| `placeVoices.ts` | The marina's halyards and lapping, gulls and small birds (Poisson voices). |
| `musicScore.ts`, `music.ts` | The generated music: `musicScore.ts` is pure (seeded chords and notes, a slowly moving key and density); `music.ts` plays them (pad, notes, low-pass filter, echo) only while the music group is audible. |
| `voice.ts`, `noise.ts`, `surroundingsVoices.ts` | The voice contract and one-shot counter, the seeded noise buffer, and the wind, whistle, waves and hull voices. |

## `src/ui/` (DOM, no framework; dispatches actions)

| File | What |
|---|---|
| `layout.ts`, `layoutMode.ts`, `dom.ts` | Page layout: `console` (from 800 × 480, not taller than 1.25 × wide; narrow or wide from 1,280 px) or `stacked` (phone), `<html data-layout data-console>`; the size factors `--px` and `--band-px` for large windows; DOM helpers. |
| `console.ts`, `consoleMenu.ts` | The console's bottom band of blocks (its height by `data-console-size`) and the sails strip in the chip row beside the mini-map (a button per sail with its trim word, and More; the words drop out when it does not fit); the menu and its one drawer (in the right column); what stays of Wheel and Engine at a side station (`helmAtStation`); the fold strips of the Engine and of the line blocks; during an exercise, the orange outline on the parts the step needs (`data-target`) and the dimming of the other blocks. |
| `consoleChip.ts` | The small button in the chip row that hides the console's band and brings it back (also C); computer layout only, not stored. |
| `consoleFrame.ts` | Measures the console's columns over the 3D view: where the menu stands (`menuSpot`, pure: under the instrument card, or beside it in a low window) and where the centred time widget and Attention stand; CSS places them from the values it sets. |
| `consoleWheel.ts` | The wheel block: a draggable wheel (the dinghy's tiller, drawn from above with the bow up), the autopilot buttons and key caps; `rudderAfterDrag` is the drag's formula. |
| `consoleEngine.ts` | The engine block: a vertical lever, Start / Stop, rpm, the thruster joysticks (every mode); covered by the helm layer like the wheel. |
| `consoleHarbour.ts` | The harbour card of the console: a 46 px "Harbour gear" strip that unfolds to the drawing and the controls of the part chosen on it (the harbour and anchor sections, one row shown at a time); follows the next step until the learner chooses; the "?" texts. |
| `harbourDrawing.ts`, `harbourGauges.ts` | The boat from above with its lines, fenders and anchor, across or upright (names as buttons, `lineLook`); the pull gauge, the reach bar and the chain gauge that `harbourPanel.ts` and `anchorPanel.ts` put into their rows for the console. |
| `conditionsWidget.ts` | The wind compass inside the instrument card at the top left (opens the Conditions drawer) and the drawer's Set up toggle that lets the controls work. |
| `consoleLines.ts` | The port and starboard line blocks: which lines sit on which side (pure), Easy rows with steppers and wheel (a line's short name where the whole one has no room), tabs on a narrow console, and in Realistic the station card or the read-only list with a walk button. |
| `exerciseBack.ts` | The menu's last button during the exercises: back to Trogir or to sailing; asks once during a run. |
| `barDrag.ts` | Dragging a bar of a line block: the value under the pointer in steps of 1 % (pure) and the mouse, pen and finger handling. |
| `trimAdvice.ts` | What to do with a sheet beside its green zone (flaps, too loose, too tight, good, too close to the wind), and whether she still speeds up (pure). |
| `learnedCard.ts` | The one-time offer to hide the green after ten good trims. |
| `zoneMark.ts` | The green stretch on a sheet's bar or card row, and its words for a screen reader. |
| `helpPopup.ts` | A small "?" button that opens a closable popup (X, Escape or a tap outside) with explaining text, so the text takes no room until asked for. |
| `stationCard.ts`, `stationSay.ts` | The console's station card in Realistic: a row with a clutch switch per line, and the winch with its turns, self-tailer and hold buttons. `stationSay.ts` (pure) picks its one line of text, the rows and the short names. |
| `helmAway.ts` | The Realistic "away from the helm" layer over the wheel and engine blocks, and `helmCovered` (the keys use it too). |
| `sheet.ts`, `sheetGeometry.ts` | On a phone the panel is a sheet with three heights (peek, half, full), moved by dragging, tapping or keys on its handle or dragging its quick row; tells the 3D view how much of the bottom it covers; `setRunning` leaves only the handle at the lowest height while the step bar is shown; `setFit` makes it as tall as Sail's card. `sheetGeometry.ts` is the pure part (heights, snapping). |
| `i18n.ts` | Strings: `setLanguage`/`currentLanguage`, `t()`, `part()` (name and one-liner), `quoted()`, `formatThousands`. |
| `panelTabs.ts` | The phone's three places (Boat, Practise, Sail) at the sheet's foot and the gear of the top line; only says which is chosen, `panel.ts` decides what shows, which app mode a place brings and how high the sheet opens. |
| `panel.ts` | The panel as a list of sections built once and ordered by the mode; places them in the console's blocks and drawers or in the phone's places; opens a section for a link, a rope or a Learn entry. |
| `modes.ts`, `sections.ts` | `modes.ts` (pure) is the table of sections and what each mode does with them (order, the phone's place of each, availability with an exercise loaded, where each section stands on the console). `sections.ts` is one section: fold header, optional "?" button for its `.explain` texts. |
| `modeChip.ts`, `modePicker.ts`, `quickRow.ts` | The mode chip of the console (opens the mode card; the controls alone where the full name does not fit) and the mode's name it reads; the mode picker (What you are doing, and Controls); the phone's quick row in the sheet's head (one line and the button to the list of parts, of exercises, or the open entry). |
| `sailCard.ts` | The phone's Sail: 10° to port or starboard, one slider for the mainsheet or the jib sheet, the wind; the dinghy's tiller and seats; where the engine and the harbour gear are, and open water. |
| `files.ts`, `deviceSettings.ts` | `downloadJson`, `pickJsonFile`; reading and writing the device's saved settings (time-bar fold) in their stored format. |
| `settingsMenu.ts` | What the settings hold: the front page (Sound, Language with its dialog, What you see, Boat and controls, Save and share, Help and about) and the pages behind it, and the gear's card. `createConfirmButton` is the two-tap button. |
| `settingsPages.ts` | The rows of the settings (button, switch, choice, fold) and the paging: a front page, the pages behind it, the way back and the focus. |
| `welcome.ts` | The welcome card for a first visit (the boat's first exercise, for the learner to do, which in the real area reloads into the practice waters first; Look around the boat; Close); a link with settings never shows it. |
| `ownWindowField.ts` | The *Own window* row in Help and about, on a computer: the button, or where the browser has it, and whether the app is saved for use without internet. |
| `soundSettings.ts`, `soundChip.ts` | The Sound row and page of the settings (on, overall volume, one slider per group whose far left is off) and the speaker chip. |
| `chipCard.ts` | `createChipCard`: the card that opens above a chip over the 3D view (header with ×, or a way back and another title, scrolling body, not modal, one overlay at a time). |
| `cameraChip.ts`, `chipMenu.ts` | The chip row over the bottom of the 3D view, the camera chip and its menu (with the help line), the Close-map chip; `chipMenu.ts` is the menu behaviour. |
| `helmViews.ts` | The three Helm-camera buttons (Ropes, Panel, Other wheel), shown only while the camera is on Helm. |
| `learnTab.ts` | The Learn section: search box, entries in groups, one entry at a time (names, text, "Show it working", "Feel it" (plays an exercise in Watch mode), "Where is it?", Try it, See also, how sure we are); on a phone the Quiz and group buttons too, and a part shows on the boat first. |
| `ropesTab.ts`, `ropeControls.ts`, `stepper.ts`, `ropeColours.ts` | The Ropes section (rope list and the selected rope's strip; on a phone in an exercise's *All controls*), − / + buttons, rope colours and dash patterns. |
| `realisticPanel.ts`, `stationDrawing.ts` | Texts of Realistic lines that the console's line blocks, the station cards and the step bar share: what a line's end is doing, alerts from the other stations, the walk, names for a screen reader. |
| `windPanel.ts`, `windModePanel.ts`, `wavesPanel.ts`, `skyPanel.ts`, `windIndicator.ts`, `windInstrument.ts` | The Conditions section (wind dial, speed, wind modes with the local winds row, waves, sky, presets), the alert stack over the 3D view, the wind instrument dial. |
| `thrusterPanel.ts` | The Thrusters block under the engine lever and the joystick itself (also in the exercise bar); hidden when the boat has none; A / D and J / L keys in Harbour. |
| `keyboard.ts`, `keyHelp.ts` | Keys on a computer: `keyAction` (← → steer or move the autopilot, W / S main, R / F jib, P autopilot, ↑ ↓ engine lever, H or ? key list; on the console also Space pause, T tack, M map, 1–7 views) and the one `keydown` listener; the key list dialog. |
| `anchorPanel.ts` | The Anchor section: the windlass buttons (held to act), the chain counter, the status, the scope check and the alarm. |
| `placePanel.ts` | The Location section: the Area chooser (a change reloads the app in that area), then, on a boat with harbour gear, Open water / Marina / Bay, the marina's layout and traffic, the berth arrow box and a status line. |
| `captainBubble.ts`, `bubblePlace.ts` | The captain's speech bubble: the advice in words, folding, when the text changes, the button for another goal; and, pure, where it stands (above or beside him, or docked at the top). |
| `goalPanel.ts` | The Sail to section: the area's goals with their distance, Choose on the map, the status line, Show the way, Advice from the captain, Stop; `goalName`, `goalDistance`, `goalStatus`, and `createPlanner` (shows the planning text before the search). |
| `fullPage.ts` | A page over the whole console (Your course, the logbook): stops the time, takes the keys, closes with Escape or when the window becomes a phone's. |
| `logbook.ts` | The logbook page: the chart with the track and numbers, the day in words, the curve of the wind, and what to do next. |
| `tripCard.ts` | The day out on screen: the card with the captain's plan before each part and how the last one went, and the strip on the way (`createTripCard`), and its buttons at the top of Sail to (`createTripEntry`). |
| `harbourPanel.ts` | The Harbour gear section: fenders, the fender hints, the mooring Lines block (take, tighten, ease, let go), clear the propeller, the bay's bow and shore lines. |
| `damageReport.ts` | The damage alert in the alert stack and the damage list (`damageText`). |
| `alertCentre.ts` | The alert history list with tag chips and filter, the Attention button and the history card. |
| `dinghyPanel.ts` | The dinghy's Balance section: where the sailor sits, the centreboard and the outhaul steppers. |
| `capsizePanel.ts` | The capsize card over the 3D view (swim round, push the board down, stand on it), the "Right the boat first" line and the lock that greys the ropes, steering and seat controls while the dinghy is over. |
| `enginePanel.ts` | The Engine section (Start/Stop, lever slider, tachometer). |
| `gybeReport.ts` | The gybe report (boom speed, energy, peak main sheet load) in the alert stack. |
| `statusPanel.ts` | The Status section: Sails, Gear, Damage and What happened (history with tag filter). |
| `instrumentStrip.ts`, `autopilotPanel.ts`, `sailsPanel.ts`, `timeBar.ts` | The instrument strip (cells, badges that open their Learn entry, depth in a place; on a phone a short line with speed and wind that shows the rest when tapped), the Steering and Sails sections, and the time widget (`Time ×1` over the clock; its card has the speeds, the time-lapse row and the clock; the right button is Pause, Resume, Carry on or "Held still"). |
| `clockPanel.ts` | The clock's parts for the time widget: the local time chip and the time card's clock part (date, area, sunrise and sunset, Set, Now, Noon). |
| `exerciseBar.ts` (ui) | The phone's step bar over the bottom of the 3D view while an exercise runs (hidden on the console): one control at a time, chosen by name above it (sliders, autopilot, engine, thrusters, lines, fenders, windlass, the gennaker's steps and Gybe), "All controls", ▶ Show me, "Watch the rest" for an exercise the phone only shows (time stops until then); the dinghy's sit, centreboard and capsize-step rows, sets `--exercise-stack-h` so the chips sit above it. |
| `exercisePlaces.ts` | The places a step text names (`{lines}`, `{steering}`, `{engine}`, `{sails}`, `{gennaker}` in the exercise texts), named for the screen from the same keys as its titles: the phone's sections (Helm in Realistic), the console's blocks, sails strip and Sails drawer. |
| `stepCard.ts` | The one card over the 3D view while an exercise runs: Now you, Step done, mistake, stopped, done, the running step with its fold (between the steps of First sail: what comes next and how), the hold ring, the live target rows; on the console it is the right column (from the top down to the chip row; an open drawer stands under it) with ▶ Show me and Stop watching beside the step, and Enter for Show me. |
| `exerciseDemo.ts` | The pilot of Watch and Show me (a closure, never in `AppState`); `app.ts` calls `frame()` before each part of a frame; lets go of held buttons when a demo ends. |
| `exercisePanel.ts`, `exerciseDebrief.ts` | The Exercises section: the list (on a phone the next exercise, group buttons and rows with Do it or Watch, and a short card with the rest folded; elsewhere groups, place lines, Watched marks), the setup card (crew, level, start time, Watch it or Do it myself), the step, mistake, failed and done cards, waypoints; `exerciseDebrief.ts` draws the debrief. |
| `runPicture.ts` | The picture in the summary: the way from above, its legend and the findings in words. |
| `speedPicture.ts` | The round diagram in the Sails drawer, its legend and its sentences. |
| `overlay.ts` | A scaled drawing with words on it that are not scaled (`svg`, `placeAt`). |
| `mapView.ts` | The bird's-eye map (`cam=map`) and the mini-map's drawing over the chart: harbours, rocks, sea marks, gust bands, points of sail (close up only), anchor, goal, way and goal pins; slide, wheel and two-finger zoom; taps name what they hit or open the bubble with depth, distance and Sail here; `__sailMap` for the checks. |
| `mapChart.ts` | The chart under both maps, painted into tiles that are kept: water by depth with contour lines and the too-shallow band, land with hills, woods and houses, the veil outside the real map; the depth numbers. |
| `mapGeometry.ts`, `mapNames.ts` | Map metres to canvas pixels and back, zooming about a point, the wheel's step (pure); the names on the chart and which show at a scale. |
| `ropeMap.ts`, `ropeMapBoard.ts`, `ropeMapLines.ts`, `ropeMapSheet.ts` | The rope map over the right of the view (pointing and keeping, the quiz), console only; its board from the places where the ropes pull to the clutches and winches; the lines between its rows without crossings (pure); the same board as one printed page. |
| `calmWater.ts`, `calmPaint.ts` | The calm water card on the big map (wind, the question, the bays, the answer and why) with its layer and labels, console only; the picture of the bands from a fetch field. |
| `miniMap.ts` | The mini-map button at the bottom left of the 3D view while Sailing; shows the point of sail (`data-point-of-sail`, label); a tap opens the full map, the wheel zooms it. On a phone only in a step with a buoy or a place, and no tap. |
| `pointing.ts`, `pointRows.ts`, `pointLabel.ts` | What the mouse or the keyboard rests on: the channel between the 3D view and the panel, the rows that light their ropes and are lit by them, and the small label with the name and one line. |
| `whyPicture.ts` | "Why?" on the sails strip, the words at the arrows' tips and the lines under the picture. |
| `course.ts` | Your course: the page over the whole window with all exercises in six stages and one Continue button. |
| `findIt.ts` | The quiz's question card at the top right of the view (a phone: in the place of the top line); a click on the boat answers. |
| `partCard.ts` | The phone's card of a part in Boat, in the place of the sheet: one slider, Show it working, Read more, Practise with it. |
| `oneSlider.ts` | A line, a furling line or the wheel as one wide slider with − and +: the step bar and the part's card. |
| `viewTap.ts` | Lets one part of the UI take the clicks on the boat for itself (the quiz). |
| `rewindBar.ts` | Going back in time on the console: the button beside the time widget, the one click after a mistake, and the bar with its dot and its marks. |
| `ghostLabel.ts` | The words beside the see-through boat of the last try, and its ×. |
| `closeUpWindow.ts` | The close-up window at the top right (tabs, change places, close, the line) and its button in the chip row; where it finds room (`closeUpPlace`, pure). Console only. |
| `watchCard.ts` | The phone's screen while the app plays an exercise: which step, what happens in it, Again, Pause, Next, ×2; lights what works in the step. |
| `spotlight.ts` | The tiny event channel between the Learn buttons and the 3D view, which flies the camera close, darkens the rest and ends on the next tap (the phone's part card and watching card keep it until they close). |
| `infoCard.ts`, `labels3d.ts`, `debugOverlay.ts`, `errorBoundary.ts` | The part card over the 3D view (the console), 3D labels, the debug overlay, error messages. |
| `pictureBanner.ts` | The card over the 3D view that names the picture on the boat (not on this boat), closes it, and for the traveller carries the car slider. |

## Tests and scripts

- `tests/*.test.ts` (Vitest): one file per area of the model, the exercises, the sound, the UI's pure parts, the data and the scripts. `physicsTruths*.test.ts` hold the tests named after `PHYSICS_TRUTHS.md` ids (one file per phase). `docs.test.ts` keeps this map, WORKFLOW and the ROADMAP's new decision rows in order. `languages.test.ts` checks every language's strings and the Latin scan.
- Test helpers (not test files): `tests/quotedLabels.ts` (the Russian wording of the labels the glossary quotes), `tests/motionHelpers.ts`, `tests/geometry.ts`, `tests/harbourPilot.ts` (`goodRun`, `runFrom`, `withBoatOf` for the exercise tests).
- `scripts/shots.mjs`: the browser checks and screenshots (options at its top). In CI a scene has one size: phone, or its `ciSize`. `scripts/shots-m<N>.mjs`: each milestone's scenes and live checks; the comment at the top of each file says what it checks. `scripts/ui.mjs` (types in `scripts/ui.d.mts`): the helpers the checks use to open the panel, the settings, a section, a tab, the camera and a link, and `exerciseItemTestIds(boat)`, which reads a boat's exercise list from `content/exercises/exercises.json` so no check names the exercises. Checks reach the panel only through these helpers.
- `scripts/area/build.mjs` (with `tiff.mjs`, a GeoTIFF reader, and `<id>.config.json`): `npm run area:build -- <id>` downloads the coast and sea marks (Overpass) and the depths (EMODnet) and writes `content/areas/<id>.json`; `tests/areaBuild.test.ts` tests its pure steps.
- `scripts/area/land.mjs` (types in `land.d.mts`): `npm run area:land -- <id>` downloads the buildings, land areas and single trees near the coast (Overpass) and writes `content/areas/<id>-land.json`; its pure steps (`orientedBox`, `buildingHeight`, `landKindOf`, `joinOuterWays`) are unit-tested.
- `scripts/check.mjs` (types in `check.d.mts`): `npm run check` runs typecheck, lint, format, tests and build with each step's output captured, one line per step, the last 80 lines of the first step that fails; `--from <step>` starts later. `scripts/quiet-log.mjs` (types in `quiet-log.d.mts`): `shots.mjs` holds back the lines of a scene, a tap sweep or a live group and prints them only if it went wrong; `tests/quietChecks.test.ts` tests both.
- `scripts/exercise-drive.mjs`: drives an exercise run from a check (read it, turn, set the controls, wait for a step) and sets the time scale, so a run that only leads to the state a check looks at goes at ×16 (a scripted pilot at ×4).
- `scripts/budget.mjs`: the `budget` browser check run on every PR: draw calls and triangles in each preset view, both details, Easy and Realistic ropes, against `BUDGET`. `scripts/a11y-audit.mjs`: accessibility audit (names, sizes, faint text, the Tab key). `scripts/visual-shots.mjs`: detail-level close-ups. `scripts/compare/`: model against a reference sketch.
- `scripts/review-doc.mjs` (types in `review-doc.d.mts`): `npm run review-doc -- <code>` writes the review document for a sailor who reads one language (`docs/review/<code>.md`, `<code>-ui.md` and `<code>-exercises.md`: ru, de, no); `tests/glossary.test.ts` fails when the committed files are out of date. `docs/LANGUAGES.md`: how to add a language.
- `scripts/ci-shots.mjs` (types in `ci-shots.d.mts`, tests in `tests/ciRetry.test.ts`): runs one browser part of CI and, if it fails, runs only the groups that failed once more (`shots.mjs` writes them to `SHOTS_FAILED_FILE`); a pass the second time is green with a "Flaky check" warning and a record. `scripts/flaky-report.mjs` (types in `flaky-report.d.mts`): turns the records into the `browser-checks` summary and, in `nightly.yml`, into the issue "Flaky check: <group>".
- `scripts/ci-plan.mjs` (types in `ci-plan.d.mts`, tests in `tests/ciPlan.test.ts`): plans the browser checks of CI (live groups, docs-only PRs, groups by changed path, packing into parts, the matrix); the `plan` job runs its command line.
- `GROUP_ALIASES` in `scripts/ci-plan.mjs` names the milestones whose checks run inside an older group (the groups are listed in `liveGroups` of `shots.mjs`).
- `.github/ci-paths.json`: the changed-file prefixes that run every group or named groups.
- `.github/ci-times.json`: the recorded seconds of every live group, used to pack the parts; a new live group adds a line with its measured time.
- `.github/ci-budget.json`: a reason for each group that is over 120 s and was added after the groups were merged (a test checks it).
- `scripts/pr-body.mjs` (types in `pr-body.d.mts`, tests in `tests/prBody.test.ts`): the PR description rules shared by the hook and `pr-body.yml`: no placeholder for the PR number; a milestone PR (`M<N>: …`) has the template's sections, a link to its own preview and every link of its `docs/WORKFLOW.md` checklist, no preview link in backticks, and a "Recommended:" under every numbered question.
- `.github/workflows/` (CI): `ci.yml` (`check`; `plan` chooses the browser parts and reads the PR's title and description from the API at run time; `browser-part` runs each; `browser-checks` sums them up and lists the flaky checks; also started by `nightly.yml` and by hand), `nightly.yml` (the full set every night on `main`; a failure opens or updates the issue *Nightly checks failed*; a flaky check, the issue *Flaky check: <group>*).
- `.github/workflows/` (the rest): `pr-preview.yml`, `deploy.yml` (`main` to `/next/` on every push), `release.yml` (run by the owner with a version: runs the full checks, publishes the root of `gh-pages`, makes the tag and `.zip`, and publishes the prepared draft release or takes the notes from `docs/RELEASE_NOTES_v<version>.md`), `cleanup-branches.yml`, `strip-attribution.yml` (removes AI footers and session links from PR and issue text), `pr-body.yml` (the PR description check).
- `.claude/skills/`: how work is done (`milestone`, `plan`, `review`, `bug`; also commands in a Code session). `.claude/settings.json` and `.claude/hooks/` (tests in `tests/hooks.test.ts`): `no-attribution.mjs` blocks commits, PRs and comments with a session link or AI attribution line, `pr-body.mjs` blocks a `pr-<N>` placeholder and reminds the session to write the full description of a new PR, `published.mjs` finds the text a GitHub tool, `gh` or `git commit` call publishes. Hooks do not run in a project thread.
- `scripts/scale-px.mjs` (types in `scale-px.d.mts`): the build step that turns every `px` of the style sheet into a multiple of `--px`.
- `index.html` (with the picture shown while the app loads, and a line to load again after 20 s), `public/`, `vite.config.ts`: the app icon and link-preview picture (`public/icon.svg`, `public/apple-touch-icon.png`, `public/og-image.jpg`), the icons of the own window (`public/icons/`), the `ownWindow` plugin that writes the manifest and the service worker (`src/app/offlineBuild.ts`), the `siteUrl` plugin that turns `%SITE_URL%` into the site's address, and the build constants `__BUILD_CHANNEL__` / `__BUILD_VERSION__` (see `src/app/buildChannel.ts`).
- `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `.github/ISSUE_TEMPLATE/` (forms for a bug, a sailing fact, a translation, an idea, an exercise idea and a new boat or area), `.github/pull_request_template.md` (the PR layout of `CLAUDE.md`).
- `docs/RELEASE_NOTES_v1.0.0.md`, `docs/RELEASE_NOTES_v1.1.0.md`, `docs/RELEASE_NOTES_v1.2.0.md` and `docs/RELEASE_NOTES_v1.3.0.md` (what changed since the release before), `docs/MAINTAINING.md` (the owner's guide to outside issues and PRs), `docs/screenshots/` (the README's pictures and how to retake them).
- `docs/`: `ROADMAP.md`, `WORKFLOW.md` (the owner's guide; the checklists of merged milestones are in `docs/archive/CHECKLISTS.md`, the older decisions in `docs/archive/DECISIONS.md`), `WORKFLOW_REVIEW.md`, `PUBLIC_READINESS.md`, `PHYSICS_TRUTHS.md`, `BOAT_REFERENCE.md`, `BOAT_PROFILE.md` (how to make a boat profile), `EXERCISES.md`, `LANGUAGES.md`, `BETA.md` and `ANNOUNCE.md` (launch texts), `review/` (documents for a sailor's review), `mockups/` (clickable mockups and picture pages agreed in planning PRs), `reference/`.
- `docs/PHASE<N>_SPEC.md` and `docs/PHASE_<NAME>_SPEC.md`: the spec of each phase and extra milestone group (camera, launch, time widget, step card, audio, the phone exercises, the distant land, rigging, the people on board, the training dinghy, the computer console, the real area). `docs/LAYOUT_ANALYSIS.md`, `BOAT_DETAILS_ANALYSIS.md`, `VISUAL_QUALITY_ANALYSIS.md`, `PHYSICS_ENGINE_ANALYSIS.md`, `UI_CONCEPT_ANALYSIS.md`, `REAL_AREA_ANALYSIS.md`: the studies that preceded a phase, input for a later plan.
