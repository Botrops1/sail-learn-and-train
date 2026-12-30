# Desktop, stage 1: the boat shows you (M137–M142)

Planned on 2026-12-24 from a trial of the whole app on a computer. The owner read the plan and its mockups (both private to the owner) and wrote in chat: "Go ahead without my review". So this spec is not reviewed on its own: it is part of the M137 PR, and merging that PR accepts it. The owner merges and releases.

## 0. How to use this spec

- Six milestones, built in order, **one PR each**, titled `M<N>: <name>` (names in section 5), each saying `Closes #<n>` for its issue.
- Read sections 0–5, then only your milestone's section (6 for M137, 7 M138, 8 M139, 9 M140, 10 M141, 11 M142). General rules are in CLAUDE.md. Names written here are required. Numbers are final unless marked **tunable**.
- **The phone layout does not change** in this part, except where a section says so (the texts of 8.4). A phone check that fails is a bug of the milestone.
- `src/model` may gain pure functions; no formula of the sailing model changes. Every PHYSICS_TRUTHS test keeps passing untouched.
- English strings here are final; German, Norwegian and Russian are drafts by the builder, never shown as reviewed. After changing them run `npm run review-doc -- de`, `-- no`, `-- ru`.
- Decisions taken while building go in a last subsection "Decided in the M<N> PR (recommended; merging accepts it)", with a ROADMAP decisions-log row pointing to it.

## 1. Goal and scope

**Goal.** A beginner at a computer sees what to do from the boat and the panel, without knowing a word or a number first: how far to pull a rope, where the wind is, what a part is called, why the boat leans.

What the trial found, and what answers it:

| Found | Answer |
|---|---|
| The exercises cannot be reached from the Trogir waters once the welcome card is closed; the start buttons are 565 px below the visible card at 1440 × 900 | M137 |
| A bar of the panel looks like a slider and cannot be dragged; Space does not pause; the text stays 12 px on a 2560 px monitor | M137 |
| Nothing says how far to pull a sheet: at 14 kn and 60° the best main sheet is 22 % (8.2 kn), and at 40 % she makes 5.9 kn without a hint | M138, M139 |
| "60° to the wind" has no picture on the water | M140 |
| Names are learned only by clicking parts one by one | M141 |
| She leans and slides sideways, and nothing shows why | M142 |

**Out of scope:** the upright phone's layout; a new lesson; the later stages (close-up window, rewind, your course, a day out).

## 2. Conventions

- Console layout, areas of the screen and the look: PHASE_CONSOLE_SPEC sections 2 and 3. A new thing on the console uses the `--console-*` colours.
- **Sizes** (from M137): write plain `px` in CSS as before; the build turns each into `calc(N * var(--px))` (6.8). A size set from TypeScript is multiplied by `viewScaleFor`.
- **Easy and Realistic:** a teaching picture (green zone, wind rose) is on in Easy and off in Realistic, with a switch in Settings for each. The switch is a device setting, not in the link, unless a section says otherwise.
- **Keys** taken on the console: those of M101, and from M137 Space, T, M, 1–7.

## 3. Shared helpers

| Need | Use |
|---|---|
| Boat speed for given sheets and wind | `steadyState` in `src/model/motion.ts` (about 4 ms a call: never once per frame) |
| Flapping, good or stalled, and the telltales | `src/model/trim.ts` |
| The visitor's place before an exercise | `src/app/exerciseReturn.ts` |
| Open a page in a browser check | `openPage(viewport, label, query, { testClock: true })` |

## 4. Common mistakes

- Calling `steadyState` in a pointer or frame handler: work out the zone when the wind, the course or another sheet has changed, at most five times a second, and in small steps.
- Taking the best speed alone for the zone: between 95° and 125° a stalled main is within 2 % of the best although a setting without stall exists (7.2).
- Reading `clientX` against a drawn size without the size factor (6.8).

## 5. Milestones

