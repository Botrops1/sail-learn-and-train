# Archive: checklists of merged milestones

The phone checklists of milestones M0 to M99, moved out of `docs/WORKFLOW.md` (2026-11-14) so that the file the owner reads stays short. Nothing was changed in the move. Search it with `grep -n "^#### M<N>\|^### M<N>"`. A new phase's checklists go into WORKFLOW under a "Checklists" heading and move here when the phase part's sign-off milestone merges.

### M0: Scaffold

- [ ] The site opens. The footer shows a version that matches the PR's latest commit (on the live site: the merged commit).
- [ ] Portrait phone: the 3D area is on top and the panel below. Rotate to landscape or unfold: they switch to side by side.
- [ ] On a computer, narrowing the browser window below about 700 px switches the layout live.
- [ ] `?debug=1` shows the debug overlay with FPS and layout mode.
- [ ] No visible errors; the page itself does not scroll sideways.

### M1: Static boat

- [ ] The boat looks like the side and top sketches in `docs/reference/` (mast about 40 % from the bow, long boom, two wheels at the back, keel under the middle).
- [ ] One-finger drag rotates, pinch zooms, two-finger drag pans. The camera never goes under the water.
- [ ] Camera presets work: Side (port), Side (starboard), Top, Bow, Helm.
- [ ] Tapping the mast, boom, a wheel, a winch, the keel or a stay shows a card with its name and a one-line explanation.
- [ ] Matches the photos in `docs/reference/photos/`: rigid vang strut from the mast foot to the boom, straight jib track just in front of the mast, one winch per side by the wheels, clutch bank in front of each winch, JIB ROLL clutch on the port side deck.

### M2: Mainsail, boom and test wind

- [ ] Wind tab: dragging the dial moves the wind arrow; wind streaks and the masthead indicator follow.
- [ ] `?wd=90&ws=12&ms=0`, then ease the main sheet step by step: the boom swings out to **port** (left when looking forward). Near 100 % it stops at about 72°. (PT-02, PT-04)
- [ ] Same, but the wind from the other side (`wd=-90`): the boom goes to **starboard**. (PT-02)
- [ ] `?wd=0&ws=12`, ease the main sheet 0 → 100 %: the boom stays in the middle, the sheet sags, the sail flaps. (PT-01, PT-03)
- [ ] `?wd=60&ws=12&ms=100`: the boom lines up with the wind, the sheet sags, the sail flaps. Haul in until it stops flapping. (PT-03)
- [ ] `?wd=175&ws=12&ms=100`: running downwind, the boom rests at about 72° and the sail is full, not flapping.
- [ ] Paid-out metres: the first 10 % of easing moves the boom much more than the last 10 %. (PT-06)
- [ ] `?wd=90&ws=20&ms=50&vg=100`, then `vg=0`: with the vang eased, the boom end is higher and the top of the sail is more open. (PT-07)
- [ ] `?ws=0&tl=0&vg=0`: both ropes are shown as "fighting". (PT-09)
- [ ] Wind 170 → 180 → −170 → −165: the boom stays, then swings across with a "GYBE" label. (PT-05)
- [ ] Changing "Mainsail out": the sail gets smaller from the back; the "in" furling tail moves one way, the "out" tail and the outhaul the other. (PT-12)
- [ ] `?wd=90&ws=12&ms=40`, set "Mainsail out" to 0 %: the boom drops onto its stop and stays; easing the main sheet does not move it; the panel says "furled". (PT-14)
- [ ] `?wd=40&ws=12&ms=20`, turn the wind to −40 (across the bow): the boom crosses at normal speed with a "Tack" note, not "GYBE".

### M3: Self-tacking jib

- [ ] `?wd=30`, then `wd=-30`: the car slides across the track and the jib fills on the other side. (PT-10)
- [ ] `?wd=0`: the jib flaps in the middle.
- [ ] `?wd=90&js=0`, ease the jib sheet to 100 %: the jib opens only to about 30–35°, and its top twists more than its bottom. (PT-11)
- [ ] `?js=0`, try to furl the jib: it stops with a hint to ease the sheet. Ease the sheet: furling continues. (PT-13)

### M3b: Visual pass

- [ ] The boat looks more real: white gelcoat hull with a dark stripe at the waterline, teak cockpit and side decks, silver mast and boom, sails with faint seams, a sky with clouds, rippled water, soft shadows (View tab → Detail: High).
- [ ] `?wd=175&ms=100`, look from above (Top) and close up at the lower spreader on the left: the mainsail rests against the spreader tip and the wire, it does not pass through them. Same with `wd=-175` (other side).
- [ ] `?wd=60&ms=100`, Helm view and close up at the sprayhood: no rope goes through the sprayhood. The main sheet comes down just in front of it.
- [ ] Close up at the mast foot: each line comes down the mast almost vertically to its own small block, then runs flat aft into a grey covered channel; no rope cuts straight across from the mast to the cockpit.
- [ ] Follow the JIB ROLL line (blue, left side deck): past its clutch it runs aft to the left winch, wraps round it and ends in the top of the winch.
- [ ] View tab → Detail: High / Low switches the look; the link (Share/address bar) keeps `detail=…`. On a phone it starts on Low.
- [ ] `?debug=1` on your phone, Low and High: note FPS, draw calls and triangles from the overlay.

### M4: Clutch-bank panel

- [ ] Ropes tab: the two clutch banks look like the photos, with the labels exactly as on the boat.
- [ ] Tapping "Vang" highlights the vang in 3D and shows its slider. Tapping a rope in 3D selects it in the panel.
- [ ] Tapping either "Main sheet" clutch highlights the same rope and says "one rope, two ends".
- [ ] "Main halyard" and "SPI HALYARD" show an info line, not a slider.
- [ ] Step size 1 % / 5 % works for the slider and the +/− buttons. Holding a +/− button repeats.
- [ ] The wheel control turns both wheels and the rudder.
- [ ] Share copies a link; opening it in another tab shows exactly the same state. Reset restores the defaults.

### M4b: Realistic mode, part 1

- [ ] Ropes tab → Realistic. Three station buttons: Port, Starboard, Helm. Only the chosen station can be worked; an alert shows when something happens at another one.
- [ ] Port station, `?wd=90&ws=12&mode=realistic`: drag the Vang clutch lever up (open) and down (closed). With it closed, dragging the vang tail out does nothing and says "open the clutch". (PT-15)
- [ ] Drag the vang tail onto the winch, circle clockwise twice: the drum shows 2 turns. Circle anticlockwise: turns come off.
- [ ] Put the tail in the self-tailer, hold the winch button: the vang comes in; let go and it stops.
- [ ] Starboard station, `?wd=90&ws=20&js=30&mode=realistic`, nothing on the winch: open the Genoa sheet clutch. The jib sheet runs out fast, the jib flies out, "running" shows. (PT-18) Same at `ws=4`: it barely moves.
- [ ] Reset, jib sheet on the winch with 2 turns, tail out of the self-tailer, at 20 kn: opening the clutch, the sheet slips. With 3 turns it holds. With 2 turns at 12 kn, dragging the tail eases it smoothly. (PT-16)
- [ ] Wrap anticlockwise instead, open the clutch: the rope runs, "wrapped the wrong way". (PT-17)
- [ ] `?ws=0&tl=0&vg=0&mode=realistic`: put the vang on the port winch and hold the button: the drum slows and cuts out with the hint about a fighting rope. (PT-19a)
- [ ] Pause: open a clutch and wrap a winch while paused; nothing moves. Resume: both happen together.
- [ ] Take a rope off the winch: with 0 turns, drag the "in your hand" dot back up to the rope's clutch and it comes off. With 1 or more turns the drag is refused ("Take the turns off first"); the "Take off winch" button always works.
- [ ] Easy mode still works exactly as before; Share keeps the mode and the clutch states.

### M4c: Realistic mode, part 2

Every check is a full link: tap it, then do what the line says.

- [ ] Holding a winch button shows the strain bar; near the limit the drum slows, at the limit it stops: https://botrops1.github.io/sail-learn-and-train/?mode=realistic&wd=90&ws=20&js=30&st=starboard&wsb=a5.4.t (hold the round button). At the limit, where it stops and says "cut out": https://botrops1.github.io/sail-learn-and-train/?mode=realistic&ws=0&tl=0&vg=0&wp=b5.4.t
- [ ] Take the winch handle to the starboard winch on a loaded jib sheet: cranking clockwise struggles, anticlockwise brings the rope in slowly. (PT-19) Handle already in the winch, 25 kn: https://botrops1.github.io/sail-learn-and-train/?mode=realistic&wd=90&ws=25&js=30&st=starboard&wsb=a5.4.t&hd=starboard.w
- [ ] Main furling line slipping: https://botrops1.github.io/sail-learn-and-train/?mode=realistic&wd=60&ws=27&ms=30&mf=100&st=starboard&co=a3,b3&wsb=a2.1.t&sel=rope_main_furling_line&cam=side-starboard (the "Set it up" button in Ropes → Realistic → "Practice: the main furling line slips" opens the same). Hold the winch button: the line slips. Go to Port, tap the handle to take it, go to Mast, drag the handle into the socket, flip the switch to IN, circle the grip: the main rolls in, as long as the "out" line and outhaul clutches are open.
- [ ] The gearbox switch: IN on the left, OUT on the right; a tap flips it, a slide sets that side: https://botrops1.github.io/sail-learn-and-train/?mode=realistic&st=mast&hd=mast.w&wd=60&ws=20
- [ ] A carried handle fills the hand: https://botrops1.github.io/sail-learn-and-train/?mode=realistic&wd=90&ws=12&hd=c (the handle is with you). Try a clutch lever or the winch button: refused ("You are holding the winch handle"). Tap the handle slot (the dashed box at the left of the winch, orange now) to lay it down: now they work.
- [ ] The handle slot is always there: https://botrops1.github.io/sail-learn-and-train/?mode=realistic&wd=90&ws=12&js=30&st=starboard&wsb=a5.4.t&hd=starboard.w — the handle is in the winch, the dashed box at the left says "empty". Circle the grip wide and sloppy: the handle stays in. Drag the grip and let go anywhere but on the box: it stays in. Drag the grip onto the box: the handle comes out and lies in it. Tap the box: it takes the handle; tap again: it lays it down. Every place has such a box (Port, Starboard, Mast, Helm).
- [ ] A rope wrapped the wrong way does not go into the self-tailer: https://botrops1.github.io/sail-learn-and-train/?mode=realistic&wd=90&ws=12&wp=b5.-2.h&sel=rope_vang (drag the "in your hand" dot into the jaw on top).
- [ ] Clutch shut on a running rope warns: https://botrops1.github.io/sail-learn-and-train/?mode=realistic&wd=90&ws=6&js=10&st=starboard&co=a5&sel=rope_jib_sheet (drag the Genoa sheet lever down).

### M5: Phase 1 sign-off

Every check is a full link: tap it, then do what the line says.

- [ ] Frame rate on your phone: https://botrops1.github.io/sail-learn-and-train/?debug=1 — drag the main sheet slider and turn the boat for a while. The overlay's FPS is mostly 50 or more, and "Slowest" stays under 33 ms (never below 30 fps). Please note FPS, Slowest and Work/frame in the PR, at Detail Low and High (View tab).
- [ ] Labels in 3D (on by default): https://botrops1.github.io/sail-learn-and-train/?wd=60 — names appear on the boat (Mainsail, Mast, Boom, …). Pinch to zoom in: more names appear without covering each other. Tap "Mast": it is selected and its card opens. View tab → untick "Labels in 3D": they go (the link then has `lb=0`).
- [ ] The halyards are drawn: https://botrops1.github.io/sail-learn-and-train/?wd=60&sel=rope_spi_halyard — the gennaker halyard is highlighted, running down the front of the mast. https://botrops1.github.io/sail-learn-and-train/?wd=60&cam=top&sel=rope_main_halyard — the main halyard's tail is highlighted from the mast foot aft to its clutch on the right.
- [ ] A rope on a winch is wrapped on it in 3D: https://botrops1.github.io/sail-learn-and-train/?mode=realistic&wd=90&ws=12&cam=helm&sel=rope_vang&wp=b5.3.t — the pink vang goes round the left winch (3 turns) into the top. In the strip tap "Out of self-tailer", "Remove turn" three times, then "Take off winch": the turns come off one by one and the rope goes back into the box behind the winch.
- [ ] A rope wrapped the wrong way is drawn the wrong way round: https://botrops1.github.io/sail-learn-and-train/?mode=realistic&st=starboard&wd=90&ws=12&cam=side-starboard&wsb=a5.-2.h — zoom in on the right winch: the green jib sheet goes round it the other way and its end hangs to your hand.
- [ ] The rope ends go into a box behind each winch, and in Easy mode nothing is on the winches: https://botrops1.github.io/sail-learn-and-train/?wd=60&cam=helm — the ropes come out of the back of the clutches, run past the left winch on its inside and into the dark box behind it. Tap the box: "Rope tail box".
- [ ] Taller clutches with full-size words: https://botrops1.github.io/sail-learn-and-train/?mode=realistic&wd=60 — each label is written along its clutch, as on the boat, and "closed", "stays shut", "rolls in" are easy to read.
- [ ] Works portrait, landscape and on a foldable or tablet if available: https://botrops1.github.io/sail-learn-and-train/?wd=60
- [ ] Disclaimer in the footer ("Learning aid, not a substitute for sailing instruction."): https://botrops1.github.io/sail-learn-and-train/ — scroll the panel to the bottom. README describes what the app is: https://github.com/Botrops1/sail-learn-and-train#readme
- [ ] Every item of the Definition of Done in `PHASE1_SPEC.md` is ticked in the PR.

## 6. After Phase 1

- Ask a Russian-speaking sailor to look at `content/registry/parts.json` (or a printable list Claude can generate) and the clutch-bank screen. Mark reviewed terms `sailor-reviewed`.
- Answer the open questions in `docs/BOAT_REFERENCE.md` if you get the chance.
- Then plan Phase 2 here in chat before starting it in Claude Code, the same way as Phase 1. (Done 2026-10-10: [`PHASE2_SPEC.md`](PHASE2_SPEC.md) and section 7 below.) Later phases start with `/plan <N>` (section 3.1).

## 7. Phase 2

