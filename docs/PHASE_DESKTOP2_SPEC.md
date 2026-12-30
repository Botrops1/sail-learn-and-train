# Desktop, part 2: calm water, the ropes on a map, a first lesson (M157 onwards)

Planned on 2026-12-24, beside stage 1 ([PHASE_DESKTOP_SPEC](PHASE_DESKTOP_SPEC.md), M137–M142; numbers up to M156 belong to that plan). The owner asked in chat for more improvements for the computer and then for their implementation. The plan with pictures is private to the owner; what is built is written here.

## 0. How to use this spec

- One PR per milestone, titled `M<N>: <name>` (names in section 5). A milestone's section is written before it is built and arrives in its own PR; merging the PR accepts it.
- Read sections 0–5, then your milestone's section. General rules are in CLAUDE.md. Numbers are final unless marked **tunable**.
- **The phone layout does not change.** A phone check that fails is a bug of the milestone.
- No formula of the sailing model changes in M157–M159. Every PHYSICS_TRUTHS test keeps passing untouched.
- English strings are final; German, Norwegian and Russian are drafts by the builder. After changing them run `npm run review-doc -- de`, `-- no`, `-- ru`.

## 1. Goal and scope

**Goal.** The learner thinks before the app answers: which bay is calm, which rope does it, what happens if I let go.

**Out of scope:** the upright phone's layout; wind bent or slowed by hills; waves that bend round corners (diffraction) or pile up over shallow water; a second window; an account.

## 2. Conventions

- Console layout and look: PHASE_CONSOLE_SPEC sections 2 and 3, with the `--console-*` colours.
- What a tool on the map says about the water comes from the same formulas as the waves under the boat, never from a second model.
- A real place is named only with its limits: the app is a teacher, not a pilot book.

## 3. Shared helpers

| Need | Use |
|---|---|
| Map metres to canvas px and back | `mapToScreen`, `screenToMap` (`src/ui/mapGeometry.ts`) |
| Fetch at a place, wave size | `mapFetchKm` (`src/model/fetch.ts`), `seaSize` (`src/model/waves.ts`) |
| The area's own winds | `localWinds` of the area file |

## 4. Rules and sources

| Id | Rule | Milestone |
|---|---|---|
| PT-88 | The calm bay changes with the wind: land upwind keeps the water calm | M157 |

## 5. Milestones

| M | Name | Needs | Review |
|---|---|---|---|
| M157 | Calm water map | – | required |
| M158 | Rope map | – | required |
| M159 | Rope map on paper | M158 | not needed |
| M160 | Fits every laptop window | M137 | not needed |
| M161 | First sail | M137, M160 | required |
| M162 | Own window | M137 | required |
| M163 | Once more, by yourself | M139, M161 | required |
| M164 | Your run as a picture | M139, M163 | required |
| M165 | Speed picture | M139, M164 | required |

With M165 the plan is complete.

## 6. M157: Calm water map

**Independent review: required** (new sums over the whole chart, a new layer in the map and four languages).

### 6.1 What the learner gets

On the big map of the Trogir area a button, *Calm water…*, opens a card, *Where will it be calm?*:

1. The learner picks a wind: bura, jugo, maestral, or the wind blowing now.
2. The card asks in which bay they would anchor. The bays carry their names, nothing else. They pick one on the card or tap any water. *Just show the colours* skips the question.
3. The water takes its colour, every bay shows its wave height, and the card says in two sentences how the chosen place does and why: land close by on the wind's side, or so many kilometres of open water. It names the calmer bays.
4. *Let this wind blow* starts that wind in the app; *Sail here* makes the place the goal. So the night at anchor can be tried. The bura is stronger after dark, so there it is started weaker (`startSizeKn`) and blows as hard as the card says; one started by day still grows at sunset.

Picking another wind asks again, once per wind.

### 6.2 The sum (`src/model/calmWater.ts`)

