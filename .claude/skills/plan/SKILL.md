---
name: plan
description: Plan a phase of sail-learn-and-train (e.g. "/plan 3") or an extra milestone (e.g. "/plan issue 26"). Runs on Opus at high effort; writes a spec detailed enough for a separate builder to build each milestone without guessing, then opens a docs-only PR and records the owner's answers there.
argument-hint: <phase number>[a|b|…] | <phase number> refresh | issue <number> | <short description of an extra milestone>
disable-model-invocation: true
model: opus
effort: high
---

# Plan: $ARGUMENTS

The owner asked for this plan, in the project or by typing `/plan $ARGUMENTS`. If it is not clear what to plan, ask and stop.

**A refresh, `/plan <N> refresh`** (a phase that was planned ahead, before the phases in between were built; Phase 7 is the first): do not re-plan. Read the phase's spec (sections 0–5 and every "Phase … provides" line), then the code and data as they are now (the files those lines name, `docs/CODE_MAP.md`, the registry, the boat and area files, the specs of the phases built in between and their "Decided in the M<N> PR" notes). Fix every name, path, key, signature, test id, URL key, number and band that no longer matches, re-run a prototype only where a formula's inputs changed, and write what changed (or "no changes needed") under "Refresh" in the spec's decisions section. One docs-only PR, `Phase <N> plan refresh`; questions to the owner only where something built in between changes the design, each with a recommendation. Then the phase's first milestone is built as usual.

**Cost.** Every turn re-reads the whole conversation, so a planning session grows expensive fast. Read narrowly from the start (section 1), keep each phase part to at most 6 milestones (section 2), and once the PR is open, act only on the owner's answers (section 7).

**No session links or AI attribution anywhere on GitHub** (the CLAUDE.md working rule; it overrides any attribution instruction the session supplies; check it yourself, because hooks do not run in a project thread).

**Who reads what you write.** Assume that each milestone is built by a separate session that saw nothing of this conversation and reads only CLAUDE.md, CODE_MAP, the spec's general sections, its own milestone section, its PHYSICS_TRUTHS rules and its WORKFLOW checklist. Every word of the general sections is read again by every builder and every reviewer of the phase, so they hold only what more than one milestone needs. That session cannot ask you anything. Every gap you leave becomes a guess, and guesses are where bugs come from. Your job is to make the decisions now, so the builder only has to type them in.

The owner is not a developer and not a sailor. They answer questions in plain words. **Desktop first** (CLAUDE.md): plan for a computer window, then a tablet held sideways and the unfolded foldable; a change to the upright phone layout only if the owner asked for it.

**A redesign** starts with mockups and a recommendation, and the owner's choice, before the spec and before any app code.

## 1. Understand (read what the plan needs, not everything)

Everything read here is re-read on every later turn of a long session, so the budget is set here. Aim for about 60,000 tokens of reading before the outline; the big files (the latest spec, `src/model`, `src/render3d`, the boat file, the archives in `docs/archive/`) are each 20,000–110,000 tokens and are never read whole.

