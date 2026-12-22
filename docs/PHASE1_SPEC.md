# Phase 1 specification: interactive boat and rope controls

Status: Phase 1 done (owner sign-off on PR #19) · Last updated: 2026-10-09 (M2 decisions in 7.1, 8.1, 8.3, 8.6, 8.7, 11; M2 follow-ups in 8.2, 8.3; M3 decisions and review fixes in 8.5, 11; M3b visual pass in 6.1, 6.4, 8.6, 8.7, 9.2, 10, 12; M4b link parameters in 9.2 and implementation notes in 7.2.2, owner's answers after M4b in 7.2.2 and 12; M4c details in 7.2.2 and link parameters in 9.2; M5 details in 5.2, 6.1, 7.2.2, 9.2, 9.3 and 12, pending the owner's review)

Read [`ROADMAP.md`](ROADMAP.md) first for the overall picture, then this file. Boat facts live in [`BOAT_REFERENCE.md`](BOAT_REFERENCE.md) and [`content/boat/hanse508.json`](../content/boat/hanse508.json). Behaviour rules that must hold are listed in [`PHYSICS_TRUTHS.md`](PHYSICS_TRUTHS.md).

## 1. Goal

A browser app showing a simplified 3D Hanse 508. The user moves the real controls (sheets, vang, topping lift, furling lines, wheel) as continuous values and **sees the boom, sails and ropes respond** to a test wind they can rotate by hand.

The single idea Phase 1 must teach:

> **Ropes limit, wind pushes.** A sheet never pushes a sail out; easing it only *allows* the wind to push the sail further. When the sheet is longer than needed, it hangs slack and the sail flaps.

Everything else in Phase 1 serves that idea or prepares the ground for later phases.

## 2. Users and devices

- One learner with **zero sailing knowledge**, using a phone most of the time.
- Must work on:
  - **Portrait phones** (e.g. 390×844 CSS px). Primary target.
  - **Near-square foldables**, inner screen (e.g. ~720×830 and ~880×830 CSS px).
  - **Desktop / laptop** browsers (e.g. 1440×900).
- Touch first, mouse and keyboard as a bonus. Recent Chrome (Android) and Safari (iOS), plus desktop Chrome/Firefox/Safari.

## 3. Scope

### In scope (Phase 1)

1. Simplified 3D model of the Hanse 508 built in code from `hanse508.json` (no downloaded models).
2. Orbit camera with presets.
3. Test wind: direction and speed set by hand. The boat does **not** move.
4. Rig solver for the boom (swing + pitch) and the self-tacking jib.
5. Mainsail and jib furling (unfurled %).
6. Ropes drawn in 3D, straight when taut and sagging when slack.
7. Cockpit / rope panel modelled on the real clutch banks, kept separate from the 3D view.
8. Continuous controls 0–100 % with a selectable step of 1 % or 5 %.
9. Tap-to-identify: tap a part or rope and see its name, boat label and a one-line explanation (English).
10. State shared through the URL; debug overlay; build version shown in the UI.
11. CI with tests; automatic deploy to GitHub Pages.

### Out of scope (do not build yet)

(Clutch and winch handling moved into scope on 2026-10-09: Realistic mode, 7.2.2, milestones M4b and M4c.)

Boat motion, speed, heel, apparent wind, forces in kN, gybe energy, the bird's-eye 2D view, waves (M3b added ripples drawn on the flat water and a sky, at the owner's request), environment (buoys, harbour), engine and prop walk, compass and instruments, the learning layer beyond the one-line tooltip, Russian UI, exercises, gennaker/reacher, sound, accounts, backend, analytics.

If something here looks necessary to finish a milestone, stop and ask in the PR instead of building it.

## 4. Conventions (must not change without updating the docs)

| Topic | Convention |
|---|---|
| Units | Metres, seconds, degrees in data and UI; radians only inside maths code. Wind speed in knots. |
| Boat frame | Origin at the mast station, on the waterline, on the centreline. **x forward, y up, z starboard.** Right-handed, same as three.js. |
| Test wind direction (`windFrom`) | Where the wind comes **from**, relative to the bow. 0 = from dead ahead, +90 = from starboard beam, ±180 = from dead astern, −90 = from port beam. |
| Boom angle θ | Horizontal angle of the boom from the aft-pointing centreline. **+ = boom to starboard.** Wind from starboard pushes the boom to port (θ < 0). |
| Boom pitch ψ | + = boom end up. |
| Rope controls | `0 %` = fully hauled in (or fully furled). `100 %` = fully eased (or fully unfurled). Shown as "% eased" or "% unfurled". |
| IDs | Every mesh and rope carries an id from `content/registry/parts.json` (`mesh.userData.partId`). Controls do **not** get their own registry entries: a rope control's `data-part-id` is its rope's id (e.g. `ctl_vang` → `rope_vang`). Ids for controls without a rope (wheel, test wind) are proposed in M2. Never invent ids in code; add them to the registry first. |
| Text | All UI strings through `t('key')` from a strings file (`content/i18n/en.json`). Part names come from the registry by language code. Phase 1 ships English only. |
| Wheel / rudder (`ctl_rudder`) | Degrees of rudder, −35 … +35. **+ = the rudder's back edge to starboard**: the wheel is turned clockwise (seen from behind it, facing forward) and the boat would turn to starboard, as a car does. The wheels turn `wheelTurnsLockToLock` (2.5) turns from lock to lock. Visual only in Phase 1. (M4a) |

## 5. Layout

### 5.1 Two layout modes

| Mode | When | Arrangement |
|---|---|---|
| **Stacked** | viewport width < 700 CSS px **or** width / height < 0.8 | 3D view on top (about 52 % of the height, min 260 px). Panel below, scrolls inside itself. |
| **Side by side** | width ≥ 700 **and** width / height ≥ 0.8 | 3D view left (fills the remaining width). Panel right, 320–440 px wide, scrolls inside itself. |

- Switch live on resize, rotation and fold/unfold. No reload.
- Use `dvh`/`svh` units and safe-area insets. The page itself never scrolls in side-by-side mode.
- Touch targets ≥ 44×44 px. Font ≥ 15 px for labels, ≥ 13 px for secondary text.
- `touch-action: none` on the canvas so orbit gestures do not scroll or zoom the page.

### 5.2 Regions

