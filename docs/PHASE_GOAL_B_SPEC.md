# Sail to a goal with advice from the captain, part B (M134–M135)

The captain helps the learner into the berth: along the marina, a stop in front of the berth, a turn on the spot, backwards in, lines on. M134 in calm weather (up to 8 knots of wind), M135 in more wind. Part A is [PHASE_GOAL_SPEC](PHASE_GOAL_SPEC.md) (M130–M133, built); its section 10 item 10 asked for this part. It is stage 3's first step in the desktop plan. Planned on 2026-12-26 together with the build of M134, so sections 3 to 5 describe what is built and measured.

## 0. How to use this spec

- One milestone per PR, M134 before M135. PR title `M<N>: <name>`. Each PR says `Closes #<its milestone issue>`.
- Read sections 0 to 4, then your milestone's section. Part A's conventions (its section 2) and its "Text is data" and "Without a goal nothing changes" rules apply here too.
- Numbers live in the block `captain.berth` of `content/boat/hanse508.json`; all are **tunable** and all are assumptions of this model, not of a real Hanse 508.
- Made for the console layout: a computer first, then a landscape tablet and an unfolded foldable. No work for the upright phone.
- German, Norwegian and Russian are AI drafts (`textStatus: "draft"`); run `npm run review-doc -- de`, `-- no`, `-- ru` after changing them.

## 1. Goal and scope

**In scope:** one more goal in *Sail to* in each area, our own berth: *The marina: our berth* (made-up marina, every layout and traffic setting) and *Trogir marina: our berth*. The captain leads her there from anywhere at sea, on part A's rules as far as the marina, then with this spec's. Easy and Realistic ropes; the Hanse 508 and boats imported on its layout.

**Out of scope:** berths other than our own; alongside; bow-to; a visitor's berth in a bay; a boat without both thrusters (nothing here is tuned for it); a "do it for me" button; moving traffic in the marina.

## 2. What the manoeuvre is, and its sources

The same order as in a charter marina with lazy lines (a line from the sea bed that holds the bow): fenders out on both sides; slowly along the fairway; stop in front of the berth; turn her stern to it; slowly astern; the stern line on the windy side first, then the other; the lazy line to the bow and tight; engine off.

| What he relies on | Rule |
|---|---|
| Fenders take a slow contact | PT-50 |
| She carries her way, and astern stops her | PT-49 |
| Thrusters work at low speed | PT-33 |
| A side wind pushes a slow boat aside | PT-47 |
| Stern-to, the bow must be held | PT-51 |
| No gear while a line is slack astern | PT-52 |
| The stern line on the windy side goes first | PT-90 (new, to-verify: the pages that say so could not be opened from here) |

**Short pushes.** In this model she turns on for a long time after a push of the thrusters: one second of both, opposite ways, gives 1.8° a second, and without a push the other way she turns 18 to 27° in the next 25 s. A thruster held until the captain says "stop" overshoots by as much as the learner needs to read. So he asks for a push of 1 to 3 seconds, lets her turn, and asks for the next one. How long a real yacht turns on is not known here (assumption).

## 3. Data

- `content/areas/goals.json`: a goal of kind `berth` with its marina's id in `place`; its `eastM`/`northM` are not used, because the berth of the made-up marina moves with the layout. `entries`: the way into the marina from open water, by place id, as far as it is the same for every berth.
- `content/boat/hanse508.json`, `captain.berth`: distances, speeds, lever settings and thruster times ([BOAT_REFERENCE](BOAT_REFERENCE.md)).

## 4. Where the code lives

- `src/model/berth.ts`, pure: `berthOf(place, harbour)` (where it lies, which way the bow points, the spot in front of it, the way in), `berthView(berth, boat)` (metres to the quay, metres aside, degrees to turn), `nextOfWay`.
- `src/app/berthAdvice.ts`, pure: `goalsHere(state)` (the area's goals where they lie now: every list, pin and distance reads this, not `areaGoals`), `stepBerth` (how far she has got), `berthDraft` (what he says).
- `src/app/goal.ts` hands over to `stepBerth` from `stepPark`; `src/app/captainAdvice.ts` hands over to `berthDraft` once `memo.park` is set.
- `AdviceAct.pushS`: hold that thruster so many seconds. `GoalMemo.pushedS` counts the seconds of the push on the app's clock (at ×1 they are the learner's seconds, 5.2), `restS` the pause after it. A push stays asked for until it is done, however long the learner reads.
- `src/app/harbourGuide.ts` `nextPush`: which side of a thruster glows.