| Milestone | Name | Review | In one line |
|---|---|---|---|
| M137 | Front door | required | Exercises from anywhere, bars that drag, keys, a picture while loading, sizes that follow a large monitor |
| M138 | Green zones | required | The best range of each sheet, worked out and drawn on its bar |
| M139 | Trim in words | required | "5.9 of 8.2 kn", plain advice, lessons that name the sail and not a number |
| M140 | Wind on the water | not needed | A wind rose on the sea round the boat |
| M141 | Point at it | not needed | Point at a part or a row: its name, and the whole line lights up |
| M142 | Show why | required | Three arrows: forward, sideways, keel |

## 6. M137: Front door

**Independent review: required** (exercises load across two sailing areas; every size in the style sheet passes through a new build step). `CI groups: all`.

### 6.1 Files

- **Add** `src/app/exerciseReturn.ts`, `src/ui/exerciseBack.ts`, `src/ui/barDrag.ts`, `scripts/scale-px.mjs` (with `.d.mts`), `tests/frontDoor.test.ts`, `scripts/shots-m137.mjs` (group `m101`).
- **Change** `index.html`, `vite.config.ts`, `src/main.ts`, `src/app/app.ts`, `src/style.css`, and in `src/ui`: `modes.ts`, `exercisePanel.ts`, `welcome.ts`, `learnTab.ts`, `consoleMenu.ts`, `consoleLines.ts`, `keyboard.ts`, `keyHelp.ts`, `timeBar.ts`, `autopilotPanel.ts`, `chipMenu.ts`, `cameraChip.ts`, `miniMap.ts`, `mapView.ts`, `layout.ts`, `layoutMode.ts`, `console.ts`, `consoleFrame.ts`; the four `ui.json`.

### 6.2 Exercises from anywhere

On the console the menu has Exercises in every mode, for a boat that has exercises. The exercises stay in the practice waters (their positions, depths and marks are written for them). Choosing one in Trogir loads the practice waters with that exercise open; a line under the list's heading says so (`exercise.awayNote`). Watch, from the list, the welcome card and Learn's "Feel it", works from both areas: when the page must load again, `sessionStorage` carries the wish to play.

### 6.3 The way back

Going into the exercises keeps the link of what was showing (`sail.exerciseReturn`, this tab only). While it is kept, the menu ends with a button (`menu-back`): "Back to Trogir" or "Back to sailing". During a run the first press asks "Leave the exercise?" for four seconds; the second leaves. In the same waters the exact state comes back (boat, sea, ropes), with the viewer's present settings. From one exercise to the next the first link stays.

### 6.4 The start buttons

In the drawer the setup card's two buttons stick to the bottom edge, "Do it myself" filled. Another card (list, setup, run, summary) opens at its top.

### 6.5 Bars that drag

A bar on the line blocks is a slider: press anywhere on it or drag, in steps of 1 %. The strip that takes the press is taller than the drawn bar, and a knob shows the place. A finger drags only once it moves sideways; a tap is a tap on the line's name, and up or down never moves the line. Locked (Learn with Realistic ropes, a capsized dinghy) it does nothing and shows no knob. The bar is not a stop for the Tab key: − and + are, and they do the same.

### 6.6 Keys

On the console: Space pauses and goes on, whichever button was clicked last (a button reached with Tab still gets its Space); 1–7 the views in the camera menu's order; M the map and back; T tacks while the autopilot steers. None acts while typing, with a dialog open, or with Ctrl, Alt or Cmd held. Key caps sit on Pause, Tack, the camera menu and the small map; the key list has the four new rows.

### 6.7 A picture while the app loads

`index.html` draws a small yacht and "Loading" on the console's window sizes until the app has started. It needs no script and stands still for a visitor who asked for less motion. It goes in the same moment the app is ready. After 20 s a line on every window size says that loading takes long, with a link that loads the page again (issue 383).

### 6.8 Sizes that follow the window

`scripts/scale-px.mjs` turns each `px` in the style sheet into `calc(N * var(--px))`, except in media queries. Inside a drawing with its own coordinates (`viewBox`) a px stays one of its units: the drawing already grows with its box. `layout.ts` sets `--px` from `viewScaleFor(width, height)`: 1 up to 1664 × 820, then growing with the smaller of the two sides to 1.3 at most (**tunable**). The bottom band has its own factor, `--band-px`, from 1920 px width, because its four blocks need the width first. The small map and the chart draw in the same enlarged pixels. The phone layout stays at 1.

