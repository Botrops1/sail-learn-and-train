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

- Console layout and look: PHASE_CONSOLE_SPEC sections 2 and 3, with the `--console-*` colours. Sizes, teaching switches and keys: PHASE_DESKTOP_SPEC 2. Keys taken on the console since then: V (M143).
- What a new picture or line says about the boat comes from the same functions as the rest of the screen, never from a second judgement.

## 3. Shared helpers

| Need | Use |
|---|---|
| Flapping, good or stalled, and the telltales | `sailTrim` (`src/model/trim.ts`) |
| What to do with a sheet | `sheetNow` (`src/ui/trimAdvice.ts`), the sails strip's word |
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
| Neither | No window; its button is dimmed, and a click on it says why | – |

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
