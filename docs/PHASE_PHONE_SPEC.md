# The upright phone: Boat, Practise, Sail (M169 onwards)

Planned on 2026-12-29. The owner asked in chat for a review of the upright phone and "rework of interface for best usability and features fitting limited smartphone screen space. E.g. full size complex controls and long exercises with many controls do not fit well. Let's keep smartphone version on what brings best value on the screen". The review came with mockups; the owner chose **option A**: exercises with one control at a time, the harbour ones watched, simple free sailing, in six pull requests.

## 0. How to use this spec

- One PR per milestone, titled `M<N>: <name>` (section 4), built in order; each starts after the one before is merged. M152–M156 belong to the day out plan.
- Read sections 0–4, then your milestone's section. The sections of M171–M174 arrive in their own PRs; section 4 says what each must do. General rules are in CLAUDE.md.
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
