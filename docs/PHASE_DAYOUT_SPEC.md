# A day out from Trogir (M149–M151)

A whole day on the water in one go: out of the Trogir marina, lunch at anchor, under sail to the island of Šolta, a night at anchor, and home again. The captain says before each part what comes next, and leads her as he does to any goal. Part of stage 3 of the desktop plan. Planned on 2026-12-26 together with the build of M149, so section 4 describes what is built and measured.

## 0. How to use this spec

- One milestone per PR, in the order M149, M150, M151. PR title `M<N>: <name>`. Each PR says `Closes #<its milestone issue>` (#418, #419, #420).
- Read sections 0 to 3, then your milestone's section. The rules of [PHASE_GOAL_SPEC](PHASE_GOAL_SPEC.md) (its sections 2 and 7) apply: text is data, and without a day out nothing changes.
- Made for the console layout: a computer first, then a landscape tablet and an unfolded foldable. On the upright phone neither the card nor the entry shows.
- German, Norwegian and Russian are AI drafts; run `npm run review-doc -- de`, `-- no`, `-- ru` after changing them.

## 1. Goal and scope

Every single thing the day needs exists already: the berth, the channel, anchoring, tacking, reefing, the summer day's wind, the night. What was missing is the thread through them, so that a beginner sees how a day on a yacht fits together.

**In scope:** one trip, *A day out from Trogir*, in the real area; its five parts; the captain's plan before each; the time that runs fast where nothing is to be done; getting the anchor up by the captain's advice; then what went well (M150), and the logbook page with the way back (M151).

**Out of scope:** trips made by the learner; other areas; bad weather on the way; food, fuel or money; other yachts under way; a trip for the dinghy.

## 2. Rules and sources

| What the day relies on | Rule |
|---|---|
| The summer day: calm in the morning, the maestral from noon, a land breeze at night | PT-63, PT-64 |
| Four times the depth of chain, and dug in with the engine | PT-31, PT-87 |
| Zigzag against the wind, less sail when it blows | PT-86, PT-84, PT-85 |
| The engine brings her to the anchor, the windlass only takes in the loose chain | PT-92 (new, to-verify) |

## 3. Data

`content/areas/trips.json`, read through `src/model/trips.ts`: for each trip its area, the wind of the whole day as link keys, and its parts. A part has either `goal` (she sails or motors: a goal of `goals.json`) or `until` (at anchor until that local time), and `start`, the link that opens it by itself. `quickScale`, `quickAfterS`, `settleMin` and `waitScale` are the time rules of 4.3. All times and the wind (18 kn at its strongest) are teaching values.

| Part | From | What |
|---|---|---|
| `leave` | 09:30 | out of our berth under engine, 2 kn of wind, anchor in Saldun bay |
| `lunch` | about 10:00 | at anchor until 12:30, the maestral comes up to 12 kn |
| `sail` | 12:30 | anchor up, against the wind to open water, before the wind to Nečujam, anchor |
| `evening` | about 14:30 | at anchor until 20:45, the wind falls asleep |
| `night` | 20:45 | at anchor until 06:00, the land breeze swings her round |

## 4. M149: A day out from Trogir: the trip

**Independent review: required** (a new part of the state, the link, the captain's rules). PR title `M149: A day out from Trogir`.

### 4.1 What the learner sees

- **The way in:** the first button of *Sail to*, with one line about the day, and under it a list to start with any one part.
- **Before each part** a card at the right of the view: which part, the time and the wind, the captain's plan in two or three sentences, and one green button that says what happens (*Leave the berth*, *Have lunch until 12:30*, *Anchor up*). *End the day* leaves the trip; she stays where she is.
- **On the way** the card is a slim strip: *3/5 · Under sail to Šolta*, a tick *Fast while there is nothing to do*, *End*. The captain's bubble does the rest.
- **After the night** the card says good morning; *Close* ends the trip.

### 4.2 The state (`src/app/trip.ts`, pure)

`AppState.trip`: the trip, the part, the phase (`plan`, `sail`, `wait`, `end`) and the fast time. The action `trip` has the commands `go`, `stop` and `{ quick }`. `go` sets the part's goal like a click in *Sail to*. After each step `stepTrip` looks: the goal is reached, or the hour has come, and the next part's plan shows. Another goal, another place, an exercise or other traffic ends the trip.

### 4.3 Time

- **On the way:** when the captain has had nothing to ask for `quickAfterS` seconds (his advice is `good` or `motorOn`), time runs at `quickScale`. As soon as he asks for something it is ×1 again. A speed the learner chooses stays; choosing ×1 takes the tick away. Going back in time (rewind) ends the fast time, and lands before the hours at anchor, not in them. With the autopilot steering, the quiet stretches are longer; the plan of the third part says so.
- **At anchor:** the engine goes off, the clock jumps to `settleMin` minutes before the part's end, and the last minutes run at `waitScale` (five seconds), so that she swings to the new wind and the light changes before the eyes. When the anchor alarm rings, time is normal at once; the button works again as soon as the anchor holds.
- Not chosen: running all the hours fast (the night would take two and a half minutes, with nothing to see).

### 4.4 The link

`day=<part>`: with nothing else, that part from its own start; Share adds where she is, and the goal once she is on the way. The speed the trip sets by itself is not in the link.

### 4.5 The captain gets the anchor up (`weigh`, `wayOn` in `captainAdvice.ts`)

Before, he only said "First take the anchor up". Now: start the engine; a line ashore or on a buoy goes first (`castOff`, which names it); slowly ahead towards the anchor with *Chain in* held; lever to the middle over `maxMps`, ahead again under `minMps`; if the windlass cuts out, let go of the button and come closer until the chain pulls less than `looseShare` of what the windlass can; off the bottom, lever to the middle until it is up. Then a little speed ahead (`wayOnPct`, from 16 kn of wind `wayOnWindyPct`: against 30 kn the smaller one never gets her to 2 kn), because lying still she does not answer the wheel, and the mainsail. With no sail out he no longer talks about being stuck in the wind (`irons`): it let her drift ashore. Both of the anchor's buttons can glow now. These rules hold for every goal, not only on the day out.

### 4.6 Longer runs before the wind

The way to Nečujam had 14 gybes in 5 nautical miles. Before the wind the zigzag's parts are now up to `maxRunM` long, at least half of the leg (`runsPerLeg`): 6 gybes when steered by hand, about 10 with the autopilot (which lets her drift off the line, so the way is planned anew), instead of 14. Against the wind nothing changes. This too holds for every goal.

### 4.7 Measured, with a learner who does what he says (2 s to read, 18 kn)

| Part | Learner's time | What happens |
|---|---|---|
| `leave` | 15 min | no bump, anchor holds |
| `lunch` | 5 s | |
| `sail` | about 40 min | 6 to 8 tacks, 6 to 10 gybes, less sail at 17 kn, heel at most 27°, no bump |
| `evening`, `night` | 5 s each | the anchor holds |

### 4.8 Tests and done when

- `tests/trip.test.ts`: the data; each part's start; the link there and back; the hours at anchor; the alarm; the fast time; what ends the trip; PT-92 with the learner until the sails are out, also after the windlass has switched itself off, in 12 and 30 kn; the gybes.
- Browser (in `scripts/shots-m134.mjs`, group m130): from *Sail to* to the plan, *Have lunch*, the next plan, the strip clear of the close-up window in a low window.
- Done when these and `npm run check` pass and the checklist works.

### 4.9 Decided in the M149 PR (recommended; merging accepts it)

1. The wind of the day is the same every time: 18 kn at its strongest, so that he asks for less sail once.
2. The learner can start with any part, and is not made to do them in order.
3. Time runs at ×16 in the quiet stretches: faster, and he speaks too late to follow.

## 5. M150: What went well on the way

**Independent review: recommended** (new notes in the state, a new value on the device). PR title `M150: What went well on the day out`.

### 5.1 What the learner sees

The card before the next part (and the last one) says under the plan *How it went*: one line for each moment, with a green tick or an orange arrow for "once more", and the miles with the part under engine. If something went wrong, one button names the exercise for it, and only one. In *Sail to* the parts sailed to their end have a tick. In a low window the text scrolls and the buttons stay.

### 5.2 The moments (`src/app/tripLog.ts`, pure)

| Moment | Went well when | Exercise |
|---|---|---|
| `leave`: the last line of the berth is off | no contact harder than a touch before she anchors | Leaving the berth |
| `bump`: a contact on another part | never | Leaving the berth |
| `weighed`: the anchor of the part before is up | the windlass did not switch itself off | |
| `tacks` under sail, also those that did not get through, one line for all | none ended in the captain's `irons` | Tacking |
| `gybes`, one line for all | none was accidental (the app's own gybe report) | Gybing |
| `reef`: the mainsail made smaller once it was all out, in a wind that asks for it and not under engine | before a gust turned her into the wind | Too much wind |
| `roundUp`: that gust, with no reef after it | never | Too much wind |
| `anchored`: the part's goal is reached | at the first try | A night at anchor |
| `held`: the hours at anchor | the alarm did not ring | A night at anchor |

Each has its time, place and wind, for the logbook (M151). A line that is counted stands where the first one went wrong. The notes are in `TripState.log`, so going back in time takes back what is undone. The track has a corner every 60 m and wherever the engine starts or stops driving her.

### 5.3 On the device (`src/app/tripMemory.ts`)

`sail-learn.trips`: the notes of each part as it was sailed last. Not in the link. After a reload the card shows them again when the part ended less than half an hour before on the ship's clock.

### 5.4 Tests

`tests/tripLog.test.ts`: every moment, both ways; a part of the real sail with its track; the exercises exist; a broken value on the device. Browser (group m130): after *Have lunch* the card says that the anchor held, and the part has its tick.

### 5.5 Decided in the M150 PR (recommended; merging accepts it)

1. No points and no grades: words, and at most one thing to repeat.
2. Turns are counted in one line instead of a line each: a day has about fifteen.
3. Only the last time each part was sailed is kept.

## 6. M151: The logbook page and the way back

**Independent review: required** (a second trip, a new page). PR title `M151: The logbook and the way back`.

### 6.1 The page

- A page over the whole console like Your course; both use `src/ui/fullPage.ts` (the time stands still, the keys belong to the page, Escape closes it, it closes when the window becomes a phone's). Opened by *Logbook* on the last card of a trip, and in *Sail to* once a part was sailed. Only in the waters of the trip, because only their chart is loaded.
- **Left, the chart**, north up, fitted to the track: white dashed under engine, solid under sails. Each moment of section 5 has a number; numbers at one spot stand beside each other; a moment worth doing again is orange. Pointing at a line of the list makes its number stand out. Where the chart ends, the picture slides away from its edge.
- **Right, the day in words**: the date, the miles, the moments with number, time, words and ✓ or ↻ (the same words as on the card), then the wind of these hours as a curve, from the app's own summer day at the trip's strength, with the numbers on it; the pointer reads off time and knots. In a low window only this part scrolls, the buttons stay.
- **What next**: *Worth doing again: …* (the exercise of the worst moment of all parts) and *Sail the way back*, until that is sailed.
- After hours at one anchor alone (under 200 m) it names no miles. A finger reads the curve with a tap.
- It shows the last time each part was sailed, so after a second day half of it can be from the first. Accepted: the links give every part its fixed date.

### 6.2 The way back

- A second trip in `trips.json` with one part: at anchor in Nečujam, 07:30, engine, anchor up, across in the calm, into our berth (M134). A trip of one part shows no "1 of 1" and no list of parts.
- Its end is a new moment `moored`: tied up, with or without touching something on the way in. Practise: *Entering the berth stern-to* (`enter-berth`).
- The simulated learner is tied up at 09:24 without a bump; the maestral comes up from 10:00.

### 6.3 Tests

- `tests/logbook.test.ts`: the order of the moments, miles, runs of the track, numbers beside each other, the fit of the chart. `tests/trip.test.ts`: the whole way back at 18 and 22 kn. `tests/tripLog.test.ts`: `moored`.
- Browser (group `m130`): the page in a low window after lunch, Escape, the way back.

**Done when** the checklist passes, the review is answered and CI is green.