- The fetch at the middle of every 50 m cell of the sail box, with the rays, steps, weights and the rounded direction of `mapFetchKm` (`raySteps`, `fanWeights` and `fetchDirDeg` are shared). Instead of the exact coast it asks a land map of 25 m cells, filled from the coast rings by scan lines, and outside the near grid one of 200 m cells from the far depth grid. The whole box takes about 0.6 s, done in slices of at most 8 ms per frame while the learner thinks.
- **It must agree with the boat's waves:** at 95 of 100 places within 0.02 m of `seaSize(wind, mapFetchKm(…))`, tested for all three winds. The heights written at the bays and in the card are not read from the field: they are `mapFetchKm` itself.
- Bands (`CALM.bandsM`, **tunable**, assumptions in BOAT_REFERENCE 5): calm under 0.2 m, moving to 0.4 m, rolling to 0.7 m, rough above.
- Winds: `localWinds` of the area, each at the top of its strength slider (bura 45° 24 kn, jugo 135° 28 kn, maestral 315° 22 kn), because a place for the night is chosen for the worst of it.

### 6.3 The bays (`content/areas/bays.json`)

Maslinica, Šešula, Rogač, Nečujam and Stomorska on Šolta, Krknjaši at Drvenik Veli, Saldun at Čiovo. Positions from OpenStreetMap's bays and harbours or the app's goals; Rogač set by hand in the middle of the bay. Every one has water deeper than the draft (tested).

Compared with the sailing guide enavtika.si on 2026-12-25 (PHYSICS_TRUTHS source 66); the app quotes no guide:

- In a bura and a jugo all six bays the guide describes come out as it says. Maslinica lies open to the west, also as it says (tested).
- **Krknjaši in a maestral:** the guide reports waves, my-sea.com calls the bay sheltered from the west and north-west, and the app says calm. The app's sum looks along straight lines and does not bend waves round an island, so it may be too kind here.
- **Saldun:** no page found, so it stays `to-verify`.
- cruiserswiki.org and secret-adriatic.com turn automated readers away, so they were not read.

### 6.4 The layer (`src/ui/calmWater.ts`, `src/ui/calmPaint.ts`)

- Drawn between the chart and everything else, clipped to the water by the coast rings, twice: blended by colour at 0.9, which keeps the depth lines, and as a thin coat at 0.34. Every bay's number is written, so colour is not the only cue.
- The reason under a verdict fits the case: land close by (less than 1 km of open water), a wind too light anywhere, open water but a light wind, or open water where the waves grow. A height gets two decimals where one would put it into another band than its colour.
- The map is fitted to the five bays of Šolta in the room beside the card or under it, whichever shows them larger; the card counts with the longest answer it can give. Closing the card gives the map back as it was.
- While the card is open, a tap on the map belongs to it; the goal pins and *Back to the boat* are away.
- **Console layout only.** In the phone's layout, in Learn mode, during an exercise and in the practice waters the button is not there.
- `prefers-reduced-motion` needs nothing special: the colour fades in within 0.6 s, nothing moves.

### 6.5 Limits, said on the card

Waves only, along straight lines: real waves bend round corners, and gusts fall from the hills even into a calm bay. The card says so and sends the learner to the pilot book, already beside the question; at 1100 px and narrower it goes once the colours are shown, because the bays need that room under the card.

### 6.6 Tests

`tests/calmWater.test.ts`: the winds, the bands and their limits, the bays' depth, the agreement with the boat's waves, the slices, the spread over the shore, and PT-88. `scripts/shots-m157.mjs` in group `m130`: the question before the answer, the colours, another wind, a tap on the water, starting the wind, sailing there, closing, and no button in an exercise (exercises run in the practice waters only) or on a phone.

### 6.7 Done when

A bura and a jugo turn the calm side of Šolta round; the heights on the map are those the boat gets there; the card fits at 1440 × 900, 1280 × 600 and 820 × 1000.

### 6.8 Decided in the M157 PR (recommended; merging accepts it)

1. The limits of the four words are 0.2, 0.4 and 0.7 m, an assumption of this project: no guide gives heights for a night at anchor.
2. The three named winds blow at the top of their strength sliders, because a bay is chosen for the worst wind expected.
3. The bays' own facts stay `to-verify` until the guides' sites can be opened. Opened on 2026-12-25, after the merge: section 6.3.

## 7. M158: Rope map

**Independent review: required** (every rope of the boat in one drawing, a quiz and four languages).

