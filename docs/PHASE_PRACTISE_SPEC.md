# Desktop, stage 2: practise until it sticks (M143–M148)

Planned on 2026-12-24 with [stage 1](PHASE_DESKTOP_SPEC.md) and drawn in the same mockups (private to the owner). The owner wrote in chat on 2026-12-25: "Start now". What is built is written here.

## 0. How to use this spec

- Six milestones, built in order, **one PR each**, titled `M<N>: <name>` (names in section 5), each saying `Closes #<n>` for its issue. A milestone's section is written before it is built and arrives in its own PR; merging the PR accepts it.
- Read sections 0–5, then your milestone's section. General rules are in CLAUDE.md. Numbers are final unless marked **tunable**.
- **The phone layout does not change.** A phone check that fails is a bug of the milestone.
- `src/model` may gain pure functions; no formula of the sailing model changes. Every PHYSICS_TRUTHS test keeps passing untouched.
- English strings are final; German, Norwegian and Russian are drafts by the builder, never shown as reviewed. After changing them run `npm run review-doc -- de`, `-- no`, `-- ru`.

## 1. Goal and scope

**Goal.** The learner sees the small thing that matters large enough to read, can take back the last mistake and try it again at once, sees whether the second try was better, and always knows what to do next.

**Out of scope:** the upright phone's layout; an account, points or a ranking; sending anything off the learner's computer; new lessons.

## 2. Conventions

- Console layout and look: PHASE_CONSOLE_SPEC sections 2 and 3, with the `--console-*` colours. Sizes, teaching switches and keys: PHASE_DESKTOP_SPEC 2. Keys taken on the console since then: V (M143), B (M145).
- What a new picture or line says about the boat comes from the same functions as the rest of the screen, never from a second judgement.

## 3. Shared helpers

| Need | Use |
|---|---|
| Flapping, good or stalled, and the telltales | `sailTrim` (`src/model/trim.ts`) |
| What to do with a sheet | `sheetNow` (`src/ui/trimAdvice.ts`), the sails strip's word |
| What the anchor does, in one word | `anchorLine` (`src/app/closeUp.ts`) |
| Our berth, and where the boat lies in it | `berthFrame`, `pointInBerth` (`src/app/closeUp.ts`) |
| The learner's own choice for a teaching picture | `teachingChoice`, `setTeaching` (`src/app/teaching.ts`) |
| The close-up window in a browser check | `openPage(…, { closeUp: true })`; closed for every other check, because it stands in the corner they tap |

## 4. Common mistakes

- A second WebGL canvas or renderer for a small picture: it loads every shape and texture twice. Draw with a second camera on the one canvas and copy (6.4).
- Judging the wind's side from the curve of a flapping sail: it curves to both sides in turn. Ask the apparent wind (6.5).

## 5. Milestones

| M | Name | Issue | Needs | Review | In one line |
|---|---|---|---|---|---|
| M143 | Close-up window | #399 | M142 | required | A small second picture: the telltales, or the berth from above |
| M144 | Close-up of anchor and winch | #400 | M143 | required | The same window under water at anchor, and on the winch in Realistic |
| M145 | Rewind | #401 | M143 | required | The last two minutes on a rail; sail on from any moment |
| M146 | Ghost boat | #402 | M145 | required | The last try sails beside her as a see-through boat; marks on the rail |
| M147 | Your course | #403 | – | not needed | One page with all exercises in six stages and one Continue button |
| M148 | Find it on the boat | #404 | M147 | required | A one-minute quiz on names, and what is worth repeating |

## 6. M143: Close-up window

**Independent review: required** (a second picture in the 3D view, the camera, and lines that tell a learner what to do). PR: `Closes #399`.

### 6.1 What the learner gets

A small window at the top right of the view, on a computer, a tablet held sideways and an unfolded foldable. It shows by itself what matters now:

| When | Picture | Line under it |
|---|---|---|
| A sail is set | The middle pair of telltales (short ribbons that show the wind on each side of the sail) of the jib or the mainsail | What the ribbons do and what to do about it |
| In a marina near her berth, under engine or with no sail set | The berth from above, the quay at the left, outlined in yellow until she is in it, then a white line from the stern to the quay | "2.4 m from the stern to the quay" |
| None of these (since M144 also: no anchor out, section 7) | No window; its button is dimmed, and a click on it says why | – |

- **Which sail:** the one whose sheet was worked last. At first a sail that flaps, is stalled or torn, the jib before the mainsail. Two tabs choose by hand; the choice holds until a sheet moves.
- **Changing places:** a click on the picture (or ⇄) puts the close-up into the large view and the whole boat into the window. A second click, or choosing any view, brings all back.
- **Open or closed:** it opens by itself in Easy and in every exercise. Once the learner has closed or opened it, that choice holds, one for Easy and one for Realistic, on this device. The button beside the camera's, the key **V**, × and a switch in Settings do the same.

### 6.2 What it says about a sail (`telltaleLine`, `src/app/closeUp.ts`)

The ribbons are the pair at 50 % of the sail's height, from `sailTrim`. **What to do comes from the sails strip** (`sheetNow`, the green zones of stage 1), never from the ribbons alone: from a beam reach on the ribbon behind the sail hangs at the best setting too, and "ease" would then be wrong or impossible. Tested on seven courses against the strip's own words.

| Says | The strip | The ribbons | The line |
|---|---|---|---|
| `good`, `edge`, `hangs` | Good | both stream; the near one lifts; the far one hangs | leave the sheet; no looser; the best it can do here |
| `lifting`, `loose` | Flaps, Too loose | the near one lifts, or not | pull the sheet in |
| `stalled`, `tight` | Too tight | the far one hangs, or not | ease the sheet |
| `heels`, `noGo` | Heels too far; turn away | – | ease the sheet; turn away from the wind |
| `flutters`, `drops`, `partly` | gives no advice (an exercise, Realistic without the green zones) | lifts; hangs; hangs only at another height | only what the ribbons show: the step says what to do |
| `pushed`, `blanketed`, `torn` | the same | none | says so |

"Near" is the windward side: the picture is always taken from there. Sources: PHYSICS_TRUTHS source 14 and the telltale rules of Phase 2.

### 6.3 Where it stands (`closeUpPlace`, `src/ui/closeUpWindow.ts`)

27 % of the view's width, between 240 and 400 px (times the size factor), at the right edge. Under what stands at the top of that column (step card, Attention), over what stands at the bottom (an open drawer, a card). Without room for a picture of 120 px it is not there; when even an empty column is too low, its button is not either.

### 6.4 How it is drawn (`src/render3d/closeUp.ts`)

- A second camera draws into a corner of the view's own canvas just before the large picture is drawn over it, and that corner is copied into the window. One scene, one set of textures; shadows are not worked out again and the sea's mirror is off.
- Cost: about 26 draw calls for a telltale picture and 130 to 170 for a berth. Pace: 30 pictures a second; 10 when a frame takes more than 24 ms, 4 when it takes more than 50 ms (`SCENE.closeUp`, **tunable**).
- Telltales: from 4.2 m off the sail on the windward side. The ribbon on the far side shines through the cloth, as on a real sail. The ropes are left out there: they are drawn thick enough to be seen from afar and would stand before the ribbons.
- Berth: from 60 m up, and nothing above 12 m is drawn, so masts do not cover the decks.

### 6.5 Two faults found on the way

- A flapping sail showed the lifting ribbon on whichever side it bulged to, so on the wrong side about every second moment. The wind's side now decides, and keeps its side while she points within 8° of the wind.
- The word at the keel's arrow of "Why?" (M142) showed a whole sentence, because its text stood under a name used twice in the language files. A test now refuses a name that stands twice.

### 6.6 Tests and done when