1. **3D view** with a small overlay: camera preset buttons, a compact wind indicator (arrow + "from 60° stbd, 12 kn"), and an info card when something is tapped. In the stacked layout the info card is a compact strip at the top of the panel instead, so it never covers the boat; side by side it is a small, closable card over the 3D view.
2. **Panel** with three tabs:
   - **Ropes** (default): the clutch-bank view and the control strip (see 7).
   - **Wind**: the wind dial and speed slider, plus the five wind presets (see 6.3).
   - **View**: camera presets, toggles (show labels in 3D, rope colour legend, debug overlay), step size (1 % / 5 %), Share link, Reset all.
     - **Labels in 3D** (M5; off by default since PR 344 (owner), `lb=1` in the link turns them on): the registry name of each part and rope over the 3D view, just above a point on it (`visual.labels3d` in the data file: the list, its order and each label's point). Where two labels would overlap on the screen, the one higher in the list shows; the selected part's label always shows, highlighted; no label covers the view's own buttons or the info card. Zooming in makes room for more. Tapping a label selects its part. The labels are a visual aid only: screen readers skip them (the same names are in the panel).
3. **Footer line** inside the panel: build version (short commit hash + build date) and a link to the GitHub repo.

## 6. 3D scene

### 6.1 Model

Build everything from primitives and simple extrusions using `hanse508.json`. Low-poly but **correct proportions and positions** matter more than looks.

| Item | Build hint |
|---|---|
| Hull | Loft between plan outline (`deckEdgeHalfBeam`), sheer height and a fair canoe-body bottom. A smooth closed shape. Anti-fouling grey below the waterline is optional. |
| Deck, coachroof, cockpit well | Simple extrusions. Cockpit sole at `cockpit.soleY`. |
| Keel, rudder, saildrive | Simple solids. Rudder rotates with `ctl_rudder`. |
| Mast | Box or rounded box, `sectionForeAft × sectionAthwart`, from `footY` to `topY`. |
| Spreaders, shrouds, forestay, backstay | Thin cylinders/lines. Static. |
| Boom | Box, pivoting at the gooseneck with angles θ (swing) and ψ (pitch). Three mainsheet blocks under the middle; outhaul lines along the top. |
| Rigid vang | Two telescoping tubes from the mast foot to the boom (`rig.vang`), shortening/lengthening as the boom pitches, with the vang tackle alongside. Registry id `part_vang_strut` (strut) and `rope_vang` (tackle). |
| Self-tacking track and car | **Straight** bar across the deck just in front of the mast, and a small box car that slides along it. |
| Wheels | Two torus rings with spokes on pedestals. Rotate with the rudder (lock to lock = `wheelTurnsLockToLock`). |
| Winches, clutch banks, deck blocks, furling drums, gearbox, mast-foot turning blocks, sprayhood | Small primitives at the given positions. Render only winches with `present !== false` (one per side). M3b: self-tailing winches, individual clutches with labels, sheave blocks, one turning block per line at the mast foot, covered line channels, sprayhood shell just aft of the mainsheet deck blocks (see 6.4). |
| Masthead wind indicator | Small arrow at the masthead pointing into the test wind. |
| Rope tail boxes (M5) | One box behind each winch where the rope ends are stored (owner, PR #19), drawn as an opening with a low rim in the coaming top (`cockpitHardware.ropeBins`, `modelDetail.ropeBin`; registry `fit_rope_bin`). Every rope's tail leaves its clutch at the back and runs past the winch drum on its inboard side into the box on its side, unless it is on the winch (Realistic mode). |
| Halyards (M5) | Static, drawn taut. The main halyard runs inside the mast (in-mast furling): only its tail is drawn, out of the mast's starboard side, down to its turning block and aft to "Main halyard". The gennaker halyard is parked: from the mast front above the forestay down to its shackle at the mast foot, and its tail from the mast foot to "SPI HALYARD" (`rig.lineLead.lines`: `exit`, `parked`; assumptions). |
| Water | A large flat plane at y = 0, semi-transparent so the keel stays visible. A subtle grid helps judge scale. M3b: drifting ripples (normal map) that reflect the sky at high detail. |
| Wind | Light streaks or particles moving across the scene in the test wind direction, speed scaled to wind speed. Must not hide the boat. |

### 6.2 Camera

- Orbit around a target near the boom (mouse drag, one-finger drag), zoom (wheel, pinch), pan (right drag, two-finger drag). Damped.
- Presets with a smooth 0.5 s transition: **Side (port)**, **Side (starboard)**, **Top**, **Bow**, **Helm** (standing eye height behind the port wheel, looking forward and slightly down, with the wheel, winch and clutch bank in the foreground), **Free**.
- **Top** shows the bow pointing up in the stacked (portrait) layout and pointing right in the side-by-side layout.
- Clamp so the camera never goes under the water plane or inside the hull.

### 6.3 Wind presets (for testing and screenshots, not lessons)

| Preset | windFrom | Speed |
|---|---|---|
| Head to wind | 0 | 12 kn |
| Wind 45° starboard | +45 | 12 kn |
| Beam, starboard | +90 | 12 kn |
| Broad, starboard | +135 | 12 kn |
| Run | 175 | 12 kn |

### 6.4 Look and detail levels (M3b)

- Procedural only: no model files, no image textures. Teak, non-slip deck and sail seams are generated textures; the sky is a generated gradient with clouds, used as the background and (blurred) for reflections.
- **Detail: High / Low** (View tab, URL `detail=high|low`). Without the parameter, screens whose shorter side is under 600 CSS px (phones) start on Low, others on High.
  - High: physically based materials reflecting the sky, soft sun shadows, finer round shapes, pixel ratio up to 2.
  - Low: simple (Lambert) materials with the same colours and textures, no reflections, sun shadows with a smaller map and fewer casters (since the look pass; before, none), pixel ratio up to 1.5.
- The debug overlay shows the detail level, draw calls and triangles.
- Control lines: out of the mast (or off the furling drum) almost vertically (75–80°) to one turning block per line at the mast foot, then flat aft in a covered channel on each side, under the sprayhood's side edge and along the coaming to the clutches (route points in `rig.lineLead`). The JIB ROLL line continues past its clutch to the port winch and ends in its self-tailer (M5, owner: now past the winch into the rope tail box behind it, see 6.1).
- No rope passes through the coachroof or the sprayhood: a slack mainsheet part that would sag into the sprayhood lies on it.

## 7. Ropes and controls

### 7.1 Controls

From `hanse508.json → controls.list`. Each rope control:

- Slider plus `−` / `+` steppers. Press-and-hold on a stepper repeats (accelerating).
- Values snap to the global step (1 % or 5 %, default 5 %). Keyboard arrows move by the step when focused.
- Shows the value ("35 % eased"), the rope's **paid-out length in metres** relative to fully hauled (never more than the rope's total length from `runningRigging`), and a state chip: **taut**, **slack**, or **fighting** (see 8.3, step 4).
- The model does not jump to the new value. The rope length approaches the target with a first-order lag (`visual.controlResponseTimeS`), so the user sees the boom move.

Wheel control: −35° … +35° rudder, slider plus steppers (step 1° or 5° following the same global setting).

Test wind: a draggable dial (compass ring with the boat outline in the middle and an arrow showing where the wind comes from) plus `−` / `+` buttons, and a speed slider 0–30 kn. Show the Beaufort number next to the speed.

### 7.2 Cockpit / clutch-bank view (the "Ropes" tab)

A 2D SVG drawing that looks like the real clutch banks in [`docs/reference/photos/`](reference/photos):

- **Bank B** (port, left as you face forward): SPI HALYARD · Boom lift · Main outhaul · MAIN SHEET · Vang
- **Bank A** (starboard, right): Main sheet · Main furling · Main furling · Main halyard · Genoa sheet
- **JIB ROLL** single clutch on the port side deck, shown separately.

Draw port on the left and starboard on the right, as seen from the helm looking forward.

Each clutch shows the **label exactly as written on the boat** and, smaller, our canonical name (e.g. "Genoa sheet → jib sheet"). Tapping a clutch selects that rope:

- The control strip for that rope appears under the drawing (sticky in stacked mode).
- The rope is highlighted in 3D and the camera does **not** move by itself.
- Ropes that share a control (both main-sheet clutches; the two furling clutches; outhaul with main furling) highlight together. Show the hint "one rope, two ends" or "these work against each other" where it applies.
- Static ropes (main halyard, SPI halyard) open an info line instead of a control ("stays hoisted with in-mast furling", "gennaker not rigged").

Below the banks, a compact list of all controls as a fallback, so every control is reachable without the drawing.

Tapping a rope in 3D selects the same rope in the panel, and vice versa.

#### 7.2.1 Easy mode (M4a)

The Ropes tab has a mode setting, `settings.ropesMode`. M4a builds **Easy mode** (`easy`): every rope is a slider, as in 7.1. A later **Realistic mode** (M4b: clutches opened and closed, the winch worked by hand) adds a second value; nothing else in the tab's structure needs to change.

- Order in the tab: one line naming the mode, the drawing, the strip for the selected rope, the list of all ropes and the wheel (two columns of buttons with value and state chip), the rope colour legend, then the longer explanations.
- The drawing: bank B left, bank A right, as seen from the helm looking forward. Clutches stand side by side with their labels written along them, as in the photos; the two halyard clutches are the bigger lever type (`clutchPanel.largeClutchRopes`). JIB ROLL is drawn on its own above the banks ("port side deck, further forward"). Our name is written along a clutch's rope tail only where it differs from the label (e.g. "Genoa sheet" → "jib sheet"; the furling tails say "rolls main in" / "rolls main out"). Rope tails use the teaching colour and dash pattern of 7.3 and turn red while their rope is fighting, as in 3D.
- Each clutch is narrower than 44 px on a phone (ten fit across); it is about three times as tall, and the list below has full-size buttons for every rope.
- The strip shows the selected entry: name, labels on the boat, the shared-control hint (folded: "One rope, two ends." / "These work against each other."), the control of 7.1 and its lines, and a folded "What does it do?" with the registry's one-liner and the longer hints. Static ropes show their info line instead of a control (`clutchPanel.staticRopeNotes`).
- In the stacked layout the strip is sticky at the bottom of the panel, at most about 150 px high (it scrolls inside), so the clutches stay visible above it. The info card is not shown there while the Ropes tab shows the same rope (it would repeat the strip).
- Selecting a rope, a clutch, the outhaul, the JIB ROLL clutch, a wheel or the rudder anywhere (3D, link) opens the Ropes tab with that entry. Ropes on one control are highlighted together in 3D and in the drawing (outhaul with the furling line; the rudder with both wheels).

#### 7.2.2 Realistic mode (M4b, M4c)

`settings.ropesMode = realistic` (`mode=realistic` in the URL). The user works the ropes the way the crew does on the boat: clutch, winch, handle, tail. The rig model (section 8) is unchanged: Realistic mode only decides **how a rope's length changes**. Easy mode stays the default and is always one tap away.

**Stations: one place at a time.** The panel shows one station; the others are out of reach until the user switches (a row of three buttons, or a swipe):

| Station | What it has (from `cockpitHardware`) |
|---|---|
| Port | Bank B (5 clutches), JIB ROLL clutch, the port winch with its button, the winch handle if it is here |
| Starboard | Bank A (5 clutches), the starboard winch with its button, the winch handle if it is here |
| Helm | The wheel (later phases add the engine lever, instruments) |
| Mast (M4c) | The in-mast furling gearbox: IN/OUT switch and a socket for the winch handle (photo `mast-furling-gearbox.jpg`) |

Each side's ropes go to that side's winch (owner): bank B and JIB ROLL to the port winch, bank A to the starboard winch.

Ropes not at the current station keep their state (a held rope stays held, a running rope keeps running). A small strip shows each station's alerts ("rope running at Port") so the user knows to switch. One person, one place: that is the lesson. The station drawing is a top-down view of that side: the clutches large enough to touch (about 60 px wide on a phone, unlike the compact M4a drawing), the winch as a circle with its self-tailer jaw, the rope tails.

**Clutch** (lever, for each clutch): drag the lever **up to open**, **down to close** (tap toggles too).
- Closed: the rope cannot run out. It *can* be pulled in through it (a closed clutch lets a rope through in the hauling direction), by the winch or, for a light load, by hand.
- Open: the rope is held only by what holds its tail (the winch, a hand), else it runs (see "Running ropes").

**Putting a rope on the winch** (one rope per winch, only from that side's clutches; JIB ROLL uses the port winch):
1. Drag the rope's tail from its clutch onto the winch.
2. Wrap it: circle a finger around the drum. **Clockwise** adds a turn, anticlockwise takes one off; the drum shows the turns (0–5). The drum turns only clockwise (seen from above). Turns put on anticlockwise are allowed so the mistake can happen: under load such a drum just turns with the rope and the rope runs out ("wrapped the wrong way").
3. Put the tail into the self-tailer: drag it up into the jaw on top. In the jaw the winch holds the tail by itself; out of it, the tail is "in your hand".
Every gesture has a button alternative (Add turn / Remove turn / Into self-tailer / Out of self-tailer / Take off winch) for accessibility and tests.

**Electric winch button** (M4b). Both winches are electric (owner): a push button next to each winch. Hold it and the drum turns clockwise and hauls the rope in; let go and it stops. Easing is always done by hand. The winch slows as the load grows and **cuts out** above its safe load, restarting when the load drops (Lewmar load-sensing behaviour, PHYSICS_TRUTHS source [9]; the generation on the boat is not known, so values are assumptions in `realisticMode`). Lesson: the motor does not feel the load the way a hand does; winching against a fighting rope or a jammed sail goes straight to the cut-out. The button works with the rope in the self-tailer; with the tail in hand it works too, but the hand must hold the tail (capstan rule) or the rope slips.

**Winch handle** (M4c). One handle on board (owner). On this boat it is used mainly at the **mast furling gearbox**, to roll the main in by hand when the furling line slips or jams: set the gearbox switch to IN (or OUT), put the handle in the socket, circle a finger to crank. It also fits the cockpit winches as a manual backup (circle to crank; both directions turn the drum the same way, clockwise faster and weaker, anticlockwise slower and stronger, source [6]). The handle is at one station at a time; taking it to the mast means leaving the cockpit.

**Holding force: the capstan rule (teaching model).** Each loaded rope has a load estimate *L* (see "Loads"). A tail held with force *T* on a drum with *n* turns holds up to *T · e^(μ·2π·n)* (capstan equation). Values in `hanse508.json` (new block `realisticMode`): friction μ = 0.2 (polyester cover on an aluminium drum), hand tail force about 150 N, self-tailer grip about 200 N (it was 100 N until the owner's answers after M4c: the jaw must not hold less than a hand, M4b review), hand pull without a winch about 300 N. That gives, per turn, holding factors of about 3.5, 12, 43, 150, 530. So:
- 0 turns: a loaded rope cannot be held by hand once its clutch opens.
- 1 turn: it slips under all but light loads.
- 2 turns: held for light loads; easing by hand is smooth ("controlled ease").
- 3–4 turns: held for normal loads; winching (electric or by hand) needs about 4 under load, but easing by hand gets grabby (eases in jerks; hint: "take a turn off to ease smoothly").
The owner's experience matches: about 4 turns to winch, about 2 to ease under control.

**Easing by hand.** Rope on the winch, tail out of the self-tailer, clutch open: drag the tail away from the winch; the rope runs out as far as the user lets it, at a speed limited by the holding force. With a closed clutch nothing moves (hint: "open the clutch").

**Running ropes.** When a rope's load exceeds what holds it, it runs out: fast for a high load (the sail flies out in about a second), slowly or not at all for a light one; it stops when the load drops below the holding force or the rope reaches 100 %. The rope's tail and the panel show "running", the 3D rope flashes. Typical lesson: opening a loaded clutch with the rope not on the winch.

**Loads (Phase 1 estimates, replaced by Phase 2 forces).** Sheet loads use the common winch-selection rule (PHYSICS_TRUTHS source [8]) *load (lb) = sail area (ft²) × wind speed² (mph) × 0.00431*, scaled by the sail's fill (0 when luffing) and how much of the sail is out, and divided by the rope's purchase (jib sheet 2:1, main sheet per its tackle). Example: jib 51.5 m² at 20 kn gives about 5.6 kN at the clew, about 2.8 kN on the tail; with a hand on the tail 2 turns then slip, 3 hold. The furling lines, vang, topping lift and outhaul get small fixed loads, marked as assumptions; a "fighting" rope (8.3) gets a high load. Halyards stay static.

**Strain and backups (M4c).** A strain bar on the winch shows the load against the cut-out limit. Near the limit the drum slows; at the limit it stops with the hint "too much load: luff up, ease something else, or check for a fighting rope". Cranking by hand needs a handle force *F = L / power ratio* (Lewmar EVO 55 values 13.8 and 54 as a stand-in, source [7]; the model on the boat is unknown); above about 250 N even the strong direction stalls. Main furling backup at the mast: the furling line slipping or jammed (a teaching scenario, e.g. too few turns on the winch) is fixed by going to the Mast station, switch IN, handle in, crank; the main rolls in while the "out" line and outhaul must still run free (their clutches open).

**Pause.** A pause button (top bar, both modes) freezes time: ropes, sails, running ropes. While paused the user can switch stations, set clutches, wrap turns and move the handle, as several crew members would at once; pressing a winch button, cranking and easing need time and wait. Everything prepared happens together on Resume. URL: `paused` is not stored.

**URL and Share.** The link stores the mode and the rope lengths as in Easy mode, plus clutch states and the winch setup (`st`, `co`, `wp`, `wsb`, decided in M4b, see 9.2). Running ropes are not stored: a link opens with everything held (the clutch of a rope running at that moment is written closed).

**How M4b fills in the details** (proposed in the M4b PR; owner answers on PR #12: keep them as built. The owner will correct main furling in a later PR if the boat differs):
- A clutch is selected by a tap; a tap on the selected clutch opens or closes it (a first tap opening a loaded clutch by accident would let the rope run). Dragging the lever up or down always works (owner: keep it). Each clutch shows "OPEN" or "closed" in words, not only by the lever's position.
- In Realistic mode the rope lengths have no extra lag (7.1): the winch, a running rope or a hand already move them at their own speed.
- A rope runs out at `running.maxSpeedMps · min(1, (excess / referenceN)²)`, excess = pull − holding force − rope friction (`loads.ropeFrictionN`). The main sheet's load per tail is the sheet load divided by 2 × `partsPerSide` (4 parts at the boom).
- Furling lines: while the wind blows (≥ `solver.minWindKn`), the "in" tail of the main and the JIB ROLL line carry a small load that unrolls the sail if released. Furling the main by winching the "in" tail needs the "out" tail and the outhaul clutches open and off the winch; otherwise the winch cuts out and the panel names the clutches to open. Unfurling with the "out" tail needs the "in" tail free. The slack of the ends coming in (the outhaul, the "out" tail) is taken in through their clutches without anyone pulling it.
- Furling the jib with JIB ROLL pulls the jib sheet out when the Genoa sheet clutch is open and the sheet is not on the winch (up to 100 % = released, 8.5); with the clutch closed the furl stops where the sheet allows and the winch cuts out.
- Taking a rope off the winch: the button ("Take off winch") works at any time. The finger gesture is dragging the rope's end back up to its clutch, and it works **only with 0 turns on the drum** (owner, M4b follow-up): with any turn on it, clockwise or the wrong way, nothing happens and the panel says to take the turns off first (circle the drum anticlockwise). A rope in the self-tailer always has a turn, so the gesture is refused there too. While the end is dragged towards its clutch it does not ease the rope.
- Switching station lets go of everything held there: a winch button held down is released (that winch stops) and a hand letting rope out stops (M4b review fix). The winch button in a rope's strip works only when that rope is on the winch; the round button in the drawing hauls whatever is on the drum.
- A tail not on the winch can be let out by hand (a drag in the drawing or the Ease button): the hand holds it with `handTailForceN`, so a heavier pull just runs.
- The winch "cuts out" check comes before the "slipping" check: the motor feels the rope's load even with few turns (PT-19a's lesson); below the cut-out, too few turns slip (PT-16).
- A rope hauled to its end (0 %, or the main fully out with the "out" tail) stalls the winch: it cuts out with "the rope is fully in".

**How M4c fills in the details** (proposed in the M4c PR; owner answers on PR #16 marked "owner"):
- The handle starts lying at Port (`winchHandle.startStation`; owner: it is kept at the port side). It is in one of three places: lying at a station, carried by the user (it goes along when the user switches station), or in the socket at a station (a winch, or the mast gearbox; the helm has none). **Every place has a handle slot, always drawn** (Port, Starboard, Mast and Helm; owner, after M4c): a dashed box where the handle lies. Empty (the handle is in a socket or at another place) the box shows no handle and says "empty". Gestures: tap the slot to take the handle lying in it, tap it again to lay a carried handle down there (a tap on an empty slot does nothing, or says where the handle is); drag the handle from the slot onto the drum (or the gearbox socket) to put it in; in the socket, circle its grip to crank. **The handle comes out of a socket only when its grip is dropped exactly on the slot** (the slot lights up green while the grip is dragged away from the socket); letting go anywhere else leaves it in the socket, and a finger that wanders out of the crank circle (more than two handle arms from the socket) only stops the crank until it is back inside, so cranking can never remove the handle. Buttons for each: Take the handle, Leave the handle here, Handle into the winch / gearbox, Take the handle out, Crank (hold).
- Cranking speed follows the finger, up to what a person manages against the load: `maxTurnsPerS` with no load, slower in proportion to the handle force, stopped at `stallForceN` (250 N). Clockwise is 1st gear (owner). Rope per handle turn = 2π × handle length ÷ power ratio (about 0.12 m in 1st gear, 0.03 m in 2nd). So at light loads 1st gear is faster; above about 2.7 kN on the rope 2nd gear is faster; above about 3.4 kN 1st gear stalls (the PT-19 check uses the jib sheet at 25 kn, about 4.4 kN).
- The handle needs what the electric winch needs: turns the right way, enough turns to hold (else the rope slips), and no hard stop. A fighting rope, a rope fully in or a blocked furl stop the handle in both gears (the 12 kN "fighting" load is a stop, not a load the strong gear could beat). The electric button wins when both are used.
- The strain bar shows only while the winch works: the motor's load against its cut-out (button held), or the handle force against 250 N (cranking). Orange from `strain.warnFraction` (80 %), red at the limit. The strip also writes the motor's load ("about 2.8 kN of the 7.0 kN where it cuts out"), the handle bar the handle force.
- Gearbox: the IN/OUT switch is a toggle, IN to the left and OUT to the right (owner; `mastGearbox.switchPositions`). In the drawing a tap flips it and a slide sets the side it goes to; the panel has one "Flip the switch" button. It starts on OUT (`mastGearbox.switchStart`, assumption); cranking either way turns the mandrel the way the switch says (owner, after M4c). IN rolls the main in only while the "out" tail and the outhaul run free (clutch open, not on a winch), as when winching the "in" tail; OUT needs the "in" tail free. About 40 handle turns take the main from fully out to fully in (owner; `mastGearbox.handleTurnsFullFurl`, adjustable in the data file): 0.4 turns per 1 % of "Mainsail out", about 0.2 m of furling line per turn, a power ratio of about 8. The furling tails and the outhaul follow the mandrel; the "in" tail comes in through its clutch.
- Why the line slips: hauling the "in" tail (or cranking IN) also feels 15 % of the main's sheet-rule load while the main still pulls (`loads.mainFurlSailLoadFraction`, assumption accepted by the owner as a starting value): at 20 kn with the main full that is about 1.0 kN, so one turn slips (in the self-tailer or a hand) and two hold; a luffing main adds nothing. Hint: luff up first.
- The scenario is a link stored in the data file (`realisticMode.scenarios`), opened by "Set it up" under "Practice: the main furling line slips": starboard station, the "in" tail on the winch with 1 turn in the self-tailer, the "out" tail and outhaul clutches already open, wind 60° at 20 kn, main sheet 30 %.
- **A carried handle fills the hand** (owner, after M4c; it adds realism, and the handle can be forgotten in the wrong place): while it is carried no line end can be worked, that is no clutch, tail, turn, self-tailer, winch button, easing or pulling by hand, and the strip's buttons for them are greyed out; the app says to lay the handle down first. Walking, laying it down, putting it in a socket and the gearbox switch still work, and letting go of a button always does. Picking the handle up lets go of a winch button being pressed and of rope being eased or pulled in. A handle laid down stays at that station: it has to be fetched from there.
- Walking away from a station lets go of the handle (cranking stops); a handle left in a socket stays there. Cranking waits while paused.
- M4b review points (owner: make them, after M4c): the self-tailer grips at least as well as a hand (200 N, above); a rope wrapped the wrong way does not go into the self-tailer (the gesture and the button say so, a link with `.t` and negative turns opens with the tail in the hand, and turning the last turn the wrong way lets it out of the jaw); shutting a clutch on a rope that is running out still stops it, with the warning "on a real boat, snapping a clutch shut on a loaded rope that is running can strip its cover: take the load on the winch first" (no warning while paused, when nothing runs yet).

**In 3D (M5, owner after M4b):** in Realistic mode a rope put on a winch is drawn on from its clutch and wrapped on that winch with its turns: clockwise seen from above, or anticlockwise when wrapped the wrong way (PT-17), each turn a rope's width above the last; it ends in the self-tailer's jaw on top, or leaves the drum towards the hand (inboard, above the coaming). With 0 turns it runs straight to the hand. A rope taken off the winch goes back into the rope tail box behind the winch (6.1); JIB ROLL goes on to the port winch only while it is put on it. Easy mode has nothing on the winches (owner, PR #19: until M5 it drew JIB ROLL with two turns in the port self-tailer). Drawing values in `modelDetail.winchRope`. The ropes on the drum are drawn thicker than real, so 3 or more turns overlap a little: accepted for now, to revisit in a later graphics pass (owner, PR #19).

**Not in M4b/M4c:** hand-over-hand pulling technique, riding turns (a jammed winch), a second handle, crew roles, timing or scoring (Phase 6).

### 7.3 Rope colours (teaching colours)

One colour per function, used identically in 3D, the panel and the legend: mainsheet, jib sheet, control lines (vang, topping lift), furling lines plus outhaul, halyards. Choose colours with good contrast on both the water and the white deck, and distinguishable for common colour blindness (pair colour with a dash pattern or label in the panel).

## 8. Rig model (pure TypeScript, no three.js)

The model is a **quasi-static teaching approximation**. Each frame it moves the rig towards an equilibrium that respects the ropes. No forces in Newtons in Phase 1. Every tuning constant lives in `hanse508.json → visual` or `rig.boom.pitch`, never as a magic number in code.

### 8.1 Free angle (where the wind wants the sail)

Without any rope the boom would weathervane and point downwind:

`θ_free = −windFrom`, clamped to `±boom.maxSwingDeg`.

At wind from near dead astern this is ambiguous. Use **hysteresis**: the boom stays on its current side until the wind comes `visual.gybeHysteresisDeg` or more from the other side (sailing "by the lee"; with 15° the boom crosses at exactly −165° when the wind goes 170 → 180 → −170 → −165), then swings across to the other side. Animate the swing and flash a short "GYBE" label. Phase 2 will add the energy of that swing.

The "GYBE" label and the fast swing are only for a crossing with the wind from behind (`|windFrom| > 90°` at the moment the boom changes sides). When the wind crosses the bow the boom changes sides at the normal speed and a quieter "Tack" label shows instead.

The jib's free direction is the same: its chord wants to point downwind. Its side follows the sign of `windFrom` (the car crosses when the wind crosses the bow); within the gybe hysteresis band near dead astern it stays on the same side as the boom.

### 8.2 Mainsheet geometry (German mainsheet)

Boom attachment point for swing θ and pitch ψ:

`B(θ, ψ) = gooseneck + boomDistance · (−cos ψ · cos θ, sin ψ, cos ψ · sin θ)`

Deck blocks `D_port = (x, y, −halfZ)`, `D_stbd = (x, y, +halfZ)`.

Geometric sheet length: `L(θ, ψ) = |B − D_port| + |B − D_stbd|`.

`L` grows with |θ| and with ψ. Prove it with a unit test (sweep), and invert numerically (bisection), not analytically.

Control mapping for `ctl_mainsheet = e %`:

- `L_min = L(0, ψ_lowest)` where `ψ_lowest = min(max(toppingLiftEasedDeg, vang.strutStopDeg), vangHauledDeg)`. This is the boom on the centreline at its lowest (topping lift eased, boom on the vang strut's stop).
- `L_max = L(maxSwingDeg, vangEasedDeg)`. Full ease always allows full swing.
- `L_avail = L_min + e/100 · (L_max − L_min)`.
- Rope paid out from fully hauled = `partsPerSide · (L_avail − L_min)` (about 10 m at 100 % with the current data).

### 8.3 Boom solve (each frame)

1. **Targets.**
   - Free swing `θ_free` from 8.1.
   - Pitch target `ψ_t = gravityDropDeg + fill · windLiftMaxDeg · min(1, speed / windLiftReferenceKn)`. This is a teaching approximation: the loaded sail lifts the boom against gravity; with no wind the rigid vang's spring keeps the boom from drooping more than `gravityDropDeg`. The `fill` here is an estimate that breaks the loop (fill depends on θ, θ on ψ): the fill the main would have with the boom at its **lowest allowed pitch** (the topping-lift limit), where the sheet lets it swing furthest: `fill_lift = fill(|windFrom| − min(|θ_free|, θ_max(lower)))`; 0 below 1 kn, 1 by the lee. (Decided in M2: using the previous frame's fill made the loop bistable near close-hauled, so a 1 % sheet change could move the boom 8–10°.)
   - Wind below 1 kn: no swing target (the boom keeps its current θ), `fill` = 0.
   - **Mainsail out** (`ctl_main_furl`, fraction f): the wind's lift in `ψ_t` and its swing push (the `(|θ_free| − θ)²` term of the cost in step 3) are multiplied by f. Below `visual.solver.furledBelowPct` there is no sail: treat it exactly like no wind (the boom keeps its θ, rests on its stop, the sheet goes slack; PT-14). The panel says "furled".
2. **Hard limits on pitch.**
   - Lower: `max(topping-lift limit, rig.vang.strutStopDeg)`. The topping-lift limit is interpolated `toppingLiftHauledDeg` (0 %) → `toppingLiftEasedDeg` (100 %, −6°). The rigid vang strut stops the boom at about 2° down, so a topping lift eased below that hangs slack with spare rope (measured to its own limit) and is drawn sagging, while the strut carries the boom. (Decided after M2.)
   - Upper: vang, interpolated `vangHauledDeg` (0 %) → `vangEasedDeg` (100 %).
   - If lower > upper, the vang and topping lift are **fighting**: set ψ to the midpoint, θ to what the sheet allows at that ψ, and mark both ropes *fighting*.
3. **Find the pose closest to the targets that the mainsheet allows.**
   - For ψ from `lower` to `min(upper, max(lower, ψ_t))` in 0.25° steps:
     - skip ψ if even `L(0, ψ) > L_avail`;
     - otherwise `θ_max(ψ)` = largest θ with `L(θ, ψ) ≤ L_avail` (bisection), `θ = min(|θ_free|, θ_max)`;
     - cost = `f · (|θ_free| − θ)² + pitchStiffness · (ψ_t − ψ)²` (f = mainsail out, 1 when fully out).
   - Take the lowest cost and put θ on the free side (the side from 8.1, including the gybe hysteresis).
   - If no ψ is feasible, the sheet is pulling the boom lower than the topping lift allows: θ = 0, ψ = lower, mark mainsheet and topping lift *fighting*.
   - This was prototyped with the current data: it is smooth across sheet and wind sweeps; at 20 kn on a beam reach the vang changes boom pitch by about 1° at 5 % sheet but about 10–14° at 40–70 % sheet (PT-07, PT-08). Keep it that way when tuning.
4. **Rope states.**
   - Mainsheet **taut** when it constrains the boom (`|θ_free| − |θ| > 0.5°` or `ψ < ψ_t − 0.5°`) **and** has no spare rope (`L_avail − L(θ, ψ)` below `visual.solver.tautToleranceM`). Otherwise **slack**, with spare rope at the clutch = `partsPerSide · (L_avail − L(θ, ψ))`, the same factor as "paid out" (can be 0 m, e.g. head to wind with the sheet hauled in). So a sheet hanging loose while the vang holds the boom down is never called taut.
   - Vang **taut** when ψ is at its upper limit and `ψ_t` is above it. Its spare rope is the strut's spare extension times `vang.tacklePurchase` (the factor of "paid out").
   - Topping lift **taut** when ψ is at its lower limit, something pulls the boom down (gravity or the sheet), and the lift is hauled above the strut's stop. Otherwise **slack**, with spare rope = its length at its own limit minus its length at ψ.
5. **Smoothing.** Move the displayed θ and ψ towards the solved values with a critically damped spring (time constant about 0.3 s), so changes are visible but quick. A gybe swing uses its own faster spring.

### 8.4 Angle of attack, fill and luffing

- `AoA = |windFrom| − |θ|`, using the **unclamped** wind angle (so on a run with the boom at its 72° stop the sail is filled, not luffing). It is the angle by which the sheet holds the sail in from pure weathervaning. Clamp it at ≥ 0.
- **By the lee** (wind on the same side as the boom, inside the gybe hysteresis band): treat the main as filled from behind (`fill = 1`) and show a small "by the lee: gybe risk" label.
- `fill = smoothstep(luffAoaDeg.fullyLuffing, luffAoaDeg.fullyFilled, AoA)`.
- `fill ≈ 0` means the sail **luffs**: animate flapping that starts at the luff and grows with wind speed.
- `fill = 1` means the sail is **filled**: a smooth camber towards leeward.
- Phase 1 does **not** judge "too tight" or "stalled". That needs sourced trim rules and comes in Phase 2.

### 8.5 Self-tacking jib

- The jib is a rigid triangle hinged on its luff (tack → head, along the forestay). The clew can only rotate around the luff axis by an angle φ. Get the φ = 0 clew (on the centreline) by rotating `clewTrimmedRef` around the luff axis until z = 0; side lengths then stay as in `jib.lengths`.
- When the jib is partly furled, the clew sits at fraction f along the foot from the tack, and the leech shortens accordingly.
- The **car** sits on the straight track at the point nearest the clew's plan position, clamped to the track ends. It is always on the leeward side, which is what makes it self-tacking.
- The jib sheet working length is the distance clew → car (the sheet block on the car, `selfTackingTrack.sheetBlockHeight` above the track). Control mapping: `ℓ_avail = ℓ_hauled + e/100 · maxEaseBeyondHauled`, where `ℓ_hauled` is computed once at startup as the clew–car distance with the jib fully out and the car just at the end of the track (with the current data 0.53 m, the jib about 14° out). Fully hauled, the jib therefore sits with the car at the leeward end of the track (PT-10): the track's ends set how far in a self-tacking jib can be pulled. (Changed after the M3 review: before, fully hauled meant the jib on the centreline, which kept the car in the middle.) `maxEaseBeyondHauled` (1.4 m) keeps the fully eased jib at about 31° (PT-11). The sheet has a 2:1 purchase (`sheet.purchase`), so rope paid out at the clutch = `purchase · (ℓ_avail − ℓ_hauled)`.
- Solve: on the free (leeward) side, find the largest φ such that the chord heading does not exceed |θ_free| and `distance(clew(φ), car(clew)) ≤ ℓ_avail`. Use bisection.
- Chord heading `h` = horizontal angle of tack → clew from the aft centreline (measured on the full foot, so a rolled-up jib keeps a direction). Jib `AoA = |windFrom| − h`; fill and luffing work as for the main. (Wind shadow from the main on a run is Phase 2; with the wind `visual.jibWindShadowNoteFromDeg` or more aft, the panel says so.)
- Jib twist (visual): extra top twist grows with how far the clew has swung beyond the track end (`visual.jibTwistPerDegEasedBeyondTrack`). This shows that an eased self-tacker opens at the top rather than swinging far out.
- **Furling interaction:** furling moves the clew forward, which needs a longer jib sheet. If `ℓ_avail` is too short for the requested furl, the furl stops where the sheet allows (the clew as far forward as it reaches with the jib centred). The jib-furl control then shows the message "Ease the jib sheet fully (100 %) to furl further".
- **100 % = sheet released** (decided after M3): at `sheet.releasedAtPct` (100 %) the sheet counts as released for furling: while the jib is partly furled, `ℓ_avail = max(sailing length, span(φ_keep, f))`, where `span(φ_keep, f)` is the clew–car length the furl needs to keep the jib at the angle it already has (`φ_keep` = the larger of its previous angle and what the sailing length allows, capped by the wind; a link starts from the angle fully out). The jib then furls completely, with no block, keeps its angle and **flaps** (fill 0), and the sheet is **slack**: nothing pulls it in to the centreline (M3 review). A fully unfurled jib uses the sailing length, so sailing (PT-11) is unchanged. The release follows the control's setting, not the lagged rope, and the furl request never runs ahead of the furl reached, so the jib rolls in smoothly. Below 100 % the furl stops as above.
- A jib furled further than the current sheet allows (furled with the sheet released, then the sheet hauled) stays furled: the furling line holds it. **Changed 2026-12-22 (PT-84):** the sheet is then taken up on the smaller jib (`sheetedFor`, the unfurled fraction it was taken up on), and a setting gives it the angle it gives the full jib; before, the jib was pinned on the centreline and stalled, so nobody could sail with a reefed jib. Only a jib rolled away completely still makes the sheet show **fighting** (compared as lengths with `visual.solver.tautToleranceM`, like the main sheet). `jr` in a link is `sheetedFor`. In Realistic ropes, when JIB ROLL is free to run out (clutch open, not on a winch or in a hand), hauling the jib sheet that holds the clew pulls the jib out instead: the working length falls by the rope hauled divided by the purchase, the sheet stays put, and the sheet's load is the furling line's small fixed load, not the fighting load (issue #153; recommended, merging accepts it). With JIB ROLL held, the sheet fights as above and the winch cuts out (PT-19a). Hauling the sheet off 100 % with the jib partly furled takes the released rope in at once: the jib moves in to where the hauled sheet holds it.

### 8.6 Mainsail

- Luff on the mast's aft face from the tack (`gooseneck + tackHeightAboveBoom`) to `headY`. The foot runs along the boom to the clew at `f · footLength` (f = unfurled fraction).
- Mesh: a grid between the luff and the leech, at least 12 rows × 6 columns. For each row, rotate by twist that grows from 0 at the foot to `twist` at the head, where `twist = baseTwistDeg + twistPerDegBoomRise · max(0, ψ)`.
- Camber offset towards leeward scales with `fill`. When luffing, add a time-varying ripple near the luff.
- Leeward for the camber and the twist is the side away from the **wind** (`−sign(windFrom)`), not the boom's side: by the lee and while the boom swings across in a gybe, the sail still curves away from the wind. Wind dead ahead or astern: the boom's side. **Replaced after M106** (PHASE_RIGGING_SPEC 8, fix after M106): the sail curves to the side the wind pushes it, −sign(sin(awa + θ)); by the lee with the boom out that is the boom's side.
- **Rig contact (M3b):** the sail never passes through the spreaders or shrouds on the boom's side. A row of the grid that the rig would cut runs straight from the luff to the binding spreader tip or shroud, wraps round it (one column of the grid follows the cap shroud, one row passes through each spreader tip) and continues beyond it in its own shape, curling round more the further the leech reaches past it. A flapping sail counts as touching when its flapping could reach the rig. Drawing only: the boom solve and its 72° limit are unchanged.
- **Furling couples three rope ends:** the furling line has two tails (one rolls the sail in, one rolls it out) plus the outhaul. When `ctl_main_furl` goes up (more sail out), the "out" tail and the outhaul are hauled in while the "in" tail pays out; the reverse when furling. Show all three lengths in the panel.

### 8.7 Rope rendering

- Each rope has a path from data: fixed points plus moving points (boom blocks, clew, car, boom end).
- The main sheet is drawn with `mainsheet.partsPerSide` parts from each deck block to the boom blocks (`2 · partsPerSide − 1` blocks, the middle one shared); its spare rope is shared equally by all parts.
- Only the **working segment** can sag. The other segments are straight.
- Sag: for chord length d and slack s, use a parabola with mid-sag `f = sqrt(3·d·s/8)`, capped at `visual.ropeMaxSagM` (1.5 m). Direction: gravity **at right angles to the rope** (the part of "down" across the rope; the same as straight down for a level rope, and still visible on a steep one such as a mainsheet part). A vertical rope sags aft. A sagging rope never hangs below the deck under it, and (M3b) a slack mainsheet part that would sag into the sprayhood lies on it instead.
- The visual radius is `visual.ropeRenderRadius` (thicker than real so ropes are visible on a phone), but a rope is never drawn thinner than `SCENE.ropes.minScreenWidthPx` (about 2.5 CSS px) on screen: far from the camera the tube gets wider, close up the data radius is used.
- Updating geometry every frame is fine for about 10 ropes. Reuse buffers instead of creating new objects every frame.

## 9. State, URL and architecture

### 9.1 Module boundaries

```
src/
  model/        pure TS, no DOM, no three.js: types, data loading, rig solver, rope lengths, step(state, dt)
  render3d/     three.js: scene, boat builder, sails, ropes, camera, picking
  ui/           DOM/SVG: layout, panel, clutch banks, controls, wind dial, info card, debug overlay
  app/          wiring: store, main loop, URL sync, build info
content/        data (JSON) imported at build time
```

- `model/` must never import from `render3d/` or `ui/`. Enforce it with a lint rule or a test.
- One store holds `controls` (targets), `rig` (solved state), `selection`, `camera`, `settings`. UI dispatches actions; renderers read state.
- `step(state, dt)` must already accept a boat velocity and heading, both zero in Phase 1, so Phase 2 adds dynamics without changing the interface.
- Optional sails (gennaker) are data-driven: `sails.gennaker.enabled = false` means nothing is built. Do not hard-code the sail list.

### 9.2 URL state

- Readable query parameters, updated with `history.replaceState` (debounced 300 ms). Example: `?ms=35&js=40&vg=50&tl=20&mf=100&jf=100&rd=0&wd=60&ws=12&cam=side-port&sel=rope_vang&step=5&detail=high` (`detail` since M3b, see 6.4).
- Camera: only the preset is stored, `cam=side-port|side-starboard|top|bow|helm|free`. Dragging the view switches to `cam=free`. A link with `cam=free` opens the default view: the free camera position is not stored.
- Opening such a URL reproduces the view exactly. A **Share / copy link** button in the View tab copies it.
- Unknown or out-of-range values fall back to defaults silently.
- Add `v=1` for future migrations.
- Added in M4a: `rd` (wheel, degrees, + = starboard, always written); `jr` (jib out as reached, %, only when it is less than the controls alone give: the jib sheet was hauled against a jib furled with the sheet released; a link without it would show the furl blocked instead; values below `jf` are ignored); `lg=0` (legend hidden) and `mode` (Ropes-tab mode) only when they differ from the default. `detail` is M3b's render detail.
- Added in M4b (Realistic mode, 7.2.2), only when they differ from the start: `st` the station (`starboard`, `helm`; Port is the default); `co` the open clutches by key, bank key + slot (`a` = bank A starboard, `b` = bank B port, `r` = JIB ROLL; e.g. `co=a5,b3` = Genoa sheet and Main outhaul open); `wp` (port winch) and `wsb` (starboard winch) the rope on it as `<clutch key>.<turns>.<t|h>` (turns −5 … 5, negative = wrapped anticlockwise; `t` = tail in the self-tailer, `h` = in the hand), e.g. `wsb=a5.3.t`. Running ropes and Pause are not stored. A clutch or winch value that cannot be (a halyard clutch, a rope on the other side's winch, more than 5 turns) is ignored.
- Added in M5: `lb` labels in 3D (off by default since PR 344; written only when on, `lb=1`).
- Added in M4c, only when they differ from the start: `st=mast`; `hd` the winch handle: `c` carried by the user, `<station>.s` lying at a station, `<station>.w` in the socket there (e.g. `hd=mast.w`; it starts as `port.s`); `gb=in` the gearbox switch (it starts on `out`). Cranking is not stored. A socket where there is none (`helm.w`) is ignored.
- The Share button in the View tab copies the full link (the address bar has the same); if the browser does not allow copying, the link is shown selected to copy by hand. Reset all needs a second tap within 4 s; it sets controls, camera, selection and settings back to the defaults (the debug overlay and the Detail level stay as they are: they suit the device) and the rig moves back visibly.

### 9.3 Debug overlay (toggle, off by default; `?debug=1` turns it on)

Shows FPS, layout mode, viewport size and aspect, device pixel ratio, θ/ψ/φ, θ_free, AoA and fill per sail, each rope's state with slack in metres, and the build hash. M5 adds, for performance reports: **Slowest** (the longest gap between two frames in the last half second, and the frame rate that means) and **Work/frame** (main-thread milliseconds per frame for the model and panel, `step`, and for the 3D view with the labels, `3D`).

## 10. Quality and performance

- Target ≥ 50 fps on a mid-range phone, never below 30 during interaction. Cap device pixel ratio at 2. Real-time shadows at both details since the look pass (M3b had them at High only; `SCENE.shadows.atLow` turns them off at Low). Keep draw calls low (merge static meshes).
- First load under 1.5 MB compressed, excluding three.js; fine to be a bit over if justified.
- No console errors. TypeScript `strict`. ESLint clean.
- Accessibility: every control has an accessible name and keyboard access. Colour is never the only signal.

## 11. Testing

| Kind | What |
|---|---|
| Unit (Vitest) | Every Phase 1 rule in `PHYSICS_TRUTHS.md` marked `Phase 1` gets at least one test named after its id (e.g. `PT-01 ...`). Plus: mirror symmetry (windFrom → −windFrom gives θ → −θ), monotonic sheet length, continuity (a 1 % control change never moves θ, or the jib's chord heading, by more than 5°, except: a gybe; the first 1 % of mainsheet from fully hauled: by the sheet geometry alone (PT-06) that step gives about 5.5°, and is checked by its own test; **"Jib out"** within two steps of where the sheet holds the jib on the centreline (a blocked furl): up to about 9° (accepted after M3; limit 10° in the test); **jib sheet** hauled off 100 % with the jib partly furled, which takes the released rope in at once (up to about 31° with the jib mostly rolled up; drawn with the usual smoothing)), no NaN anywhere across a sweep of all wind directions × control values. |
| Data | A test loads `hanse508.json` and `parts.json` and checks that every referenced id exists, that every rope with a control points to an existing control, and that the numbers are finite and inside sane ranges. |
| Visual | `npm run shots` (Playwright, headless Chromium) saves PNGs at 390×844, 820×1000 and 1440×900 for the five wind presets × camera presets Side (port) and Top, into `shots/` (not committed since the workflow change after M10; CI runs the full set at phone size as `browser-checks`). Look at the ones that show your change before saying visual work is done. If WebGL fails headless, try `--use-angle=swiftshader` / `--enable-unsafe-swiftshader`. |
| CI | GitHub Actions on every PR: typecheck, lint, unit tests, build. On `main`: the same plus deploy to Pages. |

## 12. Milestones

Each milestone is **one PR**, small enough to review on a phone. Do not start the next milestone in the same PR. End each PR description with the checklist for the owner (copy it from [`WORKFLOW.md`](WORKFLOW.md)).

### M0: Scaffold and pipeline

- Vite + TypeScript (strict) + three.js (pin exact versions) + Vitest + ESLint + Prettier.
- GitHub Actions: CI on PRs; build and deploy to Pages on `main` (`base: '/sail-learn-and-train/'`).
- Layout shell with both modes, an empty 3D scene (water plane, sky colour, a placeholder box), panel tabs with placeholder content.
- Build info in the footer (short hash + date, injected at build time).
- Debug overlay and URL-state plumbing (only `cam`, `debug`, `step` for now).
- `content/i18n/en.json` with the strings used so far.
- **Done when:** the deployed page opens on a phone, shows the footer hash matching the merged commit, and switches layout correctly when rotated or when the browser window is resized across 700 px.

### M1: Static boat

- The full static model from `hanse508.json` (section 6.1), sails as flat triangles at θ = 0.
- Camera orbit and presets.
- Tap-to-identify with the info card (name, boat label, one-liner from the registry).
- Data test (section 11).
- **Done when:** the side and top screenshots match the proportions of `docs/reference/hanse508-side.svg` and `-plan.svg` (mast position, boom length, keel, wheels, cockpit), and every visible part shows a registry name when tapped.

### M2: Mainsail, boom and test wind

- Wind tab (dial, speed, presets), wind streaks, masthead indicator.
- Rig solver for the boom (8.1–8.4, 8.6), main furling, mainsheet/vang/topping-lift/outhaul/furling-line ropes with sag.
- A temporary simple control list (the clutch-bank drawing comes in M4).
- Unit tests for PT-01 … PT-09 and PT-12.
- **Done when:** all M2 checks in `WORKFLOW.md` pass on the phone.

### M3: Self-tacking jib

- Jib solver (8.5), track and car, jib furling with the sheet interaction, jib luffing and twist.
- Unit tests for PT-10, PT-11, PT-13.
- **Done when:** all M3 checks in `WORKFLOW.md` pass.

### M3b: Visual pass (owner request)

- Realistic but low-poly look (6.4): materials, sky and reflections, ripples, soft shadows, better winches, clutches, blocks and stanchions. Procedural only.
- Mainsail bends around spreaders and shrouds (8.6), with a test sampling the sail mesh against them at full ease, wind from both sides.
- Covered line channels, line routing with 75–80° drops at the mast, sprayhood clear of every rope, JIB ROLL to the port winch (6.4), with tests.
- Detail High / Low in the View tab and the URL; draw calls, triangles and FPS reported from the debug overlay.
- No new controls, no rig-model behaviour changes.
- **Done when:** all M3b checks in `WORKFLOW.md` pass.

### M4: Cockpit / clutch-bank panel

- The Ropes tab as in section 7.2, selection sync between 3D and panel, shared-control hints, static-rope info lines, rope colour legend.
- Rudder/wheel control. Full URL state for all controls, a Share button, Reset.
- **Done when:** all M4 checks in `WORKFLOW.md` pass.

M4 is built in two PRs (owner, 2026-10-08): **M4a** the Ropes tab in Easy mode (7.2.1), selection sync, hints, legend, wheel, full URL state with Share and Reset; **M4b** Realistic mode (clutches and winches worked by hand). M4b was split again on 2026-10-09 (owner ideas): M4b and M4c below.

### M4b: Realistic mode, part 1 (clutches, winch turns, holding)

- Section 7.2.2 except Strain: the mode switch, the three stations with alerts, clutch levers, rope onto the winch with clockwise/anticlockwise turns, self-tailer, the electric winch button with slowing and cut-out, easing by hand, running ropes from the capstan rule, Phase 1 load estimates, Pause, URL and Share for the new state.
- New block `realisticMode` in `hanse508.json`, values cited or marked as assumptions in `BOAT_REFERENCE.md`.
- Unit tests for PT-15 … PT-18 and PT-19a (pure model: `src/model/winch.ts` or similar, no DOM).
- Easy mode keeps working exactly as before.
- **Done when:** all M4b checks in `WORKFLOW.md` pass.

### M4c: Realistic mode, part 2 (strain, winch handle and the mast gearbox)

- Strain bar, the winch handle as a cockpit backup (two directions, handle force from the load), the Mast station with the furling gearbox (IN/OUT switch, crank) and the slipping-furling-line scenario (7.2.2 Strain and backups). Unit tests for PT-19.
- **Done when:** all M4c checks in `WORKFLOW.md` pass.

### M5: Polish and Phase 1 sign-off

- Performance pass on a real phone (the owner reports fps from the debug overlay).
- Accessibility pass, empty states, error boundary ("3D not supported on this device"), README update, disclaimer in the footer ("Learning aid, not a substitute for sailing instruction").
- Final screenshots.
- Labels in 3D (the View-tab toggle of 5.2) and the halyards drawn in 3D (main halyard and SPI halyard, so selecting one highlights a rope in 3D too; owner, after M4a).
- Realistic mode in 3D: the rope put on a winch is drawn wrapped on that winch (with its turns), instead of JIB ROLL always on the port winch (owner, after M4b).
- **Done when:** every item of the Definition of Done below is ticked in the PR.

**How M5 fills in the details** (proposed in the M5 PR, pending the owner's review):
- Error boundary: without WebGL the 3D view shows "3D not supported on this device" with what to do, and the rest works (panel, wind chip, Pause, the info card). If the 3D view fails while running it stops with "The 3D view stopped working"; if the phone takes back the graphics memory, "The 3D view is paused" shows until it comes back. Any other uncaught error shows one banner at the top ("Something went wrong…", with the technical message folded away). The frame loop keeps running in every case.
- Footer: "Learning aid, not a substitute for sailing instruction." above the version and the source link.
- Accessibility pass: an audit in `npm run shots` (`scripts/a11y-audit.mjs`) checks, at phone size in every tab and station, that every control has an accessible name, text is at least 13 px, touch targets are at least 44 px and the Tab key reaches every control with a visible focus. One exception, accepted earlier: the compact clutches of Easy mode are narrower than 44 px (M4a review). Fixed in M5: Pause 44 px high, the JIB ROLL row 44 px, larger captions in the station drawings and the wind dial, and taller clutches in both drawings so their labels and words are at least 13 px on a phone (owner, PR #19); the station clutches have their labels written along them, as on the boat. On the side-by-side layout the panel can be as narrow as 320 px, which draws the drawings about 20 % smaller.
- Empty states: the Ropes strip with nothing selected and an empty winch say what to tap (since M4a/M4b); the debug overlay shows "–" until it has measured.
- Performance: the debug overlay's frame times (9.3); the owner reports FPS from a real phone. Nothing was changed for speed in M5: the model and the 3D update take well under a millisecond a frame on the build machine.

## 13. Definition of Done (Phase 1)

- [ ] All controls in `controls.list` work continuously with a 1 % or 5 % step, from slider, steppers and keyboard.
- [ ] Boom, mainsail and jib react plausibly to the rotatable test wind: correct side, luffing when the sheet is slack, sheet limits the swing, vang and topping lift change boom height and twist, self-tacking car crosses sides, furling works with its coupled ropes.
- [ ] Ropes sag when slack and are straight when taut; fighting vang/topping lift is shown.
- [ ] Clutch-bank panel matches the photos; selecting works both ways between panel and 3D.
- [ ] State round-trips through the URL.
- [ ] Deployed on GitHub Pages; works in stacked and side-by-side layouts; smooth on the owner's phone.
- [ ] All Phase 1 tests green in CI; no console errors.
- [ ] Docs updated: README, any changed convention, new assumptions added to `BOAT_REFERENCE.md`.