### 7.1 What the learner gets

*Line map* (the app says line, not rope: M100) opens from the Learn drawer and from the title row of the port lines: every rope from the place where it pulls, by the foot of the mast, to its clutch and its winch, as they lie seen from the wheel.

1. Seven places on the boat stand at the top, each with a small yacht, a ring where the rope pulls and what pulling does (*lifts the boom*). The eleven clutches stand below in their order on the boat, with the words printed there and the app's name; under them the two winches.
2. Pointing at a rope, its clutch or what it does lights its whole way on the map, the rope on the 3D boat and, where it has one, its control in the panel. The outhaul and the two furling ends are one control in the app, so the boat lights all three, and the map says so. A click keeps it, and so does a tap on the rope on the boat; *Where is it?* closes the map and flies to the rope.
3. *Quiz me* takes the app's names, the jobs and the colours away and asks six times for the rope that does a job. A wrong rope says what it does and the question stays; the right one lights its way. The end counts what was right at the first try.

### 7.2 The data (`src/model/ropeMap.ts`)

Clutches, words, sides, winches and order come from `cockpitHardware` through `tailSpecs`. Written in the module is only the place where a rope pulls and what it does (`PULLS`); a new rope at a clutch without an entry throws. The topping lift and the main halyard run over the top of the mast, which the words name (`via`). The JIB ROLL clutch lies on the side deck about 3 m further forward than the others; its card says so. The two ends of the mainsheet do the same and light together; the two ends of the main furling line do the opposite and are two ropes on the map. The halyards are dashed, *parked*, and the quiz leaves them out.

### 7.3 The drawing (`src/ui/ropeMapLines.ts`, `src/ui/ropeMap.ts`)

- The rows are page elements, the lines are drawn between them where they stand, so longer words and other languages need no numbers of their own.
- No two lines meet (`crossings`): of the lines going up to the right the one furthest left crosses highest, and the other way round.
- Each line carries its colour from the 3D view and the two halyards a dash; the words say everything the colour says.
- Pointing uses the app's own selection, so the boat and the panel need nothing new. Closing takes back only a selection the map made.

### 7.4 Where it stands

- **Console layout only,** not during an exercise, and not on a boat without clutches (the dinghy).
- At the right, up to 860 px wide and 680 px high; the boat is framed in the room left of it, for which `maxRightInsetShare` goes from 0.45 to 0.62. Where the view over the controls is lower than 560 px it covers the controls too.
- Pause stays in reach: left of the map from a window of 1380 px, above it below that.
- It follows the monitor as everything else does (PHASE_DESKTOP_SPEC 6.8): the numbers here are for a window without scaling.
- One card at a time: a drawer closes it and it closes a drawer. Escape closes it.
- Its button in the title row of the port lines looks 24 px high and can be pressed on 44 px: the rest reaches above the block, over no row.

### 7.5 Limits

The gennaker halyard is called parked only until the gennaker is up (`isParked`). The gennaker's sheets have no clutch and are not on the map. The jib halyard is not either: the boat file has no clutch for it.

### 7.6 Tests

`tests/ropeMap.test.ts`: the clutches and their order against the boat file and against the ropes as drawn, side and winch, the turn at the mast, the place and the job of each rope, the quiz's ropes, the dinghy, the words, and that no two lines meet at four widths. `scripts/shots-m158.mjs` in group `m130`: opening and closing, a line pointed at, a rope kept, the quiz to its end, and the dinghy without it; the two other window sizes, in Russian, and the exercise without a button on the pages `shots-m157.mjs` opens anyway.

### 7.7 Done when

Every clutch on the map holds the rope the boat file gives it; a rope pointed at lights on the map and the boat, and in the panel if it has a control there; the map fits at 1440 × 900, 1280 × 600 and 820 × 1000 without a cut word.

### 7.8 Decided in the M158 PR (recommended; merging accepts it)