- Unit (`tests/closeUp.test.ts`): the line against the strip and the ribbons; which sail, which berth; stern to quay; open or closed; where the window stands; the ribbons' sides on a flapping sail; no name twice in a language file.
- Browser (group m103): it opens by itself, is drawn, covers nothing, follows the sheet, changes places and back, stays closed after a reload; the berth in Trogir; an exercise on the foldable and in a window of 1152 × 500; nothing on the phone.
- Done when the checklist in WORKFLOW passes.

### 6.7 Decided in the M143 PR (recommended; merging accepts it)

- The window opens by itself in Easy and in every exercise, also in Realistic; once the learner has chosen, that holds.
- The advice is the sails strip's, and in an exercise there is none (6.2).
- In a harbour the berth comes before the sails while the engine runs or no sail is set.

## 7. M144: Close-up of anchor and winch

**Independent review: required** (what the anchor does is said in words, and the 3D view draws a picture under water). PR: `Closes #400`.

### 7.1 What the learner gets

The window of M143 shows two more things:

| When | Picture | Line under it |
|---|---|---|
| The anchor is out | The anchor and the last metres of its chain, seen from the side under water, on a bottom coloured by its kind (sand, mud, weed, rock) | How far it still has to go down, or what it does (7.2) |
| Realistic ropes, at Port or Starboard, a rope on that winch | The winch from above and outboard, so that the captain's arm is never before it: the rope from its clutch, round the drum and off it | Which rope, how many turns, and the winch's own word ("Held by the winch.") |

- **What comes first:** the berth, then the anchor, then the winch **while it is worked (a rope, a turn or the self-tailer changed, the button, the handle, a rope that moves) and 6 s longer**, then the sails (6.1). With the berth or the anchor the sails are not offered: she is not being trimmed. Everything else that could be shown has a tab, and a choice by hand holds until the window would change by itself, or a sheet moves while it shows a sail by itself.
- The anchor's picture does not change places with the view: the large view has no camera under water, and the hand could turn it out of the water. The winch's does.
- In Realistic the window still opens only when the learner opens it, or in an exercise.

### 7.2 What it says about the anchor (`anchorLine`, `src/app/closeUp.ts`)

From the anchor's own state and pull (`src/model/anchor.ts`), no second judgement: PT-31, PT-54, PT-55 and PT-57.

| Says | When | The line |
|---|---|---|
| `hanging` | not at the bottom yet | the metres above the bottom |
| `rock` | on bare rock, not set | the anchor cannot dig in here |
| `lies` | on the bottom, not set | has not dug in yet |
| `digging` | slides, not set yet or within its first 2 m | slides over the bottom until it digs in |
| `drags` | slides farther after it was set, or slides while the anchor alarm is on (once it has stopped, an alarm not yet silenced does not count) | does not hold |
| `lifts` | set, and the pull lifts the chain all the way to the anchor (`chainLifted`) | holds, but the pull lifts all its chain |
| `holds` | set | the chain lies on the bottom and pulls it flat |

What to do about it (more chain, astern) stays with the anchor's card in the harbour drawer.

### 7.3 How it is drawn

- **Under water** (`underWater` in `scene.ts`): for this one picture the sea's surface, the sky and the far land are hidden, and the haze is the colour of water. All is put back before the large picture.
- **In deep water** the picture is at most 10 m high and stays with the anchor; the bottom comes into it on the way down.
- **The bottom** (`showGround` in `anchorChain.ts`): the large view colours the seabed as seen through the water and draws it coarsely. Under the anchor lies a piece of its own, tilted as the bottom is there; its ripples are fixed to the map, so a dragging anchor is seen to slide over them. The chain lies on it, and an anchor that is set has its point in the ground.
- **The winch:** ropes are drawn thicker the farther the main camera is away, so they can be seen. Within 1.3 m of the winch in the window they keep their own thickness (`RopeView.closeUp`).

### 7.4 Tests and done when