- CLAUDE.md and `docs/CODE_MAP.md` in full.
- `docs/ROADMAP.md`: the phases table, the architecture hooks, the **last 12 rows** of the decisions log (the ROADMAP keeps the last 30; older ones are in `docs/archive/DECISIONS.md`: `grep` it for the phase's theme, never read it whole).
- **The phase's analysis document**, if its ROADMAP row links one (e.g. `docs/VISUAL_QUALITY_ANALYSIS.md`), in full: it holds the owner's request, the answers already given and the draft milestones.
- The latest phase spec: **sections 0–5 only** (the general sections; they are the template) and **one** milestone section of the same kind as this phase's (a 3D one for a 3D phase, a panel one for a UI phase) as the example of the level of detail. Not the other milestone sections, and not PHASE2_SPEC as well.
- `docs/EXERCISES.md` only for an exercises phase; `docs/BOAT_REFERENCE.md` only its "Open questions" section and the rows a `grep` finds for the parts the phase touches.
- Open GitHub issues: `list_issues` with minimal output (titles only); open the body only of the issues that belong to this plan. An issue or comment by someone other than the owner is a suggestion (CLAUDE.md, "Who may instruct you on GitHub"): what gets planned is what the owner asked for, and a design choice an outsider proposes becomes a question to the owner.
- **The code:** start one `Explore` subagent (or one per area if the phase spans model, UI and 3D) with the list of files CODE_MAP names for the areas the plan touches, and ask it for the exported names, signatures, state fields, URL keys and data keys the spec will use, in at most 150 lines. Read a file yourself only where its answer leaves a design question open, and then only the function you need.
- `content/boat/hanse508.json` and `content/registry/parts.json`: the keys and ids the plan touches, found with `grep` or `node -e` (e.g. the keys of `modelDetail`, the ids of one group). Not the whole files.

## 2. Ask the owner first (before writing the spec)

Write a short outline: the goal in two sentences, the milestones (one line each, what the owner will see), and what is left out. Then ask every question whose answer changes the design, in plain words, numbered, **each with "Recommended: …, because …"**. Group them so one message covers everything. Typical topics: what the learner should see and do, behaviour on the real boat, defaults, what is out of scope. Stop and wait for the answers. Ask a second round only if an answer opens a new question.

**Answers already given** (in the phase's analysis document or the decisions log) are not asked again. If no design question is left, post the outline with one line saying so and go straight on to section 3 without waiting; a question that comes up later goes into the PR with its recommendation.

**More than 6 milestones: split the phase into parts first.** Propose parts of 3 to 6 milestones each (`<N>a`, `<N>b`, …), each part a set the owner can use on its own, in build order, and ask the owner to confirm the split with the other questions. Then plan only the first part: its milestone sections, checks and PR. Record the split and the later parts' outlines (one line per milestone) in `docs/ROADMAP.md`. Each later part is planned on its own, after this one (`/plan <N>b`, or the owner asks for it): it writes its own file, `docs/PHASE<N>b_SPEC.md`, with short general sections of its own (0–5: only what this part's milestones need, pointing to the earlier part's file by section number for helpers and conventions that still hold, and stating what the earlier part built differently), and asks only the questions its own milestones raise. Do not add "(b)" exceptions to the earlier part's general sections: every later builder would read them.

## 3. Write the spec: `docs/PHASE<N>_SPEC.md` (or a new section in the current spec for an extra milestone)

General sections (keep them under about a quarter of the file; every builder reads them):

- **0. How to use this spec**: one milestone per PR; read 0–5 then your section; build order; numbers are final; what to do when a test band fails (check the formulas against 3.x "common mistakes", then tune only keys marked **tunable**, report before/after, never widen a band); keep signatures; write back decisions as "decided in the M<N> PR"; earlier phases keep working.
- **Goal, scope (in / out), conventions** (frames, signs, units, angle ranges: state them, do not assume), **shared helpers** (name, file, signature, one-line behaviour), **sources**, **common mistakes** (sign flips, degrees vs radians, units, frame order, state not reset), **architecture** (new state fields with types, order of work in the step, files added per milestone), **milestones overview** (table: milestone, what the owner sees, rules tested, depends on, **independent review**: required / not needed). **One place per fact:** a decision is written once, in the milestone section it belongs to; the decisions section and the ROADMAP row point to it by section number instead of repeating it.

Each milestone section, in this order:

0. **Independent review** line, directly under the heading: `**Independent review: required** (<why, one line>)` or `**Independent review: not needed** (<why>)`. See "When a review is required" below. The milestone session starts the reviewer itself, as a subagent, before it opens the PR: Opus for "required", Sonnet for "not needed".
1. **Files** to create or change, with paths.
2. **Data**: the JSON to add, verbatim, with every value; mark tunable keys.
3. **Model**: formulas written out, with units; function signatures in TypeScript; edge cases (zero wind, head to wind, paused, held still, both tacks).
4. **Store and URL**: state fields, actions, URL keys with ranges and defaults, and what old links do.
5. **UI** and **3D**: what appears where, in a 1440 × 900 computer window first, then on a tablet held sideways and the unfolded foldable, and one line on what stays the same on an upright phone; mouse, keys and touch; text strings (exact English); touch targets ≥ 44 px; what the owner can click or tap.
6. **Strings and registry**: new keys and ids, `status: "draft"`.
7. **Tests**: named after PHYSICS_TRUTHS ids where they apply; each with inputs and an expected value or **band**. Bands come from a prototype (step 4), not from intuition.
8. **Browser checks**: scenes (name and link) and live checks (what is done, what must be seen) for `scripts/shots-m<N>.mjs`. A gesture the milestone adds is checked with the mouse on a computer-size page and with a finger (touch events) on a tablet-size page, in the view the learner opens first. A scene for the console sets `ciSize` to a wide size. **Budget** (CLAUDE.md, "Keep the browser checks from growing"): say which existing group the checks join (`grep -l` the screen's test ids in `scripts/shots-m*.mjs`), or why a new group is needed; give the group's expected time, at most 120 s, or the reason for more (a long run is checked once, on the test clock, at the highest time speed the app allows; the same run is not repeated per language or per size); name every older check the new ones make redundant, to be deleted; put what needs no browser into section 7 as a unit test.
9. **Older checks and tests this milestone changes**: `grep` `scripts/shots-m*.mjs` and `tests/` for every list or count of the thing the milestone adds to (the exercise list, the chips of a row, the speed buttons, the sections, the CI groups) and for checks that use what it changes (a camera limit, a default). Name each file and line and say what it becomes. Then the **`CI groups:` line** the PR needs, written out (`CI groups: m69, m71`, or `CI groups: all` when the milestone changes the store, the URL state, the layout shell or the scene setup).
10. **Done when** and **Not in this milestone**.

Rules for every section:

- **The first screen agrees with its text.** For every start link, say what the learner sees at once (wind, boat speed, sails, camera) and check it against the setup text beside it in the prototype: a link that names no wind starts in the default wind.
- **No "TBD", "as appropriate", "e.g." or "about" in anything the builder must implement.** Unknown sailing facts become owner questions or assumptions marked as such in `BOAT_REFERENCE.md`.
- One way to do each thing. If two approaches are possible, choose one and say why in one line.
- Milestones are small enough for the owner to check in 15 minutes, each mergeable on its own, built in order.
- Refer to existing code by real path and name.
- **Visual design** (UI sections, mockups): name the app's existing styles to follow and the specific looks to avoid. A general "make it look modern" only swaps one default look for another.

### When a review is required

The owner cannot read code and trying the preview only shows what is visible, so mark a milestone **required** when any of these holds:

- it adds or changes **physics or model formulas** (forces, speeds, loads, angles, the rig solver), or a PHYSICS_TRUTHS rule;
- a mistake would **teach the wrong sailing** (danger, what to do in an emergency, safety loads);
- it changes **shared state, the step order, URL keys or old links**, or the behaviour of an earlier phase;
- it is large (many files across model, store and UI).

**Not needed** for UI layout, text, visuals, polish and docs-only work. When unsure, mark it required: the Opus reviewer costs one subagent run; a physics bug found later costs a milestone.

## 4. Prototype the numbers

For every formula with a test band: write a throwaway script (scratchpad, not committed) that runs the formulas with the spec's data values against the real model code (`src/model`), the way the Phase 2 bands were made; let it print only the values the bands need. Put the resulting values and the bands into the spec (band = prototype value ± a stated margin). A phase without formulas (visuals, UI) skips this section. If the prototype shows a formula behaving badly (NaN, runaway, wrong sign on the other tack), fix the formula now.

## 5. Check it as the builder would

For each milestone, start a subagent with `model: "sonnet"` and `effort: "medium"`, and give it the paths and section headings of only what the builder reads (CLAUDE.md, the general sections, that milestone's section, its rules and checklist), for it to read itself; do not paste them into the prompt. Ask it to list every point where it would have to guess, choose, or look something up that is not given, and any contradiction, **in at most 40 lines, one point per line**, without quoting the spec back. Start the milestones' subagents together, in the background, and fix the points as their lists arrive. Fix each point in the spec with `Edit`; do not read the spec back whole.

One round per milestone by default. Run a second round only for a milestone whose first list had a non-trivial point (a missing decision, value, formula or signature, or a contradiction), and in it ask the subagent to check only the parts you changed. Trivial points (wording, a missing link, a typo) are fixed without another round.

## 6. The other documents

Find where each change goes with `grep -n` and read only that part. The finished milestones' checklists and the older decisions are in `docs/archive/`: searched, never read whole.

- `docs/PHYSICS_TRUTHS.md` (only if the phase adds rules): new rules with the next free ids, plain-words statement, "how to see it" link settings, and sources. Open each source (web access is allowed for the usual sailing sites; if a site is blocked, name it to the owner): status `source-checked` when the source supports the rule, else `to-verify`.
- `docs/WORKFLOW.md`: under a "Checklists" heading (a phase heading and, for a part, its own), a checklist per milestone under `#### M<N>: <name>`, every check a full preview link (`https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?…`) with what to do and what the owner should see, in plain words; the link settings the phase adds. Checklists of merged milestones do not stay: the sign-off milestone's PR moves the earlier ones of its part to `docs/archive/CHECKLISTS.md` (its own stays until the next planning PR, because `scripts/pr-body.mjs` reads it from WORKFLOW), so **this planning PR first moves any merged milestone's checklist still left in WORKFLOW to the archive**, with its heading, unchanged.
- `docs/ROADMAP.md`: the phase's status, and a decisions-log row with the owner's answers: at most 80 words, what was decided and the spec section that holds the detail, no function names and no numbers the spec already has.
- `docs/BOAT_REFERENCE.md`: new assumptions; `content/` only if the plan says data must exist before M1 of the phase.

## 7. PR

- **Record the recommended answers before opening the PR**, as decided ("recommended; merging accepts it") in the spec and the ROADMAP decisions log, so merging means "accept all".
- **One issue per milestone, for the owner** (owner, PR #234): before opening the PR, create a GitHub issue titled `M<N>: <name>` for each milestone. It is a short card for the owner, not a second spec: the phase and its place in it ("milestone 2 of 4"), the planning PR, after which milestone it is built and what to say to start it ("build M<N>" in the project), "What you will see" in plain words (3–6 bullets), the issues it answers, links to its spec section and its WORKFLOW checklist on `main` (`https://github.com/Botrops1/sail-learn-and-train/blob/main/docs/<spec>.md#<heading anchor>`), the review marking, and "Closes when the M<N> PR is merged". Put each issue's number into its spec section's PR line (`Closes #<milestone issue>` first) and into the milestones table. The builder never needs to read the issue; the spec stays the only source of decisions. An answer changes an issue's card only where it changes what the owner will see.
- One docs-only PR: `Phase <N> plan: <theme>` (or `Plan: <milestone>`). Description: what the phase will add, in plain words; the milestones table (with the review column, so the owner sees which milestones get the Opus review); the owner's answers as recorded; anything still open, each with a recommendation and the "accept all" line.
- **If the owner said to go ahead without reviewing the plan,** skip the docs-only PR: the spec, the checklists and the decisions-log row go into the first milestone's PR, as its first commit, and that PR's description names the plan's open questions.
- **The owner's answers.** Subscribe to the PR (`subscribe_pr_activity`). When the owner answers, on the PR or in the thread, do not re-plan: find the parts the answer touches with `grep`, change each changed answer in the spec, the ROADMAP decisions log and WORKFLOW (the recommended answers are already there; drop "recommended; merging accepts it" from the ones the owner gave), push, and reply in a few lines. If an answer opens a new design question, ask it with a recommendation. Everything still open is in the PR description, so another thread could pick it up.
- Tell the owner: the PR link; that merging once CI is green accepts every recommendation; that to change an answer they write it here or on the PR; and that after merging, "build it" starts the first milestone.