1. On screen it is called *Line map*, not rope map, because the app says line in English (M100).
2. The quiz asks six of the eight jobs in a random order and keeps no score between runs.
3. The browser-check set may grow from 14 to 16 parts in a change of its own: the times measured in December 2026 are above the recorded ones, and new checks no longer fit. Done on 2026-12-25: every group's recorded time is now the middle of six full runs on GitHub (24 and 25 December), 18,023 s together instead of 15,258 s, and a part may take 1,250 s (`FULL_CAP_S`, before 1,150 s). That gives 15 parts, and 16 if every time grows by 5 %. A part that was planned at 1,150 s really held up to 1,930 s; now the longest is planned at its true length.

## 8. M159: Rope map on paper

**Independent review: not needed** (the map of M158 once more, in print).

### 8.1 What the learner gets

*Print* stands in the title row of the line map. It opens the browser's own print window with one sheet: the whole map in light colours, the boat's name above it, and below it what a dashed line means and that another boat can be laid out differently. The browser's print command does the same while the map is open. From there it goes to a printer or into a PDF file, to learn from at home or to take on board.

### 8.2 How it works

- The board (places, foot of the mast, clutches, winches, lines) moves out of `src/ui/ropeMap.ts` into `src/ui/ropeMapBoard.ts`; the screen and the sheet both build theirs from it, so they cannot differ.
- `src/ui/ropeMapSheet.ts` puts the sheet into the page at `beforeprint` and takes it out at `afterprint`. It has its printed size on the screen already (`.rope-sheet`, 970 × 700 CSS px, out of sight), so the lines are drawn for the paper. The app itself is hidden in print and stays as it was.
- One page lying down, A4 or Letter, 10 mm margins. The page rule is in the page only while the sheet is, and has no name: with a named page GitHub's older Chrome (141) printed two pages. Boxes have edges and lines are drawings, so the sheet also reads when the browser leaves out background colours.
- Checked in Chromium only. Safari may not obey the direction of the page; then the learner turns it in the print window.
- During the quiz there is no *Print*, and with the map closed the browser's print command is as before.

### 8.3 Tests

`scripts/shots-m159.mjs` in group `m130`, on one page in Russian, the language with the longest words: *Print* asks the browser to print, the sheet has all eleven lines and no cut word, becomes exactly one page lying down, and is gone afterwards with the map still open; no *Print* in the quiz.

### 8.4 Done when

The sheet prints on one page of A4 and of Letter in all four languages without a cut word, and the app is unchanged after the print window closes.

### 8.5 Decided in the M159 PR (recommended; merging accepts it)

1. The sheet shows the full map only; an empty one to fill in is not part of it.

## 9. M160: Fits every laptop window

**Independent review: not needed** (layout and spelling; no formula, no stored state).

### 9.1 What was wrong

Measured on 25 December 2026, in the browser. A window lower than 560 px got the phone layout: a 1366 × 768 laptop zoomed to 125 % has about 1093 × 520, a full HD one at Windows' 150 % with the bookmarks bar about 1280 × 552 (both estimated). In a window of 1280 × 585 four line names ended in dots and the menu had room for four of its six entries. German and Russian names were cut up to 1366 px wide. On the big map + and − lay on *Boat up* and *Sail here*. The panel said "Mainsheet", the exercises "Main sheet".

### 9.2 What it does

