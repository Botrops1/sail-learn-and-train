# The upright phone: Boat, Practise, Sail (M169 onwards)

Planned on 2026-12-29. The owner asked in chat for a review of the upright phone and "rework of interface for best usability and features fitting limited smartphone screen space. E.g. full size complex controls and long exercises with many controls do not fit well. Let's keep smartphone version on what brings best value on the screen". The review came with mockups; the owner chose **option A**: exercises with one control at a time, the harbour ones watched, simple free sailing, in six pull requests.

## 0. How to use this spec

- One PR per milestone, titled `M<N>: <name>` (section 4), built in order; each starts after the one before is merged. M152–M156 belong to the day out plan.
- Read sections 0–4, then your milestone's section. Section 4 says what each must do. General rules are in CLAUDE.md.
- **Only the upright phone changes** (the `stacked` layout, `src/ui/layout.ts`). A computer, a tablet held sideways and an unfolded phone keep everything they have; a change there is a bug. This lifts "the upright phone layout stays as it is" for these milestones.
- No formula of the sailing model changes. Every PHYSICS_TRUTHS test keeps passing untouched.
- English strings are final; German, Norwegian and Russian are drafts by the builder. After changing them run `npm run review-doc -- de`, `-- no`, `-- ru`.
- Look at each change at 360 × 640 and 412 × 780 (a phone's screen inside its browser), not only at 390 × 844.

## 1. Goal and scope

**Goal.** On a phone the boat is always well seen, and one thumb is enough for whatever the screen asks.

**Rules for every phone screen**

1. The boat has at least a third of the screen at 360 × 640.
2. One control at a time. What needs two hands or several controls at once is watched on the phone.
3. Nothing is printed over anything else; no text is cut off, in any of the four languages.
4. A button is at least 44 × 44 px.
5. What the phone leaves out is on the larger screens, and the phone says so where someone looks for it.

**Out of scope:** the phone held sideways, new exercises, a separate app.

## 2. What the review found (main at 2026-12-29, simulated phones)

| Screen | Free for the boat |
|---|---|
| First sail, step 1 | 50 % |
| Points of sail, step 3 | 35 % |
| A night at anchor, step 5 | 13 % |
| Entering the berth stern-to, step 4 | 5 % (412 × 780); at 360 × 640 the controls ran 74 px over the top |

At 360 × 640 six steps of the harbour exercises covered their own text. The card of a tapped line printed its name over its text when the name took two lines. Issue #224 (a reader could not see the boat for the text) is the same fault.

## 3. The phone's screens (agreed with the owner)

- **Boat**: look at her, tap a part or find it in a list, move it with one slider, the quiz.
- **Practise**: 20 of the 27 exercises are done on the phone; 7 are watched (5.2).
- **Sail**: turn her with two buttons, one line at a time, four strengths of wind.
- **Not on the phone**: Realistic lines, engine, thrusters, anchor and mooring lines in free sailing, Sail to a goal, the choice of area, the full map, the status and damage reports, slow motion and speed-up (Pause stays). The small map shows only in a step with a buoy or a place.
- **Folding.** Unfolding goes on with the boat as she is. Folding in a harbour exercise pauses it and offers to watch the rest.
- **Links.** A link to something the phone leaves out opens the nearest phone screen and says where the full version is.

## 4. Milestones

| M | Name | What it does | Review |
|---|---|---|---|
| M169 | One control at a time | The step screen of an exercise; the seven harbour and anchoring exercises are watched; the texts that covered each other | required |
| M170 | Three places | A bar at the bottom (Boat, Practise, Sail) in place of the five tabs and folding sections; a short top line with speed and wind, a tap shows the rest; the gear for the settings | required |
| M171 | The boat | The part's card with one slider; parts in groups (Lines, Sails, Mast, On deck, Cockpit) with a search; the quiz of `src/ui/findIt.ts` | required |
| M172 | Practise | A short list, each row marked "Do it" or "Watch", First sail on top | required |
| M173 | Watching | The view goes to the part that works and the rest fades, no glow (owner, PHASE_CONSOLE_SPEC 13, answer 7); the text says what happens; four buttons Again, Pause, Next, ×2 | required |
| M174 | Sail and wind | Turn 10° to port or starboard; one slider for the mainsheet, the jib sheet or the wind; winds of 8, 14, 19 and 25 kn and a direction; then what section 3 leaves out goes from the phone | required |

M173 replaces "part B, phone Watch" of PHASE_CONSOLE_SPEC and issue #272.

## 5. M169: One control at a time

**Independent review: required** (a store command, the sheet and every exercise on a phone).

### 5.1 The step screen

- **The step bar shows one control.** Buttons with the controls' names stand at its top, when the step has more than one; the chosen one has its full width below. The autopilot's buttons count as one control (`barGroups` in `src/app/exerciseBar.ts`) and share one line; what it steers stands in the instrument card. A chosen control stays chosen in the next step that has it.
- **A line, a furling line and the wheel are a slider** with − and + at its ends, its value above it and what each end does in words (pull in, ease; roll in, roll out; to port, to starboard). − and + move by "One tap moves a line", as before.
- **While the app plays** the control it works comes to the front, and the buttons for choosing are hidden.
- *Show me*, *Stop watching* and *All controls* stand in one row below the control. *All controls* is hidden while the app plays.
- **The row of tabs stays; the quick row under it goes** while a step bar is shown: it repeated the same controls. The sheet's lowest height is 56 px less (since M170 it is the handle alone).
- **Realistic lines** in *Setting the sails* and *Furling the sails* keep the list with its three stations (PHASE10_PHONE_SPEC 9) until M174.
- This replaces "one row per control, up to four" of PHASE10_PHONE_SPEC 6.5 on the phone. The data (`bar` in `exercises.json`) is unchanged.

### 5.2 Exercises that are watched

- `"phone": "watch"` in `exercises.json`: Leaving the berth, Entering the berth stern-to, Turning in her own length, Picking up a mooring buoy, Anchoring with a line ashore, Stern-to on your own anchor, A night at anchor.
- On an upright phone their setup card offers *Watch it* and one sentence why; the step card has no *Let me try it*, the result no *Now do it myself*.
- **An own run met on the phone** (after folding it, by *Stop watching* or by a link): time stops, the bar says that this step needs several controls at once and offers **Watch the rest** (`needsMoreRoom`). It goes on from the start of the current step (`demo: 'watch'`, now also allowed in a run). On the larger screen the run goes on, unless the learner had paused it.

### 5.3 The line card

The rule for the head of the console's line card (`.card-head`) also hit the card of a tapped part. It is now limited to `.station-card`, so a name of two lines pushes the text down. On the phone every part's card may be 190 px high (before: 140), so that such a card does not scroll.

### 5.4 Tests

- `tests/exerciseBar.test.ts`: the grouping, the seven exercises, `needsMoreRoom`, at most three controls to choose from in a step done on the phone. `tests/exercisePilots.test.ts`: watching from the middle of a run. `tests/sheet.test.ts`: the lower sheet.
- `scripts/shots-m169.mjs`, in the group of M79: one control, the free height at 360 × 640 in the steps with the most controls (English and Russian), the slider, watch only, watch the rest, folding, the line card.
- The runs by hand of the seven exercises (m74–m78, m98) moved to a small console window, and "leaving the berth by taps" of M79 went, because the phone no longer offers it.

### 5.5 Done when

At 360 × 640 every step done on the phone leaves the boat a third of the screen (in Russian too since M170); the seven exercises can be watched to the end there and done on the other screens as before; no text covers another.

### 5.6 Decided in the M169 PR (recommended; merging accepts it)
1. While an exercise runs, the quick row at the foot of the screen is gone: the step bar has the same controls, larger.
2. *Setting the sails* and *Furling the sails* with Realistic lines keep their list of clutches and winches until M174 takes Realistic lines off the phone.
3. *Resume* is off while a harbour exercise waits on the phone: with no controls there, the boat would run into the quay.
4. Issue #224 closes with this milestone: every exercise can be finished or watched to the end on a phone, with the boat in view.

## 6. M170: Three places

**Independent review: required** (the shell of every phone screen).

### 6.1 The places

- A bar at the foot of the sheet: **Boat**, **Practise**, **Sail** (`src/ui/panelTabs.ts`). It replaces the five tabs under the handle. A place brings the app's mode: Learn, Exercises, Sail freely with the controls in force; a mode set by a link or by the app shows its place.
- `TAB_OF` in `src/ui/modes.ts`: Learn is in Boat, the exercises in Practise, every other section in Sail, folded as before until M174 gives Sail its own screen. While an exercise is loaded all it uses is in Practise (`tabOf`).
- A tap on another place opens it at its own height: Boat low (the boat in view, with *List* for the names), Practise full, Sail half. A tap on the place shown moves the sheet down, or up again.
- The kind of controls (Easy, Realistic) is the first section of Sail until M174; "what you are doing" is the place itself.
- The bare address opens on Boat. A link without a mode opens Sail, as before.
- Practise is there in the real waters too: choosing an exercise moves her to the practice waters, as on the computer.

### 6.2 The top line

- One row: the speed, the wind with a small picture of where it comes from and the side in words, Pause as a picture, the gear. A tap on the numbers shows the instruments of before and the time card's button; another tap puts them away. In an exercise the line also names what the autopilot steers to.
- The gear opens the settings at full height; the gear again goes back to the place and the height of before. After a new language the settings are open again, and the gear goes back in the same way. It replaces the Settings tab.

### 6.3 A running exercise

The places and the quick row go; the sheet's lowest height is its handle (27 px). The boat gains about 85 px over M169.

### 6.4 Tests

- `tests/modes.test.ts` (the place of each section, of a loaded exercise and of each mode), `tests/sheet.test.ts` (the heights).
- `scripts/shots-m170.mjs`, in the group of M51, whose check of the five tabs it replaces. The older checks reach the places through `showTab` and `showSection` in `scripts/ui.mjs`.

### 6.5 Done when

Each place opens with one tap and brings its mode; the top line is one row in the four languages at 360 × 640; every step done on the phone leaves the boat a third of the screen, in Russian too; the larger screens are unchanged.

### 6.6 Decided in the M170 PR (recommended; merging accepts it)

1. The bare address opens on Boat on an upright phone, not on Sail as before.
2. The choice between Easy and Realistic is the first section of Sail until M174 takes Realistic lines off the phone.
3. The top line leaves out the heading, the heel, the autopilot (outside an exercise) and the clock; one tap shows them.

## 7. M171: The boat

**Independent review: required** (the sheet, the 3D view's spotlight and the Learn list).

### 7.1 The list

- With Boat open and no entry read, the sheet's lowest height (188 px) shows the head of the list: the search, **Quiz**, and five groups: Lines, Sails, Mast, On deck, Cockpit. A group button lists that group alone, in the registry's order (the most used first); the same button again shows all groups, with the words of wind, sailing and harbour. The search raises the sheet to full height.
- A part of the list that is drawn on the boat now is shown there with its card: the camera goes to it. A word, a picture or a gennaker part still in its bag opens its entry, as before.

### 7.2 The part's card (`src/ui/partCard.ts`)

- In Boat, a tap on a part opens a card in the place of the sheet: kind and the label on board, name, one sentence, **one slider** (`src/ui/oneSlider.ts`, the step bar's), *Show it working*, *Read more*, *Practise with it*. It replaces the small card there; Sail keeps the small card until M174.
- The slider moves the part's own control, or the first one its entry names (`controlOfEntry`): a sail has its sheet. *Practise with it* is the exercise that lists the part in `feelIt`, or the first one done on a phone that works the control (`exerciseWith`).
- The rest of the boat fades until the card closes, whatever is tapped or turned (`stays` in `src/ui/spotlight.ts`). A part tapped on the boat leaves the camera where it is; one chosen in the list brings it there, and × takes it back.
- *Read more* and then Back returns to the card. Tapping another part beside an open entry opens that part's card.

### 7.3 The quiz

`src/ui/findIt.ts` runs on the phone too: the question stands in the place of the top line, the sheet is away. Folding or unfolding ends it.

### 7.4 Tests

- `tests/partCard.test.ts` (what moves, which exercise, the order of a group), `tests/sheet.test.ts` (the height).
- `scripts/shots-m171.mjs`, in the group of M51: the card by a tap and from the list, the ways out of it, the four languages at 360 × 640, a whole quiz.

### 7.5 Done when

Every part drawn on the boat can be tapped or found, seen lit, moved if a line moves it, and read about, with a third of a 360 × 640 screen free for the boat in the four languages; the quiz runs by taps; the larger screens are unchanged.

### 7.6 Decided in the M171 PR (recommended; merging accepts it)

1. With a part's card open the rest of the boat stays pale until the card closes, also while the boat is turned.
2. A sail's card moves the sail with its sheet: the first line its entry names.
3. The parts are in five groups; the words of wind, sailing and harbour show under them when no group is chosen.

## 8. M172: Practise

**Independent review: required** (every way into an exercise on a phone).

### 8.1 The list (`renderPhoneList` in `src/ui/exercisePanel.ts`)

- At the top the exercise to do next: the first one of the boat in use that is not done yet and is done on a phone (`nextOnPhone`), so *First sail* at the start. *Do it* starts it at once, without its card.
- Below, five buttons (Sailing, Wind, Sails, Harbour, Dinghy) and the rows of the chosen group: the title, the number of steps, when it starts if it has a time, done or watched, and at the right **Do it** or **Watch**. A watched one says that doing it needs a larger screen. The summary stands in the exercise's card.
- The dinghy's group is offered on the yacht too, and the yacht's on the dinghy, with the line that the app changes the boat.
- Practise opens at full height, from its button and from a link.

### 8.2 The exercise's card

Before the start a phone shows the card alone: the title, what the learner does (*The right action*), the buttons, and *More about this exercise* with everything else (what you see, the mistake, the kind of controls, the level, the steps, pausing). It stays open while a choice in it is made. The other sections are away until the start.

### 8.3 Tests

- `tests/phoneList.test.ts` (which exercise is on top).
- `scripts/shots-m172.mjs`, in the group of M96: the list, the groups, a watched one, the start, the four languages at 360 × 640, the computer's list. The older checks reach an exercise with `pickExercise` in `scripts/ui.mjs`; `showSection` unfolds the card.

### 8.4 Done when

Every exercise is two taps from the list at most, each row says what the phone offers, nothing is cut in the four languages; the larger screens are unchanged.

### 8.5 Decided in the M172 PR (recommended; merging accepts it)

1. *Do it* at the top of Practise starts the exercise at once, without its card first.
2. A row of the phone's list says done or watched, not the best time; the time stands in the exercise's result.
3. The exercises of the other boat are offered too, with the line that the app changes the boat.

## 9. M173: Watching

**Independent review: required** (every exercise the app plays on a phone; the 3D view's fading). Replaces "part B, phone Watch" of PHASE_CONSOLE_SPEC and closes issue #272.

### 9.1 The screen (`src/ui/watchCard.ts`)

- While the app plays (*Watch it*, *Show me*, *Watch the rest*) a card stands in the place of the sheet and a head in the place of the top line. No control and no step card shows.
- **The head**: "Watching · step 1 of 4" ("Showing · …" for *Show me*), a ✓ once the step is over, and ×. × leads back to the list; after *Show me* it gives the run back to the learner.
- **The words**: what happens in the step and why, in two or three short sentences, the first as the heading. They tell and never ask: `watch` of every step in `content/lang/*/exercises.json`.
- **The buttons**: *Again* (the step from its start), *Pause*, *Next*, *×2*. At the end of a step time stands still until *Next*. *Next* in the middle of a step plays it to its end at once and goes on (`hurry`, called in the frame loop: the same small parts of time, so the run is the same). *×2* is off in a step with a speed of its own. *Show me* has no *Next*.
- A step waits two seconds before it starts, for its words and for the view.
- A mistake, *Now you* and the summary keep their cards.

### 9.2 What stays bright (`src/app/watching.ts`, `watchedParts`)

- From the step's controls (`bar`): a sheet or a furling line lights its line and its sail, a mooring line itself, the windlass the chain and the anchor, the fenders and the gennaker their parts. The rest fades as in *Show it working*; nothing glows (PHASE_CONSOLE_SPEC 13, answer 7).
- The view goes to mooring lines and the anchor (their end at the boat: a line runs far off and under the water), and back afterwards. For a sail it stays where it is.
- A step of steering, engine and thrusters only keeps the whole picture bright: there the boat's way through the harbour is what to look at.
- What is drawn is looked up twice a second: a line lights up once it is thrown.

### 9.3 Tests

- `tests/watching.test.ts`: every step has its words in the four languages, short enough; the heading; what lights up; which step the card speaks of.
- `scripts/shots-m173.mjs`, in the group of M96: the free height, the words, the bright line, *Again*, *Pause*, *Next*, *×2*, ×, *Show me*, the four languages at 360 × 640.
- Gone with the controls: the flashing of a row the app works, *Stop watching* and *Let me try it* on a phone, and their checks in m81, m82 and m93 (the console's stay).

### 9.4 Done when

Every exercise can be watched to its end at 360 × 640 with the boat in more than half the screen, and somebody who has never sailed can say what happened in each step. The larger screens are unchanged.

### 9.5 Decided in the M173 PR (recommended; merging accepts it)

1. × on the watching card ends watching and goes back to the list of exercises.
2. *Next* plays the rest of the step at once and goes on to the next one.
3. On the phone the way over to doing it is offered at the end (*Now do it myself*), not half-way.
4. *Show me* inside an exercise uses the same card, without *Next*.
5. In steps of steering and motoring the whole picture stays bright: what matters there is where the boat goes.
6. Each step waits two seconds before it starts, so the text can be read first.
7. *Pause* also works while *Alone* is watched on the computer.

## 10. M174: Sail and wind

**Independent review: required** (what the phone shows in every free-sailing state; old controls removed).

### 10.1 Sail (`src/ui/sailCard.ts`)

- The sheet is as tall as one card (`setFit` in `src/ui/sheet.ts`), without a handle: two buttons, **Port 10°** and **Starboard 10°**; one slider; and the buttons that choose what it moves: **Mainsheet**, **Jib sheet**, **Wind**. A sheet tapped on the boat comes to the front.
- A turn is the autopilot's (`turnBy`): it takes the wheel if nobody has it, so she keeps the new course.
- **Wind**: four strengths, 8, 14, 19 and 25 kn (`PHONE_WINDS` in `src/model/wind.ts`: forces 3 to 6), and where it comes from, in words from the bow, turned by 10°. A wind that follows a clock becomes steady when one is chosen. The wind in the top line leads here.
- **The dinghy** has no autopilot: Tiller, Mainsheet, Where you sit, Wind.
- The bare address opens a phone on open practice water, not in the marina.

### 10.2 What needs a larger screen

In the marina or a bay, with the engine running, the gennaker rigged or both sails rolled away (`needsLargerScreen`), the card says where the engine, thrusters, anchor and mooring lines are and offers *Sail on open water* (`openWater`). A phone folded in the middle of it keeps the boat as she is until that button is tapped.

### 10.3 Gone from the phone

- **Realistic lines** (`src/app/phoneLimits.ts`): a link or folding turns them into simple ones and Sail says so; unfolding brings them back, after the exercise if one runs. An exercise opens with simple lines and its card has no choice of them; a Realistic run folded in the middle can only be watched on.
- **A goal** (Sail to) stays for the unfolded phone, but the dotted way, the flag and the captain are not shown, and Sail says where they are.
- The full map, the choice of your own speed of time (a step of waiting still runs fast by itself), the button of the alerts, Sail to, the choice of area, the status: a button that led there is hidden, and the settings say where it all is.
- The small map shows only in a step with a buoy or a place, and a tap does not open the full one.
- The small card of a tapped part in Sail.
- The code only the phone used: the drawings of the four stations, the Helm station, the winch handle's drawing, the quick row's sliders and thrusters, with their texts and styles, and the browser checks of them. The console's own line blocks, wheel and engine stay as they are, and so do all rules of the model.

### 10.4 Tests

- `tests/phoneSail.test.ts` (the winds, a turn, what needs a larger screen, what is switched off and comes back), `tests/modes.test.ts`.
- `scripts/shots-m174.mjs`, in the group of M51: the free height, a turn, the winds, the links to what is left out, the four languages at 360 × 640, the dinghy, the small map.
- Older checks of these controls on a phone run on the console, or went with the controls (the groups m4b, m4c, m35, m48 and m82: the four stations, the list of lines and the Realistic rows of the step bar). PT-06 (little rope near the centreline, much further out) keeps its unit tests.

### 10.5 Done when

She can be turned, trimmed and given another wind with one thumb while more than a third of a 360 × 640 screen is hers; no link leads to a control the phone does not have; the larger screens are unchanged.

### 10.6 Decided in the M174 PR (recommended; merging accepts it)

1. Four wind strengths, 8, 14, 19 and 25 knots: each feels clearly different and one tap sets it.
2. A phone opens on open practice water: the marina needs the engine and the thrusters. A computer still opens on the real map round Trogir.
3. A part tapped in Sail shows no card: *Boat* explains the parts, and a card would cover her.
4. A goal is kept but not shown; Realistic lines come back when the phone is unfolded, after a running exercise if there is one.
5. A gennaker that is rigged counts as something for a larger screen; *Sail on open water* stows it.
6. The step bar's Realistic rows stayed in the code though no phone reached them; a later clean-up took them out. The list of lines stays: a phone still reaches it through an exercise's *All controls*.
