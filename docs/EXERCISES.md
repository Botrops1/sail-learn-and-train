# Exercises, failure modes and wind modes (plan)

**Context only. Do not build ahead.** (Phase numbers changed on 2026-10-27: the exercises are now **Phase 10**; Phase 9 is visual quality, Phase 8 the panel, status and setup phase.) This is the catalogue the later phases draw from. Each item names the phase that makes it possible (the physics and scenery) and the phase that turns it into a guided exercise (Phase 10). Ideas from the owner (2026-10-09) are marked *owner*. **Part 10a** (2026-10-30) turns section 2's sailing skills, the setting and furling of EX-C and the first failure modes into exercises: [PHASE10_SPEC](PHASE10_SPEC.md); EX-A, EX-B and EX-D come in part 10b (planned 2026-11-02, [PHASE10_SPEC](PHASE10_SPEC.md) 15–22: leaving and entering the berth stern-to at three levels, turning in her own length, a mooring buoy, anchoring with a line ashore, stern-to on our own anchor; the night time-lapse of EX-B stays for 10c), the scripted and Adriatic winds of section 4 in part 10c (planned 2026-11-09, [PHASE10_SPEC](PHASE10_SPEC.md) 23–30: local winds M94, time-lapse M95, scripted wind and *The afternoon maestral* M96, *A bura is coming* M97, *A night at anchor* M98).

Every exercise uses the same format (ROADMAP Phase 10): **what you see → what is happening → the right action → the typical mistake**. Each one ends with a **debrief**: a short timeline of what the user did, what the boat did, and, if something went wrong, which action caused it (see "Failure modes").

## 1. Harbour and anchorage exercises

| Id | Exercise | Needs | What is checked |
|---|---|---|---|
| EX-A | **Leaving and entering a marina** *(owner)*. Marina layouts: tight, medium, spacious. Traffic: busy, half busy, empty (number of other yachts). Stern-to with lazy lines (the sunk lines you pick up from the pier and take to the bow), or alongside. Engine, prop walk (the propeller pushing the stern sideways in reverse), bow and stern thrusters, crosswind. | Phase 7 (marina, other yachts, collision shapes, fenders, thrusters); engine from Phase 2 | No contact; if contact: **damage report** (what was hit, how hard, which part of our boat). Fenders count: a fender between the hulls at the contact point turns a "scrape" into "fender took it". Time, number of corrections. **Built in M74 and M75** as *Leaving the berth* and *Entering the berth stern-to* (three levels each; M78 adds *Stern-to on your own anchor*, `stern-to-anchor`: the same berth with your own anchor instead of the lazy line). |
| EX-B | **Anchoring in a bay, stern line to the shore** *(owner)*. A bay with changing depth (seabed map, shallow rocks). Choose a spot, drop the anchor in the right place, let out enough chain, back towards the shore, take a line to a rock or ring, tighten, end up in the chosen sector and direction. Then a **time-lapse test**: the wind changes over hours (e.g. evening calm, a night land breeze, a morning gust) to see whether the setup holds. | Phase 7 (bay, depth, anchor and windlass, shore lines, anchor holding/dragging); Phase 2 wind modes | Chain let out vs. depth (see the scope rule below); swing and shore clearance; final position and heading. **Damage report** for touching the bottom or rocks, or the anchor dragging into another boat. **Built in M77** as *Anchoring with a line ashore* (`anchor-shore`: a fixed spot, enough chain, dig it in, a line to a ring); the night time-lapse: **built in M98** as *A night at anchor* (`night-anchor`: the same anchoring at 18:30, then the night at ×240 with a calm, a land breeze and a squall from the north-east at 04:00; an alarm in the night ends the run). |
| EX-C | **Setting and furling the sails** *(owner)*. Point the boat to the right wind angle (motor on, slow ahead, so she keeps steering), unfurl the main and the jib in the right order, turn onto course, stop the engine. Then the reverse: head up, furl, motor on. | Phase 2 (boat moves, engine); Realistic mode (M4b/M4c) | Wind angle while unfurling (main: close to head to wind so it doesn't load up), sheet and furling-line handling, no rope running out, nothing flogging for long. |
| EX-D | **Picking up a mooring buoy** *(owner)* and leaving it. | Phase 7 (buoy, boat hook, bow line) | Approach upwind/up-current, speed at the buoy near zero, buoy reached at the bow, no line in the propeller. **Built in M76** as *Picking up a mooring buoy* (`mooring-buoy`); *Turning in her own length* (`turn-own-length`) comes with it. |
| EX-E | **Standard skills** (beginner syllabus, RYA Competent Crew / Day Skipper practical topics) | Phases 2–7 | See section 2. |

**Anchor scope rule.** The owner's instructor rule is "at least 3 boat lengths of chain" (about 47 m for this boat). The common written rule is **chain at least 4 × the effective depth** (water depth plus the bow roller's height above the water), more in strong wind (4 × depth plus 2 boat lengths in lively conditions). The app shows both and checks the larger; in a typical 5–10 m Croatian bay the instructor's rule is the larger, in 15 m or more the depth rule is. Source: PHYSICS_TRUTHS PT-31.

