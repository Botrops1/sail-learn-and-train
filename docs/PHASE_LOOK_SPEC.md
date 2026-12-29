# One dark look, and settings in six rows (M166 onwards)

Planned on 2026-12-29. The owner asked in chat: "Unify interface to keep it all in dark layout (both smartphone and desktop) and re-think the settings menu, it is bulky now and I want to keep it cleaner and well structured." Mockups were shown; the owner chose option A (six rows, a page each).

## 0. How to use this spec

- One PR per milestone, titled `M<N>: <name>` (section 4), built in order. M152–M156 belong to the day out plan.
- Read sections 0–4, then your milestone's section. General rules are in CLAUDE.md.
- **The upright phone** changes in its colours (M166) and in its Settings tab (M167). Nothing else on it moves.
- No formula of the sailing model changes. Every PHYSICS_TRUTHS test keeps passing untouched.
- English strings are final; German, Norwegian and Russian are drafts by the builder. After changing them run `npm run review-doc -- de`, `-- no`, `-- ru`.

## 1. Goal and scope

**Goal.** One look on every screen, and settings a beginner takes in at a glance.

**Out of scope:** a light theme or a choice of theme; the light of the 3D view (it stays a sailing day); moving anything else on the upright phone; new settings.

## 2. The look

- **One set of colours**, in `:root` of `src/style.css`: grounds `--bg`, `--surface`, `--card` (a card over the picture), `--chip` (a chip over the picture); `--text`, `--muted`, `--line`, `--accent`, `--accent-soft`, `--accent-text` (blue words on `--accent-soft`); `--on-accent` for text on a surface filled with the accent; pairs for messages `--warn-bg`/`--warn-text`, `--danger-bg`/`--danger-text`, `--good-bg`/`--good-text`. The `--console-*` colours are in `:root` too, so a card may use them on a phone. A new rule uses these names, not a new hex value.
- This replaces "drawers and their sections keep today's light look" in PHASE_CONSOLE_SPEC 2.3.
- **What stays light, on purpose:** the sea, the sky and the boat; the map, the mini-map, the close-up picture and the picture of a run, because they show the same water; the clutch labels and other parts drawn as they are on the boat; the printed line map (`.rope-sheet`).
- **A chosen item in a list** (a mode, a camera view) has `--accent-soft` as its ground, an accent edge and `--accent-text` for blue words. A filled accent is for a button.
- **Port is red and starboard is green** as before, in brighter tones that stand out from the dark ground.
- **Contrast:** text on a plain ground reaches 4.5 to 1, large text 3 to 1. `scripts/a11y-audit.mjs` checks it wherever it runs. It leaves out drawings, gradients and controls that cannot be used at that moment.

## 3. The settings (agreed with the owner)

Six rows: **Sound** (with its switch), **Language**, **What you see**, **Boat and controls**, **Save and share**, **Help and about**. Each opens a page of its own in the same card or tab, with a way back. No page scrolls in a 1440 × 900 window.

| Today | Becomes | Where |
|---|---|---|
| Language | kept | first page, opens the same dialog |
| Sound on | kept | first page and Sound |
| Music, Surroundings, Boat sounds: a switch and a slider each | one slider each, far left is off | Sound |
| Overall volume | kept | Sound |
| Detail | "Picture quality" | What you see |
| Labels in 3D | "Names of the parts" | What you see |
| Show the courses on the water | kept (console) | What you see; the camera menu keeps its shortcut |
| Show the best range | kept (console) | What you see |
| Show the close-up window | removed | its button in the chip row and the V key do the same |
| Mini-map, Clock | kept | What you see |
| Time bar | "Slow motion and speed-up" | What you see |
| Boat chooser | kept | Boat and controls |
| Boat profile: download, import, remove, guide | folded | Boat and controls, "Boat files, for advanced users" |
| Step size | "One tap moves a line" | Boat and controls |
| Gennaker, stowed or rigged | moved | the Sails section, where its steps are |
| Share, Your setup | kept | Save and share |
| Reset all | "Start again", still two taps | Save and share |
| Keyboard, Own window | kept (console) | Help and about |
| Debug overlay | "Technical details on screen" | Help and about |
| Welcome, report, version, privacy, credits, source | kept, the long texts folded | Help and about |

**No saved choice is lost:** the stored keys and their formats stay. A sound group that was switched off shows as off.

## 4. Milestones

| M | Name | Needs | Review |
|---|---|---|---|
| M166 | Dark everywhere | – | not needed |
| M167 | Settings in six rows | M166 | required |
| M168 | Choices remembered | M167 | required |

The section of M168 (7) arrived in its own PR.

## 5. M166: Dark everywhere

**Independent review: not needed** (colours only; nothing moves and no state changes).

### 5.1 What was wrong

On a computer the console was dark, but every card and drawer that opened over it was white; the phone was light throughout.

### 5.2 What it does