- Unit (`tests/closeUp.test.ts`): the order, the tabs and the 6 seconds; no winch in Easy, at the wheel or without a rope; every word of 7.2; from which length of chain it is lifted; the metres of a hanging anchor.
- Browser (group m103): the anchor on sand is drawn and holds; the winch by its tab, changed with the view and back.
- Done when the checklist in WORKFLOW passes.

## 8. M145: Rewind

**Independent review: required** (it replaces the whole state, also in the middle of an exercise). PR: `Closes #401`.

### 8.1 What the learner gets

- **A button with an arrow that turns back**, beside Pause (key **B**). It stops the time and shows her ten seconds ago; every further press of B goes ten seconds farther.
- **A bar over the last two minutes** under it: drag the dot, and the whole screen shows that moment (boat, sails, ropes, instruments, map, clock, step of the exercise). **Sail on from here** (or Space, or Resume) runs on from it; **Back to now** (or Escape, or the button again) leaves everything as it was.
- **After a mistake** an orange button stands beside it for 30 seconds: "10 s before the accidental gybe". One click shows her there, with time standing still, so that there is time to think; the next one sails on. Mistakes are: an accidental gybe, a round-up, a capsize (dinghy), a bump that is more than a soft touch, and what an exercise calls a mistake.
- While she looks, a rope or the wheel can already be moved: she sails on with it.

### 8.2 How it works (`src/app/rewind.ts`)

- The app's state is never changed in place, so a moment is only a reference to it. One every half second of the app's own time, 120 seconds of them; nothing is stored on the device or sent.
- Showing a moment loads its state with Pause on (`rewound`). The learner's own settings, camera, chosen part and Learn entry stay as they are now. **All that belongs to the boat goes back**, the wind's pattern and the clock too: the same steering gives the same way again (tested).
- **What a hand held is let go**: a thruster, the windlass, a winch's button, the handle, a rope by hand. At another moment nobody holds it, so nobody would stop it.
- What was undone also leaves the Attention list; its numbers go on, so a new message counts as new.
- **One story only:** another place, a link, Reset, held still, another ropes mode, starting or stopping an exercise and "Back" to a step's start forget the moments before.
- Tunable: `REWIND`.

### 8.3 In an exercise

- The step is the one of then. **The clock of the run and its log go on**, exactly as with "Back" to a step's start (PHASE10_SPEC 7.3): the summary keeps the mistake and says "Went back 14 s to try again". A star is given as before: going back is practice, not help.
- The picture of the run (M164) leaves out the way that was taken back.
- Not possible while the app shows the exercise, before Start, after the end, and in an exercise sailed Alone, which has no Pause either (PHASE10_SPEC 11.3).

### 8.4 Where it stands

In the column of the time widget, under it, never over the step card or the close-up window. In a window lower than 720 px without its line of help. The orange button stands beside the time widget from 1400 px on, else under it; in a low window the warnings move down for it. On the console only.

### 8.5 Tests and done when

- Unit (`tests/rewind.test.ts`): a moment is exactly what she was, and sailing on repeats the way; Back to now changes nothing; two minutes and no more; ten seconds before a gybe, and no gybe with the wheel turned; the offer ends; Pause let go; what ends a story; in an exercise the step, the clock, the log, the picture of the run, and when it is not possible.
- Browser (group m101): the button, the bar, B, Space and Escape; the click after a gybe; beside the step card on the foldable; a window of 1152 × 500; nothing on the phone.
- Done when the checklist in WORKFLOW passes.

## 9. M146: Ghost boat

**Independent review: required** (what the learner is told about the trim, and what is drawn every frame). PR: `Closes #402`.

### 9.1 What the learner gets

- **The last try sails beside her.** After sailing on from an earlier moment, the way that was taken back is sailed once more by a see-through boat: same place, same sails, same speed as then. "Last try: 19 m behind" stands at it, and × takes it away. What the change was worth is seen, not told.
- **Marks on the bar.** Dots on the last two minutes with a few words: "Good trim", "Mainsheet too tight", "Jib sheet too loose", "Heels too far", "Tack", "Gybe", and the mistakes of 8.1. A click on the words goes there.