## 2. Standard sailing exercises (EX-E, to be detailed in Phase 10)

- First sail: make her go with the mainsheet, steer to a buoy, stop beside it (M161, built).
- Every exercise under sail once more by yourself, in a mirror and in another wind (M163, built).
- The summary of an exercise under sail shows the way she sailed and what cost most speed (M164, built).
- The speed picture (polar diagram) fills with every finished exercise under sail (M165, built).
- Trim through the points of sail: close-hauled → reach → run, sheets eased progressively (PT-22).
- Tacking (self-tacking jib: just the wheel) and the no-go zone (PT-21).
- Controlled gybe (main sheet hauled in first) vs. accidental gybe (PT-05, PT-24). The reference boat carries no preventer (owner, 2026-10-10).
- Gust response: ease the main, luff up a little, then bear away again.
- Weather helm (M103, PT-29): the wheel pulls more as the wind and the heel rise; easing the main takes the heel and the pull off. Played in Watch mode from Learn's *Feel it*. No lee helm: the model has none.
- Header and lift (M103, PT-21): the wind turns 20° towards the bow (the main flaps, bear away), then 40° the other way (head up). Wind from 90°, a scripted timetable, played in Watch mode from Learn's *Feel it*.
- Reducing sail as the wind rises: furl the jib partly, then the main (in-mast furling instead of reefing).
- Rig and hoist the gennaker (M108, PT-69, `gennaker-rig`, Sails group): the tack line, the two sheets outside everything, the halyard, the hoist in its sock; roll the jib away first; pull the sock up and trim until the front edge just curls. Played in Watch mode from Learn's *Feel it*.
- Gybe the gennaker (M108, PT-69, `gennaker-gybe`, Sails group): bear away, trim the main, gybe the boat, then gybe the gennaker (the lazy sheet takes over and the sail goes round the front), come up and trim both.
- Take the gennaker down (M108, PT-70, `gennaker-douse`, Sails group): bear away until the main hides it, ease the sheet, pull the sock down, unrig in the reverse order, roll the jib out.
- Heaving-to / stopping the boat; getting out of irons.
- Man overboard: shout, point, mark, turn back, approach slowly from downwind.
- Motoring in a confined space: turning in the boat's length using prop walk and thrusters.
- Coming alongside a pontoon with springs; leaving with a spring.
- Sailing onto and off an anchor or buoy (later, advanced).

### When an exercise pauses (M67)

An exercise does **not** pause on every Attention alert. Each exercise lists its own mistakes in `content/exercises/exercises.json`, and only those can stop time. Trim through the points of sail has three: sailing by the lee (the wind comes from the side the boom is on), an accidental gybe (the boom swings across by itself) and stopping head to wind (bow within 20° of the wind and under 1 knot for 5 s, "in irons"). Other alerts, such as heeling or a stalled sail, never pause. The setup card names the exercise's mistakes under the "Pause when I make a mistake" box. The same mistake cannot pause again within 10 s, and nothing counts in the first second after Start or Back. With the box unticked, the mistake shows in the top line for six seconds and time goes on. A "serious" mistake ends the exercise instead. In the harbour exercises (M74) a mistake can also depend on the contact: a light touch or bump without a fender pauses (*A light touch*), a knock or a hard hit ends the run (*A hard knock*), and a rope round the propeller ends it too. A contact with a fender between is never a mistake. *Leaving the berth* (EX-A, leaving) is the first of these; it has an Easy, a Normal and a Hard level. *Entering the berth stern-to* (M75) is the second, with the same three levels: fenders out, line up, back in slowly, stern lines, lazy line, tighten. On Hard the neighbours' bow lines count: a keel or rudder over one pauses with *Over a neighbour's lazy line*, the propeller over one in gear ends the run with *A rope round the propeller*; the lines are drawn at every level.