- The colours of section 2, in `src/style.css`. The rules that made only the console dark are gone.
- The browser's own bar and the app in its own window take the dark ground (`theme-color` in `index.html`, `theme_color` in `src/app/offlineBuild.ts`).
- `scripts/a11y-audit.mjs` finds faint text.

### 5.3 Tests

- The contrast check runs in every browser group that already calls `auditPage`; no new group. `CI groups: all`, because every screen changes.
- `tests/look.test.ts`: the pairs of section 2 reach their contrast; the printed sheet keeps its white ground.

### 5.4 Done when

No white card, drawer, sheet or chip is left on a computer, a tablet or a phone, apart from what section 2 names; the line map prints on white; nothing has moved.

### 5.5 Decided in the M166 PR (recommended; merging accepts it)

1. There is no choice between a light and a dark look.
2. The maps and the pictures of the water stay light.
3. "Attention" in the top row, when something is new, is amber on dark instead of a light chip; a danger stays solid red.

## 6. M167: Settings in six rows

**Independent review: required** (settings move, and the way sound groups are stored must not lose anything).

### 6.1 What it does

- The front page and the five pages of section 3, in the settings card on a computer or tablet and in the Settings tab on a phone (`src/ui/settingsPages.ts` holds the rows and the paging). Every page is built once and stays in the page; one is shown.
- **The way back:** on a computer the card's head shows the page's title and "‹" before it; on a phone the page starts with both. The keyboard focus goes to "‹", and back to the row it came from.
- The card opens on the front page. After a new language it is open there again; after a new boat it is open on *Boat and controls*.
- **Sound groups:** one slider each. Far left stores the group's switch as off and keeps its volume; any other place stores it as on with that volume. The stored format (`sail-learn.sound`) is unchanged.
- **Gennaker:** *Stowed* and *Rigged* stand at the top of its block in the Sails section, which is now always there on a boat that can carry one; the four steps show from the first step on, as before. An exercise step that asks for the steps hides *Stowed* and *Rigged*, so that nobody jumps over them.
- The close-up window's switch is gone; its button and the V key stay, and so does what the device remembers about it.

### 6.2 Tests

- `tests/soundPrefs.test.ts`: the slider and the stored switch and volume.
- `scripts/shots-m167.mjs`, in the group of M25: six rows; no page scrolls at 1440 × 900 in English, German and Russian, with the browser's offer of an own window too; the focus; the accessibility check of every page on a computer and a phone; the gennaker in Sails.
- Older groups that use a setting open its page first (`openSettings(page, '<page>')` in `scripts/ui.mjs`).

### 6.3 Done when

Every setting of section 3 is where the table says and works as before; no saved choice is lost; no page scrolls in a 1440 × 900 window while its fold is closed.

### 6.4 Decided in the M167 PR (recommended; merging accepts it)

1. On a phone too, the gennaker is rigged in the Sails section.
2. The long explanations under the settings are gone; a short one stays where the name alone does not say enough.

## 7. M168: Choices remembered

**Independent review: required** (it touches the start of the app and every link).

### 7.1 What it does

- This device remembers seven settings: language, picture quality, step of one tap, names of the parts, mini-map, clock and slow motion (the time widget's speeds). `src/app/remembered.ts` keeps them under `sail-learn.settings`; before, they lived only in the link.
- **Only a choice made in the settings is stored.** A link, a Learn scene, an exercise or a change of mode never stores anything.
- **A link wins for that visit.** What a link says is used; what it does not say comes from the device. The page's own address writes a value also where it is the default when the device remembers another, so loading the page again changes nothing.
- *Copy link* is as before: it leaves out what is at its default, so the person who opens it sees their own choice there. The step and the picture quality are always in the link.
- **Realistic** opens without the names, as before, also when they are remembered. **An exercise and a day out** have the speeds, because parts of them run faster by themselves. Afterwards the names and the speeds are again as chosen. A link with a speed of its own shows the speeds too.
- **Start again** puts back the boat, the wind, the lines and the view, and leaves these seven settings alone.
- **A setup file** (*Save and share*) puts back all seven, also those at their default; saved in Realistic, an exercise or a day out it leaves alone what the app itself had set there (names, speeds).
- Blocked storage (a private window with it switched off): the settings hold until the page is closed, as before.

### 7.2 Tests

- `tests/remembered.test.ts`: every rule of 7.1. The older tests of Reset follow the new rule.
- `scripts/shots-m168.mjs`, in the group of M25: a choice is there after the app is opened with a plain address, and a link that says otherwise is not stored.

### 7.3 Done when

A choice made in the settings is there the next time the app is opened, and a link still opens as it says.

### 7.4 Decided in the M168 PR (recommended; merging accepts it)

1. *Start again* leaves the seven settings as they are.
2. The camera, the sky and *Technical details on screen* are not remembered: they belong to the moment.