- **The computer layout from 800 × 480** (`CONSOLE_MIN_HEIGHT_PX`; the loading picture in `index.html` follows, a test compares them). A phone held sideways is lower (up to about 440 px) and keeps its layout.
- **The menu** (`menuSpot` in `src/ui/consoleFrame.ts`): under the instrument card with lower buttons as before (owner, PR #320), as long as every entry gets 24 px. Where it does not fit there it stands beside the card, from the top of the view, with buttons of 26 to 44 px. Nothing scrolls out of sight.
- **The mini-map** is 92 px in windows under 560 px. Where even that does not fit under the card (800 × 480) it is left out; M opens the map.
- **Names** (`src/ui/consoleLines.ts`): the whole name where it fits, otherwise the short name the winch card uses ("Main furling" for "Main furling line"), with the whole one on hover and for a screen reader; as a last step 13 px letters. In low windows up to 1,439 px wide the sideways titles "Port lines" and "Starboard lines" give their room to the names. Below 880 px wide the blocks have narrower edges.
- **The big map** in windows under 720 px: its right column starts at the top, + stands beside −. The calm water card stands beside the menu, and in windows under 560 px over the left column. Under 520 px on a narrow console the wind box is left out: the instrument card has the same button.
- **Settings and the exercise card** use the height of the view, not only what is left under the instruments; the exercise's three buttons stand in one row.
- **Mainsheet** is one word everywhere in English. The clutches keep the words printed on the boat: "Main sheet" and "MAIN SHEET".

### 9.3 Tests

`tests/lowWindow.test.ts`: where the menu stands and how high its buttons are at five view heights, the loading picture's limit, the spelling. `tests/layoutMode.test.ts`: the new limit, and a phone held sideways. `scripts/shots-m160.mjs` in group `m101`, one page in Russian, resized to five windows, with the boat and with the map: the computer layout, no name cut, every menu entry in sight, no part on another.

### 9.4 Done when

A window of 1280 × 500 shows the computer screen without a cut name and with every menu entry, in all four languages.

### 9.5 Decided in the M160 PR (recommended; merging accepts it)

1. In a low window the menu moves beside the instrument card instead of getting buttons too low to hit.

### 9.6 Repaired in the M162 PR

- The wheel's keys stand under its figure (on a large monitor beside it, with more width): a long angle lost its first digit.
- In a low window the warnings over the boat stand under the time widget and right of the menu: they lay on both. While the round-up warning stands there, the one about heeling is left out (it says the same), so that the words of *Why?* (M142) find room.
- *Start* is as wide as its column: in Norwegian it lay over the bow thruster.

## 10. M161: First sail

**Independent review: required** (new checks and a new kind of step in the exercise model, the camera, four languages).

### 10.1 What was wrong

The welcome card played *Trim through the points of sail*: 14 sailing words in its first 142, then five courses in a row, and only to watch. The first thing a beginner should feel is that they can make a yacht go and stop.

### 10.2 The lesson (`first-sail` in `content/exercises/exercises.json`)

The first exercise of the list, in the practice waters: 12 kn of wind, flat water, the mainsail alone, steered by hand, a practice buoy 200 m away. Five steps; each brings one new word or thing.

| Step | The learner | Done when |
|---|---|---|
| 1 `go` | pulls the mainsheet in | 3 kn for 2 s |
| 2 `steer` | turns the bow to the buoy | within 10° for 3 s |
| 3 `let-go` | lets the mainsheet go | sheet at 90 % or more and under 2 kn |
| 4 `stop-there` | sails to the buoy and stops beside it | within 30 m and under 2 kn |
| 5 `other-side` | the same with the wind from port | the same |

- Steps 4 and 5 **begin afresh**: the boat stands at rest at the start, bow to the buoy, sheet out (`StepStart`; `enterStepStart` in `src/app/exerciseRun.ts`). *Back* returns to that start. Settings, view and the run's log stay.
- **Mistakes:** not steering at the buoy in step 2 (it is more than 60° off the bow for 6 s), past the buoy in steps 4 and 5 (more than 110° for 6 s), into the wind, the sheet pulled in too hard (12 % or less and still under 2 kn after 20 s), the boom across.
- Scripted run: 4 min 24 s. With clumsy steering 5 to 6 minutes. A sheet left at half and let go too early takes longer, but gets there.
- Rules it shows: PT-03, PT-23, PT-49, and PT-78 on a yacht. No new rule and no change of the sailing model.

### 10.3 What an exercise can now say of itself

- `stopsBetween`: time stops after every step, whatever the option, and the card shows the next step's *how* as well, in *Watch it* too. The setup card then offers no "pause after each step". On the computer the other lines of a lit block are dimmed too.
- `fromBehind`: opened from the list or the welcome it uses the free view, which then starts behind the boat, a little to the wind's side so that the sail does not hide the buoy, and turned so that the buoy stays clear of the step card on a narrow screen (`asternAngleDeg`). Left and right on the screen are left and right on board. The learner can move the view; a new step puts it back.
- Checks `bowToDeg` and `distanceM` (a circle target seen from the boat) and the step's `showSpeed` give the card lines such as "Within 30 m of the buoy · now 140 m".
- In such a lesson the wind ring on the water (M140) rests: it writes nine sailing words round the boat, and each step should bring one.
- `arrow` on a circle target: an orange arrow over it, because a buoy 200 m away is six pixels wide.

### 10.4 The welcome card

Its first button is *Take your first sail (5 minutes)* and starts the lesson at once, for the learner to do. In the real area the app moves to the practice waters first, as Watch did. On the dinghy it starts *Go and stop*. *Watch it* stays on the setup card and *Show me* on every step.

### 10.5 Tests

`tests/firstSail.test.ts`: still with the sheet out, going at 25 to 50 %, slow and explained at 0 %, the glide, the stop between steps, the two fresh starts and Back, sailing past the buoy, the rows of the card. `tests/exercisePilots.test.ts`: the scripted run and Show me from every step. `scripts/shots-m161.mjs` in group `m85`: from behind, only the mainsheet lit, key W, the stop, the next step. The M85 check covers the welcome button on a phone.

### 10.6 Done when

Someone who has never sailed finishes it in about five minutes without opening Learn.

### 10.7 Decided in the M161 PR (recommended; merging accepts it)

1. The welcome card starts this lesson instead of playing the first exercise (in the owner's plan since 2026-12-24).
2. Steps 4 and 5 put the boat back at the start instead of asking the learner to turn round, which needs a tack or a gybe.
3. The wind ring of M140 is hidden during this lesson; it is back in every other exercise.

## 11. M162: Own window

**Independent review: required** (a mistake here can leave a learner with an old or a broken app).

### 11.1 What was missing

The app was one tab among others, under the browser's bars, and it needed the internet every time: not in a harbour or on a train.

### 11.2 What it does

- **Own window.** A web app manifest lets the browser give the app its own window and icon. *Settings → Own window* (the console layout) has the button when the browser offers it (Chrome, Edge); elsewhere, on a computer, it says where the browser's own menu has it. Once the app has its own window the field no longer explains it. The test version and the previews have names of their own.
- **Without internet.** A few seconds after the start the browser keeps this version's files (about 5 MB; the server sends about 1.5 MB). *Settings* then says that the app is saved on this device. On a phone it works the same, without a word on the screen.

### 11.3 The rules of the service worker (`src/app/offlineBuild.ts`)

1. The page comes from the internet first, never from the browser's own copy (it may be from before a release, and its files gone): a release shows at the next opening. The kept page opens only without an answer in 4 s, or when the server is in trouble (an answer of 500 or more).
2. The files in `assets/` have their content in their names, so the kept ones come first. A change in any other file makes the build another version.
3. The page and the files are kept together or not at all. A page that names another version's script (the web server may send the old page for some minutes after a release) keeps nothing; the next visit tries again.
4. The live site's worker lets everything pass that is not its own: the test version and the previews lie below its address and have their own.
5. It deletes only its own older versions, and keeps the one before: for some minutes after a release the web server may still hand out the old page, whose files are then only here. Nothing the learner made is kept there: settings and boats stay where they were.

The other browser checks block the worker (`serviceWorkers: 'block'`), or every page would load all files once more. `npm run dev` has none.

### 11.4 Tests

`tests/ownWindow.test.ts` runs the worker's text against a made-up browser: each rule above. `scripts/shots-m162.mjs` in group `m47`: the browser finds nothing wrong with the manifest, the button, and the app opened in the real area after the server is gone.

### 11.5 Done when

With the internet switched off, the app opens from its own icon.

### 11.6 Decided in the M162 PR (recommended; merging accepts it)

1. The app saves itself without asking (in the owner's plan since 2026-12-24); its own window comes only on a click.
2. No "new version" message: the newest version opens by itself when there is internet.

## 12. M163: Once more, by yourself

**Independent review: required** (every exercise under sail gets a mirrored twin, with its checks; the coach, four languages).

### 12.1 What was wrong

An exercise can be passed by setting the numbers from its text: 44 of the 108 steps counted on 2026-12-24 name the exact setting. And every try is the same try: 12 of the yacht's 16 exercises under sail start with the wind from the right.

### 12.2 What the learner gets

After an exercise the summary offers *Once more, by yourself*: the same steps with the wind from the other side, a little lighter; the time after that a little stronger. The setup card of an exercise already done has the button too.

- The step card says the goal, not how. Nothing is outlined, the green zones and the possible speed rest, and there is no *Show me*. A mistake is still explained, but not what to do.
- **Help** stands where *Show me* does. It counts for the step it is pressed in: the outlines, the green, what to reach and *Show me* (where the app has a scripted learner: with Realistic lines only in the two sail-setting exercises) come back until the next step.
- The summary says *by yourself*, or in how many steps Help was used. In the list a star stands beside the tick of the best time: it comes only from a try without help.
- It works the same on a phone, where Help stands in the step card and the bar keeps the step's controls.

### 12.3 How it is made (`src/model/ownTry.ts`)

- `own: { wind: [0.75, 1.25] }` on an exercise gives it one own try per number: the wind times that number, whole knots. Their ids are `tacking.own1` and `tacking.own2`; `exerciseDef` makes them from the exercise, so links, waypoints, the coach and the camera need nothing new.
- **The mirror** runs along the wind (`axisDeg` where that is not right: First sail's runs from the boat to the buoy, the maestral's start names no wind). Heading, wind, autopilot angle, targets, wind timetable, the gennaker's side, the asked tack and compass course change sides. Ranges of wind angle, trim, heel and speed stay.
- Two exercises start head to wind (*Getting out of irons*, *Setting the sails*): only their wind's strength changes, and the card says so.
- Texts: `how` and `fix` are left out, because they name sides and settings for the first wind. The one goal that names a side has an `ownGoal`.
- The scripted learners sail it too: those that turn by numbers get their turns mirrored.

| Exercise | Wind times | Why not 0.75 and 1.25 |
|---|---|---|
| Gusts | 0.85, 1 | At 17 kn she heels too far with full sails, whatever the sheet does |
| Too much wind | 0.9, 1.1 | At 28 kn the asked sail is still too much |
| Weather helm | 0.9, 1.1 | In 16 kn she does not heel enough to pull at the wheel |
| The afternoon maestral | 1 | Its wind is the time of day's own |

### 12.4 Tests

`tests/ownTry.test.ts`: every own try starts from the other side in its own wind, asks for the other tack, and is passed by its scripted learner without a mistake; no text names a side, in four languages; Help. `scripts/shots-m163.mjs` in group `m85`: what the card gives away before and after Help, the count, the star, the next try.

### 12.5 Done when

Every exercise under sail can be passed from both sides and in two wind strengths, each proved by a scripted run.

### 12.6 Decided in the M163 PR (recommended; merging accepts it)

1. A try with help leaves no mark in the list; the summary says how often Help was used.
2. The harbour and dinghy exercises have no own try yet: the harbour has three levels instead.

## 13. M164: Your run as a picture

**Independent review: required** (what it says about a run must be true; four languages).

### 13.1 What was wrong

The summary was a list of steps and times. It said that a run was passed, not how well the boat was sailed, and a sheet left in on a whole leg went unmentioned.

### 13.2 What the learner gets

After an exercise under sail the summary opens with the result and the way she sailed, seen from above: green where the sails pulled well, orange where some speed was lost, red where much was (and thicker, so that it does not hang on the colours). Under it stand the one or two things that cost most, numbered on the track: *Both sheets too tight. With the wind from the side she could make only 7.2 knots, for 42 seconds. With both sheets eased she makes 8.2.* The buttons lead on: once more by yourself, the next exercise, again, the list. The log and the points to go back to fold away under *All steps and times*.

- Only on a computer or a tablet held sideways. The upright phone keeps its summary.
- A run the app sailed (*Watch it*) has no picture; what *Show me* sailed is left out.
- *Back* takes away what came after the point it goes to.

### 13.3 How it is made

- **What counts** (`judgeTrim` in `src/model/runPicture.ts`): the speed she settles at with the ropes as they are, against the best speed on that course, which is the green zones' (M139). Not the speed on the log: slowing down in a turn costs nothing.
- **Not counted** (grey): the bow in the wind, the engine, a stop at something, heeling so far that no speed is worth it, and the steps that ask to give speed away (`"speedCounts": false`: easing for weather helm, the lift of the wind shift, the maestral's peak). Less than `countedFrom` of the run counted: no picture, so mostly with Setting the sails. First sail, Gusts and the bura are about stopping and easing and never have one.
- **Whose fault**: the colours say what the trim was worth; only what the learner had in hand is named. No sheet is named in a turn, before the learner has done anything in the step (reading the card is no mistake), or before the exercise has given it to them. So who does what the card says, quickly or slowly, is not blamed.
- **The cause**: each sheet alone is set to its best; the one that wins more speed is named, and the other with it when it wins at least half as much and is wrong in the same way. Too tight, too loose, or so loose that the sail flapped. The speed in the sentence is the one with just the named sheets put right.
- **The findings** (`runPicture`): the same cause on the same point of sail is one finding. It is named when it lasted `findS`, cost `findLostM` and `findKn`; the costliest first, at most `findMax`. All numbers: `settings.picture` in `content/exercises/exercises.json`.
- **When** (`src/app/runRecorder.ts`): a sample every second of app time; the sums take a small part of every frame while she sails, and what is left is done when the run ends.

### 13.4 Tests

`tests/runPicture.test.ts`: the best speed is the green zones'; which sheet and how; two findings at most, the costliest first; **a run with the ropes left in on a beam reach names exactly that**; every exercise and own try sailed as the card says, and with 15 seconds of reading before every step, names nothing; the promised speed is that of the named sheet; Back. `scripts/shots-m164.mjs`: the same run in the browser, its words inside the picture, the log folded away, the next exercise.

### 13.5 Done when

A run with the ropes left in on a beam reach names exactly that, in all four languages.

### 13.6 Decided in the M164 PR (recommended; merging accepts it)

1. The upright phone keeps the summary it has.
2. No picture for the harbour and dinghy exercises: there the ropes do not decide how well it went.

## 14. M165: Speed picture

**Independent review: required** (what it says about the boat must agree with the sailing; four languages).

### 14.1 What was wrong

Nothing showed at a glance that nobody sails straight into the wind, that the wind from the side is fastest and that straight downwind is slow; nor what a learner had never tried.

### 14.2 What the learner gets

A round diagram in the *Sails* drawer, with the wind from above; sailors call it a polar diagram. The further from the middle, the faster.

- **Black**: how fast she can sail on every course, in the wind that blows now and with the sails as they are set. Red: no sailing there.
- **Blue**: what the learner has sailed, on the side it was sailed on. It grows with every finished exercise under sail, and while sailing freely with the green zones on. Heeling too far earns none.
- **Orange**: where she is now.
- In words: on which course she is fastest and slowest, and that straight into the wind she never sails. Where the line breaks off she heels too far with this much sail.
- The summary of every run that adds to it has a button to it. Not on the upright phone, and not for the dinghy.

### 14.3 How it is made

- **The curve** (`searchCurve` in `src/model/speedPicture.ts`): a point every 10°, each found by the search of the green zones (`searchBest`). In a fresh wind, where she can heel too far, the search starts from three settings of the sheets and keeps the fastest; the pictures of the runs (13) gain by it too. It is worked out in parts of the frames while the drawer is open (`src/app/speedPicture.ts`), and again when the wind has changed by 2 knots or a sail, the vang or the waves have changed. With both sails rolled in it is that of the full sails.
- **The blue** is a share of the best speed, not a speed, so it holds in every wind: for each 10° and each side the best one reached. It is what the ropes allowed, as in the run's picture (13.3), and is kept on the device (`sail-learn.sailed`). A run the app sailed adds nothing.

### 14.4 Tests

`tests/speedPicture.test.ts`: the line agrees with the green zones' possible speed on both sides; PT-21; the gap in strong wind; no blue for heeling too far (PT-29, PT-32) or for a course just left; what is kept and read back; **each of the 16 exercises under sail adds its part**. `scripts/shots-m165.mjs`: a short run, the button in its summary, the blue on one side only, no word cut.

### 14.5 Done when

The black line agrees with the green zones, and every finished exercise under sail adds its part in blue.

### 14.6 Decided in the M165 PR (recommended; merging accepts it)

1. It stands in the *Sails* drawer, not in one of its own.
2. The blue holds in every wind: who has sailed a course well in 10 knots sees it filled in 20 knots too.