### 9.2 The see-through boat (`src/app/ghost.ts`, `src/render3d/ghostBoat.ts`)

- The last try is the moments after the one she sails on from, up to the now that was left. It runs on the app's time, so both boats are always at the same second; between two moments its place, its heading, its heel and its movement on the waves are interpolated.
- **As long as nothing is done differently both are in one place**: the boat comes in between 3 and 12 m apart (tunable: `GHOST`), and its words with it. "Behind" and "ahead" are measured along her own course; when it lies more to the side, "beside you".
- After its last moment it holds its course and speed for 4 seconds and fades in 4 more, so that the metres stay a fair comparison to the end. Farther than 400 m away it is not shown. Another rewind makes a new last try; what ends a story (8.2) ends it too.
- Drawn as a second boat of the big shapes only (hull, deck, coachroof, cockpit, sprayhood, mast, boom, sails with the gennaker), pale, without shadow, nothing of it under the water. It is built when it is first needed. It is no part of the boat: nothing points at it or names it.
- Its words stand at it, clear of the cards; while it is out of the picture they rest under the time widget. Not on the map and not beside the arrows of "Why?".

### 9.3 The marks (`src/app/rewindMarks.ts`)

- About a sheet they say what the sails strip said at that moment (`sheetNow`, PHASE_DESKTOP_SPEC 7), in the words of the run's picture (M164). So there are none in an exercise, none while the green zones are off and none about a torn sail; and in too much wind the mark is "Heels too far", not a sheet that is too tight.
- A stretch counts from 4 seconds on. "Good trim" is marked where a wrong trim became good, not when it was good all along; moments of which nothing could be said do not count.
- Where there is no room for all words, those about what went wrong come first; the dot stays, and with the bar's dot on it the title says its words. In a window lower than 720 px there are only the dots.

### 9.4 Tests and done when

- Unit (`tests/ghost.test.ts`): none before going back and none while looking; it sails exactly the way that was taken back; eased sails lose against it; its end and ×; what ends the story; behind, ahead and beside; where marks begin, what is none, and that a gybe that was taken back is off the bar.
- Browser (group m101): the words on the bar and the click on them in two window sizes; out of sight at first, then behind the better trimmed boat; its words cover nothing; ×.
- Done when the checklist in WORKFLOW passes.

## 10. M147: Your course

**Independent review: not needed.** PR: `Closes #403`.

### 10.1 What the learner gets

- **One page over the whole window** with all exercises in six stages, a tick at what is done, a bar for each stage and "7 of 27 exercises done". On top the next exercise with one large button, **Continue**, which starts it at once. A click on any other exercise opens its card, as from the list.
- **Ways in:** at the top of Exercises "Continue: Getting out of irons" and "Your course: 7 of 27 done"; and the welcome card (Settings → About shows it again), which says how to go on once something was sailed. **Ways out:** Back to the boat, or Escape. Time stands still behind the page.

### 10.2 The order (`content/exercises/course.json`, `src/model/course.ts`)

| Stage | Exercises |
|---|---|
| 1 Know the boat | First sail; Trim through the points of sail |
| 2 First steps in the dinghy | Go and stop; Tack; Gybe; Capsize and right her |
| 3 Sail the yacht | Tacking; Getting out of irons; Gybing; Weather helm; Setting the sails; Furling the sails |
| 4 Read the wind | Gusts; Header and lift; Too much wind; The afternoon maestral; A bura is coming |
| 5 Harbour and anchor | Leaving the berth; Turning in her own length; Entering stern-to; Mooring buoy; Line ashore; Stern-to on your own anchor; A night at anchor |
| 6 The big light sail | Rig and hoist the gennaker; Gybe it; Take it down |

