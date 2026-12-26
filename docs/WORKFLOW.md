# Workflow: building the app in the Claude project

For the owner. How to get things built in the Claude project "Sail, Learn and Train", and how to check the result without sailing knowledge.

Live site (the latest release): **https://botrops1.github.io/sail-learn-and-train/**. What is merged into `main` but not released yet: `https://botrops1.github.io/sail-learn-and-train/next/`.

Not sure what to do next? Ask in the project chat: **"What is waiting on me?"**

**Desktop first:** try things in a computer window first, then on a tablet held sideways or the unfolded foldable. The upright phone layout stays as it is unless you ask for a change.

Each open pull request (PR) also has its own **preview** at `https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/` (`<N>` = the PR number). A bot comment on the PR carries the link and is updated on every push; the preview is deleted when the PR is merged or closed. Test there **before** merging.

## 1. One-time setup

1. **GitHub Pages** (done): Settings → Pages → Deploy from a branch → `gh-pages`, `/ (root)`.
2. **The Claude project** (done): it has the repository `Botrops1/sail-learn-and-train` and your project instructions.
3. **Two GitHub settings** (about 3 minutes, on github.com in a computer's browser):
   - **Merge only when the checks pass:** Settings → Branches → Add branch protection rule (or "Add classic branch protection rule") → Branch name pattern `main` → tick **Require status checks to pass before merging** → in the search box add `check` and `browser-checks` → **Create**. The Merge button then stays grey while a check is red or still running.
   - **Tidy branches:** Settings → General → Pull Requests → tick **Automatically delete head branches**.

## 2. The loop for each milestone

1. Say in the project chat what you want: "build M137", or describe it in your own words. A thread takes it over and shows its steps.
2. Wait. Claude builds and tests, then has the work **reviewed by a second, independent Claude** and fixes everything the review marks "should fix". Then it opens a PR, tells you in the thread, and stays with the PR until you merge it. You can close the app meanwhile.
3. In the PR (github.com or the GitHub app): read "What changed", check that CI is green (`check`, `browser-checks`, `preview`).
   **The review is the PR's first comment**: each finding, and under it what was fixed. You do not have to start anything. If you disagree with a fix, say e.g. "undo review fix 2". For a risky PR you can ask for a second opinion.
4. Open the preview from the bot comment, on a computer first. Check that the **version in Settings → About** matches the PR's latest commit (first 7 characters, PR → Commits).
5. Go through the checklist links in the PR description. Tick what works.
6. **Answer and report problems in the thread or as a comment on the PR**, whichever is easier: your answers to the questions, any review fix to undo, and anything you found. Every question has a recommendation, so "accept all" is a valid answer, or "accept all except 2: …". For a bug, use the template in 3.2. The recommended answers are already recorded, so if everything works you just merge: **merging means "accept all"**. If nobody reacts to a comment on an old PR, ask in the project chat to pick up that PR.
7. Test again on the updated preview (the reply names the new version in Settings → About).
8. **Merge** when the preview works and CI is green. About 2 minutes later the newest work is at `https://botrops1.github.io/sail-learn-and-train/next/` and the preview is removed. The normal address changes only when you publish a release (below).

**CI on a PR** (from M83): the browser checks run the smaller PR set (about 15 minutes); a PR that only changes documents runs none. The full set runs every night on `main` and before every release.

An issue called *Nightly checks failed* means the full checks found a problem on `main` overnight. Write in the project chat: "Fix the nightly checks", with the link of the issue. An issue called *Flaky check: …* means a check failed once and passed when run again; it needs no action from you, the next thread that meets it fixes it.

**One milestone at a time.** Two milestones in parallel edit the same files, and then someone has to sort out the overlap. A planning or review thread next to the milestone is fine. Do not start a milestone in a separate Code session while a project thread is building it.

**How to publish a release** (M84). Do this on github.com in a browser (the GitHub app may not show the button): Actions → **Release** → Run workflow → branch `main`, version without the v (e.g. `0.9.0`; the rule is in CONTRIBUTING: `0.9.0` quiet beta, `1.0.0` announcement day, `1.x.0` features, `1.x.y` fixes only) → Run. It takes about 35 minutes (the full checks run first, about 30 minutes, then the publish). When it is green: the live site shows the new version in Settings → About, and Releases lists it with its notes and a `.zip` of the site. If only the last step ("Create the release") fails, run it again with the same version. If a version number already exists, the run stops at once and says so. Do not merge anything while it runs (about 35 minutes): in the rare case that a merge lands while a "Deploy next" is still running, GitHub cancels the waiting Release. If it shows **Cancelled**, nothing was published; run it again with the same version.

If a merge breaks the site, only `/next/` is broken (the live site changes only with a release). Open the merged PR in the GitHub app and tap **Revert**. That creates a PR that undoes it; merge that. If a bad *release* reached the live site, revert the PR the same way, merge it, then run **Release** again with the next number (e.g. `0.9.1`): an old version number cannot be published again, because its tag already exists.

## 3. What to say, and templates

### 3.1 What to say in the project chat

| You want | Say | Claude follows |
|---|---|---|
| A milestone built | "Build M137" | the `milestone` skill |
| Something new planned | Describe it, or name the issue. Claude asks its questions first (each with a recommendation), then writes the plan in a PR that only changes documents. For a redesign you see mockups first. "Go ahead without my review" skips the separate plan PR | the `plan` skill |
| A bug fixed | What happened, and the link from Settings → Share. A problem on a PR's preview: say it in that PR's thread | the `bug` skill |
| A second opinion on a PR | "Review PR 380 again". Optional: every milestone is already reviewed before its PR opens | the `review` skill |
| To know where things stand | "What is waiting on me?" | (no skill) |

The skills are files in `.claude/skills/` in the repository; Claude can change them if you ask. In a separate Code session on this repository they still work as commands (`/milestone 137`, `/plan issue 26`, `/bug …`, `/review 32`), for example when the project is not available.

### 3.2 Bug report (in the project chat, in the PR's thread, or as a PR comment)

```
<Computer, tablet or phone: model, browser, window full or small>, version in Settings → About <hash>.
Link that shows it: <copy link from Settings → Share>
What I did: ...
What I expected: ...
What I saw: ...
```

### 3.3 Ask instead of build

When you are not sure whether something is right (for example "should the boom go that high?"), ask in the project chat or on the PR: "Explain in plain words why the boom does X in this link, and which rule in PHYSICS_TRUTHS covers it. Do not change code." It is cheaper than a fix and you learn sailing on the way.

## 4. Model and effort

You can say in the project chat which model or effort a piece of work should use. What has worked here:

| Work | Model | Effort |
|---|---|---|
| Planning | Opus | high: every gap in a plan becomes a builder's guess |
| Building a milestone | Opus | low (trial, 2026-12), high for difficult ones |
| A second opinion on a PR | Opus | medium |
| A bug, small document changes | Sonnet | medium |

The review before a PR picks its own model (Opus, medium, for milestones the spec marks "review required"; Sonnet, medium, for the others): nothing to set. Typed as a command in a separate Code session, a skill sets its own model and effort.

**What costs the most is a long conversation**: every step re-reads everything said so far, and all threads share your plan's limits with your normal chats. So one thread per piece of work, and a new one for something unrelated. `.claude/settings.json` lets a Code session on this repository summarise its history at about 750,000 tokens. If you have corrected a thread twice on the same problem and it still gets it wrong, stop: ask in the project chat for a new thread and describe the problem once, completely (what you did, what you saw, what you expected, the Share link).

## 5. Checklists (what to look for)

Test links set the app to a known state. Base: the PR's preview, `https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/` (the links below use the live site; the same `?…` part works after the preview address). Parameters: `wd` wind from (°, + = starboard), `ws` wind speed (kn), `ms` mainsheet, `js` jib sheet, `vg` vang, `tl` topping lift, `mf` mainsail out, `jf` jib out (all %), `cam` camera. Since M4a also `rd` wheel (° of rudder, + = to starboard), `sel` the selected rope or part, `jr` how far the jib is out when the sheet was hauled against a furled jib (written by Share), `lg=0` legend hidden. Since M4b also `mode=realistic`, `st` the station (`starboard`, `helm`), `co` the open clutches (e.g. `co=a5` = Genoa sheet), `wp` / `wsb` the rope on the port / starboard winch (e.g. `wsb=a5.3.t` = Genoa sheet, 3 turns, tail in the self-tailer). Since M4c also `st=mast`, `hd` where the winch handle is (`c` = you carry it, and your hand is full: no rope can be worked, `mast.w` = in the gearbox socket, `starboard.w` = in the starboard winch, `port.s` = lying at Port, where it starts), `gb=in` the gearbox switch. Since M5 also `lb=0` labels in 3D off (they are on by default).

The checklists of merged milestones (M0 to M148, M134 and M135 with them) are in [`archive/CHECKLISTS.md`](archive/CHECKLISTS.md). A milestone that is not built yet has its checklist here, under a "Checklists" heading, once its phase is planned; the PR of the phase part's sign-off milestone moves the earlier ones to the archive, and the next planning PR moves the last.

### Checklists

Desktop, stage 3: a day out from Trogir ([PHASE_DAYOUT_SPEC](PHASE_DAYOUT_SPEC.md)). **Not for a phone**: open these links on a computer, a tablet held sideways or the unfolded foldable.

#### M149: A day out from Trogir

- [ ] The way in: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir — click Sail to: the first button is "A day out from Trogir". Click it: a card at the right tells what comes first, with a green button.
- [ ] Out of the marina: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&day=leave — click Leave the berth and do what the captain says until the anchor holds. It takes about fifteen minutes; time runs fast while he asks for nothing. Then the card tells about lunch.
- [ ] Lunch: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&day=lunch — click the green button: in a few seconds it is 12:30, the wind is there, and the card tells about the way to Šolta (an island).
- [ ] The anchor up: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&day=sail — click Anchor up: he has you start the engine, go slowly towards the anchor and hold "Chain in" (in Harbour gear, which is orange). When the anchor is up he asks for the sails.
- [ ] The night: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&day=night — click the green button: it gets light, the boat has swung round with the wind from the land, and the card says good morning.
- [ ] Without the fast time: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&day=leave — after Leave the berth take the tick away in the small strip at the right: time stays at ×1.

#### M150: What went well on the way

- [ ] After lunch: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&day=lunch — click the green button and wait a few seconds: under the plan the next card says "How it went", with a green tick for the anchor.
- [ ] The tick: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&day=lunch — after the check above click Sail to and "Start with one part of the day": Lunch at anchor has a tick.
- [ ] Out of the marina: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&day=leave — sail this part to its end (about fifteen minutes): the card tells how leaving the berth and anchoring went, and how many miles it was.
- [ ] Something went wrong: open the link above again, click Leave the berth and drive into another yacht before you anchor: in the end the card has an orange arrow and a button to the exercise "Leaving the berth".

### Checklists: desktop, part 2

New tools for the computer ([PHASE_DESKTOP2_SPEC](PHASE_DESKTOP2_SPEC.md)). **Not for a phone**: open these links on a computer, a tablet held sideways or the unfolded foldable.

#### M157: Calm water map

- [ ] The question: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=necujam&cam=map — at the right click Calm water…: the map moves out to the island of Šolta, and a card asks in which bay you would anchor. The bays show only their names.
- [ ] The answer: click Nečujam (on the card or on the map): the water takes its colour, every bay shows the height of its waves, and the card says why Nečujam rolls in a bura (a strong north-east wind).
- [ ] The other wind: click Jugo (the south-east wind): the colours go and the card asks again. Click Nečujam once more: now it is calm.
- [ ] Your own place: click any water on the map: the card tells about that spot.
- [ ] Feel it: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=necujam&cam=map — Calm water…, Nečujam, Let this wind blow, then Close at the bottom left: within a few minutes the wind and the waves grow in the bay.
- [ ] Back again: click the × of the card: the map is where it was before.
- [ ] Not where it does not belong: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=map — the practice waters have no Calm water button.

#### M158: Rope map

- [ ] Open it: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=necujam&cam=side-port — click Line map in the title row of the port lines (bottom left), or Learn and then Line map: seven places on the boat stand at the top, the eleven clutches (the clamps that hold the ropes) below.
- [ ] Point at a line: move the mouse over the pink line that ends at Boom lift: its whole way lights up, on the boat at the left the same rope lights up, and in the panel its row.
- [ ] Keep a rope: click Main sheet: both its clutches stay lit when the mouse moves away. Where is it? closes the map and flies to the rope.
- [ ] Quiz me: the names and colours go, and the map asks for a rope. Click a wrong one: it says what that rope does. Click the right one: its way lights up. After six questions it counts.
- [ ] Another language: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=necujam&cam=side-port&lang=ru — the words of the app are Russian, the words on the clutches stay English, as on the boat.
- [ ] Not where it does not belong: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy — the dinghy has no clutches and no Line map.

#### M159: Rope map on paper

- [ ] Print it: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=necujam&cam=side-port — click Line map (bottom left), then Print: the browser's print window shows one page lying down with the whole map on white. No printer is needed: choose "Save as PDF", or just look and cancel.
- [ ] Back in the app: after you close the print window, the line map stands there as before, and pointing at a line still lights it.
- [ ] Another language: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=necujam&cam=side-port&lang=ru — the same page in Russian, no word cut off.
- [ ] Not in the quiz: click Quiz me on the map: Print is gone until you go back to the map.

#### M160: Fits every laptop window

- [ ] A low window: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=necujam&cam=side-port — on a laptop zoom in with Ctrl and + to 125 %, or drag the window's lower edge up to about two thirds of its height: the dark panel with the wheel stays, where the phone's white list came before. (Lower than 480 pixels the white list still comes.) All six menu entries show, and no rope's name ends in dots.
- [ ] The map in the same low window: press M: every button on the right can be clicked, none lies on another. M again brings the boat back.
- [ ] German names, in a window about 1300 wide or less: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=necujam&cam=side-port&lang=de — a long name like "Reffleine für das Großsegel" is written short; rest the mouse on it to read it whole.
- [ ] One name: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail — the exercise and the panel both say Mainsheet, in one word.
- [ ] Your usual window: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/ — looks as before.

#### M161: First sail

- [ ] The lesson: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=first-sail&cam=free — press *Do it myself* and follow the card, five short steps. Each time the card must be enough to know what to do. Tell me which sentence was not.
- [ ] The welcome card: open https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/ in a private window: *Take your first sail (5 minutes)* starts the lesson straight away.
- [ ] Too much of a good thing: open the lesson again and hold key W until the mainsheet reads 0 %: she stays slow, and after 20 seconds the card says why.
- [ ] Stuck: press *Show me* in any step: the app does it, then it is your turn.
- [ ] The next exercise looks as before: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail

#### M162: Own window

- [ ] Its own window (Chrome or Edge): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port — open Settings (the gear), then *Own window*, and press the button. The app opens without the browser's bars, and an icon for "Sail (preview)" is there to start it.
- [ ] Without internet: wait until Settings says that the app is saved on this device. Switch the Wi-Fi off, close the window and open https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/ again: the app starts. Switch the Wi-Fi on.
- [ ] In the browser as before: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=first-sail&cam=free
- [ ] The repaired warning: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&ms=22&js=30&wd=60&ws=25&hdg=0&ap=wind — make the browser window low (about half the screen's height). After some seconds "Heeling a lot" stands under the *Time* button and covers nothing, and the angle under the wheel shows whole.
- [ ] Clean up after the test: remove "Sail (preview)" again (in its window: the three dots, *Uninstall*). The preview disappears when the PR closes.

#### M163: Once more, by yourself

- [ ] Do an exercise, then once more: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=reduce-sail — press *Do it myself* and follow the card. The summary then has the button *Once more, by yourself*. Press it: the card says what is different.
- [ ] Without the recipe: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail.own1 — press *Do it myself*. The card says only the goal, and nothing in the panel is outlined or green. Press *Help*: the controls are outlined, the green comes, and *Show me* stands in its place.
- [ ] Stronger wind: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=tacking.own2 — the wind comes from the left, 15 knots.
- [ ] The star: finish one of them without Help, then press *Back to the list*. The exercise has a star, *by yourself*.

#### M164: Your run as a picture

- [ ] Leave the ropes in on purpose: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail — press *Do it myself* and follow the card. In step 3 (the wind from the side) turn as it says, but wait about 40 seconds before you let the ropes out. At the end the summary shows your way from above, that part in orange, and under it "Both sheets too tight".
- [ ] A run without that mistake: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=reduce-sail — press *Do it myself* and follow the card. The way is mostly green.
- [ ] The buttons: *Next* opens the next exercise, and *All steps and times* opens the list that was there before.
- [ ] No picture where the sails are not the point: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=leave-berth — the summary is as before.

#### M165: Speed picture

- [ ] Look at it: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?b=sailing&wd=90&ws=12&ms=30&js=30&ap=wind — open *Sails* on the left and scroll down. The black line is far out where the wind comes from the side and near the middle where it comes from behind. The orange point is where she is now.
- [ ] Another wind: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?b=sailing&wd=90&ws=30&ms=60&js=90&ap=wind — the black line breaks off towards the wind, and the words below say why.
- [ ] Your part: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail — press *Do it myself* and follow the card to the end. Press *Speed picture* in the summary: the courses you sailed are blue on one side, and the other side says "not sailed yet".
- [ ] The other side: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail.own1 — the same with the wind from the other side; afterwards there is blue on both sides.
