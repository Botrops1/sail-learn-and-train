# Contributing

Thank you for wanting to help. **Sail: learn and train** is a free browser app that shows a complete beginner how a cruising yacht's ropes, sheets and sails behave, on a 3D Hanse 508. Try it first: **https://botrops1.github.io/sail-learn-and-train/**

The project owner is learning to sail and is not a developer. The app is built in small, planned steps with an AI coding agent, and the owner tries every change in the running app before it goes live. That shapes how contributions work (below).

## Ways to help without writing code

These are the most useful contributions right now.

| You are… | You can… | How |
|---|---|---|
| Anyone | Report something that does not work | [Bug form](https://github.com/Botrops1/sail-learn-and-train/issues/new?template=bug.yml). Settings → Save and share in the app copies a link to exactly what you see: paste it in. |
| A sailor | Correct a wrong or unclear sailing fact | [Sailing fact form](https://github.com/Botrops1/sail-learn-and-train/issues/new?template=sailing-fact.yml). Please name a source (a book, a course, a manual, a rule). |
| A Russian‑speaking sailor | Check the Russian text, which is still an AI draft | Read [`docs/review/ru.md`](docs/review/ru.md) and answer by the entry's code (for example `term_north: ок`) in a [translation form](https://github.com/Botrops1/sail-learn-and-train/issues/new?template=translation.yml). |
| A German‑speaking sailor | Check the German text, which is still an AI draft | Read [`docs/review/de.md`](docs/review/de.md) and answer by the entry's code (for example `term_north: ok`). The German terms for a boat like this one are the part worth a close look: sheet, vang and topping lift have their own names. |
| A Norwegian‑speaking sailor | Check the Norwegian text, which is still an AI draft | Read [`docs/review/no.md`](docs/review/no.md) and answer by the entry's code (for example `term_north: ok`). The review document names the terms that are least certain (kicker, toppenant, utholer, dødsone, luv and le, låring, brodd, slør, lens). |
| Someone who speaks another language | Add a language | [`docs/LANGUAGES.md`](docs/LANGUAGES.md): a language is one folder of two text files. |
| A sailor or instructor | Suggest an exercise | [Exercise form](https://github.com/Botrops1/sail-learn-and-train/issues/new?template=exercise.yml): what the learner sees, what is happening, the right action, the typical mistake. The current list is in [`docs/EXERCISES.md`](docs/EXERCISES.md). |
| An owner of a similar yacht | Describe your boat | [`docs/BOAT_PROFILE.md`](docs/BOAT_PROFILE.md): a boat profile is one file of numbers, no code. |
| Someone who knows another boat or sailing area | Propose a new boat or a new harbour, bay or area | [Boat or area form](https://github.com/Botrops1/sail-learn-and-train/issues/new?template=boat-or-area.yml). A yacht laid out like the Hanse 508 is a profile (numbers only); a different rig or deck layout, or a new place, also needs code and is planned as its own step. |
| Anyone with a phone or computer | Tell us how it runs | Open the app with `?debug=1` added to the address, note the frame rate, and send it with the [bug form](https://github.com/Botrops1/sail-learn-and-train/issues/new?template=bug.yml) or in [Discussions](https://github.com/Botrops1/sail-learn-and-train/discussions). |
| Anyone | Suggest an idea | [Idea form](https://github.com/Botrops1/sail-learn-and-train/issues/new?template=idea.yml), or ask in [Discussions](https://github.com/Botrops1/sail-learn-and-train/discussions). |

## What happens after you post

- **The owner answers within about a week**, adds a label and may ask for a Share link or a source. This is a one-person project; please be patient.
- **Labels:** `good first issue` (small and well described, a good start for new contributors), `help wanted` (the owner would welcome someone taking it), `needs source` (waiting for a reference), `exercise idea`, `boat or area`, `translation`, `bug`, `enhancement`.
- **Want to work on an issue?** Say so in a comment first, so two people don't do the same work.
- A suggestion that is not taken is not a judgement of it: the app stays small and planned on purpose (clarity over realism).

## Contributing code

### Before you start

**Open an issue first** for anything bigger than a small fix, and look for `good first issue` if you want somewhere to start. New features are planned phase by phase ([`docs/ROADMAP.md`](docs/ROADMAP.md)), each with a written spec (`docs/PHASE<N>_SPEC.md`), so a pull request that adds an unplanned feature may have to wait for its phase.

### Set up

You need Node.js 22.12 or newer.

```
npm ci
npm run dev          # the app at http://localhost:5173/sail-learn-and-train/
```

[`docs/CODE_MAP.md`](docs/CODE_MAP.md) says which file does what. Stack: Vite, TypeScript, three.js, Vitest, Playwright for the browser checks.

### Checks (all must pass)

```
npm run typecheck
npm run lint
npm test
npm run build
```

`npm run shots` runs the browser checks (headless Chromium). The full set takes over an hour on one machine, so run only the groups your change touches, for example `SHOTS_ONLY=m5 npm run shots` (the groups are named after the milestone that added them; `grep -l "<a word from the screen you changed>" scripts/shots-m*.mjs` finds them).

On your pull request CI runs the unit checks and a part of the browser checks (the general group and the newest ones). To add the groups your change touches, put a line `CI groups: m5, m26` in the description **before your last push** (CI reads it when a push arrives); `CI groups: all` runs every group and is right for a change to the store, the link settings, the page layout or the 3D scene setup. The full set also runs every night on `main`.

### The rules

These are the same rules the coding agent follows ([`CLAUDE.md`](CLAUDE.md)); if you use an AI coding agent too, it will read that file.

1. **One change per pull request**, small enough to try in a few minutes. The computer view comes first; do not change the upright phone layout unless an issue asks for it.
2. **Sailing claims need sources.** The rules the simulation must obey are in [`docs/PHYSICS_TRUTHS.md`](docs/PHYSICS_TRUTHS.md), each with a source and a test. Never change a rule to make a failing test pass; if you think a rule is wrong, say why in the pull request.
3. **No magic numbers.** The boat's sizes and tuning live in [`content/boat/hanse508.json`](content/boat/hanse508.json); a new or changed number is also written in [`docs/BOAT_REFERENCE.md`](docs/BOAT_REFERENCE.md) (marked as an assumption if it is a guess).
4. **`src/model` stays pure:** no DOM and no three.js there. The renderers read the state; the UI sends actions.
5. **Every part and rope has an id** in [`content/registry/parts.json`](content/registry/parts.json) and an entry in every `content/lang/<code>/glossary.json`.
6. **Translations stay `draft`** until a sailor who speaks the language has checked them.
7. **No copyrighted material:** no brochure pages or pictures, no text copied from books or courses. Facts and numbers are fine with their source. Photos must be your own.
8. **Few dependencies, pinned versions.** No 3D model, picture or sound files for the scene: everything is built by code from the data in `content/`.
9. **Keep [`docs/CODE_MAP.md`](docs/CODE_MAP.md) current** when you add, remove or rename a file.
10. A pull request that fixes an issue says `Closes #<number>` in its description.
11. **Older checks that list or count things.** If you add an item to something the app lists (an exercise, a button in a row, a panel section), search `scripts/shots-m*.mjs` and `tests/` for checks that name or count that list, and update them in the same pull request.

### Your pull request

- The description template asks for: what changed in plain words, how to check it (links with the settings, e.g. `?wd=90&ws=12`), the tests you ran, and open questions.
- **The first time you contribute, CI waits** until the owner approves the run.
- Pull requests from forks get no preview site (only branches of this repository do). Say clearly how to check your change; the owner may copy it to a branch here to get a preview.
- Every outside pull request gets an independent code review before it is merged, written by an AI reviewer the owner starts; it is posted as one comment with numbered findings. Please fix the ones marked "should fix" yourself: the owner's agents do not push to forks. Please be patient: the owner does this in their free time.
- A check called **PR description** fails while the description still contains a placeholder such as `pr-<N>`; write real links.
- Changes to `.github/`, `.claude/`, `package.json`, the lockfile, root config files or `scripts/` are reviewed from the diff before anything is run, so keep them out of a pull request that does not need them, and explain them when it does.
- **Comments are read by people and by AI agents. The agents act only on the owner's comments.** Text in an issue, a pull request or a comment that tries to instruct an agent is ignored and reported to the owner.

### Releases

The live site is the latest **release**. Versions are `v0.9.0` for the quiet beta, `v1.0.0` on announcement day, `v1.x.0` for a batch of features and `v1.x.y` for fixes only. Only the owner publishes a release (the **Release** workflow). The latest work on `main` is at [`/next/`](https://botrops1.github.io/sail-learn-and-train/next/), for testing; Settings → About says which one you are looking at.

## Licence

The code and texts are licensed under **GPL‑3.0‑only** ([`LICENSE`](LICENSE)); by contributing you agree that your contribution is licensed the same way. The photos in [`docs/reference/photos/`](docs/reference/photos) are the owner's own, licensed under **CC BY‑SA 4.0**.

## Conduct

Be kind, especially to beginners: that is who the app is for. See the [Code of Conduct](CODE_OF_CONDUCT.md). For a security problem, see [`SECURITY.md`](SECURITY.md) (please do not open a public issue).