### 6.9 Tests (`tests/frontDoor.test.ts`)

Which sections show; the kept link, its area and language; the kept state; when leaving asks; bar values; which key does what; the size factors at 1366, 1440, 1920 and 2560 px; which lengths the build step changes.

### 6.10 Browser checks (`scripts/shots-m137.mjs`, group `m101`, test clock)

1. 1366 × 768, Trogir: three clicks without scrolling reach a running exercise; "Back to Trogir" asks once and returns to the same position.
2. 1440 × 900: the start button stays in sight with the card scrolled; the run opens at the top; "Back to sailing" gives the sheets back.
3. A bar dragged to 60 %; Space after a click; M and M.
4. 1920 and 2560 px: the factor grows, no name is cut, the page does not scroll. (1440 px is a unit test: the full set has no room for another page.)

`m101`'s key list count goes from 10 to 14.

### 6.11 Done when / not in this milestone

With the welcome card closed, a visitor in Trogir starts an exercise with three clicks and no scrolling at 1366 × 768 and larger. Not here: windows lower than 560 px, a "next exercise" button, one spelling for "Mainsheet" (planned with the second list of desktop improvements).

### 6.12 Decided in the M137 PR (recommended; merging accepts it)

1. Exercises started from Trogir run in the practice waters, with a button back.
2. In Trogir's Channel (open water there) the way back starts at the Channel's usual place, because a link does not hold a position in open water.
3. Space belongs to Pause after a mouse click, and to the button only when it was reached with Tab.
4. The text grows to at most 1.3 times; larger covers too much of the sea.
5. On 2560 px with the harbour gear open, the side blocks fold to strips, as they do at 1920 px.
6. On a touch screen a tap on a bar selects the line (its name lies under the strip) and only a sideways drag moves it.
7. `.github/ci-times.json` keeps `m101` at 50 s although the group takes longer: many recorded times are below what the nightly run measures, and correcting one alone breaks the limit of 14 parts. They are corrected together, as its own small job.

## 7. M138: Green zones

**Independent review: required** (new model function that teaches trim).

### 7.1 Files

- **Add** `src/model/trimZone.ts` (the search, pure), `src/app/trimZones.ts` (when it runs), `src/app/teaching.ts` (the switches), `src/ui/zoneMark.ts` (the green on a bar), `tests/trimZone.test.ts`, `scripts/shots-m138.mjs` (group `m121`).
- **Change** `src/model/motion.ts` (`settling`: `steadyState` one round at a time; `from` starts it from a settled state nearby, `quick` stops it once she has settled closely enough; without them it works as before), `src/ui/consoleLines.ts`, `src/ui/stationCard.ts`, `src/ui/settingsMenu.ts`, `src/app/app.ts`, `src/style.css`, the four `ui.json`, PHYSICS_TRUTHS (PT-89).

### 7.2 The zone (`src/model/trimZone.ts`, pure)

```ts
export interface TrimZone {
  from: number; to: number; best: number; bestKn: number;
  kind: 'good' | 'fastest' | 'any';
}
/** One sheet, everything else as it is. Yields after every round of settling. */
export function* searchZone(input: ZoneInput, sheet: ZoneSheet): Generator<undefined, TrimZone | null>;
/** The speed with both sheets at their best. */
export function* searchPossibleKn(input: ZoneInput, main: TrimZone | null, jib: TrimZone | null): Generator<undefined, number>;
```