Same loop as section 2: one session and one PR per milestone (M6 … M13, [`PHASE2_SPEC.md`](PHASE2_SPEC.md) section 5), started with `/milestone <N>`. The spec gives every formula, number and test, so **Sonnet at high effort** can build each milestone. M11 and M12 need a `/review` with Opus (the spec's milestones table has a review column; the PR reminds you).

### 7.1 Checklists

New link settings (PHASE2_SPEC 6.4 and later): `hdg` heading (compass °, default 0), `wd` the true wind's compass direction (old links: heading 0, so the picture is the same), `held=1` boat held still, `bs` boat speed at the start (kn; without it the boat starts at her steady speed), `ap=off|hdg|wind` autopilot (default: holding the heading) with its target `apt`; M7 `cam=map`; M10 `wm`, `seed`, `wg`, `tx`, `tb=0`; M12 `eng=1`, `lv`. Replace `<N>` with the PR number.

#### M6: The boat sails

- [ ] Sailing across the wind: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100 — the strip at the top shows about 7.7–8.8 kn and "AUTO 0°". "App" (the apparent wind, what the sails feel) is further forward than "True 90° S" (about 55–60°). The water grid streams past and there is a wake behind the boat. (PT-20)
- [ ] Held still is Phase 1: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100&held=1 — the strip says "Held still", App = True, nothing moves.
- [ ] Stuck head to wind ("in irons"): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&ms=10&js=10&bs=6&ap=off — she slows down, both sails flap, and within about a minute she stops (she may drift backwards a little). Ropes tab → turn the wheel: once stopped, she does not turn. (PT-21, PT-35)
- [ ] Autopilot, heading: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100 — Ropes tab → autopilot "Heading" is on. Tap +10: she turns 10° to starboard (right) and holds it. Then move the wheel: the autopilot goes to Standby with a notice.
- [ ] Autopilot, wind angle: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100&ap=wind — Wind tab → drag the wind arrow 20° round: the boat turns with the wind and the true angle in the strip stays 90°.
- [ ] Tack with the autopilot: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=45&ws=12&ms=12&js=0&ap=wind — Ropes tab → Tack: she turns through the wind, slows down, the jib crosses by itself (no rope work) and she settles at "True 45° P" within about 40 s. (PT-28)
- [ ] Bear away (turn away from the wind) and ease: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=45&ws=12&ms=12&js=0 — Ropes tab → tap −10 nine times (she turns until the true wind is about 135° on the starboard side): with the sheets still pulled in she is slow; ease the main sheet and the jib sheet to 100 % and the speed comes back to about 6 kn. (PT-22)
- [ ] Wind presets are now relative to the bow: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12 — Wind tab → tap "45° starboard": the wind arrow moves to 45° from the bow.
- [ ] Old links still work: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60 — the boat sails with the wind 60° on the starboard bow (the Phase 1 picture) and the autopilot holds the course.
- [ ] Frame rate: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100&debug=1 — FPS mostly 50 or more, "Slowest" under 33 ms. Please note the numbers in the PR.

#### M7: Map and wind instrument

- [ ] The map: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=45&ws=12&ms=12&js=0&cam=map — the boat (large) in the middle, a red wedge (the no-go zone, where she cannot sail) pointing into the wind, "Close-hauled" in bold, the box "True wind 12 kn from 045°", a blue arrow for the apparent wind. Wait 30 s: a grey track appears behind her.
- [ ] Zoom: same link — the map opens at its closest zoom (scale bar "10 m", the boat about 155 px long, drawn to scale). − zooms out (20 m, 50 m, 100 m …); at the 100 m scale she is drawn bigger than true size and the note "boat enlarged" shows. + zooms back in; at the closest zoom + is greyed out.
- [ ] Boat up: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=85&ws=12&ms=12&js=0&hdg=40&cam=map — tap "Boat up": the map turns so her bow points up and the grid turns with it; "North up" turns it back.
- [ ] Running downwind: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=175&ws=12&ms=100&js=100&cam=map — "Run" is in bold, the no-go wedge points behind you.
- [ ] Tap the red wedge: the card says "No-go zone". Tap the blue arrow: "Apparent wind". Tap the boat: "Hull". Tap a name such as "Beam reach": its card. Tap the box at the top left: "Test wind".
- [ ] Wind instrument: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100 — Wind tab: the solid needle (apparent) at about 56°, the outlined one (true) at 90°, AWS about 14.5, TWS 12. With `&held=1` added both needles point the same way.
- [ ] Back to 3D: tap "Port" (the side view) on the camera bar: the boat is drawn again; "Map" brings the map back.

#### M8: Heel, forces and weather helm

- [ ] Heel: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=45&ws=20&ms=15&js=0&cam=bow — the boat leans to port (left) about 25–36°, the strip says "Heel … P", and "Heeling a lot" shows after 2 s.
- [ ] Easing helps: same link — Ropes tab → main sheet to 60: the heel gets smaller. Roll the main half in ("Mainsail out" 50): smaller again. (PT-25)
- [ ] Round-up (the boat turns into the wind by herself): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=50&ws=18&ms=15&js=20 — Wind tab → speed to 28 kn: within half a minute she heels hard, turns towards the wind although the autopilot holds full rudder, and "ROUND-UP" shows. Open the link again, set the main sheet to 50 first, then 28 kn: she holds her course. (PT-32)
- [ ] Weather helm (the boat's pull towards the wind): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=50&ws=10&ms=15&js=20 then https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=50&ws=20&ms=15&js=20 — Ropes tab: the wheel (turned by the autopilot) is turned further in the stronger wind. (PT-29)
- [ ] Rope loads: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100&sel=rope_mainsheet — the strip shows "Load … kN"; Wind tab → 24 kn: the load grows.
- [ ] A gust makes a rope slip: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&wd=90&ws=20&js=30&st=starboard&wsb=a5.2.h — open the Genoa sheet clutch: the sheet slips on the winch. With `ws=8` it holds.

#### M9: Trim quality and telltales

- [ ] Good trim: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=25&js=50&cam=side-starboard — Ropes tab → "Sails": Mainsail "Good". Zoom in (pinch) on the front edge of the main, near the mast: the little ribbons (telltales) stream straight back, green ones on this side, red ones on the other.
- [ ] Pulled in too far (stalled): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=0&js=50&cam=side-starboard — Mainsail "Stalled", the ribbons on the far (leeward) side hang down, the speed is lower. (PT-23)
- [ ] Let out too far (luffing): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=100&js=50&cam=side-starboard — Mainsail "Luffing", the near-side ribbons lift, the front of the sail flaps.
- [ ] Running, the main blocks the jib: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=175&ws=12&ms=100&js=100 — Jib "Blanketed by the main" and it hangs empty. (PT-37)
- [ ] Flogging tears a sail: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=25&held=1 — leave the phone for about 7 minutes: the damage bar fills, then "Torn" and a "Repair sails" button; the torn sail shows a dark tear. Tap Repair. (PT-38)

#### M10: Wind modes

- [ ] Gusts: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100&wm=gusty&seed=7 — about once a minute "GUST" shows; speed and heel rise in the gust and drop after.
- [ ] Repeatable: open the same link again: the gusts come at the same times (counted from opening).
- [ ] Shifts with the wind autopilot: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100&wm=shifty&wg=20&ap=wind — the boat's heading swings slowly with the wind; the true angle stays near 90°.
- [ ] Building wind, sped up: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=10&ms=20&js=25&wm=build&wg=12&tx=16 — the strip shows "×16"; within about 40 s the wind rises from 10 to 22 kn and the boat heels more.
- [ ] Dying wind: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=14&ms=20&js=25&wm=die&wg=10&tx=16 — the wind falls to 4 kn; the boat slows.
- [ ] Wind tab: the five mode buttons, the size slider, "New pattern" work; the dial shows a thin arrow for the wind right now.
- [ ] Time bar (issue #25): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=20&js=25 — over the 3D view: "Time ×1" and five buttons. Tap ">" twice: ×4, the boat moves faster. Tap "<<": ×¼, slow motion. Tap the "×¼": back to ×1. "II" pauses and resumes as before. Tap the word "Time": the bar folds to the Pause button; tap again to open it.
- [ ] Time bar hides where it has nothing to do: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&held=1 — boat held still, steady wind: only the Pause button shows.
- [ ] Time bar switch: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&tb=0 — only the Pause button shows; View tab → "Time bar" brings it back.

#### M11: Gybes

- [ ] Accidental gybe (the boom slams across): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=175&ws=20&ms=100&js=100 — Ropes tab → autopilot −10, twice: the wind gets behind the main, the boom swings across hard, a red sector flashes where it swept, and a report shows the boom speed, energy and peak main sheet load (several kN). (PT-24, PT-26)
- [ ] Controlled gybe: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=175&ws=20&ms=5&js=100 — same steps: the boom only moves a little, and the report says "Controlled gybe" with a small load. Then ease the main sheet.
- [ ] By-the-lee warning: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=175&ws=15&ms=100&js=100 — autopilot −10 once: "By the lee" shows and a faint outline marks where the boom would swing; after 3 s the warning gets stronger.

#### M12: Engine

- [ ] Idle ahead: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ws=0&eng=1&lv=11 — "Engine 8xx rpm"; after a minute about 3.3 kn.
- [ ] Cruise: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ws=0&eng=1&lv=66 — about 1,850 rpm and about 8 kn. Full ahead https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ws=0&eng=1&lv=100 — about 9.4 kn.
- [ ] Astern: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ws=0&eng=1&lv=-100 — she goes backwards, up to about 5 kn; the wheel steers the other way.
- [ ] Shifting: same link, drag the lever from astern straight to ahead: it pauses in neutral for half a second.
- [ ] Engine at the Helm station: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&st=helm&ws=0 — Start, drag the lever forward: rpm and speed rise.
- [ ] Motor-sailing: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=20&js=25&eng=1&lv=66 — faster than with sails alone.

#### M13: Phase 2 sign-off

- [ ] Frame rate on your phone, the heaviest case: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=16&ms=40&js=100&wm=gusty&tx=16&debug=1 — FPS mostly 50 or more at Detail Low and High (View tab); note FPS and Slowest in the PR.
- [ ] Every item of the Phase 2 Definition of Done (PHASE2_SPEC 14) is ticked in the PR.

## 8. Phase 3

Same loop as section 2: one session and one PR per milestone (M14 … M19, [`PHASE3_SPEC.md`](PHASE3_SPEC.md) section 5), started with `/milestone <N>`. The spec gives every formula, number and test, so **Sonnet at high effort** can build each milestone. **M14, M15 and M17 need a `/review` with Opus** before you test them (the spec's milestones table has a review column; the PR reminds you). (Issues #33 and #34 were fixed before M14, PR #42.)

### 8.1 Checklists

New link settings (PHASE3_SPEC): M14 `sea=flat|sheltered|coastal|open` (default coastal; old links open with coastal waves); M17 `clk=YYYYMMDDHHmm` the time on board in local time (default 202606011200, noon 1 June), `clock=0` hides the clock. Replace `<N>` with the PR number.

#### M14: Waves

- [ ] Waves: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=15&ms=50&js=100 — the boat sails across moving waves; she rises and falls and rolls a little. Wind tab → Waves: "Coastal" is pressed and the line says "Waves 0.7 m high, one every 3.8 s, from 090°". (PT-39)
- [ ] Wave size: same link — tap "Open sea": bigger, longer waves (1.5 m); "Sheltered": small ripples (0.3 m); "Flat": flat water, as before.
- [ ] Big waves from 45° off the bow: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=45&ws=20&ms=20&js=0&sea=open&cam=bow — she pitches (nose up and down) clearly in 2 m waves.
- [ ] Pitch and roll, held still: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=15&held=1&cam=side-port — waves from ahead: she pitches. https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=15&held=1&cam=bow — waves from the side: she rolls. The top line (speed and heading) says "Held still"; the time bar shows Pause, not the "Held still" chip, because the water moves. (PT-40)
- [ ] Waves build slowly: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=8&ms=40&js=100&tx=16 — Wind tab → speed to 25 kn: the wave line grows over about half a minute (a few minutes at normal speed), not at once.
- [ ] Pause freezes everything (issue #32): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=15 — press Pause: the waves, the wind streaks and the ripples all stop. Resume: they move again.
- [ ] Old links: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60 — the boat sails in Coastal waves.
- [ ] Frame rate: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=15&ms=50&js=100&debug=1 — FPS mostly 50 or more, "Slowest" under 33 ms, at Detail Low and High (View tab). Please note the numbers in the PR.

#### M15: Waves change the sailing

- [ ] The sails feel the rocking: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=15&ms=50&js=100 — Wind tab: the solid (apparent wind) needle keeps swinging a few degrees and the sails flick; https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=15&ms=50&js=100&sea=flat — the needle is still. (PT-41)
- [ ] Waves knock her off course: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=135&ws=15&ms=100&js=100 — Ropes tab: the wheel (turned by the autopilot) keeps moving to hold the course; with `&sea=flat` added it stays still. (PT-42)
- [ ] Head seas slow her: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=45&ws=20&ms=20&js=0&sea=open — after half a minute note the speed in the strip; then https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=45&ws=20&ms=20&js=0&sea=flat — about 1 kn faster. (PT-43)
- [ ] Running with the waves costs little: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=135&ws=20&ms=100&js=100&sea=open vs https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=135&ws=20&ms=100&js=100&sea=flat — the speeds differ by less than half a knot.
- [ ] Held still is still Phase 1: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=15&held=1 — she bobs, but the sails do not flick and the apparent wind equals the true wind.

#### M16: Wind on the water, buoys, horizon

- [ ] Wind on the water: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=6&ms=50&js=100 — light wind: smooth, light water, no white crests. https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=22&ms=50&js=100&sea=open — strong wind: darker water and many white crests (white horses). (PT-44)
- [ ] See the gust coming: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&ms=12&js=0&wm=gusty&seed=1&cam=helm — watch the water ahead (where the wind comes from); the first gust comes about half a minute after opening: a dark patch moves towards the boat; when it arrives "GUST" shows and she heels more. (PT-45)
- [ ] Buoys in 3D: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100&cam=helm — a small yellow buoy straight ahead, 200 m away, getting closer (the X on its top shows once she is within about 50 m). Tap it: "Practice buoy".
- [ ] Buoys on the map: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&cam=map — tap − four times: four yellow dots N, E, S, W around the start. Tap one: "Practice buoy".
- [ ] Horizon: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&cam=side-starboard — the water reaches the hazy horizon; no edge of the water is visible.

#### M17: Clock and sailing area

- [ ] Clock: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100 — a small "12:00" over the 3D view. Tap it: "Monday 1 June 2026 · 12:00", "Adriatic (Split) · CEST (UTC+2)", "Sunrise 05:16 · Sunset 20:28", "Light: Day".
- [ ] The clock runs with the time bar: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100&tx=16 — the clock moves 16 times faster (about 4 minutes every 15 seconds); Pause stops it.
- [ ] Set a time: open the clock, set 21 December 12:00, tap Set — "Sunrise 07:24 · Sunset 16:21", and the sun is low in the south. Tap "Noon, 1 June": back. Tap "Now": your current time in Croatia.
- [ ] Low sun: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100&clk=202606012010&cam=side-port — warm, low light from the west-north-west. (PT-46)
- [ ] Night: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100&clk=202606012300&cam=side-starboard — dark, bluish light; the boat is still readable.
- [ ] Clock switch: View tab → "Clock" off: the clock disappears; on: it comes back.

#### M18: Sky through the day

- [ ] Sunset ahead: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=30&ws=12&ms=40&js=100&hdg=300&clk=202606012028&cam=helm — she sails towards the sunset: orange sky and a warm glow ahead; then https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=30&ws=12&ms=40&js=100&hdg=300&clk=202606012028&cam=bow — looking back past her stern the sky is darker.
- [ ] Twilight: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100&clk=202606012050 — dark blue sky, a faint glow where the sun went down.
- [ ] Night: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100&clk=202606012300 — stars; the boat is readable. Turn the boat (autopilot +10): the stars stay put over the sea.
- [ ] Sunrise ahead: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=150&ws=12&ms=40&js=100&hdg=60&clk=202606010530&cam=helm — she sails towards the east-north-east: the sky glows low ahead.
- [ ] Time-lapse: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100&clk=202606011945&tx=16 — the sun sets within a few minutes and the sky goes through orange to dark blue.

#### M19: Phase 3 sign-off

- [ ] Frame rate on your phone, the heaviest case: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=20&ms=40&js=100&sea=open&wm=gusty&tx=16&clk=202606012030&debug=1 — FPS mostly 50 or more at Detail Low and High (View tab); note FPS and Slowest in the PR.
- [ ] Every item of the Phase 3 Definition of Done (PHASE3_SPEC 12) is ticked in the PR.

## 9. Phase 4

Same loop as section 2: one session and one PR per milestone (M20 … M24, [`PHASE4_SPEC.md`](PHASE4_SPEC.md) section 5), started with `/milestone <N>`. The spec gives every English text, Russian name, link and test, so **Sonnet at high effort** can build each milestone. **M20, M21, M22 and M23 need a `/review` with Opus** before you test them (the spec's milestones table has a review column; the PR reminds you).

### 9.1 Checklists

New link settings (PHASE4_SPEC): M20 `learn=<id>` opens that entry in the Learn tab (for example `learn=rope_vang`); M23 `lang=ru` shows the app in Russian (without it: English). Replace `<N>` with the PR number.

#### M20: Entries and the Learn tab

- [ ] More on the card: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?sel=sail_main&held=1 — the card at the top of the panel says "Mainsail"; tap "More": the Learn tab opens with the whole entry: other names, what it does, on this boat, typical mistakes, how sure we are.
- [ ] A rope's entry: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?learn=rope_vang&held=1 — "Vang", "Also called: kicker (British), kicking strap (British), boom vang", "Written on the boat: “Vang”", two typical mistakes, "Seen on the reference boat (photo)" with its sources.
- [ ] Show me and Back: same link — tap "Show me": the boat changes (wind 20 kn, the boom end lifts, the top of the main twists open) and the Learn tab stays. Now press your phone's Back button: the boat goes back to how it was.
- [ ] Try it: same link — tap "Vang" under "Try it in the Ropes tab": the Ropes tab opens with the vang's control.
- [ ] See also and Show on the boat: same link — tap "Boom" under "See also": the Boom entry. Tap "Show on the boat": the boom lights up in 3D and the Learn tab stays open.
- [ ] From the Ropes tab: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?sel=rope_mainsheet&held=1 — open "What does it do?" under the slider, tap "Read more in Learn": the Mainsheet entry.
- [ ] Other ropes and sails: open https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?learn=rope_jib_sheet&held=1, https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?learn=rope_main_furling_line&held=1 and https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?learn=sail_jib&held=1, tap "Show me" on each and read whether the text matches what you see.
- [ ] Old links: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60 — opens as before, on the Ropes tab.

#### M21: Glossary and search

- [ ] The list: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?held=1 — Learn tab: ten groups with counts ("Ropes (9)", "Sails and their parts (10)", …); open one and tap an entry; "‹ All entries" brings the list back.
- [ ] Search: type "kicker": "Vang — also: kicker". Type "genoa": "Jib sheet — also: Genoa sheet" (the word on the clutch). Type "mast": "Mast" comes first, then entries such as "In-mast furling gearbox" and "Masthead wind indicator".
- [ ] New texts: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?learn=fit_winch&held=1 — three typical mistakes; tap "Show me": Realistic mode at the starboard winch with the jib sheet on it; Back returns.
- [ ] Engine: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?learn=engine_control&held=1 — "Show me": the engine runs at about 1,850 rpm and she motors at about 8 kn.
- [ ] Danger zone: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?learn=env_boom_danger_zone&held=1 — "Show me": she runs downwind, and after about 6 seconds the autopilot has turned her through dead downwind: the boom crosses and the red area of its sweep is drawn.

#### M22: Sailing words, directions and winds

- [ ] Directions: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?learn=term_north&held=1 — "North", "0° on the compass"; open the group "Directions and sides (14)" and look through it.
- [ ] Port and starboard: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?learn=term_port&held=1 — "Also called: larboard (an old word, no longer used)", and the mistake with its fix.
- [ ] Winds of the Adriatic: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?learn=term_bora&held=1 — "Bora", from the north-east, gusty, "Checked against a written source"; also open "Jugo" and "Maestral" from "See also".
- [ ] Show me: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?learn=term_heel&held=1 — "Show me": she heels about 30°; in the Ropes tab ease the main sheet: she stands up. Back returns.
- [ ] In irons: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?learn=term_in_irons&held=1 — "Show me": she points straight into the wind, slows down and stops within about 40 seconds.
- [ ] Search: type "jibe": "Gybe — also: jibe".

#### M23: The app in Russian

- [ ] Switch: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?held=1 — View tab → "Language": tap "Русский": the page reloads and everything is in Russian: tabs, buttons, hints, the names over the parts in 3D, the clock card.
- [ ] One language only: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?lang=ru&learn=term_north&held=1 — "север", "Также называют: норд (…), С (сокращение)", no English words except names printed on the boat (in « ») and instrument letters (AWA, TWS …). The line "This translation has not yet been checked by a sailor" appears in Russian.
- [ ] Russian search: in the Learn tab type "бакборт": "левый борт".
- [ ] Names checked against the yacht-school textbooks: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?lang=ru&learn=rope_jib_furling_line&held=1 — the name is "линь закрутки стакселя". Then search "геннакер": "геннакер" (the sail) and "фал геннакера". Then open https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?lang=ru&learn=term_round_up&held=1 — the name is "брочинг".
- [ ] Nothing cut off: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?lang=ru&mode=realistic&held=1 and https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?lang=ru&wd=90&ws=12 — look at every tab: no button or label text is cut off; long words wrap.
- [ ] Engine numbers: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?lang=ru&ws=0&eng=1&lv=66&held=1 — the engine's rpm reads "1 860" (a space, not a comma).
- [ ] Back to English: View tab → "English": the page reloads in English.

#### M24: Phase 4 sign-off

- [ ] The review document: open the link to `docs/review/ru.md` in the PR description (after the merge it is at https://github.com/Botrops1/sail-learn-and-train/blob/main/docs/review/ru.md) and send it to a Russian-speaking sailor (your instructor) if you can. They answer by code, for example "term_north: ок".
- [ ] Every item of the Phase 4 Definition of Done (PHASE4_SPEC 11) is ticked in the PR.

## 10. Phase 5

Same loop as section 2: one session and one PR per milestone (M25 … M29, [`PHASE5_SPEC.md`](PHASE5_SPEC.md) section 5), started with `/milestone <N>` after M24 is merged. The spec gives every size, string and test, so **Sonnet at high effort** can build each milestone. **M25, M26, M27 and M28 need a `/review` with Opus** before you test them (the spec's milestones table has a review column; the PR reminds you).

### 10.1 Checklists

New link settings (PHASE5_SPEC 4.2): M27 `m=learn` opens Learn mode (without it the mode follows `mode`: Easy, or Realistic with `mode=realistic`; an old link with `learn=<id>` opens in Learn); M28 `mm=0` hides the mini-map. Replace `<N>` with the PR number. "The sheet" is the panel that slides up from the bottom of the phone screen (from M26).

#### M25: Settings menu and camera chip

- [ ] Settings: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — there is no "View" tab any more. Tap the gear at the bottom right of the 3D view: "Settings" opens with Language, Labels in 3D, Time bar, Clock, Step size, Detail, Share, Reset, Rope colour legend, Debug overlay, and at the end "About" with the version. Turn "Labels in 3D" off and close with ×: the names over the boat are gone.
- [ ] Camera: same link — the chip at the bottom left reads "Port ▾". Tap it: a menu with Side (port), Side (starboard), Top, Bow, Helm, Free, Map. Choose "Top": the view changes and the chip reads "Top ▾". Choose "Map": the map shows. Choose "Side (port)" to come back.
- [ ] Free: drag the 3D view with a finger: the chip reads "Free ▾".
- [ ] Russian: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?lang=ru&wd=60&ws=12 — the gear opens «Настройки»; nothing is cut off.

#### M26: Phone layout with a pull-up sheet

- [ ] Full screen: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — the boat fills the screen; the panel covers the lower half, with a grey handle at its top.
- [ ] Heights: tap the handle: the panel goes up to just below the instruments; tap again: it drops to a thin strip at the bottom (the boat is bigger now); tap again: half. Then drag the handle up and down with a finger and let go: it settles at the nearest of the three heights (a quick flick moves it one step).
- [ ] The boat stays in view: at each height (thin and half), the whole boat is between the instruments at the top and the buttons above the panel.
- [ ] Tapping a part: tap the boom: its card appears just above the buttons, not under the panel.
- [ ] Map: tap the camera chip → Map: the map ends at the top of the panel; its + and − buttons are visible.
- [ ] Smooth: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?debug=1&wd=60&ws=20&wm=gusty — the debug box shows 50 fps or more. Write the number in the PR.
- [ ] Turn the phone sideways: the panel moves to the right side as before; turn it back: the sheet is where you left it.

#### M27: Modes and sections

- [ ] Modes: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — the chip at the bottom left reads "Easy ▾". Tap it: Learn, Easy, Realistic, each with one line about it. Choose "Realistic": the panel shows the places (Port, Starboard, Helm, Mast) and the clutches. Choose "Learn": the Learn list comes first. Choose "Easy" again: the boat has not changed at any point.
- [ ] Blocks fold: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — in Easy, tap the title "Sails": it folds; tap again: it opens. Scroll down: Autopilot, Engine, Conditions, Learn, Rope colours are there, folded.
- [ ] Explanations: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — open "Conditions" and tap its "?": the explanations appear; tap "?" again: they hide.
- [ ] Instruments: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — tap the instrument box at the top left: the panel opens "Conditions" (wind direction and speed, waves).
- [ ] Quick − / +: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?sel=rope_mainsheet&ms=40&wd=60&ws=12 — tap the handle until the panel is a thin strip: it shows "Main sheet 40 % eased" with − and +. Tap +: 45 % eased, and the boom swings further out.
- [ ] Old learn links: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?learn=term_north&held=1 — opens in Learn mode with "North".
- [ ] More and Show me: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?sel=part_boom&wd=90&ws=12 — in the card tap "More": Learn mode with the Boom entry. Tap "Show me", then the phone's Back button: you are back on the Boom entry, still in Learn mode.
- [ ] Russian: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?lang=ru&wd=60&ws=12 — the mode chip reads «Простой ▾» and its menu «Обучение», «Простой», «Реалистичный»; open each block: nothing is cut off.

#### M28: Mini-map

- [ ] Mini-map: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — a small map in the bottom right corner, above the gear: the boat in the middle, a wind arrow at the top left and an "N" at the top right; after about half a minute a track line behind her.
- [ ] Full map: tap the mini-map: the full map opens. Tap "× Close" next to the gear: back to the same 3D view. Pull the panel up to full height: the mini-map hides; lower it: it is back.
- [ ] Held still: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&held=1 — no mini-map. Open "Conditions" and tap "Sailing": it appears.
- [ ] Switch: Settings → "Mini-map" off: it disappears (the link gets `mm=0`); on: it is back.
- [ ] Back button (decided on the planning PR #61): with the full map open, the phone's Back button does not close it (it would reset the boat); "× Close" and the camera chip do.

#### M29: Phase 5 sign-off

- [ ] Wide screen (a computer, window 1,280 px or wider): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — the panel has two columns: the Easy blocks on the left, Conditions and Learn on the right. Make the window narrower: one column again.
- [ ] Phone, all three modes: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — switch Learn, Easy, Realistic and move the sheet to each height; nothing is cut off or hidden for good.
- [ ] Smooth: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?debug=1&wd=60&ws=20&wm=gusty — 50 fps or more with the sheet at the thin strip and at half. Write the numbers in the PR.
- [ ] Every item of the Phase 5 Definition of Done (PHASE5_SPEC 11) is ticked in the PR.

## 11. Phase 6

Same loop as section 2: one session and one PR per milestone (M30 … M34, [`PHASE6_SPEC.md`](PHASE6_SPEC.md) section 5), started with `/milestone <N>` after Phase 5 (M29) is merged. **M31, M32 and M33 need a `/review` with Opus** before you test them (the spec's milestones table has a review column; the PR reminds you).

### 11.1 Checklists

New link setting (PHASE6_SPEC 4.3): M33 `fd=1` puts the fenders out (without it they are in the locker). Replace `<N>` with the PR number. Every check works at both Detail settings: for the High one, open Settings (the gear) → Detail → High.

#### M30: Hull and deck closed

- [ ] The two places you circled: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&lb=0&cam=top&held=1&sea=flat — zoom in with two fingers on the back end of the coachroof (the raised cabin roof in front of the sprayhood). Where the covered rope channel comes down to the cockpit's edge on each side, it is now a solid white moulding: no teak and no water show underneath it.
- [ ] Same link, drag the view round to look at it from the side and from behind, low over the deck: still no hole on either side.
- [ ] The rim: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&lb=0&cam=side-starboard&held=1&sea=flat — a low raised rim (the toerail) runs along the deck edge from near the bow to the stern, without flickering, and the lifeline posts stand against its inner side.
- [ ] Detail: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&lb=0&cam=top&held=1&sea=flat&detail=high — the same places at Detail High: no hole, the rim without flicker. Then Settings → Detail → Low: the same.

#### M31: Anchor and windlass

- [ ] Anchor: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=0&cam=bow&sel=fit_anchor&held=1&sea=flat — the anchor hangs in a steel roller in front of the bow, beside the jib's furling drum on the boat's right-hand side (starboard; on the left of the screen in this view from ahead), with a short chain back to the windlass, a small drum in a round dark hole in the foredeck.
- [ ] Tapping: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=0&cam=side-starboard&held=1&sea=flat — zoom in on the bow with two fingers. Tap the anchor: the card says "Anchor"; the windlass: "Anchor windlass"; the roller: "Bow roller". The chain is thin: open Learn → Anchor chain → "Show on the boat" and it lights up.
- [ ] Learn: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?learn=fit_anchor&m=learn — the Anchor entry. Tap "Show me": the bow view with the anchor; the phone's Back button returns to the entry.
- [ ] Russian: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?lang=ru&learn=fit_anchor&m=learn — the entry is «якорь», marked as not yet checked by a sailor.

#### M32: Cleats and fairleads

- [ ] Cleats: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=0&cam=side-starboard&held=1&sea=flat — zoom in: three steel cleats (two horns on two legs) stand on the rim on this side: near the bow, in the middle behind the mast's side wires, and near the stern. Turn to the other side (camera chip → Side (port)): three more.
- [ ] Fairleads: next to the bow cleat (further forward) and the stern cleat (further aft), a small steel guide with a slot on the rim.
- [ ] Tap a cleat: the card says "Mooring cleat"; tap a fairlead: "Fairlead". In Learn, the Mooring cleat entry's "Show on the boat" lights up all six.

#### M33: Fenders and the Harbour gear block

- [ ] Block: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&held=1 — scroll to the bottom of the panel: a folded block "Harbour gear". Open it: "Fenders" with "In the locker" (chosen) and "Out". The boat has no fenders.
- [ ] Tap "Out": eight dark fenders hang down both sides on thin lines, four a side, plus a big round one hanging at the back corner on the left-hand (port) side; the link now has `fd=1`. Tap "In the locker": they are gone.
- [ ] Hint: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&fd=1 — the boat is sailing with the fenders out: the Harbour gear block says "Bring the fenders in before you sail." Open Conditions and tap "Held still": the hint goes away.
- [ ] Old links: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&cam=side-port — no fenders.
- [ ] Learn: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?learn=fit_fender&m=learn — tap "Show me": the boat from the side with the fenders out; Back returns to the entry, and the fenders are back in the locker.
- [ ] Every mode: in Learn, Easy and Realistic (the mode chip), "Harbour gear" is the last block.

#### M34: Rope ends and Phase 6 sign-off

- [ ] Rope boxes, lines not in use: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&cam=helm&held=1 — look at the right-hand (starboard) winch from the helm: behind it a 30 cm gap, then a white box as wide as the block under the winch, running back to the stern. The lines drop into the gap and go into the box through a dark opening on its front face; nothing lies on top of the box. The floor is flat all the way back (no step).
- [ ] Line in hand: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&wd=90&ws=12&cam=helm&wsb=a5.0.h — one line (the jib sheet) comes past the winch, crosses the gap and ends in a coil on top of the box, in its own colour; it does not go into the box.
- [ ] Lines on the winches: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&wd=90&ws=12&cam=helm&wp=b5.3.t&wsb=a5.2.h — the turns on both winches are thinner than before and lie side by side; each line then has a short straight loose end lying on top of its box, with a closed, rounded tip.
- [ ] Smooth: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?debug=1&wd=60&ws=20&wm=gusty&fd=1&detail=low — 50 fps or more. Write the number in the PR.
- [ ] Every item of the Phase 6 Definition of Done (PHASE6_SPEC 11) is ticked in the PR.

#### M35: Folded sections

- [ ] Start folded: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — the panel shows only thin title lines (Ropes, Sails, Autopilot, Engine, Conditions, Learn, Harbour gear); none is open.
- [ ] One at a time: tap "Sails": it opens and the lines above (Ropes) stay at the top and the ones below (Autopilot … Harbour gear) sit at the bottom of the panel. Tap "Conditions": Sails folds, Conditions opens. Tap the open title: it folds.
- [ ] Scroll inside: open "Ropes" (the panel rises to full height by itself) and scroll its content: only the content moves, the title lines above and below stay where they are.
- [ ] A rope in the link: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?sel=rope_mainsheet&wd=60&ws=12 — "Ropes" is open and shows the main sheet.
- [ ] A Learn link: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?learn=term_north&held=1 — opens in Learn mode with "North" shown.
- [ ] Mode: open "Ropes", then tap the "Easy ▾" chip and choose "Realistic": "Ropes" stays open (now with the places Port, Starboard, Helm, Mast).
- [ ] Sideways: turn the phone sideways (https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12): the lines are thin too and all are visible.
- [ ] Computer (window 1,280 px or wider): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — two columns; open "Ropes" on the left and "Conditions" on the right: both stay open; the title lines are the normal, taller size.

#### M36: Notification centre

- [ ] Phone, at the start: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — at the bottom of the 3D view, between the "Port ▾" chip and the gear, there is a small round "!" button (the Attention button). No number on it, and nothing else is open.
- [ ] Empty history: tap the "!" button: a small card opens under it saying "No alerts yet…". Tap the button again (or press Escape on a keyboard): it folds.
- [ ] Reminder to bring the fenders in: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&held=1&fd=1 — open "Conditions", choose "Sailing". The "!" button shows a "1". Tap it: the list has "Bring the fenders in before you sail." with the time and a "?" button. The number is gone.
- [ ] The question mark: tap "?" on that line. The card folds and the Learn section shows the entry "Fender".
- [ ] A gybe that is easy to miss: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=175&ws=20&ms=100&js=100&tx=0.5&cam=top — open "Autopilot" and tap "−10°" twice. The boom swings across and a red "GYBE" shows for a few seconds. The "!" button turns red with a "1" or "2". Wait until the red message is gone, then tap the "!" button: the gybe is still there, with its speed and load numbers.
- [ ] Computer (window 1,280 px or wider): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — a small card "Attention" is already open at the top left of the 3D view (on a window narrower than 1,280 px it starts folded: tap the button), saying "No alerts yet…". Tap "×" (top right of the card, as on the clock card): it closes to the "Attention" button; tap the button: it opens again.
- [ ] Computer, a message: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&held=1&fd=1 — choose "Sailing" in Conditions: the reminder appears in the open card at once.
- [ ] Russian: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&lang=ru — the card opens with Russian text ("Внимание" is its title).

#### M37: Top row of the 3D view

- [ ] The wind box keeps its width (computer, window 1,280 px or wider): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&ms=100&js=100&vg=50&tl=100&mf=100&jf=100&rd=5&wd=175&ws=20&cam=top&step=5&detail=high&hdg=359&bs=7.2&ap=hdg&apt=0&tx=16&clk=202606011206 — watch the box at the top left for a minute while the numbers change (speed, heading, heel, AUTO): it does not get wider or narrower, and the time bar beside it stays where it is.
- [ ] Time bar beside the box: same link, then tap "Pause" so it says "Resume": the bar does not change width and stays on the same row as the wind box. Tap "‹" and "›" through every speed (¼ to 16): it stays on the row. (In a window about 1,280 px wide the two jump buttons « » are left out so it fits; at 1,440 px and wider they show.)
- [ ] Chips under the bar: same link: the clock (12:06) and "Attention" chips sit under the time bar, at the right.
- [ ] Folded: same link, tap the word "Time" on the bar: the bar folds to "Time" with "×16" under it and the Pause button; the wind box has no "×16" badge in either state; the chips stay under it.
- [ ] Narrow window: make the window about 800 px wide: the time bar moves under the wind box (with all its buttons) (it does not hop back and forth while the numbers change).
- [ ] Phone: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — the wind box has the same two-line look as before and does not get wider while you watch; the time bar and the clock chip sit under it as before; folded, "×16" shows under "Time" (try https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&tx=16).
- [ ] Worn sail tap: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=30&ws=24&ms=100&js=100&mf=100&jf=100&tx=16&ap=off&hdg=0 — wait until "⚠ sail" shows in the wind box (the sails flap in a strong wind from ahead; at ×16 it takes up to a minute or two). Tap it: the Learn section opens at "Mainsail" (or "Self-tacking jib").
- [ ] Worn sail in the Attention list: same link: open "Attention" (computer: it is open at the start): "The mainsail is worn out from flapping…" is in the list with a "?"; tap the "?": the same Learn entry opens. It is written once, not again and again.
- [ ] GUST tap: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100&wm=gusty&seed=7&wg=60&tx=16&cam=side-port — when "GUST" shows, tap it: the Learn section opens at "Gust".

#### M38: Right column: Mode, Settings, corners

- [ ] Mode section (computer, window 1,280 px or wider): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — the first title in the right column is "Mode: Easy" and there is no "Easy" chip at the bottom of the 3D view. Tap the title: Learn, Easy and Realistic, each with a sentence under it. Tap Realistic: the title says "Mode: Realistic", the section stays open and the boat does not change.
- [ ] Settings section: same link: the last title of the left column is "Settings" and there is no gear. Tap it: Language, Labels in 3D, Time bar, Clock, Mini-map, Step size, Detail, Share and Reset, Debug overlay and About are all there, in the column (no window over the page). Switch "Labels in 3D" off and on: the labels go and come back.
- [ ] Language: same link, in Settings choose "Русский": the page reloads in Russian and the Settings section is open.
- [ ] Corners: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&sel=part_hull — the small map is in the bottom-left corner of the 3D view and the View button ("Port ▾") in the bottom-right corner; the part card at the top does not touch them. Tap the View button: its menu opens above it, inside the view. Tap the small map: the full map opens; "× Close" sits beside the View button; tap it to come back.
- [ ] No "Rope colours": https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — there is no "Rope colours" title in any mode; open "Ropes": every rope in the list has its colour. Open the "?" of Ropes: a line says what red means (a rope that fights another).
- [ ] An old link: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&lg=0 — opens like the first link (the old "Rope colours" switch is gone).
- [ ] Smaller window (about 1,000 px wide, or a tablet): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — the "Easy ▾" chip and the gear are back at the bottom of the 3D view and work as before; there is no Mode or Settings title.
- [ ] Phone: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — nothing is different at the bottom except that "Rope colours" is gone from the sheet; tap "Easy ▾": each mode has a line under it. The gear still opens Settings over the page.

#### M39: Collapsible, resizable panel columns

- [ ] Collapse (computer, window 1,280 px or wider): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — two chips with vertical names ("Controls" and "More") and an arrow (›) float over the right border of the 3D view. Tap "More": the right-hand column disappears completely, the 3D view gets wider and the boat stays in the middle of it, and both chips are still there (its arrow is now ‹). Tap "More" again: the column comes back.
- [ ] Both folded: same link — fold both columns with their chips: no panel is left, the 3D view fills the window and only the two chips remain at the right edge. Tap the part of the boat (the hull) in the view: the part card shows over the view.
- [ ] Drag: same link — put the mouse on the border between the 3D view and the left column (the cursor changes to ↔) and drag it to the left: the column gets wider, the view narrower, up to a limit. Drag the border between the two columns too.
- [ ] Keys and reset: same link — click once on a border so it is selected (Tab also gets there); ← and → change the width (Shift: bigger steps, Home: narrowest, End: widest). Double-click the border: the original width is back.
- [ ] Remembered: fold one column and drag the other, then reload the page: the same layout is back. Opening the link again in the same browser gives the same layout; it is not part of the link, so a friend who opens your shared link sees the normal layout.
- [ ] The wind box opens a folded column: fold the right-hand column, then close the part card and tap the wind and speed box at the top of the 3D view: the column opens with "Conditions".
- [ ] Smaller window (about 1,000 px wide, or a tablet): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — no tabs and no borders to drag; the panel works as before.
- [ ] Phone: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — nothing is different.

## 12. Phase 7 (planned ahead)

Planned before Phases 5 and 6 were built; brought up to date with what Phases 5 and 6 built by `/plan 7 refresh` (2026-10-16, PHASE7_SPEC 15). Then the same loop as section 2: one session and one PR per milestone (M40 … M47), started with `/milestone <N>`. **M40 to M46 need a `/review` with Opus** before you test them; M47 does not.

### 12.1 Checklists

New link settings (PHASE7_SPEC 4.2): `m=harbour` opens Harbour mode (M41); `pl=marina` or `pl=bay` puts the boat in that place, ready (M42, M45), with `ml=tight|medium|spacious` (the marina's layout), `tr=busy|half|empty` (how many other yachts) and `pe`/`pn` (where she is); `ln=` the mooring lines (M44); `an=` (chain out), `ax=` (where the anchor lies), `as=1` (set) the anchor (M46). `tx=16` makes time run 16 times faster. Replace `<N>` with the PR number.

#### M40: Slow-speed handling

- [ ] Wind on the side: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=15&mf=0&jf=0&js=100&bs=0&ap=off&cam=top — the sails are rolled away and she stands still. Watch for 30 seconds: she slides sideways to the left (west) and her bow turns a little to the left, away from the wind. The speed at the top stays near 0 (it shows only the speed forward; add `&debug=1` to see the sideways speed in the "Low speed" row).
- [ ] The bow blows off: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=45&ws=15&mf=0&jf=0&js=100&bs=0&ap=off&cam=top — the wind comes from ahead and to the right. In 30 seconds the bow turns about 30° to the left (downwind).
- [ ] Prop walk (the propeller pushing the stern sideways in reverse): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=0&mf=0&jf=0&js=100&bs=0&ap=off&eng=1&lv=-50&cam=top — no wind, engine half astern. She goes backwards and her bow slowly turns right (the stern goes left), about 6° in 15 seconds.
- [ ] Kick ahead (a short push forward with the wheel turned): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=0&mf=0&jf=0&js=100&bs=0&ap=off&eng=1&lv=0&rd=35&cam=top — wheel hard right. In the Engine block push the lever to 60 % ahead for 3 seconds, then back to the middle. She turns right more than her speed would explain (the propeller blows water over the rudder).
- [ ] She keeps going: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=0&mf=0&jf=0&js=100&bs=4&eng=1&lv=0&ap=off&cam=top&tx=4 — 4 knots, engine in neutral. She coasts for a long way (more than 100 m) before she stops.
- [ ] Sailing as before: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — sail for a minute: nothing has changed compared with the live site.

#### M41: Thrusters and Harbour mode

- [ ] Harbour mode: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=0&mf=0&jf=0&js=100&bs=0&ap=off&eng=1&lv=0&cam=top — tap the mode chip and choose "Harbour": the Engine block opens, with the two thruster joysticks under the engine lever.
- [ ] Bow thruster (a small sideways propeller in the bow): same link, Harbour mode — hold the Bow joystick to the right: the bow swings right, about 36° in 10 seconds. Let go: it stops pushing.
- [ ] Spin and slide: hold Bow right and Stern left: she turns on the spot. Hold both right: she moves sideways.
- [ ] Weak at speed: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=harbour&wd=0&ws=0&mf=0&jf=0&js=100&bs=4&eng=1&lv=40&ap=off&cam=top — at 4 knots the bow thruster hardly turns her, and the status says "little effect at this speed".
- [ ] The strip at the bottom (sheet pulled down): the engine − / + and two small joysticks are there, with the small tags "Engine" and "Thrusters", and work.
- [ ] Keyboard (computer): in Harbour mode hold A or D (bow) and J or L (stern) together: both thrusters work at once.
- [ ] Realistic mode: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=0&mf=0&jf=0&js=100&bs=0&ap=off&eng=1&lv=0&mode=realistic&st=helm&cam=helm — the two joysticks are under the engine lever.

#### M42: Places and the marina

- [ ] Go to the marina: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=harbour&ws=0 — in the Place block tap "Marina": she is in the marina's fairway (the lane between the boats), sails away, engine running. The map shows the quay, the pontoon, the moored yachts and your berth in yellow.
- [ ] Your berth: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&tr=busy&m=harbour&pe=2.8&pn=1480.0&hdg=180&cam=side-port — in front of your berth: the neighbours on both sides and the yellow stripe on the quay.
- [ ] Layout and traffic: in the Place block choose Tight and Busy: the fairway is narrower, every berth but yours is taken, and she goes back to the start.
- [ ] Share: tap Share and open the link in a new tab: the same place, layout, traffic and spot.

#### M43: Bumps, damage report, fenders

- [ ] Bump: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&tr=busy&m=harbour&pe=2.8&pn=1490.4&hdg=180&wd=-90&ws=20&cam=top&tx=4 — the west wind pushes her onto the yacht on her left. A report appears: what was hit, where on our hull, how fast, and how bad.
- [ ] Fenders (soft bumpers hung over the side): same link, in the Harbour gear block choose Fenders "Out" first: the same bump now says "the fender took it".
- [ ] Damage report: the Place block lists the contacts; "Clear" empties it.
- [ ] Fenders left out: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ws=0&eng=1&lv=66&fd=1&tx=4 — motoring at 8 knots with the fenders out: after about 8 seconds a message says a fender was torn off, and the Harbour gear block says how many were lost.

#### M44: Mooring lines (Med stern-to)

- [ ] Stern-to: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&m=harbour&pe=2.8&pn=1490.4&hdg=180&ws=0&tx=4 — she is in front of her berth. In the Harbour gear block: "Throw it to the quay" for both stern lines, then "Pick it up" for the lazy line (a line from the quay to a weight on the bottom, taken to the bow): the crew walks it to the bow in 20 seconds. Tap "Tighten" on the lazy line until it says hand tight.
- [ ] She holds: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=top&pl=marina&pe=2.8&pn=1490.4&hdg=180&ln=sp:2.55,ss:2.55,ll:12.33&wd=90&ws=15&m=harbour — wind from the side: she stays in her berth, the bow moves only a little.
- [ ] Without the lazy line: the same link with `&tr=busy` added, then "Let go" the lazy line: the bow swings towards the neighbour (and her stern touches the quay), and a damage report says so.
- [ ] Line in the propeller: from the stern-to link, take one stern line, ease it 10 times, then put the engine astern: the engine stops and says a line is caught. "Clear the propeller" frees it.

#### M45: The bay

- [ ] Go to the bay: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=harbour — Place: "Bay". The depth shows on the instrument strip; the map shows the bay's depths, the rocks (a cross with dots) and three buoys.
- [ ] Too shallow: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=bay&m=harbour&pe=-1676.4&pn=0.0&hdg=270&bs=1.0&cam=side-port — the depth turns red and the keel touches the bottom: a report says so. Engine full astern: she comes off.
- [ ] Mooring buoy: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=bay&m=harbour&pe=-1457.0&pn=0.0&hdg=90&ws=0&cam=side-port — the bow is at a buoy: "Pick up the buoy". She is now tied to it.
- [ ] Shore line: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=bay&m=harbour&pe=-1665.0&pn=0.0&hdg=90&ws=0&tx=4 — "Take a line ashore": in 30 seconds the crew ties it to a ring on the rocks.

#### M46: Anchor and windlass

- [ ] Anchoring: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=bay&m=harbour&pe=-1640.0&pn=0.0&hdg=270&wd=-90&ws=10&tx=4 — she points into the wind. In the Anchor block hold "Chain out": the counter counts metres; the anchor hangs, then lands on the bottom. The check says how much more chain the rules want (scope: chain against depth).
- [ ] Set it: let out enough chain, then put the engine a third astern for a few seconds: the status says the anchor is set.
- [ ] Swinging: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=15&cam=top&pl=bay&pe=-1640.0&pn=0.0&hdg=180&an=34.0&ax=-1610.0,-6.9&as=1&m=harbour — she starts across the wind and swings round to point into it.
- [ ] Dragging: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=25&wm=gusty&cam=map&pl=bay&pe=-1560.0&pn=-70.0&hdg=0&an=20.0&ax=-1560.0,-50.0&m=harbour&tx=4 — short chain on the sea grass in gusts: the anchor drags and the alarm goes off.
- [ ] Bow station: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=15&pl=bay&pe=-1640.0&pn=0.0&hdg=90&an=34.0&ax=-1606.0,0.0&as=1&mode=realistic&st=bow — Realistic mode has a fifth station, Bow, with the windlass buttons.

#### M47: Stern-to with the anchor, sign-off

- [ ] Stern-to on your own anchor: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&m=harbour&pe=2.8&pn=1490.4&hdg=180&ws=0&ln=sp:2.55,ss:2.55&an=48.0&ax=2.8,1442.0&as=1&cam=top — stern lines on, the anchor ahead holds the bow; the hint explains it.
- [ ] Anchor and shore line: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=bay&m=harbour&pe=-1665.0&pn=0.0&hdg=90&wd=0&ws=15&an=60.0&ax=-1605.0,0.0&as=1&ln=sl1:28.08&cam=top&tx=16 — she lies still with her stern to the shore.
- [ ] Smooth: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&ml=tight&tr=busy&m=harbour&detail=high&cam=side-port&debug=1 — hold both thrusters: 50 fps or more. Write the numbers in the PR.
- [ ] Every item of the Phase 7 Definition of Done (PHASE7_SPEC 14) is ticked in the PR.

## 13. Phase 8

Panel, status and your own setup ([PHASE8_SPEC](PHASE8_SPEC.md)). The same loop as section 2: one session and one PR per milestone (M48 … M59), started with `/milestone <N>`. **M50 to M58 need a `/review` with Opus** before you test them; M48, M49 and M59 do not. The mockup of the phone tabs and the computer chips ([`docs/mockups/phase8-panel.html`](mockups/phase8-panel.html)) was agreed on the planning PR #115.

### 13.1 Checklists

New link setting (PHASE8_SPEC 4.2): `boat=` names an imported boat (M58). Replace `<N>` with the PR number. Checks marked "computer" need a window at least 1,280 px wide (a PC, or a tablet held sideways).

#### M48: Ropes as a list in Easy and Learn

- [ ] Easy: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port — open Ropes: no drawing of the clutch banks, only the list of ropes. Tap "Vang": its slider appears at the top of the section.
- [ ] Learn: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&sel=rope_vang — open Ropes: the same list, the Vang slider works.
- [ ] Learn with Realistic ropes: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&m=learn&sel=rope_vang — open Ropes: the same list, the slider is greyed out, and a line says you work this rope at its station.
- [ ] Harbour too (owner's change on the PR): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=harbour — open Ropes: the same list as in Easy, no clutch-bank drawing.
- [ ] Realistic keeps the stations: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic — open Ropes: Port, Starboard, Helm, Mast, Bow and the drawing of the station.

#### M49: "Show it working" and "Where is it?"

- [ ] Where is it: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&learn=fit_mooring_cleat — tap "Where is it?": the camera flies close to the cleats, everything else goes dark, a line says "Tap anywhere to see the whole boat again". Tap anywhere: the boat comes back as before.
- [ ] Show it working: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&learn=rope_vang — tap "Show it working": the scene loads, the vang is lit and the rest is darker; it does not come as close as "Where is it?". Your phone's Back button returns.
- [ ] Russian: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?lang=ru&m=learn&learn=fit_winch — the buttons read «Показать в работе» and «Где это?».

#### M50: The winch handle in 3D

- [ ] Lying at port: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&cam=helm — the handle lies between the port winch and the rope box.
- [ ] In the winch: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&hd=port.w&cam=helm — the handle stands in the top of the port winch.
- [ ] At the mast: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&hd=mast.s&cam=top — the handle lies on the roof to the right of the mast, clear of the ropes. Zoom in on the mast: the gearbox looks like your photo (a grey plate with the IN/OUT window, a round black drum with a steel cap below it).
- [ ] In the gearbox: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&hd=mast.w&st=mast&cam=side-port — the handle sticks out of the drum's socket towards the back of the boat. Crank it in the Mast station: it turns.
- [ ] Between the wheels: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&hd=helm.s&cam=helm — the handle lies on the cockpit floor between the wheels.
- [ ] Take it: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&hd=mast.s&cam=top — tap the handle (its card shows), tap it again: it disappears from the roof, the Ropes section shows you at the Mast with the handle in your hand. (In Learn two taps only select it.)
- [ ] Easy hides it: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=helm — no handle.

#### M51: Phone tabs

- [ ] Tabs: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port — under the grey stripe: Easy · Controls · Conditions · ? · gear, as in the mockup. The Easy and gear buttons over the 3D view are gone; Port and "!" stay.
- [ ] Each tab: tap each one: Controls shows the sections, Conditions the wind and waves, "?" the Learn list, the gear the settings, Easy the four modes.
- [ ] Lowest height: tap the grey stripe until the panel is lowest: the tabs and the rope's − and + are still there. Tap Conditions: the panel comes up to half.
- [ ] Mode: tap Easy, choose Harbour: the tab reads Harbour and Controls opens with the Engine first.
- [ ] Links: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&learn=rope_vang — opens on the "?" tab with the Vang entry.
- [ ] Russian: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?lang=ru — the tabs fit and read in Russian.

#### M52: Mode and Settings chips on the computer

- [ ] Computer: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port — no Mode or Settings section in the columns; at the bottom right of the 3D view: "Mode: Easy ▾", "Port ▾" and the gear.
- [ ] Mode chip (computer): tap it, choose Realistic: the list closes and the chip reads "Mode: Realistic".
- [ ] Settings chip (computer): tap the gear: the settings open in a card above it; tap the 3D view or × to close.
- [ ] Tablet or narrow window (800 px): the same link: "Easy ▾" at the bottom left and the gear at the bottom right open the same cards.
- [ ] Phone: the tabs of M51 are unchanged.

#### M53: Realistic: the Helm section

- [ ] At the helm: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&st=helm&cam=helm — the Helm section is open: wheel, autopilot, engine lever, thrusters and the anchor remote.
- [ ] Stations: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic — Ropes shows Port, Starboard, Mast, Bow (no Helm). Open the Helm section: you walk to the helm.
- [ ] The wheel: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&sel=part_rudder — the Helm section opens.
- [ ] Harbour with Realistic ropes: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=harbour&mode=realistic&pl=marina — the Helm section opens first.

#### M54: Sections you can move (computer)

- [ ] Grips (computer): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port — each section title has a ⠿ grip on its left.
- [ ] Drag (computer): drag Conditions by its grip to the top of the left column: it lands there. Reload the page: it is still there.
- [ ] Menu (computer): tap the grip of Learn: Move up, Move down, Move to the other column. Try each.
- [ ] Modes (computer): choose Harbour, then Learn: the sections stay where you put them.
- [ ] Reset (computer): Settings → Reset layout, tap twice: the page reloads with the sections, the column widths and the time bar as at the start.
- [ ] Phone: no grips.

#### M55: Status section

- [ ] Status: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port — open Status: Sails ("Both sails are in good shape."), Gear (fenders, anchor, propeller), Damage, What happened.
- [ ] Damage: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&m=harbour&tr=busy — motor ahead into a moored yacht (Engine lever ahead 30 %): the damage report appears in Status (not in Place), and "What happened" has an entry with a "Damage" tag.
- [ ] Filter: in What happened tap "Damage": only damage entries show; "All" brings the rest back.
- [ ] Rope warning: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&wd=60&ws=22&js=30 — at Starboard put the jib sheet on the winch with one turn and open its clutch: "Jib sheet: slipping on the winch drum. Add a turn." appears once, tagged "Rope", also in the "!" list.
- [ ] Worn sail: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=20&ms=100&cam=side-port&tx=16 — the main flaps; after a while its wear bar shows in Status, with Repair there.

#### M56: Your setup in a file

- [ ] Save: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=16&cam=top — Settings → Your setup → Save to a file: a file `sail-setup-<date>.json` downloads.
- [ ] Load: open https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/ (fresh), Settings → Load from a file, choose that file: the app reloads with the wind from 90° at 16 kn and the top view.
- [ ] Layout (computer): move a section, save, Reset layout, load the file: the moved section is back where you put it.
- [ ] Wrong file: load any other file (a photo): a message says it is not a setup file; nothing changes.

#### M57: The boat profile file

- [ ] Download: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/ — Settings → Boat: "Hanse 508". Tap "Download this boat's profile": a file `hanse508.boat.json` downloads.
- [ ] Guide: tap "How to make a boat profile": the guide opens on GitHub and reads clearly to you.
- [ ] Harbour still works: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=harbour&pl=marina — both thruster joysticks push her as before.

#### M58: Choose and import a boat

- [ ] Make a test boat: open the file from M57 in a text editor, change `"id": "hanse508"` to `"id": "test-light"`, `"name": "Hanse 508"` to `"name": "Test light"`, and save it (a PC is easiest).
- [ ] Import: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/ — Settings → Boat → Import a boat profile, choose the file: "Imported Test light".
- [ ] Choose it: pick "Test light" in the list: the app reloads, Settings → Boat reads "Test light", the link has `boat=test-light`.
- [ ] Learn note: open any Learn entry with an "On this boat" part: it ends with "Written for the Hanse 508."
- [ ] Bad file: change `"loa": 15.55` to `"loa": 40` in a copy and import it: a list of problems shows `boat.dimensions.loa: 6 to 25`.
- [ ] Remove: with Test light chosen, "Remove this boat", tap twice: back on the Hanse 508.

#### M59: Leftovers and sign-off

- [ ] Anchor on the map: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=15&cam=map&pl=bay&pe=-1640.0&pn=0.0&hdg=180&an=34.0&ax=-1610.0,-6.9&as=1&m=harbour — zoom with + and −: the anchor sign stays on top of the labels and the wind arrow.
- [ ] Windlass keys (computer): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=bay&m=harbour — open Anchor, press Tab until a windlass button is focused, hold the down arrow: the chain runs out; the up arrow brings it in.
- [ ] Fenders hint: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&m=harbour — reverse slowly towards your berth (the yellow arrow) with the fenders in: "Put the fenders out before you back into the berth." shows in Harbour gear and in the "!" list.
- [ ] Smooth: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&ml=tight&tr=busy&m=harbour&detail=high&cam=side-port&debug=1 — open Status and hold both thrusters: 50 fps or more. Write the numbers in the PR.
- [ ] Every item of the Phase 8 Definition of Done (PHASE8_SPEC 18) is ticked in the PR.

## 14. Phase 9

Visual quality ([PHASE9_SPEC](PHASE9_SPEC.md)). The same loop as section 2: one session and one PR per milestone (M60, M60b, M61 … M65), started with `/milestone <N>` (`/milestone 60b` for the deck). **M60, M63 and M64 need a `/review` with Opus** before you test them; M60b, M61, M62 and M65 do not. Zoom in with two fingers to see the details; "Detail" is in Settings (phones start on Low).

### 14.1 Checklists

New link settings (PHASE9_SPEC 4.2): `hw=s` puts the Helm camera at the starboard wheel, `hl=p` (Panel) or `hl=r` (Ropes) turns it. Replace `<N>` with the PR number.

#### M60: Ropes

- [ ] Mast foot: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&held=1&sea=flat&detail=high — zoom in on the foot of the mast: the ropes curve round the blocks instead of bending at a sharp point, and look round, not six-sided.
- [ ] Rope box: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=helm&held=1&sea=flat&detail=high — look at the ropes dropping from the clutches into the box behind the port winch: smooth bends, no "staircase".
- [ ] Whipped ends: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&wp=b5.3.t&cam=helm&held=1&sea=flat&detail=high — the rope on the port winch ends on the box with a short dark band at its tip.
- [ ] Low detail: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&held=1&sea=flat&detail=low — the bends are smooth here too; the ropes may look a little flatter.
- [ ] Taps: on the first link, tap the vang (the rope under the boom near the mast): its card shows.

#### M60b: Deck and coachroof shape

- [ ] Front of the coachroof: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=bow&held=1&sea=flat&detail=high — zoom in where the raised roof meets the deck in front of the mast: no dark or blue slot, the deck runs right up to it; the front corners are rounded, not cut off.
- [ ] Coachroof into cockpit: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&held=1&sea=flat&detail=high — follow the roof's side edge back past the sprayhood (the fabric hood): it curves out and slopes down into the cockpit's raised edge in one line, with no step.
- [ ] From above: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=top&held=1&sea=flat&detail=high — the roof's sides widen smoothly towards the cockpit; teak covers the foredeck, and only the pointed tip at the bow (about the last 2 m) is white.
- [ ] Low detail: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=top&held=1&sea=flat&detail=low — the same shapes.
- [ ] Taps: on the first link, tap the teak just in front of the roof: "Deck" shows.

#### M61: Blocks and rounded hardware

- [ ] Blocks: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&held=1&sea=flat&detail=high — zoom in on the blocks under the boom and the two on the coachroof: each has two side plates, a grey wheel the rope sits in, and a small U-shaped shackle.
- [ ] Rounded edges: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=helm&held=1&sea=flat&detail=high — the coamings (the raised cockpit sides), the rope boxes and the clutches have soft, rounded edges.
- [ ] Low detail: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=helm&held=1&sea=flat&detail=low — the blocks look the same as at High; the edges are square as before.
- [ ] Taps: on the first link, tap a block on the coachroof: "Mainsheet deck blocks" shows.

#### M62: Helm pedestals and panels

- [ ] Panels: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=helm&held=1&sea=flat — in front of each wheel stands a pedestal with a steel hoop and a white panel: the compass in the middle, the wind display on the left, the rev counter on the right, the autopilot keys and the engine lever below (and the two thruster sticks).
- [ ] Both wheels: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=helm&held=1&sea=flat — turn the view to the right wheel (drag): the same panel there.
- [ ] Leather wheel: on the same link, the wheel's rim is dark brown and the hub has a round steel cap.
- [ ] Handle rest: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&hd=helm.s&cam=helm&held=1&sea=flat — the winch handle lies on a dark pad between the wheels, between two small stops.
- [ ] Taps: tap the compass: "Compass" shows; tap the lever: "Engine control lever"; tap the panel: "Wheel pedestal".
- [ ] Where is it: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&learn=fit_compass — tap "Where is it?": the camera flies to the compass.

#### M63: Live panel

- [ ] Compass turns: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=helm&sea=flat&ws=12&wd=60&ap=hdg&hdg=90 — open the Autopilot section and tap "10° to port" a few times: the compass card turns, the keypad's line changes from "HDG 090°".
- [ ] Engine: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=helm&held=1&sea=flat — open the Engine section, start the engine, move the lever ahead: the lever on the panel leans forward and the rev counter's needle rises.
- [ ] Wind: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=helm&sea=flat&ws=15&wm=gusty — the wind display's needle and AWS number move with the gusts.
- [ ] Thrusters: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=harbour&cam=helm&held=1&sea=flat — hold a thruster joystick in the quick row: the stick on the panel leans the same way; let go: it stands up.
- [ ] Smooth: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=helm&detail=high&debug=1 — the frame rate stays as before (write the number in the PR).

#### M64: Helm camera

- [ ] Buttons: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=helm&held=1&sea=flat — three buttons at the top left, under the instrument strip: Ropes, Panel, Other wheel.
- [ ] Panel: tap Panel: the view turns down to the panel; tap Panel again: back to looking ahead.
- [ ] Ropes: tap Ropes: the view turns to the winch and the clutches on your side.
- [ ] Other wheel: tap Other wheel: you move to the right wheel, looking the same way.
- [ ] The link keeps it: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=helm&hw=s&hl=p&held=1&sea=flat — opens at the right wheel looking at the panel.
- [ ] Old link: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=helm — the same Helm view as before this phase (behind the left wheel, looking ahead).
- [ ] Russian: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?lang=ru&cam=helm — the buttons read «Тросы», «Панель», «Другой штурвал» and fit.

#### M65: Small fittings, finish and sign-off

- [ ] Fittings: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&held=1&sea=flat&detail=high — zoom in: the stanchions (lifeline posts) stand on round plates, the shrouds (side wires) end in a turnbuckle (a steel screw) at the deck, three dark windows in the hull side.
- [ ] Hatches: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=top&held=1&sea=flat&detail=high — two hatches on the coachroof and one on the foredeck, each with a frame and a dark lid.
- [ ] Shadows: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=helm&held=1&sea=flat&detail=high — soft dark patches under the winches, the pedestals and the stanchions, so they sit on the deck.
- [ ] Low unchanged: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&held=1&sea=flat&detail=low — none of these extras (as before).
- [ ] Smooth at Low (phone): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=helm&debug=1&detail=low — 50 fps or more; then https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&debug=1&detail=low. Write the numbers in the PR.
- [ ] Smooth at High (phone): the same two links with `detail=high` — 50 fps or more. Write the numbers in the PR.
- [ ] Every item of the Phase 9 Definition of Done (PHASE9_SPEC 12) is ticked in the PR.

## 15. Phase 10, part a

Exercises: the coach and the first sailing exercises ([PHASE10_SPEC](PHASE10_SPEC.md)). The same loop as section 2: one session and one PR per milestone (M66 … M71, then the extra milestone M72 for issue #149), started with `/milestone <N>`. **M66, M67, M68, M69 and M71 need a `/review` with Opus** before you test them; M70 does not. Part 10b (harbour and anchor) is section 16 below; part 10c (wind and clock) is planned later with `/plan 10c`.

### 15.1 Checklists

New link settings (PHASE10_SPEC 4.3): `m=exercise` opens Exercises mode; `ex=<exercise>` opens an exercise's setup card; `exw=<n>` starts it at a waypoint (with the boat as it was there); `exp=0` turns off "Pause when I make a mistake"; `exc=1` chooses With crew. Replace `<N>` with the PR number. In every exercise, "How?" tells you what to tap.

#### M66: Exercises mode and the coach

- [ ] Mode: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise — the Exercises section lists "Trim through the points of sail" under "Sailing skills".
- [ ] Setup: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail — the card shows What you see, What is happening, The right action, The typical mistake, the Ropes choice (Easy pressed) and five steps. The boat stands still until you tap Start.
- [ ] Run it: on the same link tap Start; a line appears at the top ("1/5 · Close-hauled …"). Tap How? and follow it for each step. Each step ticks itself off after a few seconds of holding it; at the end "Well done!" and a time.
- [ ] Tick: tap Back to the list — the exercise shows "✓ best" and your time. Reload the page: the tick is still there.
- [ ] Locked: during a run, open Conditions — it says "Set by the exercise." and the wind cannot be changed.
- [ ] Stop: during a run tap "Stop the exercise" twice — back to the list.
- [ ] Old links: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — Easy mode as before, no exercise line.

#### M67: Mistakes and waypoints

- [ ] Pause on a mistake: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail — Start, do the steps, and on the run step turn “10° to port” six times instead of three. Time stops and a card says what went wrong, why and what to do.
- [ ] Back: on that card tap "Back to the start of step 5" — the boat is back where step 5 began and the card is gone.
- [ ] Carry on: cause the mistake again and tap Carry on — time runs again.
- [ ] Waypoint link: in the step card, under Waypoints, long-press "Link" of "Start of step 3" and open it — the card says "This link starts at step 3."; Start shows "3/5".
- [ ] No pause: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail&exp=0 — the box "Pause when I make a mistake" is unticked; a mistake now shows for a few seconds in the top line and time goes on.

#### M68: Debrief

- [ ] Debrief: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail&exp=0 — finish the exercise with one mistake on the way (turn too far on the run, go back, finish). The done card shows "Debrief": the time, 5 of 5 steps, the mistakes, and under each mistake "Just before, you:" with what you did.
- [ ] Your actions: tap "Show my actions" — every sheet change and autopilot turn appears in the list with its time.
- [ ] So far: during a run tap "So far" — the debrief up to now.

#### M69: Tacking, getting out of irons, gybing

- [ ] Tacking: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=tacking — Start and follow How?: first the autopilot's Tack, then by hand with the wheel. Try centring the wheel too early once: she stops head to wind and the card explains "in irons".
- [ ] Irons: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=irons — ease the sheets, wheel hard over, wait about a minute while she drifts back, then sail away.
- [ ] Gybing: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=gybing — haul the main in, Gybe, ease it out; the last step shows an accidental gybe on purpose, with the gybe report (boom speed and main sheet load).
- [ ] Gybing wrong: on the same link tap the autopilot's Gybe without hauling the main in — the card explains the accidental gybe.

#### M70: Gusts and too much wind

- [ ] Gusts: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=gusts — ease the main each time GUST shows on the strip, sheet in after. Three gusts take about two and a half minutes (use the time bar's ×4 if you like).
- [ ] Gusts held: on the same link do nothing — within a minute the card says she heeled too far.
- [ ] Too much wind: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=reduce-sail — ease the jib sheet, roll the jib in to 40 %, roll the main in to 60 %, sheet the main to Good: the heel drops under 20°.

#### M71: Setting and furling the sails, sign-off of part 10a

- [ ] Setting, alone: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=set-sails — Realistic ropes and Alone are chosen; after Start the Pause button is off. Follow How? at the starboard and port stations until the sails are set and the engine is off.
- [ ] Setting, with crew: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=set-sails&exc=1 — With crew is chosen; Pause works during the exercise.
- [ ] Off the wind: on the first link, after Start turn the autopilot "10° to port" six times, then roll the main out — the card says the main was rolled out with the wind on the side.
- [ ] Furling: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=furl-sails — start the engine, roll the jib in, motor head to wind, roll the main in.
- [ ] Easy choice: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=set-sails&mode=easy — Easy is chosen and the Crew row is hidden.
- [ ] All eight exercises appear in the list in three groups and each can be finished once on the phone.
- [ ] Every item of the part 10a Definition of Done (PHASE10_SPEC 12) is ticked in the PR.

#### M72: What pushes the boom across in a gybe (extra milestone, issue #149)

Build after M71 is merged. **Needs a `/review` with Opus** before you test it (it changes the gybe's physics).

- [ ] Accidental gybe in the exercise: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&ms=85&js=50&vg=50&tl=100&mf=100&jf=100&rd=0&wd=0&ws=12&cam=side-port&m=exercise&step=5&detail=high&hdg=171&bs=4.8&ap=wind&apt=-171&sea=flat&clk=202606011202&ex=gybing&exw=3&mode=easy — the exercise opens at its last step. Follow How? (Steering, Heading, “10° to starboard” three times). Watch the boom in the map (Map ▾) and in 3D: it starts across slowly, then speeds up once it is past the stern; the gybe report still shows the boom's speed, the energy and the load.
- [ ] The explanation: on the same link, How? says the wind first holds the boom out, a roll, a wave or a small turn starts it, and the wind throws it once past the line of the wind.
- [ ] The same with the boat held still and the main let right out: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=170&ws=15&ms=100&js=100&held=1&sea=flat&cam=top — in Conditions turn the wind to 195°. The boom crosses in about two seconds, slow at first, fast at the end, with a red danger sector and the “Accidental gybe!” report.
- [ ] A controlled gybe is still gentle: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=gybing — do steps 1 to 3. With the main hauled in, the boom crosses a short way and the card ticks the gybe step.
- [ ] Learn: on any link, open Learn and tap Gybe — the text ends with why the boom crosses by itself.
- [ ] Russian: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&ms=85&js=50&vg=50&tl=100&mf=100&jf=100&rd=0&wd=0&ws=12&cam=side-port&m=exercise&step=5&detail=high&hdg=171&bs=4.8&ap=wind&apt=-171&sea=flat&clk=202606011202&ex=gybing&exw=3&mode=easy&lang=ru — How? mentions «линию ветра».

## 16. Phase 10, part b

Harbour and anchor exercises, with a more detailed marina ([PHASE10_SPEC](PHASE10_SPEC.md) sections 15–22). The same loop: one session and one PR per milestone (M73 … M78), started with `/milestone <N>`. **M73, M74, M75, M76 and M77 need a `/review` with Opus** before you test them; M78 does not. Part 10c (wind and clock) is planned later with `/plan 10c`.

### 16.1 Checklists

New link setting (PHASE10_SPEC 16.4): `exl=normal` or `exl=hard` chooses the exercise's level (Easy has no setting). Replace `<N>` with the PR number. In every exercise, "How?" tells you what to tap, and the magenta outline shows where to go.

#### M73: A more detailed marina, solid from everywhere

- [ ] The entrance: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&m=harbour&pe=-230.0&pn=1476.0&hdg=270&ws=0&cam=bow — ahead, a gap in a grey rock wall (the breakwater), a red light on the left and a green one on the right.
- [ ] The marina: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&m=harbour&tr=busy&cam=side-port&ws=0&detail=high&pe=-30.0&pn=1468.0&hdg=90 — moored yachts with a cabin, a mast, a boom and a rolled sail; lamp posts and bollards on the quay; low buildings with red roofs behind it. Drag the view round to look.
- [ ] The map: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&m=harbour&tr=busy&cam=map — the breakwater, the buildings and the two lights are drawn; tap the breakwater: the card says "Breakwater".
- [ ] Taps: on the first link, tap the red light — the card says "Harbour entrance light"; on the second, tap a moored yacht — "Moored yacht"; on the map link, tap a red-roofed building — "Harbour buildings".
- [ ] Solid from open water: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&cam=map — sail north with the wind from the right (Steering: autopilot Heading, course 000) for about six minutes (the time bar's ×16 makes it about 25 seconds) until you reach the marina: she bumps into the breakwater and the Status section lists the damage. Before M73 she sailed straight through.
- [ ] One bump, one report: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&m=harbour&pe=2.8&pn=1490.4&hdg=180&ws=0 — Engine: drag the lever about halfway towards Astern, wait about 6 seconds, then back to Neutral. After about 8 seconds she touches the quay; the Status section's damage list shows one line (two at most) for it.
- [ ] Speed: on the second link, with Settings → Debug overlay on, the frame rate on your phone (write it in the PR).

#### M74: The harbour coach, and leaving the berth

- [ ] List: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise — a new group "Harbour and anchor" with "Leaving the berth".
- [ ] Setup: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=leave-berth — the card has a Level row (Easy pressed); the boat lies in her berth with the lines on.
- [ ] Easy run: on the same link tap Start and follow How?: let go the lazy line, then the stern lines, motor out, turn west with both thrusters. Each step ticks off; a magenta outline shows the fairway; at the end "Well done!".
- [ ] Hard: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=leave-berth&exl=hard — Hard is pressed, every berth is taken, the wind is 14 kn. Leave the berth again (How? says to give a little more throttle).
- [ ] A knock: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=leave-berth&exl=normal — Start, let go all the lines, then drag the engine lever halfway towards Astern: she backs into the quay. A card says "A light touch" (time stops, Carry on or Back) or "A hard knock" (the exercise stops).
- [ ] Debrief: after a finished run, the debrief lists "Lazy line (to the bow): Let go" and the thruster pushes.
- [ ] Old exercise links: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail — as before, no Level row.
- [ ] Bow lines (owner request, PHASE10_SPEC 16.9a; the Hard obstacle is settled by `/plan 10 refresh` before M75): moored yachts show a line from the bow down into the water; they are only drawn; on Hard they count from M75.

#### M75: Entering the berth stern-to

- [ ] Easy: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=enter-berth — Start and follow How?: fenders out, stop past the berth, turn with the thrusters, back in slowly, stern lines, lazy line, tighten. The outline marks your berth. About four minutes (the time bar's ×4 helps while backing in).
- [ ] Normal: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=enter-berth&exl=normal — the same with boats on both sides and a side wind.
- [ ] Hard: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=enter-berth&exl=hard — every berth taken, 14 kn: fenders touching the neighbours are fine, a touch without a fender pauses.
- [ ] Fenders in: on the first link, skip the fenders and back towards the berth — the card "Fenders still in".
- [ ] Rope round the propeller: on the Normal link, when the crew is walking the lazy line to the bow, push the engine lever towards Ahead — the exercise stops with "A rope round the propeller".
- [ ] Neighbours' bow lines, drawn: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=enter-berth&exl=hard&cam=top — look closely at the bows of the boats beside your berth: a thin pale line runs from each bow into the water. (The keel and propeller cases are covered by the unit tests: a link cannot place the boat exactly.)
- [ ] Lazy line while the crew walks it: on the Normal link, at the lazy-line step tap "Pick it up" and watch from above: the line now trails in the water from the quay beside the hull to the crew's hand, moving towards the bow (about 20 s).
- [ ] Ball fender: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=enter-berth&cam=stern — after the fenders step the big ball hangs in the middle of the stern, over the back.
- [ ] Only on Hard: on the Normal link the neighbours' lines are not drawn into the water as a danger: drifting next to the left-hand boats' bows does nothing.

#### M76: Turning in her own length; picking up and leaving a mooring buoy

- [ ] Turning: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=turn-own-length — Start: wheel hard right, short bursts ahead and astern until she points about 120°, then spin her with both thrusters to 270°, inside the magenta circle.
- [ ] Out of the circle: on the same link, after Start push the engine lever two thirds towards Ahead for ten seconds — the card "Out of the circle".
- [ ] Buoy: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=mooring-buoy — motor slowly into the wind to the middle buoy, pick it up, lie to it ten seconds, let go and back away.

#### M77: Anchoring in the bay with a line ashore

- [ ] Anchoring: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=anchor-shore — Start and follow How?: back to the magenta ring, let the anchor go, let out about 47 m of chain while going astern, dig it in, back towards the rocks, take a line ashore, tighten. About six minutes (×4 helps).
- [ ] Too little chain: on the same link, stop the chain at about 25 m and go astern hard — the anchor does not set, or the card "The anchor is dragging" appears.
- [ ] Russian: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=anchor-shore&lang=ru — the setup card reads well and nothing runs off the screen.

#### M78: Stern-to on your own anchor, sign-off of part 10b

- [ ] Stern-to with the anchor: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=stern-to-anchor — Start: motor forward to the ring in the empty berth opposite, let the anchor go, back into your berth letting out chain, stern lines, take in chain until the anchor is set.
- [ ] All six: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise — the "Harbour and anchor" group lists six exercises; each can be finished once on the phone.
- [ ] Every item of the part 10b Definition of Done (PHASE10_SPEC 21) is ticked in the PR.

## 17. Exercises on a phone (issue #165 item 1)

The step bar, Watch and Show me ([PHASE10_PHONE_SPEC](PHASE10_PHONE_SPEC.md)), agreed from the mockup [`docs/mockups/exercise-controls.html`](mockups/exercise-controls.html). The same loop: one session and one PR per milestone (M79 … M82), started with `/milestone <N>` after M78 is merged. **M79, M80 and M81 need a `/review` with Opus** before you test them; M82 does not.

### 17.1 Checklists

No new link settings. Replace `<N>` with the PR number. Test on your phone in portrait first, then on a computer where the list says so.

#### M79: The step bar

- [ ] Points of sail: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail — Start. Over the 3D view, just above the panel, a bar "This step" shows Main sheet with − and +. Finish all five steps using only the bar (− / + on the sheets, ◀ 10° on the autopilot); the panel never needs to open.
- [ ] Leaving the berth: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=leave-berth — Start. Step 1 shows "Lazy line" with Let go; step 2 both stern lines; step 3 the engine (◀ Astern / Ahead ▶) and the wheel; step 4 adds the thrusters. Finish it from the bar only.
- [ ] Anchoring: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=anchor-shore — Start and go to step 2: the bar shows "Anchor chain" with Chain out ▼ (hold it) and the engine. The Port ▾ and ! chips and the mini-map sit above the bar, never under it.
- [ ] All controls: on any step tap "All controls" — the panel opens at the right section; drag the panel down to the bottom and the bar comes back.
- [ ] Realistic ropes: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail&mode=realistic — Start: the bar shows "Ropes: work them at the stations" with a Stations button (the rope rows for Realistic come in M82).
- [ ] Computer: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail — Start: the bar sits at the bottom of the 3D view with row numbers; press 1, then ← four times: the main sheet comes in.
- [ ] Russian: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=leave-berth&lang=ru — Start: the bar's text fits.

#### M80: A clear exercise screen

- [ ] Points of sail on the phone: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail — Start: no name tags on the boat, the hint folded (tap "Show hint" to open it), the time bar folded beside the strip. The yacht sits in the middle of the free part of the screen.
- [ ] Soft move: open and close the hint, and drag the panel up and down — the camera glides (no jump) and the yacht stays in the middle of what is left.
- [ ] Next step: when step 1 ticks off, the hint is folded again.
- [ ] Labels: in Settings turn Labels in 3D on during the exercise — the tags show; Stop the exercise and choose Easy mode — the tags are on as before.
- [ ] Computer: same link on a computer — the hint is open, no tags, the yacht centred above the bar.

#### M81: Watch and Show me

- [ ] Watch: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=reduce-sail — tap "Watch it". The line says "Watching ·", the bar's buttons light up as the app uses them, and after each step a card "✓ Step 1 done" waits for Next step. At the end: "Now do it myself"; back in the list the exercise shows "Watched", not a tick.
- [ ] Show me: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail — tap "Do it myself", finish step 1, then tap "▶ Show me": the app does step 2, then "Now you"; tap "Back to the start of the step" and do step 2 yourself.
- [ ] Let me try it: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=leave-berth — Watch it; after step 1 tap "Let me try it": the lazy line is on again and it is your turn.
- [ ] A harbour one: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=turn-own-length — Watch it to the end (about one minute).

#### M82: Realistic ropes in the bar (sign-off of issue #165 item 1)

- [ ] Setting the sails: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=set-sails — Do it myself (Realistic, Alone). The bar shows Port / Starboard with an orange dot where this step needs you, the clutch with Open / Close, and the winch: Put … on, + Turn (three times), Into the self-tailer, then hold "Hold ▲". Finish all five steps from the bar.
- [ ] Furling the sails: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=furl-sails — Watch it: the app works the stations and the winches; the bar lights up as it goes.
- [ ] Every exercise once on the phone: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise — each of the fourteen can be finished (Do it myself or Watch it) without zooming the page.
- [ ] The PR's sign-off list (one line per exercise) is complete.

## 18. Launch (issue #165)

Faster CI, releases, the welcome and the launch texts ([PHASE_LAUNCH_SPEC](PHASE_LAUNCH_SPEC.md)). One session and one PR per milestone (M83 … M86), started with `/milestone <N>` after the one before is merged. **M83, M84 and M86 need a `/review` with Opus** before you test them; M85 does not. Between M84 and M85, fix issue #153 with `/bug` (PHASE_LAUNCH_SPEC 8 has the line to type) and run `/review` on that PR too. After M86, the launch steps are in PHASE_LAUNCH_SPEC 11.

### 18.1 Checklists

#### M83: Faster CI

- [ ] The app is unchanged: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&m=easy opens as before.
- [ ] On the PR's **Checks** tab: about 6–10 browser parts instead of 28, and `browser-checks` green within about 20 minutes of the last push.
- [ ] The PR's Tests section shows two runs: the small PR set, and the full set (started with a `CI groups: all` line), each with its time.
- [ ] After merging: Actions → Nightly → Run workflow (on github.com in the phone's browser) ends green. The next PR that only changes documents shows `browser-checks` green without browser parts.

#### M84: Releases

- [ ] The preview still works: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&m=easy — Settings → About shows "Version <commit> · <date>" as before.
- [ ] After merging: https://botrops1.github.io/sail-learn-and-train/next/ opens the newest work, and Settings → About there says "Test version (next)". The normal address is unchanged until you publish a release.
- [ ] The PR says whether a web address bought later would forward the old links (PHASE_LAUNCH_SPEC 7.9).

#### M85: Welcome

- [ ] First visit: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/ — open it in a private (incognito) tab on your phone. A card "Welcome aboard" with three buttons. Tap "Watch the first exercise": the app starts sailing Points of sail by itself.
- [ ] Once only: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/ — open it again in the same tab: no card.
- [ ] Look around: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/ — in a new private tab, tap "Look around the boat": the Learn list comes first.
- [ ] Shared links never show it: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&m=exercise&ex=tacking — no card, even in a new private tab.
- [ ] Show it again: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&m=easy — Settings → About → "Show the welcome again".

#### M86: Launch texts and the visitor counter

- [ ] Before you start M86: create the free GoatCounter account with the code `sail-learn-and-train` (PHASE_LAUNCH_SPEC 10.1).
- [ ] Privacy line: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&m=easy — Settings → About says visits to the live site are counted anonymously with GoatCounter. The preview itself counts nothing.
- [ ] Read the README on the PR's branch (Files changed → README.md → View file): the first screen says what the app is and links to it; nothing it claims is wrong when you try it.
- [ ] Read `docs/BETA.md` and `docs/ANNOUNCE.md` on the PR: would you send them as they are?

## 19. Sound (issue #155)

Wind, waves, the boat, the surroundings with birds, and quiet music, all made by the app ([PHASE_AUDIO_SPEC](PHASE_AUDIO_SPEC.md)). One session and one PR per milestone (M87 … M91), started with `/milestone <N>` after the one before is merged. **M87 needs a `/review` with Opus** before you test it; M88–M91 do not. Use headphones or the phone's speaker; on an iPhone, sound plays only when the ring/silent switch is not on silent.

### 19.1 Checklists

#### M87: Sound on, wind and waves

- [ ] Silent at first: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&ws=12 — open it in a private (incognito) tab: no sound. Settings → Sound: the switch "Sound on" is off.
- [ ] Switch it on: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&ws=12 — Settings → Sound → "Sound on": you hear wind and the wash of waves. Move Volume down and up: it gets quieter and louder.
- [ ] Strong wind: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&ws=30&sea=open — the wind is louder and higher, with a thin whistle in the rigging, and the waves are louder.
- [ ] Gusts: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&ws=15&wm=gusty — listen for a minute: the wind swells when the GUST badge shows.
- [ ] Pause and background: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&ws=15 — tap Pause in the time bar: the sound gets quieter. Switch to another app and back: the sound stopped while you were away and comes back.
- [ ] Remembered: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&ws=15 — in a normal tab, after switching Sound on once, open the link again: sound starts after your first tap on the screen.
- [ ] Surroundings off: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&ws=15 — Settings → Sound → switch "Surroundings" off: silence (nothing else plays yet).
- [ ] Computer: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&ws=15 — on a PC, a speaker button sits next to the gear over the 3D view; tap it: sound on (the icon shows waves), tap again: off (an ×). On the phone there is no such button.

#### M88: Sails, engine and bumps

- [ ] Flapping sail: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&ws=15 — switch Sound on, then in Controls let the mainsheet all the way out: you hear the sail flapping. Pull it in until the sail fills: the flapping stops and a soft rush stays.
- [ ] Engine: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&ws=0 — Engine → Start: a short start sound, then the engine. Push the lever forward: the engine sound rises with the revs. Stop: it runs down.
- [ ] Bump: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&m=harbour&pl=marina&ws=0 — motor slowly into the pontoon: a thump. With the fenders out (Harbour gear → Out) the bump is softer, with a rubbery squeak.

#### M89: Winches, ropes, anchor and thrusters

- [ ] Winch: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&mode=realistic&ws=15 — switch Sound on, then put a sheet on a winch and hold its button: the motor hums and the drum clicks. Open the clutch with load on the rope: you hear the rope run out.
- [ ] Easy ropes: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&ws=15 — tap + on the mainsheet a few times: a short winch hum and clicks each time.
- [ ] Anchor: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&m=harbour&pl=bay&ws=8 — hold Down in the Anchor section: a clank as the anchor leaves the bow, the windlass hums and the chain rattles. Hold Up: the same until it clanks home.
- [ ] Thrusters: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&m=harbour&pl=marina&ws=0 — hold the bow thruster: a hum while you hold it, gone when you let go.

#### M90: Marina and birds

- [ ] Marina: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&m=harbour&pl=marina&tr=busy&ws=12 — switch Sound on: halyards tap on the masts, water laps; within a minute a gull calls and small birds chirp.
- [ ] Empty marina: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&m=harbour&pl=marina&tr=empty&ws=12 — fewer taps than in the busy marina.
- [ ] Open water: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&ws=12 — no taps; only now and then a distant gull.
- [ ] Night: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&m=harbour&pl=marina&ws=12&clk=202606020100 — no birds; the halyards and the water go on.

#### M91: Music

- [ ] Music: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&ws=10 — switch Sound on and listen for two minutes: slow, quiet music under the wind, never jumping out; it does not repeat.
- [ ] Music off: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&ws=10 — Settings → Sound → switch "Music" off: the music fades within a few seconds; the wind goes on.
- [ ] Everything together: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&m=harbour&pl=marina&tr=busy&ws=12 — sound on for five minutes while you motor out: is anything too loud, annoying or wrong? Say which sound in the PR.

## 20. Time widget (issue #172)

The time bar and the clock in one small widget at the top of the 3D view ([PHASE_TIME_SPEC](PHASE_TIME_SPEC.md)). One PR, M92; no `/review` needed.

### 20.1 Checklist

#### M92: Time and clock in one widget

- [ ] One row on the phone: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&wd=60&ws=12 — at the top you see the numbers box and, at its right in the same row, one small box: "Time ×1" over "12:00" on the left, "Pause" on the right. There is no second row under them any more.
- [ ] Pause and Resume: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&wd=60&ws=12 — tap Pause: it turns orange and says Resume, the boat stops moving. Tap Resume: it says Pause again and the boat goes on.
- [ ] The time card: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&wd=60&ws=12 — tap "Time ×1 / 12:00": a card almost as wide as the screen opens with seven speeds (¼ ½ ×1 2 4 8 16) in one row, and the clock under them. Tap 4: the box says "Time ×4" and the boat moves faster. Tap × to close.
- [ ] Set the time: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&wd=60&ws=12 — open the card, change the time to 20:30 and tap Set: the box says 20:30 and it gets dark. Tap "Noon, 1 June": back to 12:00.
- [ ] Carry on in an exercise: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&m=exercise&ex=leave-berth&exl=normal — Start, let go all the lines, then drag the engine lever halfway towards Astern: she backs into the quay and a card says "A light touch". The top-right button now says "Carry on" (orange); tap it: time runs again and it says Pause.
- [ ] Held still: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&wd=60&ws=12&held=1&sea=flat — the box shows "12:00" and "Held still" (nothing to pause); tap "12:00": the card shows only the clock.
- [ ] Computer: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&wd=60&ws=12 — on a PC the box sits at the top right of the 3D view, with Attention under it; the card opens at the right, over the Attention card.
- [ ] Russian: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?v=1&wd=60&ws=12&lang=ru — the box says "Время ×1" and "Пауза"; nothing is cut off.

## 21. One step card (owner, PR #187)

The step line, the hint and the Step done card become one card over the 3D view, under the numbers ([PHASE_STEP_CARD_SPEC](PHASE_STEP_CARD_SPEC.md), mockup [`docs/mockups/step-card.html`](mockups/step-card.html)). One PR, M93, after #187 (M92) is merged. **M93 needs a `/review` with Opus** before you test it.

### 21.1 Checklist

#### M93: One step card

- [ ] Two rows at the top on a phone: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail — tap Do it myself, then Start. Row 1: the numbers and the time widget side by side. Row 2: one card across the screen, "1/5 · …" in one or two lines with a ▾ at its right. Nothing is squeezed into a narrow column.
- [ ] The hint inside the card: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail — Start, then tap the card: it opens with How, "To pass this step" and the ✓ / ○ rows, and an "Open in Exercises" button. Tap the card's top line again: it folds back to one or two lines.
- [ ] Step done in the same card: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=leave-berth&exl=normal — tap Watch it. When the first step is done, the card turns green and says "✓ Step 1 done" with Next step and Let me try it under the text. There is no separate Step done box above the controls any more. Tap Next step: the app goes on.
- [ ] Only two boxes on a foldable: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=leave-berth&exl=normal — on the foldable (open), tap Watch it. While it runs you see the step card at the top (not wider than about half the screen) and the controls at the bottom, nothing else.
- [ ] A mistake in the card: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=leave-berth&exl=normal — Do it myself, Start, let go all the lines, then drag the engine lever halfway towards Astern: she backs into the quay. The card turns orange: "Paused: …", why and what to do, with Carry on and Back. Tap Carry on: time runs again.
- [ ] Pause after each step: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail&exs=1 — Start and do step 1. The card turns green: "✓ Step 1 done" and "Next: …" with the next step's goal, and a Next step button. Tap it: time runs again.
- [ ] Now you after Show me: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail — Start, then ▶ Show me in the controls box. When the app has done the step, the card says "Now you" with "Back to the start of the step". Tap it: the boat goes back and it is your turn.
- [ ] Russian: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail&lang=ru — Start, open the card: the text and the buttons fit on the screen; nothing is cut off.

## 22. Phase 10, part c: wind and clock

The wind follows the clock ([PHASE10_SPEC](PHASE10_SPEC.md) 23–30): the Adriatic's local winds, a time-lapse, an exercise's own wind and start time, and three new exercises. One session and one PR per milestone (M94 … M98), started with `/milestone <N>` after M93 is merged. **Every one of them needs a `/review` with Opus** before you test it.

### 22.1 Checklists

#### M94: The Adriatic winds

- [ ] The maestral at two in the afternoon: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wm=summer&clk=202606011400&cam=top — open Conditions: under "Wind changes" a row "Local winds" with Summer day ticked. The dial is greyed with the note "The Summer day sets the wind", and "Wind now" says about 14 kn from 315° (the north-west).
- [ ] The day goes by: on the same link, open the time card, set the time to 20:00 and tap Set: the wind is almost calm. Set 23:30: a light wind from 045° (off the land, the burin).
- [ ] The bura: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wm=bura&clk=202606011200&cam=top — the wind comes up from the north-east within two minutes and then blows in hard gusts (the GUST badge comes and goes).
- [ ] Back to your own wind: on the same link tap Steady: the note goes away and the dial and the speed slider work again, starting from the wind that was blowing.
- [ ] Learn: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&learn=term_burin — the entry "Burin" explains the night land breeze.

#### M95: Time-lapse

- [ ] At anchor: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=bay&pe=-1660.0&pn=0.0&hdg=90&bs=0&an=60&ax=-1600.0,0.0&as=1&wd=90&ws=6&sea=sheltered&clk=202606012000&cam=top — open the time card: a "Time-lapse" row with ×60 and ×240. Tap ×240: an hour passes in about 15 seconds, the sky goes dark, and the boat stays at anchor.
- [ ] Not at sea: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?clk=202606012000 — the time card has no ×60 or ×240, only the line "Time-lapse (×60 and ×240) works at anchor, tied up or held still".
- [ ] Raising the anchor stops it: on the first link at ×240, hold Up on the windlass (Anchor section) until the anchor leaves the bottom: the time drops back to ×1.

#### M96: Scripted wind and The afternoon maestral

- [ ] The list: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise — every row has a small line with its place ("Open water", "Marina" or "Bay"); "The afternoon maestral" says "Open water · starts 12:20".
- [ ] The maestral: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=maestral — the setup card says "Starts at 12:20". Do it yourself: time runs ×16 by itself while the wind builds; at 15 knots roll the jib in, then the main, and sail on until 13:30. About five minutes.
- [ ] Too late: on the same link, Start and do nothing: at about 13:25 she heels too far and the card explains.
- [ ] Watch it: on the same link, tap Watch: the app sails it for you, the waiting parts at ×16.
- [ ] Russian: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=maestral&lang=ru — the setup card reads well and nothing runs off the screen.

#### M97: A bura is coming

- [ ] The bura: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=bura — Start in the calm, roll the jib away and the main to about half before 08:04. The bura comes at 08:04–08:06; in its gusts ease the main sheet. She stays upright through three gusts (time runs ×4 while you wait for them).
- [ ] Doing nothing: on the same link, Start and leave the sails as they are: when the bura hits she heels far over and the card explains.
- [ ] Russian: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=bura&lang=ru — the setup card reads well.

#### M98: A night at anchor, sign-off of part 10c

- [ ] The night: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=night-anchor — anchor with a line ashore as in "Anchoring with a line ashore" (let out about 60 m of chain), then the last step runs the night at ×240 by itself: the evening breeze dies, it goes calm, a breeze comes off the rocks, a squall at 04:00. She holds; the done card shows at 07:00. About ten minutes.
- [ ] The squall up close: on the same link, after the setup, tap Pause at about 04:00 (the time widget) and look at the boat from the top: the wind from the north-east, the boat pulling on the anchor and the line.
- [ ] Russian: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=night-anchor&lang=ru — the setup card reads well.
- [ ] Every item of the part 10c Definition of Done (PHASE10_SPEC 29) is ticked in the PR.

## 23. Easier camera control (issue #145)

Moving the camera by hand works like a good 3D model viewer, on a phone and on a computer ([PHASE_CAMERA_SPEC](PHASE_CAMERA_SPEC.md)). One PR, M99, started with `/milestone 99`. **M99 needs a `/review` with Opus** before you test it.

### 23.1 Checklist

#### M99: Easier camera control

- [ ] Zoom where you point (phone): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port — put two fingers on the front of the boat (the bow) and spread them: the bow grows under your fingers instead of the view zooming to the middle of the mast.
- [ ] Zoom where you point (computer): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port — hold the mouse over the front of the boat and roll the wheel forward: the bow grows and stays under the pointer.
- [ ] Double-tap to turn round a spot: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port — double-tap a winch (the drums by the cockpit at the back): the camera turns smoothly to look at it and the camera button says "Free". Now drag with one finger: the boat turns round that winch. On a computer, double-click instead.
- [ ] One tap still names a part: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port — tap the boom (the long pole under the mainsail) once: its name shows as before and the camera does not move.
- [ ] Down to the water, no shaking: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port — drag one finger (or the mouse) up as far as you can: the camera goes down and stops just above the water, looking up at the boat. Keep dragging: nothing shakes or jumps.
- [ ] Sliding stops cleanly: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port — slide the view far to one side (two fingers on a phone, the right mouse button on a computer): it stops when the boat is near the edge and the view does not turn.
- [ ] Close to the hull: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port — double-tap the side of the hull, spread two fingers until you are close, then turn round with one finger: the camera slides round the hull without jumps and never goes inside it.
- [ ] More ways to slide (computer): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port — drag with the middle button (press the wheel), then with Shift held and the left button: both slide the view. The pointer is a hand while you drag.
- [ ] The help line: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port — tap "Port ▾": under the views, after the line about port and starboard, "Move the camera: one finger turns, pinch to zoom, two fingers slide. Double-tap a spot to turn around it." On a computer it says "drag to turn, wheel to zoom towards the pointer, …".
- [ ] The camera buttons still work: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=helm — after moving the camera by hand, pick Port, Top, Bow and Helm from "Free ▾": each glides to its usual view.
- [ ] Russian: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&lang=ru — tap the camera button: the help line is in Russian and fits on the screen.

## 24. Sailor feedback (issues #223, #225, #226, #229, #230)

Sailor words, keyboard keys, the point of sail on the mini-map and word tours ([PHASE_FEEDBACK_SPEC](PHASE_FEEDBACK_SPEC.md)): M100–M103, one PR each.

### 24.1 Checklists

#### M100: Sailor words

- [ ] Lines, not ropes: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?sea=flat — open the panel: the section that used to be "Ropes" is called "Lines", and its list says "All lines and the wheel". Tap the main sheet in the list and read the texts around it: no "rope" anywhere.
- [ ] Trim and ease: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?sea=flat&m=learn&learn=term_trim — the Learn entry is called "Trim" and says it means pulling a sheet in. Then open https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?sea=flat&m=learn&learn=term_ease — "Ease": letting a line out.
- [ ] What a line is: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?sea=flat&m=learn&learn=term_line — a new entry "Line" explains that a rope with a job on a boat is a line.
- [ ] No cunningham on this boat: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?sea=flat&m=learn&learn=term_cunningham — a new entry says what a cunningham (a line that pulls the front edge of the mainsail down) is, and that this boat has none because its mainsail rolls into the mast.
- [ ] An exercise in the new words: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=gusts — read the exercise card and its steps: they say "ease" and "trim", never "let out" or "haul in".
- [ ] Other languages unchanged: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?sea=flat&lang=de — German looks as before (only English changed).

#### M101: Keyboard

Use a computer for these.

- [ ] Steer with the arrows: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?sea=flat&ap=off — click once on the water, then hold → for a second: the wheel turns and the boat turns to the right. ← turns her back.
- [ ] Sheets with W S R F: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?sea=flat&ms=50&js=50 — click on the water, press W a few times: the mainsail comes in (trim); S lets it out (ease). R and F do the same for the jib (the front sail).
- [ ] Autopilot with P: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?sea=flat&ap=off — click on the water, press P: the autopilot takes over. Press ← a few times: the autopilot's course moves 1° per press. Press P again: it lets go.
- [ ] The key list: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?sea=flat — press H: a card lists all the keys. Escape closes it. Open Settings: a "Keyboard" row has "Show the keys", which opens the same card.
- [ ] Typing is safe: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?sea=flat&m=learn — type "wrsf" in the Learn search box: the search shows the letters and the sails do not move.
- [ ] Exercises keep their keys: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail — start it, press → once: the bar over the boat reacts (as before), the wheel does not.
- [ ] On the phone: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?sea=flat — open Settings on your phone: there is no Keyboard row.

#### M102: Point of sail on the mini-map

- [ ] Close-hauled: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&hdg=315&ms=12&js=0&ap=hdg&sea=flat — look at the small map at the bottom left: a ring of pieces round the boat, one piece darker with a small arrow on it, and "Close-hauled" written at the bottom.
- [ ] Beam reach: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&hdg=270&ms=60&js=100&ap=hdg&sea=flat — the small map says "Beam reach" (wind from the side), and the dark piece has moved round.
- [ ] No-go: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&hdg=350&ms=12&js=0&ap=hdg&sea=flat — the boat points almost into the wind: the dark piece is red and the map says "No-go".
- [ ] It follows you: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&hdg=315&ms=30&js=30 — open the Controls tab, tap Steering, then pull the panel down by its handle until the small map shows. Tap −10 (10° port) a few times, a few seconds apart: the arrow walks round the ring and the name changes (Close-hauled, Close reach…).
- [ ] Computer size: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&hdg=135&ms=100&js=100&ap=hdg&sea=flat — on a computer the map is bigger and says "Broad reach"; the wind arrow and the N are still clear of the ring.

#### M103: Word tours

- [ ] Header and lift: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&learn=term_wind_shift — tap "Feel it": the app sails the exercise "Header and lift" for you. Watch the wind turn, the mainsail flap, and the boat turn away; then the wind turns back and the boat turns up. It stops after each step; "Next step" goes on.
- [ ] Find it by its word: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn — type "header" in the search: "Wind shift" comes up.
- [ ] Weather helm: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&learn=term_weather_helm — tap "Feel it", choose the Helm camera: as the wind rises the boat heels more and the wheel turns further. After the main is eased, she stands up and the wheel comes back.
- [ ] Points of sail: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&learn=term_beam_reach — "Feel it" plays the points-of-sail exercise.
- [ ] Try it yourself: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=wind-shift — start it with "Do it myself" and follow the steps: the exercise ends with the debrief.
- [ ] No button where there is nothing to feel: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&learn=part_boom — no "Feel it" button.
- [ ] The list: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise — "Weather helm" is in *Sailing* and "Header and lift" in *Wind and weather*.

## 25. Distant land (issue #200)

Mountains, hills and islands round the horizon ([PHASE_HORIZON_SPEC](PHASE_HORIZON_SPEC.md)): M104.

### 25.1 Checklist

#### M104: Distant land on the horizon

- [ ] Mountains to the north: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&ms=40&js=100&cam=side-starboard&hdg=90&sea=flat — behind the boat: high grey-blue mountains, with lower, darker hills in front of them.
- [ ] They turn with you: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100&cam=helm&hdg=0&sea=flat — mountains ahead. Open the Controls tab, tap Steering and turn a few times −10 (to port): the mountains slide across the view. Turn back and they come back.
- [ ] Out of reach: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100&cam=helm&hdg=0&tx=16&sea=flat — wait a minute at time speed ×16: the boat sails a few kilometres, but the mountains ahead do not grow.
- [ ] Open sea to the south-west: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100&cam=helm&hdg=228&sea=flat — ahead only sea and sky. Turn either way and land appears at the sides.
- [ ] The island to the south: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&ms=40&js=100&cam=side-port&hdg=90&sea=flat — behind the boat a long, low island.
- [ ] Sunset: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&ms=40&js=100&cam=side-starboard&hdg=30&clk=202606012020&sea=flat — the low sun over the hills, and the land takes the warm colour of the sky.
- [ ] Night: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&ms=40&js=100&cam=side-starboard&hdg=90&clk=202606012300&sea=flat — the mountains are a dark shape, just visible against the night sky.
- [ ] Learn: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&learn=env_distant_land — the entry "Distant land" explains it. Tap "Show it working": the view looks across the boat at the mountains. There is no "Where is it?" button.
- [ ] Computer size: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&ms=40&js=100&cam=side-starboard&hdg=90&sea=flat — on a computer the land runs along the whole horizon behind the boat.

## 26. Rigging detail (issue #232)

#### Rigging detail (M105–M110, [PHASE_RIGGING_SPEC](PHASE_RIGGING_SPEC.md))

New link settings: `gn` gennaker rigging step (0 stowed, 1 tack line on, 2 sheets led, 3 halyard on, 4 hoisted in its sock), `gx` its side (`p` / `s`), `gs` gennaker sheet (% eased), `gu` gennaker sock (% up), `pic` a picture (`spinnaker`, `code0`, `traveller`), `tv` the traveller car (−100…100).

#### M105: Gennaker rigged

- [ ] Rig it from Settings: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=120&ws=10&ms=60&jf=0&held=1&sea=flat&cam=side-starboard — open Settings, find Gennaker and tap Rigged: a long tube (the sock with the sail inside) runs from the bow to the top of the mast, with red lines (the sheets) along both sides to the stern. Tap Stowed: it disappears.
- [ ] Step 1, the bag: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=120&ws=10&ms=60&jf=0&held=1&sea=flat&gn=1&cam=bow — a bag at the bow with a short red line (the tack line) from the bow fitting to it.
- [ ] Step 2, the sheets: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=120&ws=10&ms=60&jf=0&held=1&sea=flat&gn=2&cam=top — two red lines from the bag along the outside of each side, outside the posts and wires round the deck, to a block near the stern and on to the big winch on that side.
- [ ] Step 3, the halyard: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=120&ws=10&ms=60&jf=0&held=1&sea=flat&gn=3&cam=side-starboard — the halyard comes down from the top of the mast in front of the forestay to the bag.
- [ ] Step by step: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=120&ws=10&ms=60&jf=0&held=1&sea=flat&gn=1&cam=side-starboard — in the Sails section, the Gennaker block lists four steps, the first ticked. Tap Next step three times and watch each step appear; tap Undo a step once and the last one goes.
- [ ] Learn: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&learn=rope_gennaker_sheet_port — the entry explains the two sheets and the lazy one. Tap Where is it?: the camera flies to the port sheet.
- [ ] Computer size: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=120&ws=10&ms=60&jf=0&held=1&sea=flat&gn=4&cam=side-starboard — the same picture on a computer.

#### M106: Sailing with the gennaker

- [ ] Set it: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=120&ws=12&ms=60&jf=0&gn=4&gx=p&gs=25&ap=wind&apt=120&sea=flat&cam=side-port — the gennaker is up in its sock. In the Sails section press + on Sock until 100: the sock rides up, the big sail opens on the near (port) side and the speed goes up by about 3 to 4 knots (from about 5.7 to about 9.2).
- [ ] Trim to the curl: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=120&ws=12&ms=60&jf=0&gn=4&gx=p&gs=25&ap=wind&apt=120&sea=flat&gu=100&cam=helm — in the Sails section press + on Sheet a few times: the trim line says "Front edge curling: trim a little". Press − twice: "Drawing well".
- [ ] Trimmed too hard: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=120&ws=12&ms=60&jf=0&gn=4&gx=p&ap=wind&apt=120&sea=flat&gu=100&gs=0&cam=side-starboard — the trim line says "Pressed against the main: ease the sheet": the sail lies against the main and does not go through it; the boat leans more and is slower than at 25. Press + on Sheet until the line reads "Drawing well".
- [ ] Too close to the wind: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=75&ws=18&ms=40&jf=0&gn=4&gx=p&gu=100&gs=0&ap=wind&apt=75&sea=flat&cam=side-starboard — the boat heels a lot and the "overpowered" alert shows.
- [ ] Dead downwind: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=180&ws=12&ms=100&jf=0&gn=4&gx=p&gu=100&gs=80&sea=flat&cam=top — the gennaker hangs limp behind the main; the trim line says "Hidden behind the main".
- [ ] Gybe it: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=120&ws=12&ms=60&jf=0&gn=4&gx=p&gs=25&ap=wind&apt=120&sea=flat&gu=100&cam=top — tap Gybe the gennaker: the sail swings round in front of the bow to the other side, where it has no wind (the boat has not turned), and the Sails section says "On the wrong side: gybe it". Tap it again: it comes back and fills.
- [ ] Take it in: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=120&ws=12&ms=60&jf=0&gn=4&gx=p&gs=25&ap=wind&apt=120&sea=flat&gu=100&cam=side-starboard — press − on Sock to 0: the sock comes down over the sail.

#### M107: Gennaker sheets on the winches

- [ ] No clutch: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&st=port&wd=120&ws=12&ms=60&jf=0&gn=4&gx=p&gs=25&ap=wind&apt=120&sea=flat&gu=100&cam=helm — at the Port station the gennaker sheet is shown with no clutch. Wait a few seconds: the sheet runs out and the sail flaps.
- [ ] On the winch: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&st=port&wd=120&ws=12&ms=60&jf=0&gn=4&gx=p&gs=25&ap=wind&apt=120&sea=flat&gu=100&cam=helm — put the gennaker sheet on the winch (three turns, into the self-tailer) and crank: the sail fills and the trim line says "Drawing well".
- [ ] The lazy sheet does nothing: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&st=starboard&wd=120&ws=12&ms=60&jf=0&gn=4&gx=p&gs=25&ap=wind&apt=120&sea=flat&gu=100&cam=helm&wp=g1.3.t — the working sheet is already held on the Port winch. At the Starboard station put the other gennaker sheet on the winch and crank it: the sail does not change, because that one is the lazy sheet.

#### M108: Gennaker exercises

- [ ] The list: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise — in the Sails group there are three new exercises: Rig and hoist the gennaker, Gybe the gennaker, Take the gennaker down.
- [ ] Watch: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=gennaker-rig — tap Watch it: the app rigs, hoists, sets and trims the gennaker step by step.
- [ ] Do it yourself: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=gennaker-rig — tap Do it myself and follow the steps with the buttons in the bar.
- [ ] Gybe: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=gennaker-gybe — Watch it, then try it.
- [ ] Take it down: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=gennaker-douse — Watch it: the boat turns downwind first, so the main hides the gennaker before the sock comes down.

#### M109: Spinnaker and code 0 pictures

- [ ] Spinnaker: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&learn=sail_spinnaker — the entry says it is not on this boat. Tap Show it working: a big sail ahead of the mast on a pole that sticks out to starboard (the side the wind comes from, so towards you in this view), with a card saying it is a picture. Tap Close picture.
- [ ] The guy: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&learn=rope_spinnaker_guy — Show it working: the line from the pole's end back to the stern (the guy) is drawn along the deck edge; it is not lit up, the picture shows every line in the same colour.
- [ ] Code 0: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&learn=sail_code_zero — Show it working: a flat sail from the bow on its own roller, wind from ahead of the side.
- [ ] Compare: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&learn=term_downwind_sails — the entry compares the gennaker, the spinnaker and the code 0.

#### M110: Main traveller picture

- [ ] Traveller: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&learn=part_traveller_track — Show it working: a track across the back of the coachroof with a car, the mainsheet going from the car up to the boom; this boat's own mainsheet is hidden. Pinch to zoom in on the back of the coachroof: the track is dark, the car is an orange cube and the sheet is an orange line up to the boom.
- [ ] Move the car: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pic=traveller&tv=-60&wd=60&ws=10&ms=30&jf=0&held=1&sea=flat&cam=top — the car is to the left (port) and the boom is out to that side. Drag the Car slider to the middle: the boom comes in to the centre; the sheet stays nearly straight up and down.
- [ ] Back to normal: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pic=traveller&tv=-60&wd=60&ws=10&ms=30&jf=0&held=1&sea=flat&cam=top — tap Close picture: the German mainsheet is back.

## 27. People on board, part 1

#### People on board, part 1 (M111–M112, [PHASE_PEOPLE_SPEC](PHASE_PEOPLE_SPEC.md))

No new link settings: `st` is still the Realistic station and `tx` the time speed.

#### M111: The captain on board

- [ ] At the wheel: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=10&ms=40&js=60&held=1&sea=flat&cam=side-port — a man in a dark blue jacket and a white captain's cap, with black curly hair and beard, stands behind the near (port) wheel with his hands on it, and leans with the boat.
- [ ] Through his eyes: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=10&ms=40&js=60&held=1&sea=flat&cam=helm — the Helm view: you do not see him, because you are him. Tap Other wheel: still not visible. Choose Side (port) from the camera chip: he now stands behind the far (starboard) wheel.
- [ ] Tap him: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=10&ms=40&js=60&held=1&sea=flat&cam=side-port — tap the captain: the card says "Captain (you)"; tap More for his Learn entry.
- [ ] At the bow: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&st=bow&wd=60&ws=10&ms=40&js=60&held=1&sea=flat&cam=side-starboard — Realistic ropes: he stands on the foredeck behind the anchor winch. In the Ropes section tap Port: he is at once beside the port winch, next to the wheel.
- [ ] At the mast: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&st=mast&wd=60&ws=10&ms=40&js=60&held=1&sea=flat&cam=side-port — he stands on the cabin roof just behind the mast.
- [ ] Low detail: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=10&ms=40&js=60&held=1&sea=flat&cam=side-port&detail=low — a simpler captain (chunkier hair) in the same place.
- [ ] Still smooth: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=10&ms=40&js=60&sea=flat&cam=side-port — turn the view round with a finger: it moves as smoothly as before the captain came.
- [ ] Computer size: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=10&ms=40&js=60&held=1&sea=flat&cam=side-port — the same picture on a computer.

#### M112: The captain walks

- [ ] Walk to the bow: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&st=port&wd=60&ws=10&ms=40&js=60&sea=flat&cam=top — in the Ropes section tap Bow: he walks past the wheels, out over the rope box behind the winch onto the right-hand (starboard) side deck outside the cockpit wall, the side the wind comes from, and along it to the foredeck, without crossing the cockpit's hood. Under the station buttons "Walking to Bow… 9 s" counts down.
- [ ] Wind from the other side: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&st=port&wd=-60&ws=10&ms=40&js=60&sea=flat&cam=top — tap Bow: this time he walks along the left-hand (port) side deck.
- [ ] Wait until you get there: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&st=port&wd=60&ws=10&ms=40&js=60&sea=flat&cam=top — tap Starboard and at once try to put a line on the winch there: "Still walking: wait until you get there." A second or two later it works.
- [ ] Turn back: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&st=port&wd=60&ws=10&ms=40&js=60&sea=flat&cam=top — tap Bow, and a few seconds later tap Port: he turns round and walks back to the port winch.
- [ ] Exercise: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=set-sails — choose Watch it: the captain walks between the winches and the wheel as each step needs, and the exercise finishes.
- [ ] Computer size: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&st=port&wd=60&ws=10&ms=40&js=60&sea=flat&cam=top — the same walk on a computer.

#### Training dinghy (M113–M118, [PHASE_DINGHY_SPEC](PHASE_DINGHY_SPEC.md))

New link settings (on the dinghy only): `boat=dinghy` the Training dinghy, `sp` where you sit (`in`, `side`, `out`), `cb` centreboard (% down), `oh` outhaul (% eased), `cap` capsized on that side (`p` / `s`). `cam=helm` is the Sailor view on the dinghy.

#### M113: Choose the training dinghy

- [ ] Welcome: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/ — open it in a private window (or after clearing the site's data): the welcome card has "Start on the training dinghy". Tap it: a small open boat with one sail appears.
- [ ] The boat: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=60&ws=8&ms=40&held=1&sea=flat&cam=side-port — a 3.5 m dinghy: open cockpit, the fin (centreboard) under it, the rudder on the back with a tiller and a thin stick on it (the extension), one sail on a mast with no wires. No wheel, no winches, no cabin, no captain yet.
- [ ] From above: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=60&ws=8&ms=40&held=1&sea=flat&cam=top — straps on the floor, a block on the floor where the mainsheet comes down, the tiller over the back.
- [ ] Choose a boat: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=8 — Settings → Boat: the list has "Hanse 508 (built in)" and "Training dinghy (built in)". Choose the dinghy: the app starts again on it; "Download this boat's profile" is gone. Choose the Hanse again: everything is back.
- [ ] Only what it has: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=60&ws=8&ms=40 — the mode choice has only Learn and Easy; Controls has two lines (Mainsheet, Kicker) and the steering; no Engine, Anchor, Place or Harbour anywhere; the camera menu has no Helm.
- [ ] Steering: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=60&ws=8&ms=40&cam=top — steer to the right with the steering buttons: the boat turns right and the tiller swings to the left.
- [ ] Hanse unchanged: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=10&ms=40&js=60&cam=side-port — the Hanse 508 with the captain, as before.
- [ ] Computer size: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=60&ws=8&ms=40&held=1&sea=flat&cam=side-port — the same on a computer.

#### M114: Dinghy sailing

- [ ] Your weight: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=90&ws=16&ms=55&oh=100&sea=flat&cam=bow — in the Balance section tap Sit in: she heels far over. Sit on the side: she comes up to a small lean. Lean out: nearly upright.
- [ ] Light wind: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=90&ws=3&ms=50&sp=side&sea=flat&cam=bow — she leans towards you and a warning says "Heeling towards you: sit further in". Tap Sit in: she comes back up.
- [ ] Let it go: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=60&ws=14&ms=30&sea=flat&cam=bow — she starts heeled far over; ease the mainsheet to 100 %: the sail flaps, she comes upright and stops.
- [ ] Centreboard: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=45&ws=10&ms=20&sp=side&cb=0&sea=flat&cam=top — with the board up she slides sideways (watch the wake). Tap + on Centreboard to 100 %: she goes straight.
- [ ] Outhaul: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=90&ws=16&ms=55&oh=100&sp=side&sea=flat — in the first ten seconds, tap Outhaul − to 0 % and watch the Heel and speed numbers for two seconds: both drop a little; tap + to 100 %: both rise again. (With nobody steering she slowly turns by herself, so a later try compares a different course.)
- [ ] Computer size: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=90&ws=16&ms=55&oh=100&sp=side&sea=flat&cam=side-port — the Balance section on a computer.

#### M115: The sailor in the dinghy

- [ ] Sitting: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=60&ws=12&ms=40&held=1&sea=flat&cam=side-starboard — a sailor sits against the near side, one hand on the tiller stick, the other holding the mainsheet.
- [ ] On the side and leaning out: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=60&ws=12&ms=40&sp=side&held=1&sea=flat&cam=side-starboard — on the side deck; tap Lean out: feet under the straps, body out over the water.
- [ ] Tack: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=0&ws=10&hdg=315&ms=15&sp=side&sea=flat&cam=top — steer to the right until the wind is on the other side: the boom crosses and the sailor moves across to the new high side.
- [ ] Sailor view: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=60&ws=12&ms=40&sp=side&sea=flat&cam=helm — you look forward from the sailor's seat; the camera menu calls it Sailor.
- [ ] Computer size: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=60&ws=12&ms=40&sp=out&held=1&sea=flat&cam=side-port — the same on a computer.

#### M116: Capsize and righting

- [ ] Going over: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=90&ws=18&ms=55&sp=in&held=1&sea=flat&cam=side-starboard — she is held still and upright; open Conditions and tap Sailing: about 3 seconds later she tips over, "Capsized!", mast and sail on the water, the sailor in the water.
- [ ] Right her: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=-90&ws=12&cap=s&sea=flat&cam=side-starboard — tap "Swim round to the centreboard", wait, then "Stand on the centreboard": she comes up, the mainsheet loose, the sailor climbs in.
- [ ] Board up: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=-90&ws=12&cap=s&cb=0&sea=flat&cam=side-starboard — after swimming round it says the board is up; tap "Push the centreboard down", then stand on it.
- [ ] Locked: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=-90&ws=12&cap=s&sea=flat — while she is over, the mainsheet and steering buttons are greyed with "Right the boat first".
- [ ] Computer size: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=-90&ws=12&cap=s&sea=flat&cam=side-starboard — the same on a computer.

#### M117: Learn for the dinghy

- [ ] Only its parts: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&m=learn — search "winch": nothing; search "tiller": Tiller and Tiller extension.
- [ ] Kicker: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&learn=rope_vang — the entry is called Kicker and talks about the dinghy.
- [ ] New entries: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&learn=term_capsize — "Capsize" says what to do; also try https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&learn=term_hiking
- [ ] Hanse unchanged: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?learn=rope_vang — the Hanse's Vang entry as before.

#### M118: Dinghy exercises

- [ ] The list: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy — choose the Exercise mode: one group, Dinghy, with Go and stop, Tack, Gybe, Capsize and right her.
- [ ] Watch: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy — start "Capsize and right her" with Watch it: the pilot swims round, pushes the board down, stands on it and climbs in.
- [ ] Do it yourself: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy — start "Go and stop" with Do it myself and follow the step card to the end.
- [ ] Tack yourself: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy — start "Tack" with Do it myself: after the tack the card asks you to sit on the new high side.
- [ ] Hanse unchanged: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/ — on the Hanse the exercise list is as before, without the Dinghy group.

## 28. Console, part A

Console, part A ([PHASE_CONSOLE_SPEC](PHASE_CONSOLE_SPEC.md)). Check on a computer, and on the Fold unfolded where a line says so; the phone checks are on a phone.

#### M119: Console shell

- [ ] The console: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=40 — on a computer: the boat fills the whole window; a dark band along the bottom holds Steering, Engine and Sails; the side columns are gone.
- [ ] The menu: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=40 — click Lines in the menu at the top right: a drawer with the lines opens; click Learn: the drawer changes to Learn; press Esc: it closes.
- [ ] Fold: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=40 — on the Fold unfolded, held both ways: the console both ways. Folded (the cover screen): the phone layout with the sheet.
- [ ] Realistic: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=40&mode=realistic — the middle block shows the Helm station.
- [ ] Phone unchanged: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=40 — on the phone: the sheet and its tabs as before, no band.
- [ ] Dinghy: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=60&ws=8&ms=40 — the band shows the tiller and the Balance controls; the menu has no Harbour gear or Place.

#### M120: Wheel and engine

- [ ] Wheel: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=40 — drag the wheel round with the mouse (on the Fold, with a finger): the angle under it changes and the boat turns.
- [ ] Autopilot: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=40 — press Heading (the autopilot): the wheel stops taking a drag and a line says the autopilot is steering; press Standby: you steer again.
- [ ] Engine: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=40 — press Start, then drag the lever up: it says Ahead and the rpm rises.
- [ ] Thrusters at sea: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=40 — hold the right half of the bow thruster (or the D key): the bow swings, in open water.
- [ ] Sails strip: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=95 — the strip above the wheel says "Mainsail: Luffing"; More opens the Sails drawer.
- [ ] Walk to the helm: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=40&mode=realistic&st=starboard — the wheel is covered by a "walk to the helm" button; press it: the captain walks, then the wheel works.
- [ ] Tiller: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=60&ws=8&ms=40 — drag the tiller to the left: the dinghy turns to the right.

#### M121: Port and starboard lines

- [ ] Easy lines: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=40 — the left block has topping lift, main sheet, vang and jib furling; the right block has main sheet, main furling and jib sheet; + on one main sheet moves both.
- [ ] Keys: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=40 — W and S move the main sheet, R and F the jib sheet.
- [ ] Realistic: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=40&mode=realistic&st=starboard — the right block shows the clutch bank drawing with its tool buttons beside it, all inside the bottom bar; the left block says "Walk to port"; press it: the captain walks across and the drawing and tools move to the left.
- [ ] Fold: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=40&mode=realistic&st=starboard — on the Fold unfolded (or a window about 820 wide and tall): one block with Port and Starboard tabs; at the station the Wheel and Engine shrink to thin strips and nothing rises above the bar; tap the Wheel strip: the captain walks back to the wheel and the strips open.
- [ ] Dinghy: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=dinghy&wd=60&ws=8&ms=40 — its two lines (main sheet, kicker) on the left.

#### M122: Harbour gear and conditions

- [ ] Folded: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&wd=60&ws=8 — a narrow "Harbour gear" strip at the right end of the band; click it: fenders, mooring lines and the anchor unfold and the other blocks get narrower; click again: it folds.
- [ ] Fold: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&wd=60&ws=8 — on the Fold unfolded: tap "Harbour gear": it opens inside the bottom panel with fenders and the anchor on the left and the three mooring lines on the right, every button visible without scrolling; the lines card, Wheel and Engine become thin strips; tap a strip: the harbour gear folds and they come back.
- [ ] Anchor in Realistic: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=bay&mode=realistic&wd=60&ws=8 — unfold the harbour gear: the anchor's Down and Up show without scrolling; hold Down: chain goes out.
- [ ] Compass: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=40 — the compass inside the instruments card at the top left shows 12 kn; click it: Conditions open; choosing a wave size does nothing until you turn Set up on, then it works.

#### M123: Exercises on the console

- [ ] Outline: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — choose Exercise in the mode chip and start "Trim through the points of sail" with Do it myself: both main sheet rows, Main and Jib in the sails strip and the compass have a slow orange outline; the other blocks are dimmed; there is no step bar.
- [ ] Show me: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — in the same exercise, press Show me on the step card: the app plays the step.
- [ ] Realistic: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic — choose Exercise and start "Setting the sails" with Do it myself: on the step that needs the starboard winch, the outline shows where to walk and which clutch to open.
- [ ] Harbour: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina — choose Exercise and start "Entering the berth stern-to" with Do it myself: at the fenders step the harbour gear unfolds by itself with the fenders outlined.
- [ ] Phone unchanged: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — on the phone, the same exercise has its step bar as before.

#### M124: What you are doing, and controls

- [ ] Two choices: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=40 — the chip at the bottom right says "Sail freely · Easy"; open it: "What you are doing" and "Controls"; choose Realistic: the chip says "Sail freely · Realistic" and the line blocks show the clutch banks.
- [ ] Learn: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=40 — choose Learn: the chip says "Learn".
- [ ] Old harbour link: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=harbour&pl=marina&wd=60&ws=8 — opens Sail freely at the marina; on the phone the Controls tab starts with the engine, as Harbour mode did.
- [ ] Phone: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12&ms=40 — on the phone the Mode tab shows the two groups.

## Real waters: Trogir and Split

Real waters: Trogir and Split ([PHASE_REAL_AREA_SPEC](../PHASE_REAL_AREA_SPEC.md)). Check on the phone unless a line says otherwise. `ar=trogir` opens the real area; `pl` its places (`trogir`, `channel`, `saldun`, `necujam`).

#### M125: Choose the area, real map

- [ ] Choose it: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=8 — open Settings: a new Area block above Boat shows "Adriatic (Split)" and its description; choose "Trogir and Split (real map)": the app reloads at Trogir with the sails rolled up and the engine running, and the address has `ar=trogir`.
- [ ] Depth: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir — the depth sounder shows about 4–5 m; open Place: four places (Trogir, Split channel, Saldun bay, Nečujam bay); tap Split channel: the sounder shows about 60 m.
- [ ] Map: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&cam=map — the map shows the real coast round Trogir and Čiovo with darker shades of blue near the shore (shallow water) and beige land; zoom out: Split, Šolta and Drvenik Veli.
- [ ] Mini-map: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir — the mini-map shows the coast round the boat.
- [ ] No exercises: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir — the mode chip offers Learn and Sail freely, not Exercise.
- [ ] Credits: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir — Settings → About ends with "Map data: © OpenStreetMap contributors …; EMODnet …" and "For training only, not for navigation".
- [ ] Back: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir — choose "Adriatic (Split)" in Settings → Area: the app reloads in the practice waters; exercises are back.
- [ ] Practice waters unchanged: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=bay — the made-up bay looks and behaves as before.

#### M126: Real land and sea bottom in 3D

- [ ] Trogir: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&cam=side-port — the shore of the Trogir channel and the hills behind it round the boat; the mountains behind Kaštela on the horizon to the north.
- [ ] Sail on: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=channel — sail a few hundred metres: the land and the bottom keep up with the boat, with no gap.
- [ ] Shallow bottom: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=necujam&cam=side-port — the bay's bottom shows through the water near the shore.
- [ ] Practice waters unchanged: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — the made-up land on the horizon as before.

#### M126b: Buildings, trees and stones on land

- [ ] Trogir town: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pe=600&pn=-60&hdg=90&cam=side-port — houses with red tile roofs on both sides of the channel (Trogir to the north, Čiovo to the south), bigger flat-roofed buildings among them, trees and bushes between.
- [ ] Woods and scrub: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pe=605&pn=-2193&hdg=77&cam=side-port — the shore of Čiovo by Saldun bay: umbrella pines, round trees, a few dark cypresses, bushes, and stones along the water's edge.
- [ ] Tap: on the Trogir town page, tap a house: the card says "Buildings"; tap a tree: "Trees and bushes".
- [ ] Sail on: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=channel — sail a few hundred metres towards the land: the houses and trees stay where they are and keep up with the land, none floats or jumps.
- [ ] Practice waters unchanged: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=12 — no new objects on the made-up shore.

#### M127: Touching land and the bottom

- [ ] Bump the coast: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&hdg=0&eng=1&lv=100&ws=0 — the boat motors north at full speed towards the mainland: it runs aground a few metres off the shore (the water gets shallow near the coast), and a contact report appears.
- [ ] Aground: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=necujam — motor slowly towards the head of the bay: the sounder's depth drops, it turns to "shallow", and the keel touches the bottom.
- [ ] Rocks: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pe=12500&pn=-900&cam=map — the map opens off the south-east shore of Čiovo, where the charted rocks are: they show as a cross with four dots (a short distance north of the start point; the Trogir start itself has none near).
- [ ] Anchor: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=saldun — drop the anchor: it holds in about 10 m of water.
- [ ] Practice waters unchanged: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=bay — grounding in the made-up bay as before.

#### M128: Buoys, beacons and lights

- [ ] Buoys: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pe=300&pn=-45&hdg=90&cam=bow — red and green buoys line the Trogir channel; tap a red one: Learn opens "Port-hand mark".
- [ ] Night: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pe=300&pn=-45&hdg=90&clk=202606012200&cam=bow — the buoys' red and green lights flash in their own rhythm.
- [ ] Map: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&cam=map — the marks show as small red squares, green triangles, yellow diamonds and magenta stars (lights); tap one: its Learn entry opens.
- [ ] Learn: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir — Learn has entries for the port and starboard marks, cardinal, isolated danger, special and safe water marks and lights, marked as not yet checked by a sailor.

#### M129: Edge of the map, sign-off

- [ ] Edge: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pe=19200&pn=-5000&hdg=90&eng=1&lv=100&ws=0 — motoring east off Split: a notice "Near the edge of the map" at once, then within about a minute "Edge of the map: the boat stops here. Turn back.": the boat stops there; turn back and it moves again.
- [ ] Map edge: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&cam=map — the map's edge is a dashed red line.
- [ ] Whole area: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir — sail freely from Trogir to the Split channel: land, depth, buoys and the maps all agree. Reply on the PR to sign off the real area.

## Sail to a goal, part A

Sail to a goal with advice from the captain, part A ([PHASE_GOAL_SPEC](../PHASE_GOAL_SPEC.md)). From M131 on not for a phone (owner, 2026-12-23): the unfolded foldable, a tablet held sideways or a computer.

#### M130: A goal and the dotted line

- [ ] Against the wind: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&hdg=50&go=sea — yellow dots on the water ahead of the bow: turn the view with a finger to look past her bow, or see the whole zigzag on the mini-map. Open the Mode tab: Sail to says how far it is and how many turns.
- [ ] With the wind from the side: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=90&ws=12&hdg=10&go=sea — one straight dotted line to the flag.
- [ ] Choose from the list: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&hdg=50 — Mode tab, Sail to: tap Out at sea, south-east. The flag and the line appear; Stop sailing there takes them away.
- [ ] Choose on the map: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&hdg=50&cam=map — tap Zoom out three times, Sail here…, then the water: the goal stands there. Slide the map with one finger; Back to the boat brings her back.
- [ ] Too close to land: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=bay&cam=map — tap Zoom out three times, Sail here…, then the land: it says to tap open water.
- [ ] Turn the wind: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&hdg=50&go=sea — in Conditions turn the wind by about 40°: after about half a minute the line is drawn again.
- [ ] Realistic: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&wd=0&ws=12&hdg=50&go=sea — the flag, but no dotted line until you tick Show the way.
- [ ] On a computer: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pe=-420&pn=-140&hdg=250&go=saldun — Sail to in the menu opens the list with the Trogir goals.

#### M131: The captain's advice

- [ ] He talks: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&hdg=50&go=sea — a speech bubble beside the captain says what to do and why. Do what he says until he says Good.
- [ ] Tack: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&hdg=50&go=sea — follow him at time ×4 to the first Tack: turn the bow through the wind as he says; then he is content again.
- [ ] Strong wind: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=60&ws=22&hdg=0&go=sea — he first asks for less sail: the mainsail, then the jib.
- [ ] Before a gybe: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=180&ws=12&hdg=40&go=sea — after a while he asks for the main sheet in, and only then to turn the stern through the wind.
- [ ] At the wheel: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&hdg=50&go=sea&cam=helm — the bubble stands at the top, and covers no button.
- [ ] Fold it: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&hdg=50&go=sea — tap the bubble: only the instruction stays; tap again. Drag the view round: the bubble follows him.
- [ ] Realistic: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&wd=0&ws=12&hdg=50&go=sea — the same advice without per cent.
- [ ] Off: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&hdg=50&go=sea&ca=0 — no bubble; Sail to has the switch Advice from the captain.

#### M132: Round land and shallows

- [ ] Out of the marina: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=aci&wd=60&ws=10&go=necujam — he says: let go of the lines (Harbour gear, at the right edge), motor out between the piers, fenders in, sails out, engine off. Follow him to open water (about 7 minutes; time ×4 helps).
- [ ] The way on the map: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=aci&wd=60&ws=10&go=necujam&cam=map — tap Zoom out until you see it all: the dotted line goes round the land to Šolta.
- [ ] Round a headland: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=necujam&wd=120&ws=12&go=split — the line leaves the bay and turns to Split without touching land.
- [ ] No wind: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=2&hdg=50&go=sea — he asks for the engine and for the sails away.
- [ ] Harbour gear open: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=aci&wd=60&ws=10&go=necujam — on the unfolded foldable tap Harbour gear at the right edge: the bubble makes room and covers no button.
- [ ] The wind on the map: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=12&hdg=50&go=sea&cam=map — the box with the true wind stands at the right, no longer behind the menu.

#### M133: Parking at anchor or on a buoy

- [ ] Anchor: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=bay&pe=-1100&pn=60&hdg=270&bs=3&eng=0&mf=100&jf=100&wd=-90&ws=10&go=bay-anchor — follow him: engine, sails away, slowly against the wind, stop, chain out (Harbour gear, at the right edge), astern, Parked! (about 9 minutes; time ×4 helps).
- [ ] Buoy: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=bay&pe=-1100&pn=60&hdg=270&bs=3&eng=0&mf=100&jf=100&wd=-90&ws=10&go=bay-buoy — the same up to the buoy: stop with the bow over it and pick it up.
- [ ] A real bay: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=trogir&pe=300&pn=-1300&hdg=180&bs=3&eng=0&mf=100&jf=100&wd=90&ws=10&go=saldun — anchor in Saldun bay in the same way.
- [ ] Sign-off: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=0&ws=10&hdg=50&go=bay-anchor — sail there and park by his advice alone, at any time speed, on the foldable or a computer. Reply on the PR what was unclear, or that part A is good.

## Computer console, lines beside their winch

The computer console ([PHASE_CONSOLE_SPEC](../PHASE_CONSOLE_SPEC.md) 16). **Not for a phone**: open these links on a computer, a tablet held sideways or the unfolded foldable.

#### M136: Lines beside their winch

- [ ] The card: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&wd=60&ws=14&ms=30&mf=100&co=a5&wsb=a5.3.t&sel=rope_jib_sheet&st=starboard — at the right, one row per line with a switch, and the winch beside them. On a computer the wheel and the engine stay in view.
- [ ] Let the jib sheet (the line that holds the front sail) out: on the same page hold Ease: the text says to free the self-tailer (the grip on the line's end). Tap Self-tailer, hold Ease again: the front sail opens.
- [ ] Pull it in: tap Self-tailer, hold Winch in: the front sail comes back in, and the buttons do not move.
- [ ] A mistake: tap Take off: for a moment the text says that the jib sheet runs out, and the front sail flies loose (nothing held the line). To get it back: tap Put on, tap + three times, tap Self-tailer, hold Winch in.
- [ ] The other side: tap Walk to Port: the card is now at the left, with five lines. Tap Go to the helm: the wheel works again.
- [ ] A switch: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&wd=60&ws=14&ms=30&mf=100&co=a5&wsb=a5.3.t&sel=rope_vang&st=port — tap the switch of the vang (the line that pulls the boom down): it opens with one tap. Pull it down with the finger or the mouse: it closes.
- [ ] Easy is as before: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&wd=60&ws=14&ms=30&mf=100

#### M137: Front door

- [ ] From Trogir into an exercise: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pe=300&pn=-200 — click Exercises in the menu at the left, the first exercise, then Do it myself: it runs, and you never had to scroll.
- [ ] And back: in the same window click Back to Trogir (last in the menu): it asks once, then the yacht lies where she lay.
- [ ] Bars: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ms=22&js=30&wd=60&ws=14&hdg=0&ap=wind — drag the bar of the Mainsheet (the rope that lets the big sail out or pulls it in) at the left or right: the sail follows the mouse.
- [ ] Keys: in the same window click the sea, then press Space (stops and goes on), 1 to 7 (the views), M (the map and back), T (she turns her bow through the wind) and H (the list of all keys).
- [ ] Loading: open the preview in a new window: a small yacht rocks until the app is there: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/
- [ ] A large monitor: make the window as large as you can: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ms=22&js=30&wd=60&ws=14 — from about 1700 pixels wide all text and buttons are larger, and no name is cut off.

#### M138: Green zones

- [ ] A green stretch: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&ms=60&js=30&wd=60&ws=14&hdg=0&ap=wind — the bar of the Mainsheet has a green stretch near the left. Drag into it: she goes faster and the sail stops flapping.
- [ ] It moves: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&ms=22&js=30&wd=110&ws=14&hdg=0&ap=wind — with the wind from the side and behind, the green lies further to the right.
- [ ] Realistic has none until you switch it on in Settings, "Show the best range": https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&ms=60&wd=60&ws=14

#### M139: Trim in words

- [ ] Speed and advice: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&ms=60&js=30&wd=60&ws=14&hdg=0&ap=wind — above the panel it says how fast she goes of how fast she could, such as "5.9 of 8.1 kn", and what to do: "Mainsail: Flaps, pull in" with the key W beside it.
- [ ] See it first: rest the mouse on the − of the Mainsheet: the bar shows where it would go and the speed that gives.
- [ ] A lesson: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail — the first step asks you to pull until the sail stops flapping, not for a number.

#### M140: Wind on the water

- [ ] The wind rose: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&wd=60&ws=14&hdg=0&cam=top — a ring lies on the sea: a blue arrow where the wind comes from, a red part where she cannot sail, and the name of her course lit.
- [ ] Turn her with the arrow keys: the ring stays with the wind, another name lights up.

#### M141: Point at it

- [ ] Names: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&wd=60&ws=14 — rest the mouse on the big sail, the boom (the bar under it) and a rope: a small label says what it is.
- [ ] A row and its rope: rest the mouse on the row of the Mainsheet: the rope lights up on the boat from the sail to the winch.

#### M142: Show why

- [ ] Arrows: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&ms=22&js=30&wd=60&ws=14&hdg=0&ap=wind — press Why? above the panel: three arrows with kilograms: forward, sideways, and the keel holding against it.
- [ ] Let the Mainsheet out slowly: the sideways arrow gets shorter and she stands up.

#### M143: Close-up window

- [ ] The sail from close by: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&ms=0&js=30&wd=60&ws=14&hdg=0&ap=wind — a small window at the top right shows two short ribbons on the big sail, and the line under it says to ease the sheet (let the rope out).
- [ ] Do it: press S (or + at Mainsheet) until the line says that both stream straight back. Then press F a few times: the window changes to the front sail.
- [ ] Change places: click the small picture: the ribbons fill the large view and the boat is in the window. Click again: all is back.
- [ ] Close it with the × (or the key V) and load the page again: it stays closed until you open it with its button at the bottom right.
- [ ] In harbour: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=aci — the window shows your berth (parking place) from above, with the metres from the stern (her back) to the quay.
- [ ] In a lesson: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ex=enter-berth — click Do it myself: the window helps you back into the berth.

#### M144: Close-up of anchor and winch

- [ ] The anchor holds: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&wd=90&ws=15&pl=bay&pe=-1640&pn=0&hdg=90&mf=0&jf=0&an=34&ax=-1606,0&as=1 — the window at the top right shows the anchor under water, its point in the sand and the chain lying flat, and says that it holds.
- [ ] It drags: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&wd=0&ws=25&wm=gusty&pl=bay&pe=-1560&pn=-70&hdg=0&mf=0&jf=0&an=20&ax=-1560,-50 — too little chain in strong wind: the chain rises steeply from the anchor, and the anchor slides over the ground.
- [ ] Let it down: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&wd=90&ws=8&pl=bay&pe=-1640&pn=0&hdg=90&mf=0&jf=0&an=2 — the anchor hangs in the water, with the metres it still has to go. Open the harbour gear at the right edge and let the chain out: it comes down and lies on the bottom.
- [ ] The winch (the drum a rope is wound round), Realistic ropes: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&wd=60&ws=14&hdg=0&ms=30&mf=100&js=30&wsb=a5.3.t&st=starboard&ap=wind — press V to open the window, then hold Winch in: the picture changes to the winch with the rope round it, and goes back to the sails 6 seconds after you let go.

#### M145: Rewind

- [ ] Go back: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&ms=22&js=30&wd=60&ws=14&hdg=0&ap=wind — sail for half a minute, then click the arrow beside Pause (or press B). Time stands still and a bar shows the last seconds; drag its dot: the boat, the sails and the map show that moment. Click Back to now: nothing has changed.
- [ ] Sail on from there: press B twice, change the Mainsheet, then press Space: she sails on from that moment with your change.
- [ ] After a mistake: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&wd=-170&ws=14&hdg=0&ms=90&js=60&ap=off&rd=8&tx=4 — after some seconds the boom (the pole under the big sail) crashes across: an accidental gybe. Click the orange button "10 s before the accidental gybe", turn the wheel to the other side with the ← key, click Sail on from here: this time it does not happen.
- [ ] In a lesson: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ex=tacking — start it, sail some seconds, press B, then Sail on from here: the lesson goes on from there, and its summary at the end says that you went back.

#### M146: Ghost boat

- [ ] A better second try: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&ms=22&js=30&wd=60&ws=14&hdg=0&ap=hdg&tx=4 — after some seconds let the Mainsheet far out with its + button and sail on for half a minute. Press B until the bar shows the time before that, then click Sail on from here. A see-through boat falls behind: your last try, with the metres beside it.
- [ ] Away with it: click the × beside "Last try".
- [ ] The marks: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&ms=60&js=30&wd=60&ws=14&hdg=0&ap=hdg&tx=4 — after half a minute pull the Mainsheet in to the green, sail on for some seconds, then press B: the bar says where the sheet was too loose and where the trim became good. Click the words: the boat of that moment shows.
- [ ] After a mistake: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&wd=-170&ws=14&hdg=0&ms=90&js=60&ap=off&rd=8&tx=4 — after the accidental gybe click the orange button: the gybe is a mark on the bar. Steer the other way with the ← key and sail on: the see-through boat turns away and gybes without you.

#### M147: Your course

- [ ] The page: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&wd=60&ws=12 — click Exercises, then "Your course": all 27 exercises stand in six stages. (The preview does not know what you did on the live site, so it may begin with no ticks.) Click Back to the boat, or press Escape.
- [ ] Continue: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&wd=60&ws=12 — open the page again and click the large Continue: the next exercise starts at once.
- [ ] It remembers: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ex=irons — click Exercises, then Back to the list: "Continue" now names Getting out of irons, where you stopped.
- [ ] The other boat: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&wd=60&ws=12 — in Your course click Tack in stage 2: the app changes to the small dinghy. Click "Back to sailing" in the menu: the yacht is back.

#### M148: Find it on the boat

- [ ] The quiz: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=easy&wd=60&ws=12 — click Exercises, then "Your course", then Start the quiz. A card asks for a part by its name: click it on the boat. A wrong click says what that was, and you may try once more; "Show me" flies to the part. You can turn and zoom the boat as always.
- [ ] The end: answer or show all eight. The card says how many you found at the first click and which names to repeat. Close it with × or Escape, open Your course again: the card there names them too.
- [ ] Worth repeating: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ex=tacking — press Start and turn into the wind with the arrow keys until she stops there; a card says what went wrong. Click Back to the start and do the same once more. Now open Your course: "Worth repeating" says "Tacking: stopping head to wind, 2 times" with a button that starts it.

#### M134: Into our berth in calm weather

- [ ] The whole way: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&pe=-50&pn=1468&hdg=90&bs=1.2&wd=45&ws=5&go=berth — do only what the captain says in his bubble, until he says "Parked!". It takes about five minutes.
- [ ] The turn: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&pe=2.8&pn=1468&hdg=90&bs=0&eng=1&fd=1&mf=0&jf=0&wd=0&ws=4&go=berth — the sides of the two thrusters (small propellers that push the bow or the stern sideways) he asks for are orange. Hold D and J together for about 2 seconds: he says at once to let go, and the boat goes on turning.
- [ ] The lines: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&pe=2.8&pn=1489&hdg=180&bs=0&eng=1&fd=1&mf=0&jf=0&wd=0&ws=4&go=berth — he asks for a stern line (a rope from the back of the boat to the quay), and the button Harbour gear at the right edge is orange. Click it, then the orange button inside, and go on until she is parked.
- [ ] Trogir: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=trogir&pe=100&pn=-45&hdg=90&bs=1.5&eng=1&mf=0&jf=0&wd=-90&ws=5&go=berth — the dotted line leads along the marina to the berth.
- [ ] Too much wind: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&pe=-150&pn=1468&hdg=90&bs=1&eng=1&mf=0&jf=0&wd=0&ws=14&go=berth — he says that it is too much wind for our berth.
- [ ] From the list: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?wd=-90&ws=7 — click Sail to: "The marina: our berth" is the last goal.

#### M135: Into our berth in wind

- [ ] A side wind: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&pe=-50&pn=1468&hdg=90&bs=1.2&wd=90&ws=10&go=berth — follow the captain: he lets her run on past the berth, towards the wind, before she turns, and she is parked in the end. It takes about five minutes.
- [ ] Trogir: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&pl=trogir&pe=100&pn=-45&hdg=90&bs=1.5&eng=1&mf=0&jf=0&wd=45&ws=10&go=berth — the same in the real marina.
- [ ] Too much: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?pl=marina&pe=-150&pn=1468&hdg=90&bs=1&eng=1&mf=0&jf=0&wd=0&ws=20&go=berth — he says that it is too much and offers the bay instead; click the blue button: the bay is the new goal, and he has her turned round and leads her out of the marina.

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

### Checklists

Desktop, stage 3: a day out from Trogir ([PHASE_DAYOUT_SPEC](PHASE_DAYOUT_SPEC.md)). **Not for a phone**: open these links on a computer, a tablet held sideways or the unfolded foldable.

#### M151: The logbook and the way back

- [ ] The logbook: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&day=lunch — click the green button, wait a few seconds, then click End the day, Sail to and Logbook: a page opens with the chart at the left and the day in words at the right. Escape brings you back.
- [ ] A longer day: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&day=leave — sail out of the marina to the anchor, then open the logbook the same way: the way under engine is a dashed line, and the numbers on the chart are those of the list. Move the mouse over the wind curve: it tells the time and the knots.
- [ ] The way back: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?ar=trogir&day=home — Anchor up, then follow the captain (about 25 minutes, less with fast time): you end tied up in our berth, and the last card has the button Logbook.
- [ ] Your course looks and closes as before: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?panel=exercises — open Your course, close it with Escape.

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

### Checklists: one dark look ([PHASE_LOOK_SPEC](../PHASE_LOOK_SPEC.md))

#### M166: Dark everywhere

On a computer:

- [ ] The welcome: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/ — in a private window, so that it counts as a first visit. The card is dark, and so is everything round the picture.
- [ ] The cards: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&wd=60&ws=14 — click the wind dial at the top left, then *Learn*, *Sails* and *Status* at the left, then *Sail freely*, *Port* and the gear at the bottom right. Every card is dark and easy to read. Red is still port (left) and green starboard (right).
- [ ] An exercise: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=reduce-sail — press *Do it myself* and follow the card. The card, the result and the picture of your run are easy to read.
- [ ] The line map still prints on white: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port — click *Line map*, then *Print*. The preview shows a white page; close it.

On a phone held upright:

- [ ] The five tabs: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&wd=60&ws=14 — pull the sheet up and open each tab. Everything is where it was, only dark.
- [ ] Realistic: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mode=realistic&cam=side-port&wd=60&ws=14 — open *Lines* under *Controls*. The clutches (the clamps that hold the lines), the winch and its handle stand out from the dark ground.

#### M167: Settings in six rows

On a computer:

- [ ] The six rows: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&wd=60&ws=14 — click the gear at the bottom right. Six rows, nothing to scroll. Open each one and come back with the ‹ at the top.
- [ ] Sound: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&wd=60&ws=14 — click the gear, switch *Sound* on in its row, then open the row. Pull *Music* to the far left: it says *Off* and the music stops.
- [ ] What you see: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&wd=60&ws=14 — click the gear, then *What you see*. Switch *Names of the parts* on and *Mini-map* off: names appear on the boat and the small map goes.
- [ ] Another boat: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?boat=hanse508 — click the gear, then *Boat and controls*, and choose the training dinghy. The page loads again and the settings are open on the same page.
- [ ] The gennaker (a big light sail for sailing downwind) has moved: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&wd=140&ws=8 — click *Sails* at the left, then *Rigged*. The sail goes up in its sock and its steps appear. *Stowed* takes it away.

On a phone held upright:

- [ ] The same six rows: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&wd=60&ws=14 — tap the gear at the right end of the tabs and pull the sheet up. Each row opens a page with ‹ and its name at the top.

#### M168: Choices remembered

On a computer:

- [ ] Your choices stay: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&wd=60&ws=14 — click the gear, then *What you see*. Switch *Names of the parts* on and *Mini-map* off. Now open https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/ : the names are on and the small map is gone.
- [ ] A link wins, for that visit only: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?mm=1&lb=0 — the small map is there and no names. Open https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/ again: your own choices are back.
- [ ] The language: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port — click the gear, then *Language*, and choose German. Open https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/ : it is still German. Change it back the same way.
- [ ] Start again: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&wd=120&ws=20 — click the gear, then *Save and share*, and *Start again* twice. The wind and the lines are back at the start; names and mini-map stay as you chose.

### The upright phone

#### M169: One control at a time

On a phone held upright:

- [ ] One control at a time: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail — pull the sheet up and press *Do it myself*. The boat is well seen between the text and one large control. Move the slider; from step 2 on, tap the names above it to change to the autopilot (it steers for you) or another line.
- [ ] A harbour exercise is watched: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=enter-berth — pull the sheet up. There is only *Watch it*, with a sentence why. Press it: the app berths her and one control at a time shows what it uses. Press *Stop watching*: time stops and *Watch the rest* goes on.
- [ ] A line's card: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?sel=rope_mainsheet — the two names stand above the text, nothing is printed over anything else.

On a computer, or the unfolded phone:

- [ ] Nothing changed there: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=enter-berth — *Do it myself* is there and the harbour gear opens as before.
- [ ] Folding (an unfolding phone): https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=leave-berth — unfolded, press *Do it myself*, then fold the phone. Time stops and the phone offers *Watch the rest*. Unfold it: the exercise goes on.

### M170: Three places

On a phone held upright:

- [ ] The first screen: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/ — close the welcome. The boat fills the screen, with *Boat*, *Practise* and *Sail* at the foot. Tap a part of her: its name and what it does come up.
- [ ] The three places: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&wd=60&ws=14 — tap *Practise*: the list of exercises. Tap *Sail*: the controls. Tap *Sail* again: they go down and the boat is in view.
- [ ] The top line: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&wd=60&ws=14 — it reads the speed and the wind. Tap it: the other instruments and the time come out below. Tap it again: they go away.
- [ ] The gear: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&cam=side-port — tap the gear at the top right: the settings. Tap it again: you are back where you were.
- [ ] An exercise: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail — press *Do it myself*. The three places make room; more of the sea is free than before.

On a computer, or the unfolded phone:

- [ ] Nothing changed there: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?cam=side-port&wd=60&ws=14 — the menu at the left, the band of controls and the gear are as they were.

### M171: The boat

On a phone held upright:

- [ ] Tap a part: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&cam=side-port&wd=60&ws=12 — tap the large sail. A card comes up from the bottom, the rest of the boat fades. Move its slider: the sail swings out or comes in.
- [ ] From the card on: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&cam=side-port&sel=rope_mainsheet — *Show it working* shows the line at work, *Read more* opens the full text, *Practise with it* the exercise. The × closes the card.
- [ ] The list: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&cam=side-port — tap *Lines*, then *Vang*: the view goes to that line. Type "beam" in the search: words come up too.
- [ ] The quiz: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&cam=side-port — tap *Quiz*. A name comes up at the top; tap that part. Eight names, then the result.

On a computer, or the unfolded phone:

- [ ] Nothing changed there: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=learn&cam=side-port&sel=rope_mainsheet — the part's small card at the right and the *Learn* list are as they were.

### M172: Practise

On a phone held upright:

- [ ] The list: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise — at the top stands the exercise to do next (*First sail* at the start). Tap *Do it*: it starts at once.
- [ ] The groups: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise — tap *Wind*, *Sails*, *Harbour*. Each row says *Do it* or *Watch*; the harbour rows say that doing them needs a larger screen.
- [ ] The dinghy: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise — tap *Dinghy*, then *Go and stop*: the app changes to the small boat.
- [ ] An exercise's card: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=tacking — what to do, and the buttons. *More about this exercise* shows the rest.

On a computer, or the unfolded phone:

- [ ] Nothing changed there: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise — the list and the exercises' cards are as they were.

### M173: Watching

On a phone held upright:

- [ ] A harbour exercise: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=leave-berth — press *Watch it*. The view goes to the bow and its line stays bright; at the foot of the screen stands what happens.
- [ ] The four buttons: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=enter-berth — press *Watch it*, then try *Again*, *Pause*, *Next* and *×2*. When a step is over the screen waits for *Next*.
- [ ] A sail: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=gybing — press *Watch it*: only the sail that works and its line stay bright. The × at the top leads back to the list.
- [ ] Show me in your own run: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=points-of-sail — press *Do it myself*, then *Show me*: the same screen, then it is your turn.

On a computer, or the unfolded phone:

- [ ] Nothing changed there: https://botrops1.github.io/sail-learn-and-train/pr-preview/pr-<N>/?m=exercise&ex=leave-berth — press *Watch it*: the card on the right speaks as before.