## 3. Failure modes: "how the boat gets out of control"

The physics phases must make these **happen by themselves** from wrong actions, not as scripted animations. Phase 10 adds the debrief that explains them. Rules in PHYSICS_TRUTHS where they exist; the rest are `to-verify` until sourced.

| Failure | What causes it | What the user sees | Phase |
|---|---|---|---|
| Round-up (the boat turns into the wind by itself, the wheel can't stop it) | Too much sail for the wind, main sheeted hard in a gust, too much heel | Heel grows, the wheel pulls, the rudder loses grip, the boat swings up into the wind, sails flog | 2 (heel, weather helm, rudder stall) |
| Excessive heel | Over-trimmed sails, not easing in gusts, too much sail out | Heel past about 30°, speed drops, water near the side deck | 2 |
| Accidental gybe | Running too deep, wind shift, steering error | Boom crosses violently, peak load on the main sheet, "GYBE" | 1 (side), 2 (energy, loads) |
| In irons (stuck head to wind) | Tacking too slowly, pointing too high | Boat stops, sails flog, no steering | 2 |
| Rope running out | Opening a loaded clutch without the winch (PT-18) | Sail flies out, rope tail whips | 1 (M4b) |
| Winch cut-out | Winching against a fighting rope or too much load (PT-19a) | Winch stops | 1 (M4b) |
| Sail damage | Long flogging in strong wind, furling under full load | Warning, then a torn-sail state | 2 |
| Lost fender | Fenders left out while sailing above a few knots | Fender bounces, then is gone (counted in the debrief) | 7 |
| Line in the propeller | Lazy line, shore line or sheet in the water while the engine is in gear | Engine stalls, steering by engine lost | 7 |
| Anchor dragging | Too little chain, bad holding ground, wind increase | Position drifts, anchor alarm | 7 |
| Grounding / hitting rocks | Too shallow, wrong position in the bay | Hard stop, damage report | 7 |
| Collision with a yacht or the pier | Too fast, crosswind, wrong use of prop walk or thrusters | Damage report (fenders taken into account) | 7 |

## 4. Wind modes

A setting in the Wind tab from Phase 2 on; exercises pick one. Phase 1's hand-set test wind stays as "Manual".

| Mode | Behaviour | Phase |
|---|---|---|
| Manual | The current dial and speed slider | 1 |
| Steady | Constant direction and speed | 2 |
| Gusty | Short gusts (stronger, often veering) and lulls around a mean; strength and frequency adjustable | 2 |
| Shifty | The direction swings back and forth around a mean | 2 |
| Building / dying | Speed rises or falls over minutes (time-lapse available) | 2 |
| Scripted | A sequence used by an exercise (e.g. the EX-B night) | 10c (M97: an exercise's `wind`; M98: the night's) |
| Adriatic presets (local winds; PHYSICS_TRUTHS PT-63 … PT-66) | **Maestral**: afternoon sea breeze from the NW, builds around midday, dies in the evening. **Bura**: from the NE, cold, very gusty and sudden, strongest near the mountains. **Jugo**: from the SE, steady, builds big waves, often with rain and low cloud. || 10c (M94: Summer day, Bura, Jugo in Conditions → Local winds) |

## 5. Equipment these need (added to BOAT_REFERENCE when built; anchor, cleats and fenders are drawn in Phase 6 and work from Phase 7)

- **Bow and stern thrusters** *(owner)*: one tunnel thruster at the bow and one at the stern (each tunnel has an opening on both sides, so four openings in total). Control and power unknown: a photo of the thruster control at the helm would help. Thrusters push the bow or stern sideways and work best at low speed (to-verify).
- **Fenders** *(owner; RU кранцы)*: soft fenders hung over both sides for harbour work; taken in before sailing, or they bounce and can be lost.
- **Anchor and windlass**: electric windlass at the bow with a remote at the helm, chain counter (BOAT_REFERENCE "Foredeck").
- **Shore lines and lazy lines**, boat hook, mooring buoys, rocks and rings in bays.