- `good`: a setting belongs to the zone when its steady speed is at least 98 % of the best clean setting's (**tunable**), the sail neither flaps nor stalls, and she heels no more than `heel.overpoweredHeelDeg` (25°, PT-29 and PT-32). In a fresh wind the green so lies further out than the fastest setting.
- `fastest`: every setting that does not flap stalls, so speed alone decides. In the model that is the jib from about 90° to 150° and the main from about 130° (measured at 14 kn).
- `any`: the whole length of the sheet is as good (dead downwind, and the jib behind the mainsail). Nothing is drawn.
- A zone is at least 5 % wide where the sail allows it, so that no press of − or + jumps over it.
- The search uses `steadyState` with the present wind, course, waves, gennaker and, on the dinghy, seat and centreboard: steps of 10 % (5 % where the dinghy goes over at some of them), then 5 and 2 % round the best and at the ends. Each round of settling costs under 1 ms, a sheet's whole search about 50 ms, on the dinghy up to 200 ms. The dinghy settles from rest at every setting: near a capsize it matters where she starts.
- `null` (no green): sail furled, no wind, in the no-go zone, or so much wind that she heels too far however the sheet stands (she needs less sail). The app asks for no zone while the engine drives, she is tied up, anchored, touching something or capsized, or below 2 kn of wind.
- Measured at 14 kn, the main sheet: 12–17 % at 45°, 20–27 % at 60°, 28–37 % at 75°, 42–50 % at 90°, 65–75 % at 110°, from 83 % at 130°.

### 7.3 When and how it shows

- `src/app/trimZones.ts` starts a search when the true wind has changed by 1 kn, the course to the wind by 3° or a sail's rope by 2 %; at most five a second. About a fifth of every frame goes into it, at most 2 ms: a slow machine gets its zones later, not longer frames.
- On the bar: a green stretch, taller than the bar, with a line at both ends, moving over 200 ms (at once for reduced motion). The knob gets a green ring inside it. The row says it in words for a screen reader: "Best between 20 and 27 %."
- In Realistic the station card has no bars: with the switch on, a thin one appears under the two sheets, with the green and a mark for the present setting.
- Settings: "Show the best range", one choice for Easy (on) and one for Realistic (off), kept on the device.

### 7.4 Rule and tests

PT-89 in PHYSICS_TRUTHS, resting on the sources of the trim rules there: *a sheet inside its green zone does not flap, and it stalls only on a course where every setting stalls*. Test over 45°–180° in steps of 15°, both tacks, 6, 14 and 22 kn. Also: the zone moves out as she bears away; the dinghy has a zone for its main; `null` in every case of 7.2.

### 7.5 Done when

The green is drawn for the main and the jib on every course outside the no-go zone, except with the wind nearly behind (`any` in 7.2), moves while she turns, and the frame time stays as before.

### 7.6 Browser checks (`scripts/shots-m138.mjs`, group `m121`, test clock)

One page at 1440 × 900: the green shows on both sheets; dragging the main sheet into it rings the knob; after a turn away from the wind it has moved out; the switch in Settings takes it away. A second page in Realistic: no green until the switch is on. One scene, `zones`.

### 7.7 Decided in the M138 PR (recommended; merging accepts it)

1. The jib's green is judged beside the mainsail as it stands now: with a flapping main the jib's best range is another one than with a good main.
2. Where every setting stalls, the green shows the fastest range. The strip still calls the sail "Stalled" there until M139 rewrites its words.
3. No exercise hides the green: each of them teaches the sheets, and the green shows what "right" looks like.
4. In gusty wind the green follows the wind as it is now, so it moves with the gusts.
5. The green keeps her under 25° of heel, although she would be a little faster beyond it: in 20 kn at 60° from the wind 36 to 38 % (8.8 kn, 25°) instead of 22 to 33 % (9.0 kn, 32°).

## 8. M139: Trim in words

**Independent review: required** (teaching text).