- Every exercise is in exactly one stage (tested). The mockup's first stage also had short tours of the boat; they are not in the app, and new lessons are outside this phase. The quiz of M148 is a card of its own at the top of the page.
- **Next** is the exercise opened last while it is not done; else the first after it that is not done; at the end those left out on the way. So a learner who leaves out the dinghy is not sent back to it every time.
- Setting and furling the sails come late in stage 3 although a day at sea begins with them: they are sailed with Realistic lines (winches and clutches).
- Done means done in any way, also as "Once more, by yourself" (M163). Watching is not doing.
- The button "Next: …" under the picture of a run (M164) follows the same order on the console, without a change of boat.

### 10.3 Two boats

An exercise of the other boat loads the app again with that boat (the page and the drawer say so before); "Back to sailing" in the menu brings back the boat and the waters she came from.

### 10.4 What is kept

The exercise opened last, on this device only (`sail-learn.lastExercise`), beside the ticks that were kept before. Without storage the course begins at the start.

### 10.5 Tests and done when

- Unit (`tests/course.test.ts`): every exercise once; what comes next at the start, in the middle, after an exercise left out and at the end; ticks from before this page; own tries.
- Browser (group m85): the page fresh and with ticks in three window sizes; Escape and the time; Continue starts the exercise; the dinghy and back; the welcome; nothing new on the phone. A part of the full set may now take 1300 s instead of 1250, so that it still fits 20 jobs.
- Done when the checklist in WORKFLOW passes.

## 11. M148: Find it on the boat

**Independent review: required.** PR: `Closes #404`.

### 11.1 The quiz

- A card at the top of Your course starts it. The question card stands at the top right of the view, beside the boat: "Find it on the boat, 1 of 8", the name, and a hint to click it. Eight names, about a minute. Time stands still and runs on afterwards.
- **A click on the boat answers.** Right: the card says what the part does. Wrong: it says what was clicked, gives the short explanation as a hint, and asks once more. After the second wrong click, or with **Show me**, the camera flies there and the rest fades. The sea, the land and the sky are no answer; turning and zooming work as always.
- Nothing else tells the name: the label beside the mouse (M141), the names in the 3D view, the close-up window and the part's card are away during the quiz, and the lines in the panel light nothing on the boat.
- The end: "6 of 8 at the first click", and the names to repeat.
- Ends with × or Escape, and when an exercise, the map or the phone layout opens. A running exercise is left when the quiz starts.
- Desktop, a tablet held sideways and the unfolded foldable, as the page of the course.

### 11.2 The names (`content/exercises/find-it.json`, `src/model/findIt.ts`)

- The yacht and the dinghy have a list each, most needed first. Only names with an entry in the dictionary and a part that can be clicked (tested).
- One name can have several right parts: any winch is a winch; the blocks of the mainsheet count as the mainsheet.
- A part that is not drawn now is not asked for (a mainsail rolled into the mast).
- **Which eight:** those missed last time, then those never asked, then those asked longest ago; mixed. A name counts as found only at the first click.

### 11.3 Worth repeating (`src/app/practiceMemory.ts`)

- A second card at the top of the page names what went wrong most often in the exercises, from the second time on, with a button that starts that exercise: "Tacking: stopping head to wind, 2 times".
- A run sailed to its end without a mistake clears its exercise: it is learned. What the app plays (the captain, a picture of a run) and looking back over the last two minutes (M145) count nothing.
- Without such a mistake the card says what it is for.

### 11.4 What is kept

The names (`sail-learn.names`) and the mistakes (`sail-learn.mistakes`), on this device only. Without storage the quiz works and starts fresh each time.

### 11.5 Tests and done when

- Unit (`tests/findIt.test.ts`): every name has its entry and its part; right and wrong; which eight come; what is worth repeating, cleared and counted once; junk in the storage.
- Browser (group m85): a whole round with the mouse; nothing tells the name; Escape; both cards on the page; a mainsail rolled in is not asked for.
- Done when the checklist in WORKFLOW passes.
