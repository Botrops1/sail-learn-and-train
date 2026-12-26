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
6. `turn`: stop; lever to the middle; a push sideways when she points straight out but lies beside the berth (a little to windward of it, `upwindMPerKn`), or lies across the fairway and the wind has set her `acrossOffM` off its middle; else pushes that turn her.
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

1. **Up to 8 knots of wind,** 5 in the made-up marina's tight layout. Above that he says so and suggests less wind or another goal. More belongs to M135.
2. **Short pushes with a number of seconds,** not "hold until I say stop".
3. **Both marinas,** the made-up one with every layout.
4. **He asks for another try** when she comes in crooked, instead of correcting inside the berth.
5. **The stern line on the windy side goes first** (PT-90).
6. **He asks for normal time (×1)** before the berth; the app does not change it by itself.

### 5.7 Done when / not in this milestone

Done when 5.4, 5.5 and `npm run check` pass and the checklist works. Not here: more wind (M135), other berths. Known: tied up, her bow may swing up to about 20° towards the yacht to leeward, on the fenders, because the lines give as they do in the harbour exercises.

## 6. M135: Into our berth in wind

**Independent review: required.** PR title `M135: Into our berth in wind`. Not started; needs M134 merged.

### 6.1 What changes for the learner

The captain also helps in 8 to 15 knots of wind, and says when it is too much. Three things are new: he stops to windward of the berth and lets the wind set her down; he goes astern with more speed, because a slow boat is pushed aside more; and with the wind across he has the bow held by the thruster until the lazy line is on.

### 6.2 First step: measure

These rules are not tried yet. Before anything else, run M134's rules with `maxWindKn` 15 from 8 directions in both marinas (as in 5.4) and write down where each run fails; change one rule at a time. What is known: at 8 kn a side wind sets her about 0.15 m/s aside, so one minute of tying up is 9 m without a line; at 10 kn some runs fail in the turn or on the way back.

### 6.3 Rules to try, in this order

1. `besideM`: more to windward, by the seconds the way back will take, not a fixed amount for each knot.
2. `speedBack` by the wind across the berth: up to 1.0 m/s while the stern is more than 9 m from the quay.
3. Out again earlier: judge where she will be at the berth's mouth, not where she is.
4. In `lines`: the windward stern line at once, tight, before the lever goes to the middle; sideways pushes against the wind until the lazy line is on.
5. Over the new limit: he advises the way to the anchor bay instead, with one tap to set that goal.

### 6.4 Tests, bands and browser check

At 12 kn from 8 directions in both marinas, a learner who reads for 2 s: at least 28 of 32 runs parked within 600 s, at most two more tries, no contact harder than `touch` in 28 of them. At the new limit he refuses one knot above it. M134's runs stay as they are. If 12 kn cannot be reached, the limit is what the runs show, and the PR says so. The browser check adds one picture of the new advice to M134's page.

### 6.5 Done when / not in this milestone

Done when 6.4 and `npm run check` pass and the checklist works. Not here: gusts that turn, waves in the marina, help from a marina dinghy.