**Files.** Add `src/ui/trimAdvice.ts` (what to do with a sheet, pure), `src/app/goodTrims.ts` (counting, pure), `src/ui/learnedCard.ts` (the offer), `tests/trimAdvice.test.ts`, `scripts/shots-m139.mjs` (group `m119`, with the strip's other checks). Change `src/app/trimZones.ts` (torn sails and higher waves move a zone; `settledKn`), `src/model/trimZone.ts` (`searchSettledKn`, `speedWith`), `src/ui/console.ts` and `src/ui/sailsPanel.ts` (the strip), `src/ui/consoleLines.ts` (the look ahead), `src/app/teaching.ts`, the texts.

### 8.1 Speed against possible speed

The sails strip starts with "5.9 of 8.1 kn" (`trim.speedOf`): her speed now and `possibleKn`, only while the green zones are known. While her speed is clearly below the one she settles at as she is trimmed (0.4 kn, until 0.25 kn) and she gains (0.1 kn in 5 s), it adds "speeding up". A wave or a gust that carries her past the possible speed raises the second number with it. In a narrow window the strip leaves out the sails' names first; then the mode's button beside it shortens ("Easy"), and only then do the speed and the sail that can wait go.

### 8.2 Advice

Where a sheet has a green zone the strip says what to do instead of a state: "Mainsail: Flaps, pull in" (W), "Too loose, pull in" (W), "Too tight, ease" (S), "Good"; the same for the jib with R and F. One sheet at a time, the mainsail first: the other one is only named ("Jib: Too tight"). The key shows in Easy only; in Realistic the winch does it. In the no-go zone no sheet helps: "Flaps, turn away from the wind". In so much wind that no setting keeps her under 25° of heel: "Heels too far, ease". While an exercise is open the strip names the states and leaves out the speed: the step says what to do, and some lessons (the gusts, less sail) want the sheet out of the green. Where there is no zone the strip names the state as before, but "Flaps" for luffing: that word stays in Learn, in the "?" text and in the Sails section.

### 8.3 See it before you do it

Resting the mouse on − or + of a sheet for 300 ms draws a ring where the knob would go and the speed she would settle at, as "→ 7.7 kn", beside the setting. A finger does not get this.

### 8.4 Lessons

Exercise goals and briefings that asked for a percentage ask for what one sees instead ("Roll the main in to a little over half"); the number stays in the step's "How" text, where the panel shows the same number. Checks stay as they are. This is data, so it holds on the phone too.

### 8.5 Fading out

After ten good trims (a sheet moved by hand from outside into the green, and left there for 5 s; not while the app shows how) a card offers once on this device, and not during an exercise: "You find the green on your own. Hide it?" Hide or Keep; Settings brings it back. With the green hidden the strip names the states again, apart from the advice to turn away from the wind, which needs no green.

### 8.6 Tests and done when

Unit tests (`tests/trimAdvice.test.ts`): the advice for each state, one at a time, the key; the no-go zone; a torn sail lowers the possible speed; the look ahead; "speeding up"; the count of good trims. Browser: the strip says what to do and follows the drag into the green; the look ahead shows and goes; the offer comes after the tenth good trim and Hide hides the green; nothing is cut off on the foldable. Done when a beginner gets within 2 % of the possible speed on any course without reading a number.

### 8.7 Decided in the M139 PR (recommended; merging accepts it)

1. The advice says "pull in" and "ease": "ease" is the sailor's word the app uses everywhere (M100), and the + button beside it shows what it does.
2. The look ahead is for the two sheets only: only they have a best range.
3. "Keep" does not ask again.

## 9. M140: Wind on the water

**Independent review: not needed.**

- `src/render3d/windRose.ts` (when it shows and how it lies: `src/app/windRose.ts`, pure): a flat ring on the sea round the boat, 0.88 of her length in radius as in the approved picture (**tunable**, `SCENE.windRose`), that stays with the wind while she turns: a blue arrow from the side the wind comes from, a red sector where she cannot sail, and the courses named along the ring (Close-hauled, Beam reach, Broad reach, Run) on both sides, the present one lit.
- The angles are those of the small wind compass (one function for both). The names lie flat, readable from the camera's side, never upside down.
- On in Easy, off in Realistic; a switch in Settings and in the camera menu. Hidden when she is not sailing (tied up, at anchor, held still, a calm, under engine with no sail or slower than 3 kn), on the map and on the phone; from the helm it is drawn but faint.
- Tests: the sector and the lit course at each angle equal `pointOfSail`'s; after a tack the ring has not turned. Browser check: a scene per camera view. Done when the course can be read from the sea alone with all controls hidden.

### 9.1 Decided in the M140 PR (recommended; merging accepts it)

1. **The Top view stands further back while the ring is switched on** (console only), or the ring would lie outside the picture; the wheel of the mouse still brings her closer, and without the ring the view is as before. It steps back when the ring comes; while the ring only rests (tied up, no wind) the camera stays where it is.
2. The close reach is named only while she sails it: there is no room between its neighbours.
3. The words are painted on the water and stretched away from the viewer, like words on a road, so that they can be read from the side. A small white mark shows where the bow points.

## 10. M141: Point at it

**Independent review: not needed.**

- Resting the mouse on a part for 150 ms shows a small label beside the pointer: the part's name and one line from the glossary. The part is outlined as when tapped. A click opens the entry as today. Moving the camera hides the label.
- Resting on a row of the panel lights that line from the sail to the winch; resting on the rope lights the row. Keyboard focus on a row does the same.
- One ray test per frame at most, none while a mouse button is down.
- A part without a one-line text uses its entry's first sentence. Tests: every part of the parts list and every row has a name and a line in four languages. Done when each of them answers in the browser check.

**Files.** `src/ui/pointing.ts` (the channel), `src/ui/pointRows.ts` (rows and ropes), `src/ui/pointLabel.ts` (the label), `src/render3d/pointer.ts` (when the mouse rests; the rope's glow), `tests/pointing.test.ts`, `scripts/shots-m141.mjs` (group `m103`).

### 10.1 Decided in the M141 PR (recommended; merging accepts it)

1. A rope that is pointed at shines through everything in front of it, or half of its way (under the deck, behind the sail) would stay dark. The other parts are tinted more weakly than a part that is chosen.
2. The water has no label: it is everywhere, so it would only be in the way.
3. A row lights its rope at once, but its words come only after 0.6 s and stand over the sea, so that they never cover the rows while you trim. The rows of the mooring lines do the same.

## 11. M142: Show why

**Independent review: required** (forces drawn for teaching).

- "Why?" on the sails strip draws three arrows at the boat: the sails' push forward and their push sideways, as the simulator works them out, and the keel's push back. The simulator has no keel force for the Hanse (`motion.ts`: her keel holds her, no leeway), so that arrow is drawn equal and opposite to the sideways push, which is what a keel does once she sails steadily. The length follows the force, one scale for all three, with the value in kg ("440 kg") at the tip. A second press takes them away.
- One line of text says what the picture shows: "The keel holds against the sideways push, so she goes forward." Easing the main adds: "Less sideways push: she stands up."
- `src/render3d/forceArrows.ts` draws; the forces come from the model's present step (`src/app/pushes.ts`, pure), smoothed over 0.5 s; `src/ui/whyPicture.ts` has the button and the words. Console only.
- Tests: the sails' arrows equal the model's forces; the keel's arrow is the sideways push turned round; at 14 kn and 60° about 440 kg forward and 710 kg sideways. Done when easing the main sheet visibly shortens the sideways arrow while she stands up, on every course.

### 11.1 Decided in the M142 PR (recommended; merging accepts it)

1. **"Why?" moves the camera** to over the quarter (behind and to the side) on the side she leans to, because from the side the sideways arrow points at the eye and looks like a dot. A second press brings the old view back; a hand on the camera keeps it where the hand put it. In the Top view the camera stays.
2. The arrows have one fixed scale in every wind, so a stronger push is always a longer arrow; the hardest sideways push the simulator gives (about 1160 kg) just fits the picture.
3. The ring of courses (M140) makes room while the arrows show.
4. Not on the Training dinghy: she slides sideways, more with the centreboard up, so "the keel holds" would be wrong there.
5. Slower than about two knots the keel has no arrow, and the line says that it holds only once she moves faster (PT-47). Once it holds it lets go only at 80 % of that speed, so that nothing blinks in light wind.
6. "Less sideways push: she stands up" comes only when the learner has let the mainsheet out and both have really become smaller, not in a lull. "Try it: ease the mainsheet" comes only where easing shows: with the main set, full and not nearly all the way out. On a run there is hardly any sideways push, so nothing to shorten, and the line says so; when the sails push her back, or she goes astern, the line says that instead of "so she goes forward".
7. While the card of "Why?" is open, the offer to hide the green (8.5) waits: both stand in the same place.
8. The words at the arrows' tips make way for whatever else stands on the view and for one another, to the nearest free place (`placeWord`), and the card is flatter in a low window: since M160 the console also runs in windows down to 480 px high.