## 5. M134: Into our berth in calm weather

**Independent review: required** (the store's goal step, boat handling).

PR title `M134: Into our berth in calm weather`. `CI groups: m130, m40, m44, m121, m141, m36`.

### 5.1 The stages (`memo.stage`)

| Stage | Ends when |
|---|---|
| `in`: along the way in | the sails are away and she would glide as far as the spot in front of the berth (`stopReactS`, `stopMps2`), or has gone past it |
| `turn`: stop, turn the stern to the berth, move in front of it | she points straight out within `turnedDeg`, lies within `besideOkM` of the middle, and is at rest |
| `back`: astern into the berth | the stern is `stopGapM` from the quay (earlier the faster she goes); more than `missM` or `missDeg` off inside the berth → `out` |
| `out`: out of the row again, ahead, or astern when she lies bow first | the whole boat is clear of the row (`outsideM`) → `turn` |
| `lines`: tying up | both stern lines and the lazy line are on, and the engine is off: parked |

- Between the yachts of the row (`rowM`, `rowAsideM`) he never lets her turn: crooked there means `out` first.
- She never goes back from `turn` to `in` while she still moves (`lostMps`): without this he changed between "stop" and "glide" ten times a second when she came in fast.
- More than `besideM + passM` off the way in, or `parkLeaveM` from its beginning: parking ends and the way over open water is planned again.

### 5.2 What he says, in order

1. Something holds her (anchor down): cast off. A line in the propeller: that first (part A).
2. From `normalTimeM` before the berth: time back to ×1, because a push of two seconds is over in half a second at ×4.
3. In `in` and `turn`: more wind than he helps in (`maxWindKn`; `maxWindTightKn` where the fairway is narrower than `tightM`, the made-up marina's *tight* layout) → he says so and asks for nothing else. The smaller of the goal's smoothed wind and the wind set counts.
4. The fenders out, in every stage from the first point of the way in until she is tied.
5. `in`: part A's engine and sails; pointing the wrong way in the marina: stop, then turn on the spot; round a corner with both thrusters; slowly ahead at `leverInPct`; the lever to the middle from `glideM` before the spot.
6. `turn`: stop; lever to the middle; a push sideways when she points straight out but lies beside the berth (a little to windward of it, `upwindS`), or lies across the fairway and the wind has set her `acrossOffM` off its middle; else pushes that turn her.
7. `back`: lever astern, middle or a little ahead for the speed of `speedBack`; the stern thruster in short pushes, so that her stern points at the berth. One thing at a time: a push only once the lever is where he asked for it, never while he brakes, and the lever stays during a push. (Before this rule a slow reader heard about the brake too late and hit the quay in 9 of 16 runs.)
8. `lines`: stop at the quay; lever to the middle; the stern line on the side the wind comes from (over `crossKn` across), then the other. One out of reach: straighten her, push her sideways, or tighten the one that is on. The lazy line; wait while the crew walks it to the bow, with the bow thruster if the bow swings off; tighten it; more than `asideM` off the middle: tighten the stern line on the other side; engine off; parked.

### 5.3 On the screen

- The goal stands last in the list and has a flag on both maps; the dotted line leads along the marina.
- The side of a thruster he asks for glows until it is pushed (also on part A's way out of the marina).
- The folded *Harbour gear* button glows while he asks for something inside it: fenders, a line, the anchor. Inside, the part glows as before.
- His bubble keeps clear of the window *Your berth from above*.

### 5.4 Tests

- `tests/berth.test.ts`: the berth and the way in of both marinas, `berthView`, `nextOfWay`, the goal's place, the link.
- `tests/captainAdviceBerth.test.ts`, `tests/captainAdviceBerthReal.test.ts`: whole runs with a learner who acts at once or reads each new sentence for 2 s: parked within 420 s (made-up marina) and 600 s (from the Trogir channel), at most one more try, no contact harder than a light touch, and half a minute later the stern within 2.5 m of the middle; every layout; from open sea under sail into each marina; from ×4; without fenders, with sails out and bow first; the rules one by one; PT-90.
- Measured with the final rules, from 8 wind directions each: a reader of 2 s in the medium and spacious layouts (busy and empty) at 8 kn, in the tight one at 5 kn, in Trogir at 8 kn; a reader of 4 s at 5 to 6 kn in both marinas; a quick one at 7 kn. All 80 runs parked, 79 without a bump, one with a gentle one. In lighter wind (3 and 6 kn, tight 3 and 5 kn, half busy) 48 of 48 parked, one with a bump: wind from 45° at 6 kn, where the two stern lines pull a corner of the stern onto the quay. Two other rules tried for that case (straighten before the second line; push her sideways while the crew walks) did not remove it: a case for M135. 4 to 5 minutes, slow readers up to 8. More wind than this is M135.

### 5.5 Browser check (`scripts/shots-m134.mjs`, joins `m130`, test clock)

In front of the berth he asks for a short push, both sides glow, the bubble is clear of the berth from above; the push with the keys, then "let go"; at the quay the folded gear glows, then its button, then the other line.

### 5.6 Decided in the M134 PR (recommended; merging accepts it)

1. **Up to 8 knots of wind,** 5 in the made-up marina's tight layout (M135: 10 and 8). Above that he says so and suggests less wind or another goal. More belongs to M135.
2. **Short pushes with a number of seconds,** not "hold until I say stop".
3. **Both marinas,** the made-up one with every layout.
4. **He asks for another try** when she comes in crooked, instead of correcting inside the berth.
5. **The stern line on the windy side goes first** (PT-90).
6. **He asks for normal time (×1)** before the berth; the app does not change it by itself.

### 5.7 Done when / not in this milestone

Done when 5.4, 5.5 and `npm run check` pass and the checklist works. Not here: more wind (M135), other berths. Known: tied up, her bow may swing up to about 20° towards the yacht to leeward, on the fenders, because the lines give as they do in the harbour exercises.

## 6. M135: Into our berth in wind

**Independent review: required.** PR title `M135: Into our berth in wind`. Built; the numbers are the block `captain.berth`.

### 6.1 What changes for the learner

The captain helps in up to 10 knots of wind (8 in the made-up marina's tight layout; before: 8 and 5). He stops to windward of the berth and lets the wind set her down, has the bow held by its thruster between the yachts, asks for the first line while the engine still brakes, and goes out for another try when the wind has set her aside before a line is on. In more wind he offers the nearest anchor bay, with one click.

### 6.2 What was measured first

- M134's rules, both marinas, 8 directions, a reader of 2 s: 15 of 16 parked at 10 kn, 5 of 16 at 12 kn. He stopped beside the berth, she drifted 4 to 5 m during the turn, and he then waited for her to lie still, which she never does in that wind.
- Drift: about 0.021 m/s for each knot across (0.16 m/s at 8 kn, 0.25 at 12, 0.31 at 15), after about 15 s. Both thrusters the same way beat 15 kn.

### 6.3 The rules (decided in the M135 PR; recommended, merging accepts it)

1. **She lies still** when she moves no more than the wind sets her (`driftMpsPerKn`).
2. **Where she stops** (`stopSpot`): against the wind from the spot in front of the berth, by the drift of `turnS + upwindS` seconds along the row and of `turnS` across the open water, there at most `outMaxM`.
3. **In the marina** the lever goes to the middle over `inOffMps`, until `inOnMps`: with the wind behind her 20 % is too fast. In front of the berth he stops her from `turnMps` while she turns and from `straightMps` once she points straight out.
4. **She starts back** a little beside the berth, as far as she can steer sideways on the way (`backAsideMps`, `backS`; less against the wind). More than `farAsideM` beside it she motors back up along the row.
5. **`back`**: the stern aims to windward of the middle by the drift of `linesS` seconds, at most `leeMaxM`. Nearer than `holdBowM`, with more than `holdBowKn` across, the bow thruster holds the bow in place of the stern thruster. Nearer than `nearGapM` she may lie `missNearM` off before he goes out again.
6. **`lines`**: with more than `holdBowKn` across he asks for the windward line while the engine still brakes her (under `takeMps`). More than `roundAgainM` aside with no line on: out again. A line out of reach because she lies too far out: a little astern. While the crew walks the lazy line, both thrusters hold her within `walkAsideM`.
7. **Over the limit** `params.goal` names the nearest goal of kind `anchor`; the bubble shows it as a button (`captain-offer`) on its lower edge. He also refuses in `back` while she is still outside the row (`outsideM`); between the yachts he brings her in all the same.
8. **Out of the made-up marina** (found in the review: with the bay as the new goal he had no way out of it for her). Its list in `content/areas/goals.json` is empty, which means: the way into our berth the other way round (`exitOf`). Between the yachts she turns round as on the way in: stop, lever to the middle, both thrusters (`turnRound`); moving on during the turn hit them in every run. The advice `leaveMarina` ("motor out first, to the west") is gone.

Tried and left out, because it changed nothing or made it worse: more speed on the way back, the lazy line before the second stern line, a stop short of the quay counted as arrived.

### 6.4 Tests, bands and browser check

- The plan's band at 12 kn was: 28 of 32 parked, 28 without a contact harder than a touch. Measured at 12 kn: 32 of 32 parked, 26 without; and a reader of 4 s failed 4 of 8 in the made-up marina. So 12 kn is not reached, and the limit is what the runs show, as the plan says.
- **At the limit and below** (3, 6, 8, 10 kn), a reader of 2 s, 700 s, both marinas, 8 directions, in the made-up one also empty, busy and spacious: 160 of 160 parked, 156 without a bump (at 10 kn 36 of 40). Tight layout at 5 and 8 kn: 16 of 16, 15 without.
- A reader of 4 s, 900 s: 48 of 48 parked at 6, 8 and 10 kn, 41 without a bump.
- **From inside the made-up marina to the bay**, four starts (in the berth, in front of it, in the lane, at the entrance), 4 directions: medium layout at 5, 11, 14 and 20 kn 64 of 64 arrive, 59 without a bump (all five at 20 kn); tight and spacious at 9 kn 32 of 32, 28 without (all four tight). Before: from the lane none.
- `tests/captainAdviceBerth.test.ts`: 8 directions at the limit, PT-91, two at the tight limit, one knot over it he refuses and names the bay, from the lane out to the bay without a bump, no switching between `turn` and `in`; `tests/captainAdviceBerthReal.test.ts`: two at 10 kn. M134's runs stay as they are.
- Browser check: in M134's file (`scripts/shots-m134.mjs`): the offer stands inside his words, and one click makes the bay the goal.

### 6.5 Not in this milestone

More than 10 knots, gusts that turn, waves in the marina, help from a marina dinghy.

### 6.6 After the review: held in place, and out in strong wind (issue 417; recommended, merging accepts it)

1. **After refusing the berth he keeps her where she is** until the learner has chosen (`holdHere`). Across the wind: both thrusters against her drift, each end by itself. Along it: the lever a little ahead or astern. The words name the greater part, in a slanting wind both, and say to press a thruster while it glows. Before he said *lever to the middle* only, and she drifted onto the yachts. 256 runs of 120 s (medium and tight, 12 to 25 kn, 8 directions, 4 places): 131 with a contact before, none of the 192 up to 20 kn now, 8 of 64 at 25 kn. The figures are for a learner who presses what glows and lets go when it stops; pushes at random moments still touch the neighbours in about one run in three.
2. **Out of the made-up marina** (this replaces rule 8's plain turn): slowly out of the berth, gliding with the wind behind; in the lane first to its windward side (`toMiddle`), then round (`turnInLane`), with one thruster alone while the other would push her to leeward and a little lever while she drifts along the lane; then along the windward side with the bow turned to the wind (`laneSteer`), the thrusters helping until she is fast enough (`laneThrust`; the words say to press the one that glows, because without them she can end up standing across the lane). She is past the first point of the way only where she can come to rest near it (`passedM`).
3. **Measured** from the berth to open water, a reader of 2 s, 32 runs each. With a bump: medium at 20 kn 7 before, 0 now; spacious at 20 kn 3, 0; tight at 9 kn 6, 0; tight at 14 kn 12, 1. Tight at 18 kn: 4 now. 17 of the runs before never arrived; all do now.
4. **Left as it is:** at the limit of 10 kn about one parking in ten still touches the quay a little harder than a touch (0.16 to 0.18 m/s; the limit of a touch is 0.15). A longer distance to the quay, no pull on the stern line, the engine ahead or stopped earlier: each was tried and changed nothing or fouled the propeller with the lazy line.
