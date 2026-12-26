# Boat reference: Hanse 508 (the reference boat)

Everything we know about the real boat, where each fact comes from, and what is still a guess. The machine-readable version is [`content/boat/hanse508.json`](../content/boat/hanse508.json); keep both in sync. Another boat of the same layout is described by a boat profile file: see [`BOAT_PROFILE.md`](BOAT_PROFILE.md).

## 1. Which boat, exactly

| Item | The reference boat | Evidence |
|---|---|---|
| Model | Hanse 508 (Judel/Vrolijk design, built from 2018) | Hanse spec sheet |
| Mainsail | **In-mast furling** (Seldén, manual), no battens. Two furling lines: one rolls the sail in, the other rolls it out; backup by winch handle at the mast | Photos of the gearbox and the furled clew in the mast slot; clutches "Main furling" ×2; owner; brochure option XE1001 |
| Headsail | **Self-tacking jib** on a Seldén Furlex 404S manual furler, one sheet with 2:1 purchase to a car on a **straight** track just in front of the mast. One forestay. | Photos (bow, foredeck, track); brochure. The clutch says "Genoa sheet" but it is the jib sheet. |
| Mainsheet | **German mainsheet**: one rope, three blocks under the boom, two spring-mounted deck blocks on the coachroof aft end, 2 parts per side, both ends led to the cockpit, no traveller | Photo `mainsheet-german.jpg`; clutch labels on both banks |
| Vang | **Rigid vang**: Seldén Rodkicker (size 30) strut with rope tackle. Its gas spring holds the boom up; the tackle pulls it down | Photo `mast-gooseneck-vang-outhaul.jpg` |
| Topping lift | Line from the boom end up the mast ("Boom lift") | Photo `mainsheet-german.jpg` |
| Mast and lines | Two swept-back spreader sets. Lines come down the mast, turn at Seldén blocks around the mast foot and run aft in covered channels on the coachroof | Photos `mast-spreaders.jpg`, `mast-base-turning-blocks*.jpg` |
| Gennaker | Optional: stowed unless rigged (Settings → Gennaker); its halyard exists ("SPI HALYARD"). See "Gennaker (M105)" in section 5 | Owner; clutch label |
| Steering | Twin wheels, emergency tiller, compass at each wheel; B&G instrument display and autopilot control at the helm | Brochure; photo `cockpit-winch-clutches.jpg` |
| Engine | Diesel about 80 hp, saildrive, 2-blade fixed propeller; single-lever control; 2500 rpm limit sticker | Brochure; photo |
| Winches | 2 × Lewmar self-tailing, **electric** (push button; owner), size about 55 per the brochure, **one per side** next to the wheel, with the clutch bank just in front of it. No secondary winches. Port winch takes bank B and JIB ROLL, starboard winch bank A, one rope at a time. Each side's ropes go to that side's winch (owner). One winch handle on board, used mainly at the mast furling gearbox (IN/OUT switch) to roll the main in by hand when the furling line slips; the model on the drum is not marked (owner), so the EVO 55 power ratios 13.8 / 54 are a stand-in. | Brochure; photo `cockpit-winch-clutches.jpg`; ratios: PHYSICS_TRUTHS source [7] |
| Foredeck | Anchor windlass, bow roller with chain, mooring cleats (drawn in Phase 6, working in Phase 7; renumbered 2026-10-14) | Photo `bow-jib-furler.jpg` |

## 2. Official figures

Sources: the brochure (price list and specification `H508.22_PL_EN_20221216`) and the **owner's manual** (German edition, rig and hull data pages, photographed by the owner). Neither is stored in this repo because both are copyrighted; only the numbers are used. Where they differ, the manual wins.

| | Value | Source |
|---|---|---|
| Length overall / hull length / waterline | 15.55 / 14.93 / 13.54 m | both |
| Beam | 4.75 m | both |
| Draft (standard L-keel / short keel) | 2.40 / 1.98 m | both |
| Mass empty / light / fully loaded (standard keel, cat. A) | 14,406 / 14,739 / 19,969 kg | manual |
| Ballast | 4,000 kg | manual |
| Righting moment | 98.3 kNm at 30° heel | manual (useful for heel in Phase 2) |
| Rig | fractional, deck-stepped, tapered, 2-spreader sloop; Seldén C304 mast, B250 boom | manual |
| Mast | 20.11 m from the mast foot; deck at the mast 1.96 m above the waterline; height above WL about 22.05 m | manual |
| Forestay height above deck (FH) / foretriangle base (J) | 18.71 m / 6.13 m | manual |
| Main luff (P) / foot (E) / boom height above deck (BH) | 18.35 / 6.15 / 1.51 m | manual |
| Mainsheet position on the boom (S) | 2.925 m | manual |
| Self-tacking jib LP | 5.26 m | manual |
| Spreaders | at 6.15 m and 12.36 m above the mast foot; 2.25 m and 1.70 m long; swept back 24° | manual |
| Cap-shroud chainplates | 2.18 m out from the centreline, 0.865 m aft of the mast; aft lowers 2.15 m / 0.929 m | manual |
| Sail areas | in-mast main 61.0 m² (brochure 58.7), battened main 66.5, self-tacking jib 51.5 (brochure 51.3), reacher 87, gennaker 200 m² | manual |
| Keel (standard L-keel) | top chord 1.96 m, bulb length 2.61 m, height 1.76 m, bulb width 0.46 m | manual |
| Saildrive | bottom 3.00 m below deck | manual |
| Jib furler | Seldén Furlex 404-12 | manual + photo |

### Mast-foot lead organiser (Seldén 510-142, manual)

Port: 1 gennaker halyard · 2 jib halyard · 3 reef 2 · 4 mainsheet port. Aft: 5 vang ("kicker lead only") · 6 outhaul. Starboard: 7 mainsheet starboard · 8 reef 1 · 9 main halyard · 10 self-tacking jib sheet. The plan is for the standard (battened) rig. On our in-mast boat the reef positions carry the furling lines. It agrees with the bank sides the owner confirmed: main halyard and jib sheet go to the starboard bank A. Both mainsheet ends go forward to the mast foot before running aft.

### Running rigging (manual, in-mast option)

| Rope | Diameter | Length | Tracer colour (as delivered) |
|---|---|---|---|
| Main halyard | 12 mm | 49 m | blue/blue |
| Vang | 12 mm | 15 m | white |
| Outhaul | 10 mm | 16 m | white |
| Mainsheet | 14 mm | 50 m | white |
| Jib sheet | 14 mm | 40 m | white/black |
| Topping lift | 8 mm | 49 m | white |
| "Vorläufer" (probably the jib furling line) | 10 mm | 45 m | white |
| Gennaker halyard / sheets (option) | 12 mm | 51 m / 28 m | white/yellow / red |

The charter boat's ropes have been replaced over time (photos show white with blue or black flecks), so these colours are only a reference.

## 3. Measured geometry

Positions in [`hanse508.json`](../content/boat/hanse508.json) use the manual's figures where it gives them (rig heights, spreaders, chainplates, boom, keel). The rest was measured from the brochure's side view and deck plan:

- Side view about 35.4 px/m; deck plan about 107 px/m.
- Checked against the official numbers: hull length, beam and mast height agree within about 2 %.
- An overlay of the model's key lines on the brochure drawing matched the mast, boom, forestay, jib, spreader heights, keel bulb and rudder.
- Expect ±0.15 m on positions. Good enough for teaching, not for anything else.

Frame: origin at the mast, on the waterline, on the centreline; **x forward, y up, z starboard**.

| Feature | Position / size |
|---|---|
| Stem / bow fitting tip / transom | x = +6.30 / +6.90 / −8.60 |
| Mast | x = 0, foot on the coachroof at y = 1.96, tube top y = 22.04 (manual) |
| Spreaders | y = 8.11 and 14.32, 2.25 m and 1.70 m long, swept 24° (manual) |
| Cap shrouds | chainplates at x = −0.865, z = ±2.18; attach to the mast at y = 20.42 (manual) |
| Forestay | bow (6.28, 1.75) → mast (0.15, 20.67) (manual J and FH) |
| Boom | gooseneck (−0.20, 3.47), length 6.25 m, swings up to about 72° before touching the cap shroud (manual BH and chainplates) |
| Mainsheet | boom point 2.925 m from the gooseneck (manual S); deck blocks at x = −3.08, z = ±0.42 on the coachroof aft end |
| Vang | mast (−0.18, 2.15) → boom 2.12 m from the gooseneck |
| Outhaul | one part (1:1) from the clew aft along the top of the boom to a sheave 6.20 m from the gooseneck, forward inside the boom (not drawn), out at the gooseneck, down the mast. **Route and purchase unconfirmed.** The manual says 16 m of rope; this route needs about 21 m with the sail furled (see section 5 and open question 6) |
| Control-line lead (M3b) | each line leaves the mast (topping lift, jib sheet: through the mast wall; outhaul: straight down behind the mast from the gooseneck; furling tails: off the drum under the gearbox) and drops at about 77.5° to its own turning block on a ring of radius 0.30 m around the mast foot (`rig.lineLead.lines`: block angle and exit point per line). From the block it runs flat aft into a covered channel on its side (`rig.lineLead.channel.path`: from x = −0.70, z = ±0.80 on the coachroof to its aft end at z = ±1.02, down onto the coaming at x ≈ −3.8, z = ±1.59, and along it to x = −6.30), one lane per clutch slot 4.5 cm apart, then into its clutch. The main sheet ends first go forward from the deck blocks to the innermost turning blocks (manual lead plan). **All points are estimates** |
| Coachroof | x = −3.05 … +2.00, top y = 1.96 (manual). Half-width 1.15 at the aft end (drawing), widening to about 1.45 at the mast (**photo estimate**: the self-tacking track ends at the edges of the raised deck in front of the mast) and staying that wide to x = 1.20; front corners cut to half-width 0.92 at x = 2.00; front face slopes back to x = 1.60 at the top (from the reference sketches) |
| Self-tacking track | straight, about 0.28 m in front of the mast, about 2.8 m end to end (photo estimate; the drawing suggested 1.8 m). The jib sheet's block on the car is taken 0.125 m above the track (`sheetBlockHeight`, **assumption**) |
| Jib | tack (6.23, 1.89), head (0.20, 20.52), luff 19.58 m, LP 5.26 m (manual); clew about 0.6 m forward of the mast, 2.3 m above the waterline. Fully hauled, the jib sits about 14° out with the car just at the end of the track (clew about 0.53 m from the car's sheet block, ℓ_hauled); the fully eased sheet (1.4 m beyond that, `sheet.maxEaseBeyondHauled`) lets it out to about 31° |
| Wheels | x = −7.20, z = ±0.88 |
| Winches | x = −7.25, z = ±1.60 (the drawing also shows optional winches at x = −6.33; not on the reference boat) |
| Clutch banks | x = −6.70, z = ±1.59, just forward of each winch |
| JIB ROLL clutch | port side deck next to the sprayhood, about x = −3.4 (estimated). M3b: the line continues past it aft along the side deck (z = −2.05), over the coaming outboard of clutch bank B, onto the port winch from forward on its inboard side, two turns clockwise and into the self-tailer (`cockpitHardware.jibRollClutch.leadToWinch`, estimate) |

Reference sketches generated from the data file (they show exactly what the 3D model is built from):

- [`reference/hanse508-side.svg`](reference/hanse508-side.svg)
- [`reference/hanse508-plan.svg`](reference/hanse508-plan.svg)

`npm run shots` also renders the 3D model at the sketches' scale with the sketch laid on top (`shots/compare-*-model-vs-sketch.png`), to check the proportions.

## 4. Ropes, clutches and controls

Photos: [`reference/photos/`](reference/photos) (the owner's own, CC BY-SA 4.0). Russian names are AI drafts until a sailor checks them.

### Clutch bank A: **starboard** side (confirmed by the owner). Photo: `clutch-bank-a.jpg`

| Slot | Label on the boat | What it is | Russian (draft) | App control |
|---|---|---|---|---|
| 1 | Main sheet | Mainsheet, starboard end | гика-шкот | `ctl_mainsheet` |
| 2 | Main furling (left) | Furling line: this tail rolls the main **in** | линь закрутки грота | `ctl_main_furl` |
| 3 | Main furling (right) | Furling line: this tail rolls the main **out** (confirmed by the owner) | линь закрутки грота | `ctl_main_furl` |
| 4 | Main halyard | Main halyard, stays up with in-mast furling | грота-фал | static |
| 5 | Genoa sheet | **Jib sheet** of the self-tacking jib | стаксель-шкот | `ctl_jib_sheet` |

### Clutch bank B: **port** side (confirmed by the owner). Photo: `clutch-bank-b.jpg`

| Slot | Label on the boat | What it is | Russian (draft) | App control |
|---|---|---|---|---|
| 1 | SPI HALYARD | Gennaker/spinnaker halyard, parked | фал геннакера / спинакер-фал | static |
| 2 | Boom lift | Topping lift | топенант гика | `ctl_topping_lift` |
| 3 | Main outhaul | Outhaul: pulls the sail out along the top of the boom; hauled with the "out" furling tail | оттяжка шкотового угла | `ctl_main_furl` (coupled) |
| 4 | MAIN SHEET | Mainsheet, port end | гика-шкот | `ctl_mainsheet` |
| 5 | Vang | Vang tackle on the rigid vang strut | оттяжка гика | `ctl_vang` |

### Single clutch on the **port** side deck. Photos: `jib-roll-clutch.jpg`, `side-deck-jib-roll.jpg`

| Label | What it is | Russian (draft) | App control |
|---|---|---|---|
| JIB ROLL | Jib furling line | линь закрутки стакселя | `ctl_jib_furl` |

### Other photos

- `engine-control.jpg`: single-lever gear and throttle (Allpa), tachometer, START / STOP / POWER buttons, "MAX 2500 RPM" sticker added by the boat operator. Phase 2.
- `mast-furling-gearbox.jpg`: Seldén in-mast furling gearbox at the mast foot with the furling line drum and a winch-handle socket (IN/OUT), used as a backup to furl by hand.
- `mainsheet-german.jpg`: three blocks under the boom, two rope parts down to each spring-mounted deck block; topping lift at the boom end; outhaul lines along the top of the boom. (Lettering on the boom blurred.)
- `mast-gooseneck-vang-outhaul.jpg`: gooseneck, rigid vang strut "Seldén … 30" with tackle, furled mainsail clew in the mast slot with two outhaul lines to the boom, furling gearbox.
- `mast-base-turning-blocks.jpg`, `mast-base-turning-blocks-2.jpg`: ring of turning blocks at the mast foot, lines leading aft; one end of the self-tacking track with car.
- `self-tacking-track-full.jpg`: the whole self-tacking track across the deck in front of the mast, car at the port end with the jib sheet; lines from the mast foot running aft in channels on both sides. (Boom lettering and sprayhood windows blurred.)
- `foredeck-self-tacking-track.jpg`: straight self-tacking track in front of the mast; jib sheet with two parts from the clew to the car; furled jib.
- `bow-jib-furler.jpg`: Seldén Furlex 404S furler drum, anchor roller and chain, windlass, cleats.
- `side-deck-jib-roll.jpg`: port side deck, JIB ROLL clutch, furling line led forward along the stanchion bases.
- `mast-spreaders.jpg`: two swept-back spreader sets.
- `cockpit-winch-clutches.jpg`: starboard helm: one Lewmar winch, clutch bank in front of it, lines arriving in a covered channel, compass, autopilot control (instrument screen blurred).
- **Shared in the `/plan 6` chat (2026-10-15), not yet in the repo** (the planning PR asks the owner to upload them under these names): `side-at-anchor-fenders.jpg` (port side at anchor, three dark fenders hanging, chain from the bow, bathing platform down), `helm-port-winch.jpg` (port coaming from the helm: winch, clutch bank, covered channel, tail box lid, a rope coiled on the side deck), `side-view-anchored.jpg` (the whole boat from the side), `side-deck-port-forward.jpg` (port side deck looking forward: toerail, chainplates, a cleat behind the shrouds, coachroof windows), `coachroof-aft-view-port.jpg` and `coachroof-aft-view-starboard.jpg` (from the mast looking aft: coachroof, line channels under the sprayhood, side decks), `cleat-closeup.jpg` (an open-base horn cleat on the raised toerail), `helm-port-engine.jpg` (port helm: wheel, engine lever, mooring lines coiled on the pushpit).

### Same rope, different names (key teaching point)

| One thing | Names you will meet |
|---|---|
| Jib sheet | "Genoa sheet" (our clutch label), headsail sheet, стаксель-шкот |
| Mainsheet | "Main sheet" and "MAIN SHEET" (two clutches, **one rope, two ends**), гика-шкот, грота-шкот |
| Vang | kicker, kicking strap, boom vang, оттяжка гика, кикер |
| Topping lift | "Boom lift" (our label), топенант |
| Outhaul | "Main outhaul", аутхол |
| Gennaker halyard | "SPI HALYARD", spinnaker halyard |

## 5. Assumptions (safe to tune)

| Assumption | Value used | Status |
|---|---|---|
| Bank sides | A starboard, B port | **Confirmed** by the owner |
| JIB ROLL clutch | port side deck, x ≈ −3.4 | Side **confirmed** by photo; position estimated |
| Winch turns (Realistic mode) | about 4 turns to winch under load, about 2 to ease under control | **Owner's experience** (2026-10-09); matches the capstan rule (PHYSICS_TRUTHS PT-16) |
| Mainsheet purchase | 2 parts per side | **Confirmed** by photo |
| Vang type | rigid strut with tackle | **Confirmed** by photo |
| Self-tacking track | straight, ±1.4 m | Shape **confirmed** by photo; length estimated from the photo (±0.3 m) |
| Which "Main furling" clutch furls and which unfurls | left (slot 2) furls, right (slot 3) unfurls | **Confirmed** by the owner |
| Boom maximum swing | 72° | Computed from the manual's chainplate position |
| Spreader length and sweep | 2.25 m / 1.70 m, 24° back | **From the manual** |
| Cockpit sole height, wheel size | 1.0 m above waterline, 1.0 m wheel | Assumption, not important |
| Topping lift exit height | y = 21.86 | Line confirmed by photo; height estimated near the masthead |
| Mast section | 0.30 × 0.18 m | Assumption, not important |
| Coachroof width near the mast | half-width about 1.45 m (`deck.coachroof.maxHalfWidth`), tapering to the drawing's 1.15 m at the aft end (M60b: now widening again to 1.85 m at the aft end, the coaming's outer edge) | Photo estimate (`self-tacking-track-full.jpg`); the deck-plan drawing showed 1.15 m all along |
| Hull cross-section shape | superellipse, exponent 2.5, between the keel line and the deck edge (`modelDetail.hullSectionExponent`) | Not important; a photo of the hull out of the water would help |
| Keel line (hull bottom on the centreline) | parabola from the deepest point (−0.65 m at x = −1.0) to the waterline ends, then straight up to the transom | Not important |
| Sizes of small parts in the 3D model | `modelDetail` in the data file: boom section 0.24 × 0.14 m, keel fin 0.20 m and bulb 0.55 m wide, rudder 0.09 m thick with 20 % balance, winch drum 0.26 m, clutch bank 0.44 × 0.20 m, coaming 0.55 m wide, wires drawn 5 cm thick, vang strut tubes 8 and 5.5 cm, three boom blocks 0.35 m apart, and similar | Not important: chosen to look right and be tappable on a phone; they do not affect the rig solver |
| Sprayhood | M3b: just aft of the mainsheet deck blocks, x = −3.20 … −4.45, over the companionway and the front of the cockpit; its side edges rest on the line channels (half-width 1.0 at the front, 1.59 aft), its front edge at coachroof height, crown 0.76 m above the coachroof, front sloping up over 0.6 m, open at the back (`modelDetail.sprayhood`). Before M3b it sat on the coachroof (x = −3.05 … −1.75), where the main sheet passed through it | **Estimate.** Photo `mainsheet-german.jpg` shows the deck blocks just in front of the hood's front edge; `side-deck-jib-roll.jpg` shows the hood beside the JIB ROLL clutch. Length and shape not measured |
| Turning blocks at the mast foot | one block per line (10, including the two halyards) on a ring of radius 0.30 m, at angles from straight aft chosen so the lines do not cross on the way to the channels (`rig.lineLead.lines`); the port main sheet tail and the vang swap lanes inside the covered channel | **Assumption** (photos show a ring of about 8–10 blocks on the aft half of the mast foot) |
| Line exits on the mast | heights chosen so each line drops to its block at about 77.5° from horizontal (75–80°, owner, matches `mast-base-turning-blocks.jpg`): topping lift y = 2.77, jib sheet 2.82, outhaul 2.20 (behind the mast, port of the gearbox), furling tails 2.38 (drum); M5: main halyard 2.87 (starboard side), gennaker halyard 2.94 (port side) | **Assumption** |
| Halyards in 3D (M5) | Main halyard: only its tail is drawn (inside the mast with in-mast furling). Gennaker halyard: parked, from the mast front at y = 21.3 (above the forestay) straight down the front of the mast, 6 cm to port of the centreline, to its shackle at the mast foot (y = 2.12); its tail from the mast foot to "SPI HALYARD" (`rig.lineLead.lines`: `exit`, `parked`) | **Assumption**: where the gennaker halyard leaves the mast and where its end is parked is not known (open question 13) |
| Rope tail boxes (M5, redrawn in M34) | one box on each side behind the winch where the rope ends are stored (**owner**, PR #19). **M34 (owner, PR #81, photo from the helm):** a solid block as wide as the coaming under the winch (0.55 m), flush with the coaming top, from a **30 cm gap** behind the coaming's end to the transom (0.85 m long, `cockpitHardware.ropeBins`, `modelDetail.ropeBin`); the coaming ends 4.4 cm behind the winch's base; the cockpit floor is flat to the transom (no raised aft deck any more) and the stern is open above it (owner, PR #81). Every tail of the clutch banks runs in a gentle S past the drum on its inboard side (clearance 3 cm, lanes 2.15 cm apart, drawn 1.05 cm in radius, `modelDetail.ropeBin`), drops into the gap and goes in through a dark entry on the box's front face; the JIB ROLL line passes the port winch on its **outboard** side (**owner**, issue #136) into an entry of its own | Box and gap: **owner**. Sizes: **estimate** (gap 30 cm: owner's choice) |
| Ropes on the winches in 3D (M5, changed in M34) | Realistic mode (Easy mode: nothing on the winches, owner PR #19): from the clutch's aft face onto the drum, turns one thin rope's width apart from 6 to 17 cm above the winch's base. **M34 (owner, PR #81):** whatever the number of turns, the rope's end (through the self-tailer's jaw if it is in it) leaves the drum and lies as a short straight loose end, 0.4 m long, on top of the rope box; a rope held in the hand (no turns) runs past the winch, across the gap and ends in a flat 2-turn coil on the box, in its own colour (`modelDetail.winchRope`, `ropeBin.inHandCoil`) | **Owner** (what it looks like); sizes: **assumptions**. Drawing only |
| Labels in 3D (M5) | each label's point on the boat (`visual.labels3d`): fixed points for the mast, stays, keel, rudder, track, furler and gearbox; the middle of each sail; a point along the boom and along each rope; above each winch, wheel and clutch bank | Not important: chosen to sit on or next to each part |
| Line channels | covered channels 0.30 m wide, 7.5 cm high, path in `rig.lineLead.channel`. M60c (owner's screenshot of PR #137): on the roof the path follows the roof's flared side, `edgeInset` 0.12 m inside it (z 1.25 at x −0.85, 1.58 at the roof's aft end), then down onto the coaming at z 1.59 with no sideways step (before: z 0.8–1.0, then a 0.5 m jump); two lines swap lanes only in `channel.swap` (x −1.4 … −1.9, under the cover) | Channels **confirmed** by photo; path and size estimated; the new path is an **assumption** (the owner's screenshot) |
| Guide blocks (M60c) | one flat block (sheave level) per control line on the channel's line in front of the cover, outermost lane at x −0.30, each lane further in 0.10 m further aft (`channel.guideBlocks`); the line runs straight to it from its turning block and turns into the channel there | **Assumption** (owner's screenshot of PR #137); places estimated |
| Roof aft lip (M60c) | the roof top carries on aft over the cockpit's front wall to x −3.22, a little behind the sprayhood's front edge (−3.2), as wide as the roof's aft end (`deck.coachroof.aftLip`), so no slit shows between them | **Assumption** (owner's screenshot of PR #137, purple circle) |
| Main furling gearbox | on the mast's aft face under the sail slot, a little to port, y = 2.50 (`rig.mainFurlingGearbox.position`, since M50 the centre of the drum's front face; shape in the Phase 8 row below) | Photo `mast-furling-gearbox.jpg` shows the slot above it; side and height **estimated**. From straight above the boom now hides it |
| Jib sheet into the mast | from the car to a sheave on the mast front about 0.6 m above the deck (y = 2.60), down inside the mast, out on its starboard side | Photo `foredeck-self-tacking-track.jpg`; height **estimated** |
| Side decks | teak (owner request, M3b) | The side-deck photo (`side-deck-jib-roll.jpg`) shows white non-slip on the reference boat: see open question 8 |
| Look of the 3D model (M3b) | gelcoat hull with anti-fouling below the waterline and a thin dark boot stripe, teak cockpit sole and aft platform, non-slip foredeck and coachroof top, silver anodised mast and boom, dark spreaders, black clutches and winch drums with chrome tops, sailcloth panels 0.95 m high, mainsail grid 16 × 12 with one column following the cap shroud and 2 cm kept clear of the rig (`modelDetail.sail*`, `visual.mainSail`) | Not important: chosen from the photos to look right |
| Lifelines | stanchions every ~2.1 m along both deck edges from x = −8.2 to +5.4, 0.65 m high, wires at 0.65 and 0.33 m (`modelDetail.lifelines`) | Estimated from photos |
| Clutch height | the data's y is approximate; the model stands each clutch on the coaming top (banks A and B) or the deck (JIB ROLL) | Not important |
| Clutch types | the two halyard clutches (Main halyard, SPI HALYARD) are a bigger type with a lever; the others are the compact type with a white sticker (`clutchPanel.largeClutchRopes`). Only used by the Ropes-tab drawing | **Photo** (`clutch-bank-a.jpg`, `clutch-bank-b.jpg`) |
| Wheel and rudder sign | + rudder = back edge to starboard, wheel turned clockwise, boat would turn to starboard (`steering.rudderSign`); 2.5 wheel turns lock to lock (`cockpitHardware.wheelTurnsLockToLock`) | Sign: general (wheel steering). Turns: **assumption** |
| Vang tackle purchase | 4 parts (`rig.vang.tacklePurchase`) | **Assumption**: only changes the "metres paid out" shown for the vang (about 1.0 m from fully hauled to fully eased). Fits the manual's 15 m vang rope: 4 parts of about 1.9 m plus about 7.5 m of lead to the clutch |
| Main furling line travel | 8 m of line pass the clutch between fully furled and fully out (`rig.mainFurlingGearbox.lineTravelM`; about 20 turns of a 0.13 m drum) | **Assumption**: only changes the "metres paid out" shown for the two furling tails. The manual's table has no main furling line (its 45 m "Vorläufer" is probably the jib's), so there is no total length to cap it |
| Boom pitch limits from the topping lift | hauled +4°, eased −6° (`rig.boom.pitch.toppingLiftHauledDeg` / `toppingLiftEasedDeg`). +4° is below the vang's default limit, so at default settings a hauled topping lift visibly carries the boom | **Assumption**, approved by the owner (M2 review) |
| Rigid vang strut stop | −2° (`rig.vang.strutStopDeg`): the strut stops the boom drooping more than about 2° below level, so a fully hauled main sheet cannot pull the boom end far down. The boom's lowest pitch is max(topping-lift limit, strut stop), so a topping lift eased past about 60 % hangs slack with spare rope while the strut carries the boom | **Assumption**, approved by the owner (after M2: separated from the topping lift's eased limit) |
| Paid-out cap | every "metres paid out" value is capped at the rope's total length from `runningRigging` (main sheet 50 m, vang 15 m, outhaul 16 m, topping lift 49 m, jib sheet 40 m, jib furling line 45 m) | From the manual; with the current geometry no value comes near its cap (the released jib sheet of a rolled-up jib shows about 11 m) |
| Outhaul | 1:1, one part along the top of the boom from the clew to a sheave 6.20 m from the gooseneck, back inside the boom to the mast; 1 m of outhaul moves the clew 1 m (`rig.outhaul`) | **Route and purchase unconfirmed** (owner decisions after M2 and M3: keep this mechanically valid route). The manual says 16 m of rope; this route needs about 21 m. The photo (`mast-gooseneck-vang-outhaul.jpg`) shows two lines at the clew, which could mean 2:1. Sheave position estimated. The owner will try to photograph the boom end |
| Jib sheet block on the car | 0.125 m above the track (`rig.selfTackingTrack.sheetBlockHeight`); the 3D car is drawn up to this point, so the drawing and the sheet maths use one value | **Assumption** |
| Fully hauled jib | the jib about 14° out with the car just at the end of the track; `sheet.maxEaseBeyondHauled` 1.4 m to fully eased (about 31°) | **Assumption** after the M3 review (on self-tacking jibs the track's ends set how far in the jib can be pulled) |
| Jib sheet released at 100 % | at `sails.jib.sheet.releasedAtPct` (100 %) the jib sheet runs out as far as furling needs, so the jib rolls away completely, keeping its angle and flapping; below it, furling stops where the sheet is too short | **Owner decision** after M3, refined in the M3 review (teaching approximation; on the boat the clutch is opened and the sheet runs) |
| Jib sheet on a partly rolled jib | pulled in again after rolling, a sheet setting gives the smaller jib the angle it gives the full one (PT-84) | **Assumption** (the crew takes the slack up to where the sail draws; the real sheeting angle gets worse as the clew moves forward of the track) |
| Jib furling line travel | 12 m of line pass the JIB ROLL clutch between fully furled and fully out (`rig.jibFurler.lineTravelM`) | **Assumption**: only changes the "metres paid out" shown for the jib furling line; capped at the 45 m "Vorläufer" |
| Control-line lead from the mast foot to the clutches | waypoints in `rig.lineLead` (M60c: from each turning block straight to its flat guide block, then along the channel) | Channels **confirmed** by photo; exact path estimated, only affects the drawing |
| Rope and sail drawing details | vang tackle drawn 7 cm beside the strut, outhaul parts 6 cm apart, masthead wind indicator 0.6 m long, 0.15 m above the mast (`modelDetail`) | Not important |
| Realistic mode: stations and clutch keys | Port station = bank B + JIB ROLL + port winch; Starboard = bank A + starboard winch; Helm = the wheel (`realisticMode.stations`). Clutch keys for links: bank key + slot (`a`, `b`, `r` in `cockpitHardware`) | Which rope goes to which winch: **owner** (2026-10-09). Keys: naming only |
| Realistic mode: capstan rule | friction μ = 0.2, hand on the tail 150 N, self-tailer grip 200 N (100 N until the owner's answers after M4c: the jaw holds at least as well as a hand), pulling in by hand without a winch up to 300 N, up to 5 turns (`realisticMode.capstan`) | μ from PHYSICS_TRUTHS [4]; the forces are **assumptions** from PHASE1_SPEC 7.2.2; the owner accepted the 200 N self-tailer grip after M4c as a starting value, to be made configurable later |
| Realistic mode: smooth easing | easing by hand is smooth while the hand still feels at least 30 N (load ÷ capstan factor); below that the rope eases in jerks (`capstan.smoothEaseMinTailN`) | **Assumption**, chosen so 2 turns ease smoothly and 4 turns jerk on a loaded jib sheet (owner's experience: about 2 turns to ease) |
| Realistic mode: sheet loads | rule of PHYSICS_TRUTHS [8] on the official sail areas (main 61 m², jib 51.5 m²), times the sail's fill and how much of it is out; per tail divided by the purchase (jib sheet 2, main sheet 2 × partsPerSide = 4). A slack sheet carries nothing | Rule: source [8], applied to the main as the spec asks; the main-sheet division by 4 is an **assumption** (both tails held) |
| Realistic mode: fixed loads | vang 400 N and topping lift 250 N while taut; furling lines 200 N (main "in" tail) and 250 N (JIB ROLL) while the wind blows; outhaul 150 N to haul; a fighting rope, a rope hauled to its end or a blocked furl 12 kN (`realisticMode.loads`) | **Assumptions** ("small fixed loads", PHASE1_SPEC 7.2.2); 12 kN is simply more than the winch's cut-out |
| Realistic mode: running ropes | friction 40 N; speed 6 m/s × min(1, (excess ÷ 1000 N)²) (`realisticMode.running`): the jib sheet at 20 kn runs out in well under a second, the main sheet flies out in about a second, at 4 kn hardly anything moves | **Assumption**, tuned to PT-18 |
| Realistic mode: electric winch | fitted on every winch (`fitted: true`, owner: the winches are electric; the console then hides the hand crank), 0.4 m/s (24 m/min) with no load, slowing to 30 % of that at the cut-out, cut-out at 7 kN on the tail, restart below 85 % of it; drum spin-up 0.25 s (drawing only) (`realisticMode.electricWinch`) | Behaviour from PHYSICS_TRUTHS [9]; **all values are assumptions**: the winch on the boat is not marked (owner) and the numbers were not found for a size-55 electric winch |
| Realistic mode: hand | easing up to 0.6 m/s, pulling in by hand 0.3 m/s, jerky easing moves 30 % of every 0.6 s, the Ease button lets out 0.25 m per step; the hand lets out at most 2 m ahead of the rope, and in the station drawing 1 unit of tail pulled away lets out 0.012 m (`realisticMode.hand`; the last two moved from the code in M4c, M4b review) | **Assumption**, only changes how fast things look |
| Realistic mode: winch handle (M4c) | one handle (owner), kept at the Port station (`winchHandle.startStation`, **owner**); 10-inch (0.254 m) handle; power ratios 13.8 clockwise (1st gear) and 54 anticlockwise (2nd gear); a person pushes at most 250 N and cranks at most 1.2 turns a second with no load, slower in proportion to the force (`realisticMode.winchHandle`) | Count: **owner**. Ratios: Lewmar EVO 55 (PHYSICS_TRUTHS [7]) as a **stand-in**, the winch is not marked. Clockwise is 1st gear: **owner**. Length, force and speed: **assumptions** |
| Realistic mode: strain bar (M4c) | shown while a winch works: the motor's load against its 7 kN cut-out, or the handle force against 250 N; orange from 80 % (`realisticMode.strain.warnFraction`), red at the limit | **Assumption** (display only) |
| Realistic mode: mast furling gearbox (M4c) | IN/OUT switch, a toggle: IN to the left, OUT to the right (`switchPositions`), starting on OUT; a winch-handle socket; about 40 handle turns from fully out to fully in (`handleTurnsFullFurl`, adjustable), so about 0.2 m of furling line per turn and a power ratio of about 8; cranking either way turns the mandrel the way the switch says (`realisticMode.mastGearbox`) | Gearbox, switch and socket: **photo** `mast-furling-gearbox.jpg` and **owner**. Toggle sides and 40 turns: **owner** (after M4c). Cranking either way drives the mandrel: **owner** (after M4c). Start position: **assumption** (open question 12) |
| Realistic mode: furling a loaded main (M4c) | hauling the "in" furling tail, or cranking the gearbox IN, feels 15 % of the main's sheet-rule load on top of its own (`realisticMode.loads.mainFurlSailLoadFraction`): about 1.0 kN with the main full at 20 kn (one turn on the winch slips, two hold; raised from 10 % when the self-tailer grip went up to 200 N), nothing when the main luffs | **Assumption** (the owner accepted 15 % after M4c as a starting value, to be made configurable later), chosen so the spec's scenario (the furling line slips with too few turns) can happen; matches the usual advice to luff before furling |
| Realistic mode: practice scenario (M4c) | "the main furling line slips": a link in `realisticMode.scenarios` (wind 60° at 20 kn, main sheet 30 %, the "in" tail on the starboard winch with 1 turn, "out" tail and outhaul open) | Teaching scenario (PHASE1_SPEC 7.2.2), not from the boat |
| Physics: constants (M6) | air 1.225 kg/m³, sea water 1025 kg/m³, g 9.81 m/s², viscosity 1.19e-6 m²/s, 1 kn = 0.514444 m/s (`physics.constants`) | Standard values (sea water about 15 °C); 1 kn = 1852 m / 3600 s |
| Physics: integration (M6) | boat physics in substeps of at most 0.05 s; the rig solver is fed the apparent wind rounded to 0.1° and 0.05 kn so its cache works (`physics.integration`) | **Assumption** (numerics only) |
| Physics: mass (M6) | 14,739 kg light craft (manual) + 1,000 kg crew, water, fuel and gear = 15,739 kg; the water dragged along adds 5 % when accelerating (`physics.mass`) | Payload and 5 %: **assumptions** |
| Physics: wetted surface (M6) | 48 m²: canoe body about 37 m², keel about 9 m², rudder about 2 m² (`physics.hull.wettedSurfaceM2`) | **Assumption** (no figure in the manual) |
| Physics: friction (M6) | friction line Cf = 0.075 / (log10 Re − 2)², Reynolds length 0.7 × LWL, form factor 0.1 (`physics.hull.frictionLengthFraction`, `formFactor`) | **Assumptions** (standard textbook friction line; the two factors are guesses) |
| Physics: linear drag (M6) | 80 N per m/s (`physics.hull.linearDragNPerMps`) | **Assumption**: the one tuning term for low speeds (appendage and misc. drag) |
| Physics: wave-making and hull speed (M6) | wave resistance as a fraction of the boat's weight against Froude number, table `physics.hull.residuaryPerWeightByFroude`: steep rise from 0.4 (8.9 kn): at 10 kn 9.5 kN, 2 × the 8.9 kn value (PT-36) | **Assumption**: shape after typical sailing-yacht hull series, tuned so full sail in 30 kn gives at most about 10.6 kn. The 8.9 kn rule of thumb is source [18] of PHYSICS_TRUTHS (to read) |
| Physics: induced drag (M6) | side force² / (½ ρ V² π draft²), draft 2.04 m (the manual's 2.40 m is the deepest point), faded out below 2 m/s (`physics.hull.effectiveDraftM`, `inducedMinSpeedMps`) | **Assumption** |
| Physics: centre of lateral resistance (M6) | 1 m below the waterline (`physics.hull.clrDepthM`); used for the heeling moment (computed in M6, used from M8) | **Assumption** |
| Physics: going astern (M6) | resistance 4 × the ahead value (`physics.hull.asternResistanceFactor`) | **Assumption** |
| Physics: rudder (M6) | area 1.5 m², drag coefficient 1.0, drag ½ ρ V² A Cd sin²(angle) (`physics.hull.rudderAreaM2`, `rudderDragCoefficient`) | **Assumption** |
| Physics: windage (M6) | hull and rig air drag: 8 m² × 0.7 (`physics.windage`): with the wind from ahead it pushes the boat back (in irons) | **Assumption** |
| Physics: sail coefficients (M6) | lift and drag against angle of attack, same table for both sails (`physics.sails.liftByAoaDeg`, `dragByAoaDeg`): lift peaks near 20° (1.45), stalls above, pure drag at 90°; a flapping sail drags 0.15 (`floggingDragCoefficient`); both scaled by the solver's fill | **Assumption** (a soft sail's coefficients are not published for this boat) |
| Physics: sail centres of effort (M6) | main: 2/3 of the way up from the gooseneck (about 9.7 m above the waterline); jib: the mean height of tack, head and clew (about 8.2 m); computed from the sail data, not stored | **Assumption** (a third of the way up a triangle) |
| Physics: turning (M6) | yaw rate = speed × tan(rudder) / 16 m, following the wheel with a 1.5 s lag (`physics.steering`); at full wheel (35°) the turning circle is about 46 m across (3 boat lengths) | **Assumption** |
| Physics: autopilot (M6) | PID on the heading error: kp 2.0, kd 5 s, ki 0.15 per s (only within 5° of the target, limited to ±10°), rudder at most 25° and 8°/s; buttons ±1° and ±10° (`physics.autopilot`) | **Assumption**; the real boat has a B&G autopilot (owner, 2026-10-10) whose behaviour is not known |
| Physics: righting moment (M8) | RM(φ) = 98.3 kNm · sin(1.5 φ) / sin 45°, so exactly 98.3 kNm at 30° (manual) and a peak at 60° (`dimensions.rightingMomentKNmAt30Deg`, `physics.heel`) | 98.3 kNm at 30°: manual. **The shape between and beyond is an assumption** (GM about 1.36 m at small angles follows from it) |
| Physics: roll inertia and damping (M8) | gyration radius 0.35 × beam, +20 % for the water dragged along: about 52,000 kg·m²; damping ratio 1.2 of critical (`physics.heel.rollGyrationBeamFraction`, `rollAddedInertiaFraction`, `rollDampingRatio`) | **Assumptions**. The damping ratio was tuned in M8 from the spec's 0.6 to 1.2 (a little over critical: the heel eases to its angle without rocking; with 0.6 the autopilot tack of PT-28 dipped to 1.97 kn) |
| Physics: heel limits (M8) | heel clamps at 60° (`maxHeelDeg`); the "heeling a lot" alert from 25° held for 2 s (`overpoweredHeelDeg`); the round-up test from 25° of heel and 2°/s of turn towards the wind (`roundUpMinHeelDeg`, `roundUpMinYawRateDegS`) | **Assumptions** (teaching thresholds) |
| Physics: heel resistance (M8) | friction and wave resistance grow by 6 % at 20° of heel, with the square of the heel (`physics.heel.resistanceIncreaseAt20Deg`) | **Assumption** |
| Physics: weather helm (M8) | heel turns her to windward like 0.32° of rudder per degree of heel (about 5.4° at 17° of heel) (`physics.heel.weatherHelmDegPerDegHeel`) | **Assumption**; PHYSICS_TRUTHS [16] (to read) is the idea that more than 5–7° of rudder means too much heel. Tuned in M8 from the spec's 0.30 so that the round-up of PT-32 starts (yaw rate above 2°/s: 1.91 → 2.05°/s) |
| Physics: rudder grip (M8) | full grip up to 20° of heel, 0.2 at 40° and more (`physics.heel.rudderGripByHeelDeg`) | **Assumption** (the rudder comes out of the water and stalls) |
| Physics: sheet loads (M8) | jib sheet rope = jib force / 2 (purchase 2:1) × `jibSheetLoadFraction` 1.0; main sheet rope = main force × (foot 6.15 m × furled fraction × 0.333) / 2.925 m (sheet blocks from the mast) / (2 × 2 rope parts) (`physics.loads`) | **Assumptions** (consistent with PHYSICS_TRUTHS [8]). The sail forces come from the apparent wind, so at 20 kn true wind the jib sheet carries about 1.9 kN where the Phase 1 rule gave 2.8 kN (see the M8 note in PHASE2_SPEC) |
| Map: no-go wedge (M7) | ±45° of the true wind, drawn 90 px long on the map (`physics.display.noGoHalfAngleDeg`) | PHYSICS_TRUTHS PT-21 [1]: about 45° either side (30–50° depending on the boat); the drawn wedge is a teaching picture, the model has no hard edge |
| Map: points of sail (M7) | bands of the angle between the bow and the true wind: no-go 0–40°, close-hauled 40–55°, close reach 55–80°, beam reach 80–100°, broad reach 100–150°, run 150–180° (`physics.display.pointsOfSail`); the map labels sit at 45°, 67°, 90°, 125° and 180° | **Assumption**: names after Wikipedia, *Point of sail* [1]; the band edges are teaching choices |
| Map: track (M7) | one point a second, the last 900 kept: 15 minutes of track (`physics.display.trackSampleS`, `trackMaxPoints`) | **Assumption** (a screen limit, not boat data) |
| Wind modes: gusty (M10) | about one event every 45 s on average, alternating a gust and a lull; rise 3 s, hold 4–10 s, fall 5 s; a gust adds 30 % of the mean (10–60 % on the slider) times a random 0.7–1.3, a lull takes away half of that; the sum of overlapping events never goes beyond one event's largest (gust +30 % × 1.3, lull −15 % × 1.3); each gust veers the wind up to 10° clockwise; plus ±5 % slow noise (`windModes.gusty`) | **Assumptions**: a teaching pattern (EXERCISES.md 4), not measured weather. At a 12 kn mean the one-hour peak is 16.5–17.3 kn for every seed 1–200 (owner's cap, 2026-10-12) |
| Wind modes: shifty (M10) | the direction swings ±15° (5–40° on the slider) as the sum of two slow waves (180 s and 67 s, weights 0.6 and 0.4); the speed varies ±5 % (`windModes.shifty`) | **Assumptions** |
| Wind modes: building and dying (M10) | the speed changes by 10 kn (building) or 8 kn (dying), up to 20 kn on the slider, over 10 minutes with a smooth start and end; the wind never goes below 0 or above 40 kn (`windModes.building`, `dying`, `maxTwsKn`) | **Assumptions** |
| Wind modes: GUST badge (M10) | shown in gusty mode while the wind is more than 1.1 × the mean (`windModes.gustBadgeFraction`) | **Assumption** (a display threshold) |
| Wind modes: time bar (M10) | ¼, ½, 1, 2, 4, 8 or 16 (`windModes.timeScales`); the world runs at that speed, the rope and winch physics with it; hand gestures do not | **Assumption** (a teaching convenience; speeds above ×16 are decided in Phase 6) |
| Trim: states (M9) | luffing when the sail's fill is below 0.5 (angle of attack under about 6°); stalled above 25° (just past the peak of the lift table, 20°); apparent wind from 150° (or by the lee) is "pushed (running)" (`physics.trim.luffingBelowFill`, `stallAboveAoaDeg`, `pushedFromAwaDeg`) | **Assumption** (teaching thresholds); PHYSICS_TRUTHS PT-23, candidate sources [13], [14] (to read) |
| Trim: telltales (M9) | three ribbons per face at 25, 50 and 75 % of the sail's height; the windward one lifts where the local angle of attack (angle of attack minus twist × height) is under 6°, the leeward one hangs above 25° (`physics.trim.telltaleHeights`, `telltaleLuffAoaDeg`); drawn 0.35 m × 0.06 m, 0.6 m (main) or 0.8 m (jib) aft of the luff (`SCENE.telltales`) | **Assumption**: the idea (windward lifts when too far out, leeward hangs when too far in) is from the usual telltale advice, [13], [14] (to read); the numbers and the ribbon sizes are teaching choices (the real boat has no telltales marked in the photos) |
| Trim: blanketing (M9) | the jib's area is multiplied by a factor that falls smoothly from 1 at 150° apparent wind angle to 0.15 at 170° and beyond (`physics.trim.blanket`) | **Assumption** (PT-37: on a run the main takes the jib's wind); the real shadow depends on the sail shapes |
| Trim: flogging damage (M9) | a luffing sail wears by (apparent wind / 20 kn)² / 600 per second once the apparent wind is at least 8 kn: 10 minutes at 20 kn, 6.4 minutes at 25 kn, torn at 1; a torn sail gives 40 % of its force (`physics.trim.flogging`) | **Assumption** (PT-38); no figure for a Hanse sail; damage is not in the link |
| Gybe: boom, sail and air mass (M11) | boom 60 kg, mainsail 40 kg, plus the air the sail drags along; moment of inertia about the mast about 2,440 kg·m² (`physics.gybe.boomMassKg`, `sailMassKg`) | **Assumptions**: Seldén B250 boom with fittings about 60 kg, in-mast furling main about 40 kg |
| Gybe: the two pushes (M72) | the boom swings under (1) the steady wind's push, worked out every step from the apparent wind's angle to the boom like a flat plate: torque = −½ ρ A × mainOut × 1.2 × (foot/3 × mainOut) × cos²(heel) × 1.8 × aws² × sin(x)·\|sin(x)\|, x = apparent wind angle + boom angle, so by the lee with the boom let out it pushes the boom outwards, and once the boom is past the line of the wind it throws it across; and (2) a start push (0.85 of the broadside push, towards the new side) that stands for the roll, wave, gust or small turn that starts a real gybe, and acts until the boom is 10° past the line of the wind. Air drag on the swinging sail = ½ ρ A × 1.2 × (foot/3)³ × ω² (`physics.gybe.normalForceCoefficient`, `sailShapeGain`, `startPushFactor`, `startPastLineDeg`) | **Assumptions** (issue #149). The flat-plate formula is the textbook normal force on a plate; the gain 1.8 stands for camber, twist and more wind higher up; both numbers are tuned so that PT-24's numbers stay as M11 made them. Results at 15 kn apparent wind, main fully out, ±72°: swing 2.11 s, boom end 17.7 m/s, 9.8 kJ, 12.2 kN in one sheet part; it reaches the line of the wind after about 69 % of the swing. Hauled in (±10°): 0.85 kJ, 1.1 kN. That a steady wind holds a let-out boom (PT-60) is `to-verify` |
| Dead astern band (fix after M106) | the wind within 0.1° of dead astern (`visual.deadAsternBandDeg`) counts as dead astern: neither side is leeward, so the boom's side, the sail's curve and "by the lee" do not flip on a numerical hair's breadth (the wind at +180° and −180° is the same wind) | **Assumption** |
| Gybe trigger (Phase 1) | the boom starts to cross when the apparent wind is 15° by the lee (`visual.gybeHysteresisDeg`) | **Assumption**: no source gives an angle or a time (issue #149) |
| Gybe: sheet stretch (M11) | the swing stops over 0.4 m of give in the sheet system, so peak load on the boom blocks = 2 × energy / 0.4 m, shared by 4 rope parts (`physics.gybe.sheetStretchM`) | **Assumption** (rope stretch, blocks and deck springs) |
| Gybe: what counts as accidental (M11) | the boom started more than 20° from the middle (`physics.gybe.controlledMaxBoomDeg`); the red sector shows while it crosses and 1.5 s after, the report 8 s, the impact load acts on the winch tail for 0.3 s (`dangerFlashS`, `reportS`, `impactLoadDurationS`) | **Assumptions** (teaching thresholds) |
| Alert history (M36) | keeps the last 50 entries; a warning that comes and goes (by the lee, heeling a lot) is written again only after 5 s; the heel warning shows after 2 s over the limit; the rope and winch warnings of Realistic mode (a rope slipping on a winch, a winch cutting out, a clutch shut on a running rope) are written again only 10 s after the last one of the same kind and rope or winch (M55) (`physics.alerts.historyMax`, `repeatGapS`, `ropeRepeatGapS`, `overpoweredAfterS`) | **Assumptions** (display and teaching choices, not boat data) |
| Gybe: almost no wind (M13) | a swing that has not finished after 8 s is handed to the normal boom spring with no report; a main out less than 2 % has no sail to push the boom (normal spring); a bump under 50 J is not reported (`physics.gybe.maxSwingS`, `minMainOut`, `minReportJ`) | **Assumptions** (numerics and a display threshold): a gybe in about 2 kn of wind used to jump the last part and report 0.0 kJ |
| Engine: rpm range (M12) | idle 800 rpm, maximum 2,500 rpm (`physics.engine.idleRpm`, `maxRpm`) | Maximum: **photo** (the rpm limit sticker on the engine control, `cockpitHardware.engineControl.rpmLimitSticker`). Idle: **assumption** (typical for a small marine diesel; the real boat's idle is not known) |
| Engine: thrust (M12) | thrust = 6,800 N × (rpm / 2,500)^2.5 in gear, astern 0.55 of that (`physics.engine.maxThrustN`, `thrustExponent`, `asternThrustFactor`) | **Assumptions**, set so that the owner's figures come out: about 3.3 kn at idle, 8 kn at about 1,850 rpm (owner: comfortable cruise 8 kn), about 9.3 kn at 2,500 rpm (owner thinks about 10 kn; an 80 hp engine cannot push this hull much past 9.5 kn, PT-36), about 4.9 kn full astern. Settled values in the M12 tests: 3.26, 7.87, 9.28 and −4.88 kn. The thrust does not fall with boat speed (a real propeller loses thrust as the boat speeds up) |
| Engine: lever and gearbox (M12) | the middle ±10 % of the lever is neutral (rpm stays at idle); the rpm follows the lever with a 1 s lag; going from ahead to astern or back waits 0.5 s in neutral (`physics.engine.neutralBandPct`, `rpmResponseS`, `gearShiftDelayS`) | **Assumptions** (teaching values; the real Allpa control and gearbox timing are not known) |
| Waves: growth (Phase 3, M14) | significant height and peak period from the JONSWAP fetch-limited formulas, capped at a fully developed sea (`waves.growth`); 15 kn over 30 km → 0.68 m every 3.8 s, 20 kn over 150 km → 2.0 m every 7.2 s | **Published formulas** (US Army Corps of Engineers manuals; page not reachable, to-verify); the trend is source-checked (PHYSICS_TRUTHS PT-39) |
| Waves: fetch per setting (Phase 3, M14) | Sheltered 5 km, Coastal 30 km, Open sea 150 km (`content/areas/adriatic.json` `sea.fetchKm`) | **Assumptions** for the Adriatic: a bay or island channel, the coast and outer islands, the open Adriatic (150–200 km wide) |
| Waves: build-up time (Phase 3, M14) | the waves follow the wind with a 3-minute time constant (`waves.buildTimeS` 180) | **Assumption**, much faster than real (hours) for teaching (owner) |
| Waves: trains (Phase 3, M14) | three trains: the main one at the peak period from the wind, two at 0.8 and 0.65 of the period from 25° and −35°, weights 1 / 0.6 / 0.4 (`waves.trains`) | **Assumption** (an irregular-looking sea from a few trains, ROADMAP "clarity over realism") |
| Boat in waves: response (Phase 3, M14) | heave, pitch and roll follow the water sampled at 5 points along the waterline and ±1.9 m across, fully (follow 1), with a 0.5 s lag (`physics.waveResponse`) | **Assumptions**, true to size (owner: not exaggerated) |
| Boat in waves: surfing and slamming (2026-12-22) | the slope of the wave under her pushes or holds her at 0.7 of gravity's pull (`waveResponse.surgeFollow`); a slam when the bow meets the water faster than 0.9 m/s, up to 5 % of her speed lost at 2 m/s, at most one in 1.5 s (`waveResponse.slam`) | **Assumptions** (PT-82, PT-83) |
| Boat in waves: course push (Phase 3, M15) | 5° of extra rudder per degree of wave roll, × 0.1 (from ahead) … 1 (from 135°, quartering) (`physics.waveFeedback.yawDegPerDegRoll`, `yawFactorByRelDeg`) | **Assumption**, a teaching fit: the autopilot works the wheel about ±5° in Coastal waves from 135° |
| Boat in waves: extra resistance (Phase 3, M15) | 0.0017 × ρw·g·Hs·beam² × 1 (from ahead) … 0.05 (from astern) × min(1, speed / 2 m/s) (`physics.waveFeedback.addedResistance…`) | **Assumption**, a teaching fit: about 4 % slower close-hauled in Coastal waves, about 12 % in the Open sea |
| White horses (Phase 3, M16) | the crest band that may break white: 0 below 7 kn, 2 % of the sea at 10 kn, 6 % at 16 kn, 12 % at 21 kn, 20 % at 27 kn (`waves.whitecaps.coverageByWindKn`); foam shows only in scattered patches about 3 m across (6 m at Low detail) on about a quarter of that band (`patchSizeM`, `patchFrom`, `patchTo`), so the foam seen is about 2 % of the sea at 16 kn, 4 % at 22 kn, 6 % at 27 kn | Onset from the **Beaufort scale** (PHYSICS_TRUTHS [30]); the fractions and the patch size are assumptions. Measured cover is lower: about 1 % at 20 kn and 3 % at 27 kn (Monahan and O'Muircheartaigh 1980, W = 3.84·10⁻⁶ · U₁₀^3.41, from search summaries, to-verify), so the teaching sea shows two to four times more foam so that it can be seen |
| Gust preview (Phase 3, M16) | a gust travels downwind at the mean wind speed; the water shows it up to 300 m upwind (`windModes.gustPreview`) | **Assumption** |
| Practice buoys (Phase 3, M16) | four yellow buoys 200 m north, east, south and west of the start (`content/areas/adriatic.json` `marks`) | **Owner** (Phase 3 plan); not real buoys |
| Sailing area (Phase 3, M14/M17) | Split, 43.508° N 16.44° E; CET/CEST with EU summer time; clock default noon, 1 June 2026 (`content/areas/adriatic.json`) | **Owner** (Split as the reference point; issue #26 default); position read off a map; time zone rule: PHYSICS_TRUTHS [34] |
| Distant land (M104) | mountains up to 5.6° above the horizon to the north, hills up to 1.7°, an island to the south, open sea at 215°–240° (`content/areas/adriatic.json` `horizonLand`) | **Assumption**: laid out to fit the app's marina (north) and bay (west), not the real view from Split; heights after Split's view (Mosor 1,339 m at about 14 km ≈ 5.5°) |
| Waves: default setting (Phase 3, M14) | links and Reset open on Coastal (`waves.defaultSetting` `coastal`); a state built without a setting is Flat so Phase 1 and 2 tests are unchanged | **Owner** (Phase 3 plan) |
| Frame-rate keys (Phase 3, M19) | `SCENE.performance` in `src/render3d/sceneConfig.ts`: `outerColoursEveryNthFrame` 1, `innerHalfSizeLowM` 100, `fadeStartLowM` 70 (values that change nothing); fallback steps if the owner's phone misses 50 FPS, one per comment: 2 / 80 and 56 / `SCENE.reflections.minIntervalS` 5 | **Assumptions**; the agent cannot measure a phone, the owner measures (WORKFLOW M19): on the owner's phone, heaviest case, 60 FPS and slowest frame 17 ms (PR #51), so the values stay |
| Toerail (Phase 6, M30) | a raised rim along the deck edge, 0.05 m high and 0.05 m wide, from x 5.6 to −8.5 (`deckFittings.toerail`); the lifeline posts stand against its inner side | Rim seen in the owner's cleat photo (planning chat, 2026-10-15); size and ends are **assumptions** |
| Channel fairing (Phase 6, M30) | the rope channel's slope from the coachroof down to the coaming is a solid moulding, the channel's own width, down to the deck (to the cockpit floor where it stands over the cockpit) (`deckFittings.channelFairing`) | Owner's photo from the helm (solid moulding); shape is an **assumption** |
| Anchor and bow roller (Phase 6, M31) | a plough anchor of about 25 kg in its own roller to starboard of the jib furler (channel centre z 0.20 m), shank 1 m, fluke 0.42 m deep (`deckFittings.bowRoller`, `anchor`) | Chain to starboard of the furler in `bow-jib-furler.jpg`; anchor type and sizes are **assumptions** (the photo shows only the chain) |
| Windlass (Phase 6, M31) | vertical windlass in a round recess 0.28 m across, at x 5.40, z 0.20; chain drawn with 45 mm links, larger than a real 10 mm chain so it can be seen (`deckFittings.windlass`, `chain`) | Windlass and recess in `bow-jib-furler.jpg`; position and sizes are **assumptions** |
| Mooring cleats (Phase 6, M32) | six open-base horn cleats, 0.28 m long, on the toerail at x 5.0 (bow), −1.2 (midship, behind the shrouds) and −7.5 (stern), both sides (`deckFittings.cleats`) | Bow cleat in `bow-jib-furler.jpg`, cleat shape and midship cleat in the owner's photos (planning chat); stern position and sizes are **assumptions** |
| Fairleads (Phase 6, M32) | four closed fairleads on the toerail, forward of the bow cleats (x 5.25) and aft of the stern cleats (x −7.95) (`deckFittings.fairleads`) | **Assumption**: no photo shows them |
| Fenders (Phase 6, M33) | eight dark fenders 0.24 m × 0.80 m, four a side at x 3.0, 0.5, −2.5 and −5.5, tops 0.35 m below the deck edge; one ball fender 0.55 m across at the middle of the stern, hung over the transom (M75 bug report; was the port corner); all in a locker while sailing (`deckFittings.fenders`, `ballFender`) | **Owner** (four a side, one ball fender behind the helm, kept in a locker); dark fenders along the side in the owner's photo at anchor; sizes, stations and the ball fender's side are **assumptions** |
| Sealed rope ends (Phase 6, M34) | every rope strand ends in a closed, rounded tip (a cap half a rope radius long) instead of an open tube; no taper | Drawing only; **assumption** (looks) |
| Rope on the winch drums (Phase 6, M34) | on a drum the rope is drawn 1.1 cm in radius (`modelDetail.winchRope.drumRenderRadius`) so 5 turns fill the drum from 6 to 17 cm above its base; the ropes across the boat keep 2.5 cm so they can be seen from afar. The drum is drawn waisted, so the thin turns stand a few millimetres off its waist and the top turns touch the self-tailer's ring (accepted) | Drawing only; **assumption** |
| Lines not in use (Phase 6, M34) | every line that is not on a winch or in the hand ends inside its box, out of sight (owner, PR #81) | **Owner** |
| Backstay (M34, owner on PR #81) | one backstay from the masthead down to a block two thirds of the way down (x −5.52, y 8.25 on the centreline, on the line to the old lower end), then two ends in a V down into the top of the two rope boxes, ending inside them 0.15 m in front of their aft face and 0.1 m below their top (`rig.backstay.block`, `legDropM`, `legInsetM`). Before M34 a single stay ended in the air at x −8.2, y 1.4 where the raised aft deck used to be | **Owner** (block and V); the block's height and the V are **estimates**; whether the reference boat's backstay is split is unknown |

| Phase 7: slow-speed handling (M40, built) | turning point 1 m aft of the mast; the rudder's grip fades in from 0 to 1 kn ahead (0 to 5 kn astern); side wind on 32 m² × 1.0 acting 0.3 + 1.2·cos(wind angle) m ahead of the turning point, faded out by 2 kn; underwater side area 14 m² × 1.2; keel lift 9,000 N per (m/s)²; 80 % added mass sideways, radius of gyration 3.9 m, 60 % added inertia (`physics.lowSpeed`) | **Assumptions**, prototyped against the whole test suite: in 15 kn on the beam she drifts at about 0.6 kn, with the wind 45° on the bow the bow falls off about 30° in 30 s |
| Phase 7: prop walk (M40) | going astern the propeller pushes the stern sideways with 20 % of the astern thrust, fading out by 4 kn; **the stern goes to port** (`propWalkSide` 1) | **Assumption** (a right-handed propeller walks the stern to port, PHYSICS_TRUTHS [35]); which way this boat's goes: question 18 |
| Phase 7: prop wash (M40) | ahead, 50 % of the thrust blows over the rudder below 4 kn ("kick ahead") | **Assumption** |
| Phase 7: thrusters (M41, built) | bow thruster 1,300 N in a tunnel at x 4.3; stern thruster 1,000 N in a tunnel at x −6.2 (owner, PR #99: both are tunnels with a hole on each side; the stern one is small, 0.2 m, because the hull is shallow there); the push falls with speed (100 % at rest, 60 % at 2 kn, 30 % at 4 kn, 20 % from 6 kn) | **Owner** (one at each end, two left-right joysticks at the helm); power, places and the fall-off: **assumptions** (question 10) |
| Phase 7: the marina (M42, built) | a made-up Mediterranean marina in `content/areas/adriatic.json` (not a boat value): quay 1.0 m high, pontoon 0.5 m, 24 berths in each of two rows (stern to the quay in the north row, to the pontoon in the south row); berth width 4.9 / 5.5 / 6.5 m (our beam 4.75 m plus 0.15 / 0.75 / 1.75 m), fairway 22 / 30 / 40 m (about 1.4 / 1.9 / 2.6 boat lengths); moored yachts of 12.0 × 3.9, 14.0 × 4.3 and 15.5 × 4.75 m; water 5 m deep | **Assumptions**: teaching choices of PHASE7_SPEC 8.2 |
| Phase 7: contact (M43, built) | hull 400 kN/m, fender 100 kN/m over 0.24 m (its diameter); a fender takes a contact up to 0.5 m/s (1 kn); under 0.15 m/s a touch, under 0.4 a bump, under 0.8 a knock, faster a hit; fenders left out above 5 kn are lost after 30 s, then one every 20 s | **Assumptions** for teaching |
| Phase 10: merged touches, breakwater and buildings (M73, built) | touches of the same obstacle with the same part of the hull within 3 s of the last touch (`physics.contact.mergeS`) are one damage report, the worst of them; the marina's rock breakwater (a 12 m wide south mole, west arm and north mole, entrance facing west at the fairway's width, lights on the heads), the paved land (60 m deep) and six low buildings are **made-up area data** for teaching (`marina.breakwater`, `marina.buildings` in `content/areas/adriatic.json`; PHASE10_SPEC 15.2); the marina's basin bottom now starts at east −150 inside the breakwater | **Assumptions** for teaching |
| Phase 7: cleats, fenders and roller (from Phase 6) | lines are made fast to Phase 6's cleats (x 5.0, −1.2, −7.5); the eight fenders protect the hull 1.5 m each way from their stations (half the largest gap between them), the ball fender none; the chain leaves the roller at its top, (6.92, 1.80, 0.20) (PHASE7_SPEC 4.1) | Positions: Phase 6's (see the rows above); the 1.5 m reach: **assumption** |
| Phase 7: mooring lines (M44, built) | 16 mm polyamide, EA 150 kN; two crew pull 900 N by hand ("hand tight"); lines are thrown when the stern is within 4 m of the quay; the crew walks the lazy line forward in 20 s; a slack line near the propeller with the engine in gear for 2 s fouls it | **Assumptions** |
| Phase 7: grounding (M45, built) | the keel (deepest point x −1.4, 2.4 m) and the rudder (1.95 m) touch the bottom; the bottom pushes back 40 kN per metre too deep, friction 0.5: touching at 2 kn or less, full astern gets her off, at 3 kn she sticks | **Assumptions** for teaching |
| Phase 7: the bay and its lines (M45, built) | a made-up bay in `content/areas/adriatic.json` (not a boat value): open to the east, water gets 0.1 m deeper per metre from the coast (the keel touches within 24 m of the shore), three hidden rocks (tops 0.3, 0.5 and 1.5 m under the water), a patch of sea grass, rocky shores, five rings and three mooring buoys; the bow line to a buoy is made fast with the bow within 2.5 m of it and nearly stopped (0.3 m/s); a shore line is taken ashore by a crew member swimming 30 s, from a stern within 40 m of a ring | **Assumptions**: teaching choices of PHASE7_SPEC 11.2 |
| Phase 7: anchor and chain (M46) | a 40 kg plough-type anchor; 70 m of 10 mm chain (2.2 kg/m); the chain leaves the bow roller 1.80 m above the water (Phase 6's roller); Phase 6 draws a plough of about 25 kg, while the holding uses 40 kg, the usual size for a 15 t boat (question 19 settles both); holds 25 × its weight in sand, 15 in mud, 5 in weed, 2 on rock, less with short scope (65 % at 3:1, 90 % at 5:1, 100 % from 7:1) | **Assumptions** (questions 19 and 20) |
| Phase 7: windlass (M46) | chain out 0.5 m/s, in 0.4 m/s slowing with the load, cuts out above 8 kN; remote at the helm | Remote: EXERCISES.md 5 (owner); speeds and cut-out: **assumptions** (question 21) |
| Phase 7: how the anchor holds, drags and sets (M46, built) | a set anchor holds its weight × 25 (sand), 15 (mud), 5 (weed), 2 (rock), times the share for the scope (0 at 1:1, 40 % at 2:1, 65 % at 3:1, 80 % at 4:1, 90 % at 5:1, 100 % from 7:1, the scope being the chain out over the water depth plus the roller's 1.80 m), 30 % while the pull lifts it off the bottom all the way, and only 15 % before it is set; it sets after dragging 1 m on sand, mud or weed (never on rock); it drags at up to 0.5 m/s once the pull passes the holding (4,000 N per m/s over); the alarm sounds after 5 s of dragging; the instructor's rule is 4 × (depth + 1.80 m), plus 2 boat lengths from 20 kn, and never less than 3 boat lengths (PT-31); the chain is one catenary (18.77 N per m in water), stiff as 20 kN per m once it is straight | **Assumptions** (PT-54, PT-55); PT-31 source-checked (instructor rule: owner) |
| Phase 8: the winch handle's resting places (M50) | port and starboard: lying across the 0.3 m gap between the winch and the rope box, its middle 0.08 m outboard of the winch's centre (clear of the tails on the inboard side); mast: on the coachroof abeam the mast, 1.05 m to starboard, lying fore and aft (clear of the turning blocks, the line channels and the self-tacking track); helm: on the cockpit floor on the centreline between the wheels; arm 0.254 m (existing), grip 0.10 m × 0.032 m | Places: **owner** (issue #82); exact positions and sizes: **assumptions** |
| Phase 8: the mast furling gearbox's shape (M50) | a grey plate 0.10 × 0.34 × 0.035 m on the mast's aft face with the IN/OUT window, a round black drum 0.17 m across and 0.09 m deep below it, a steel cap 0.09 m across and the star-shaped handle socket facing aft, the drum's centre 2.5 m above the waterline | Shape: **photo** (`mast-furling-gearbox.jpg`); sizes and height: **assumptions** |
| Phase 10: the moored yachts' bow lines on Hard (M75) | each moored yacht's lazy line leaves her bow 1.3 m above the water and runs straight ahead, 1 m down per metre (45°); our propeller (1.45 m deep), keel bulb (2.4 m) or rudder (1.95 m) catches it when within 0.3 m to the side of it where the line is not deeper than that part (2.75, 3.7 and 3.25 m ahead of her bow); no force (`content/areas/adriatic.json`, `marina.bowLine`) | **Assumptions** (owner, PR 157: lines at about 45°; PHASE10_SPEC 17.4) |
| Phase 8, M59: the fenders hint (built in M59) | "put the fenders out" shows when backing into our berth with the stern within 15 m of its rings and the fenders in the locker (`content/areas/adriatic.json`, `marina.fendersHintM`; not a boat value) | **Assumption** (teaching choice) |
| Phase 9: rope bends (M60, built) and blocks and rounded edges (M61, built) | ropes drawn round every corner with a 0.045 m arc (the turning blocks' sheave radius), moved outwards so its middle passes through the corner; each rope's tail whipped for the last 3 cm (`visual.ropeBend.whipLengthM`, edge 1 mm); blocks with two 8 mm cheeks 56 mm apart (the drawn rope plus 3 mm a side), a sheave 0.78 of the block's radius, a shackle; the ten turning blocks at the mast foot, only 52 mm apart on their ring, with 2 mm cheeks 52 mm apart and no shackle; edge radii 30 mm (coamings), 25 mm (rope boxes), 10 mm (clutch bodies), 4 mm (clutch levers) (`visual.ropeBend`, `modelDetail.block`, `modelDetail.edgeRadius`; PHASE9_SPEC 6.2, 7.2) | **Assumption** |
| Phase 9: helm pedestals (M62, built) | a column 0.16 × 0.2 m just ahead of each wheel, up to 0.06 m above the hub (it ends just under the panel, which stands on it; PR 139); a white panel 0.40 × 0.24 m on top, 0.12 m towards the middle, facing the helmsman (28° up, 6° outboard), with the compass, a wind display, the rev counter and the engine lever (PR 139: a short single lever, two steel plates and a round grip on a low base, swinging ahead and astern in one direction, never more than 0.052 m proud of the panel so it cannot reach the wheel), the thruster joysticks and the autopilot keys; a steel guard rail on the cockpit floor ahead of it; the same panel at both wheels (on the real boat the engine control is probably at one wheel only) ; a leather-brown rim and a 0.05 m chrome hub cap on each wheel; the winch handle's rest on the cockpit floor between the wheels (a 0.36 × 0.16 m pad with two stops 0.03 m beyond the handle's ends) (`modelDetail.helmPedestal`, `modelDetail.wheel.hubCapRadiusM`; PHASE9_SPEC 8.2) | **Assumption** (no photo of the pedestal; the engine control's look from `engine-control.jpg`) |
| Phase 9: deck and coachroof shape (M60b, built) | the coachroof's aft half-width 1.85 m (was 1.15), the coaming's outer edge, reached by a cosine flare from 1.45 m at the mast; front corners a quarter-ellipse between the old chamfer's points; the channel moulding widened out to that line; teak on the foredeck to x 4.3, white non-slip forward of it (`deck.coachroof.halfWidth`, `deck.foredeck.nonSlipAftX`; owner's screenshots 2026-10-28; exact values are assumptions; PHASE9_SPEC 6b.2) |
| Phase 9: small fittings (M65, built) | stanchion base plates 90 mm with a 40 mm wire sleeve (radius 9 mm) where each lifeline ends or passes; a strap, toggle and 0.16 m turnbuckle at each shroud's foot; two coachroof hatches (x 1.05 and −1.6) and one foredeck hatch (x 3.6); three hull windows a side, 0.28 m below the deck edge, 0.11 m high (`modelDetail.lifelines.basePlate` / `endSleeve`, `modelDetail.shroudFittings`, `deckFittings.hatches`, `deckFittings.portlights`; PHASE9_SPEC 11.2); soft contact patches under the stanchions, winches, cleats, mainsheet deck blocks and pedestals (`SCENE.contactShadow`, presentation only); all drawn at Detail High only | **Assumption** |
| Engine sound (M88) | a 4-cylinder four-stroke diesel, so the engine fires twice per turn (`sounds.json` `engine.firesPerRev`); 800 rpm → 26.7 Hz, 2,500 rpm → 83.3 Hz | **Assumption** (sound only) |
| Phase 10c: local winds (M94; area data, not boat values: `content/areas/adriatic.json` `localWinds`) | Summer day: the maestral from 315° (north-west) rises from 10:00 to its peak at 14:00, holds until 15:00 and falls to calm by sunset; gusts 15 %; strength 8–22 kn (default 14). Burin (land breeze) from 045° (off the land), 6 kn, rising from 1 h to 3 h after sunset, falling in the 1.5 h after sunrise; gusts 10 %. Calm = 1.5 kn. Bura from 045°, reaches its strength in 2 min, 20 % stronger at night (1 h ramps at sunset and sunrise), gusts 50 %; strength 10–24 kn (default 18). Jugo from 135°, reaches its strength in 2 min, gusts 10 %; 10–28 kn (default 16). The two exercise scripts (the bura at 08:04, the night at anchor) are in `content/exercises/exercises.json` (PHASE10_SPEC 27.2, 28.2) | Directions and the course of the day: PHYSICS_TRUTHS PT-63 … PT-66; the hours, speeds, ramps and gust sizes are **assumptions** for teaching (the charter guides that give hours and speeds do not open from the build environment, 2026-11-09) |
| No cunningham (M100) | none: with in-mast furling the mainsail's luff sits on the furling rod inside the mast, so nothing pulls it down; its tension comes from the main halyard. The Learn entry `term_cunningham` says so | **Assumption**; open question 23 |

### Gennaker (M105)

The gennaker is a brochure option (176.4 m² in the brochure, 200 m² in the manual; the app uses the manual's, as for the main and jib). Every position below is an **assumption** (`content/boat/hanse508.json` → `sails.gennaker`), tunable only to fix a drawing clash.

| Assumption | Value used | Status |
|---|---|---|
| Area | 200 m² (`officialAreaM2`) | Manual figure |
| Tack fitting and tack | fitting on the bow roller's tip, [6.92, 1.80, 0]; the tack hangs 0.6 m above it on the tack line, [6.95, 2.40, 0] (no bowsprit) | **Assumption** |
| Head and foot | head [0.35, 21.0, 0] (just under the masthead); foot 11.4 m, rising 4° | **Assumption** (shape is used from M106) |
| Snuffed clew | 0.3 m aft of and 0.8 m above the tack, [−0.3, 0.8, 0] | **Assumption** |
| The bag | a cylinder 0.44 m across and 0.6 m long on the foredeck just behind the stem, to port of the jib's furling drum; mouth [6.2, 2.15, −0.25] | **Assumption** (the mouth is placed so the halyard clears the forestay: 0.067 m at the closest) |
| The sock | 0.36 m across; its line is 0.4 m above the tack and ends at [6.5, 1.85, 0.15] | **Assumption** |
| Sheet blocks | one each side on the toerail near the stern, [−8.0, 1.5, ±2.1], 0.05 m radius | **Assumption** (the real position is not known) |
| The sheets' way | along the deck edge, 0.15 m outside it and 0.1–0.15 m above the sheer, at x 5.6, 4, 2, 0, −2, −4, −6 (2 m apart because the deck edge curves), to the block, then the primary winch on that side | **Assumption**: outside the lifelines, shrouds and stanchions |
| Slack in a sheet or the sock line | 0.03 m a piece (`sheetSlackM`; the spec's 0.3 m made 0.5 m deep loops down the topsides); the last piece of a sheet, block to winch, is drawn straight | **Assumption** (drawing only) |
| The sheets round the bow (steps 2 and 3) | from the bag's mouth through [6.55, 1.95, 0] (`sheetBowVia`, ahead of the forestay's foot at x 6.28), then aft along the deck edge | **Assumption** (the sheets must not cross behind the forestay) |
| The lazy sheet's route (M106) | via [7.35, 3.4, 0] and [4.5, 2.55, 1.15] on the windward side | **Assumption** |
| The sheet's reach (M106) | the foot angle φ runs 15° (hauled) to 85° (eased) off the line astern of the tack (`sheet.phiHauledDeg`, `phiEasedDeg`); the sheet's pull is 0.45 of the sail force (`sheet.loadFraction`; no purchase) | **Assumption** |
| The gennaker's lift and drag (M106) | lift and drag against the angle of attack, peak lift 1.5 at 15° (`aero.liftByAoaDeg`, `dragByAoaDeg`); the sail sees the wind 25° more ahead than the boat does (`aero.entryDeg`); fills between 2° and 8°; stalls above 30° | **Assumption** (a teaching model tuned to PT-67: about 9.2 kn at true wind 12 kn, 120°, against 7.1 kn with the jib) |
| The main stops it (fix after M106) | the gennaker cannot be sheeted in past the main: the clew stays at least `mainClearanceDeg` = 5° outboard of the boom, seen from the mast, when the boom is on the gennaker's side and the main is out; the trim line then says it is pressed against the main | **Assumption** |
| The main hides it on a run (M106) | from an apparent wind of 145° the main takes the gennaker's wind, down to 0.1 of it at 165° (`blanket.*`); on the windward side within 170° it is backed (`backedBelowAwaDeg`) | **Assumption** |
| Look (M106) | camber 0.22 of the chord, twist 8° at the head, the sock bunches the top 1.5 m of the sail | **Assumption** (drawing only) |
| A gybe (M106) | the clew goes round the front of the boat in 5 s (`gybeCrossS`): the outside gybe | **Assumption** |
| Sheets on the winches (M107) | the two sheets are led straight to the aft winches with no clutch (`cockpitHardware.winchLeads`, key `g`: `g1` port, `g2` starboard), from the rigging step that leads the sheets (2) on; off the winch under load they run out; the sheet's travel between hauled and eased is 12.43 m | **Assumption** (the brochure's option lists no clutch for them) |
| Line sizes | sheets 12 mm × 28 m (manual), tack line 10 mm × 4 m, sock line 8 mm × 44 m | Sheets from the manual; the others **assumptions** |
| Line colour in the app | vermilion `#d55e00` with the dash pattern `6 2 1 2`; the real sheets' tracer is red | Presentation |

### Pictures (M109, M110)

Pictures of things this boat does not carry, drawn on the boat only while Learn's "Show it working" shows one (`content/boat/hanse508.json` → `pictures`). Not on this boat, so nothing here is a boat fact except the pole's length; the rest are **assumptions** chosen so the picture reads well.

| Assumption | Value used | Status |
|---|---|---|
| Spinnaker pole | length 5.85 m (`poleLengthM`), 0.04 m radius, its heel on a ring on the front of the mast at [0.2, 3.2, 0]; at right angles to the apparent wind, held between 10° and 85° measured from the bow (the fore-and-aft line) out to the pole's side, so 85° is nearly square across the boat (`poleMinDeg`, `poleMaxDeg`) | Length from the manual (`dimensions.rigDimensionsMm.spinnakerPole`); the rest **assumption** |
| Spinnaker corners | tack at the pole's outer end, head [2.0, 21.0, 0] (2 m ahead of the masthead: the sail flies in front of the forestay), clew the tack's mirror image across the boat (`clewExtraDeg` 0; was 30 and 0.35 in M109, which drew the sail behind the forestay, issue 269) at 3.2 m high; curve 0.25 of the chord | **Assumption** (drawing only) |
| Pole lift and downhaul | the lift from [0.2, 12.0, 0] on the mast to the pole's end; the downhaul from the pole's end to [1.5, 1.62, 0] on the foredeck | **Assumption** |
| Code 0 | tack [6.95, 2.10, 0] (on the bow roller's tip, lower than the gennaker's), head as the spinnaker's, foot 7.5 m at 12° off the line astern, clew 2.6 m high, curve 0.08 of the chord; furler drum 0.12 m radius × 0.25 m at its tack | **Assumption** |
| Traveller (M110) | a track across the boat 1.8 m long (`halfLengthM` 0.9) with a 0.04 × 0.03 m section, at x −3.125 (the gooseneck's x minus the boom's sheet-block distance 2.925 m, under the boom's blocks) and at the height of the German mainsheet's deck blocks (1.98 m); a 0.12 m cube car; the boom swings until its sheet point is over the car and is held level; not on this boat (this boat has a German mainsheet, no traveller) | **Assumption** (drawing only) |
| The pictures' lines | drawn as plain tubes of `visual.ropeRenderRadius` in the gennaker's colour, led like the gennaker's sheets (outside everything, to the block at the stern and the primary winch) | Presentation |

### People on board (M111)

The captain's spots and walkways (`people` in `content/boat/hanse508.json`) are **assumptions**, measured from the deck numbers of this file and kept clear of the wheels, pedestals, rope boxes, shroud feet, stanchions and hatches (tests check it). He is the owner's mockup figure, 1.75 m tall without his cap; his proportions are picture numbers (`SCENE.people` in `src/render3d/sceneConfig.ts`). The crew's two seats (`people.crewSeats`) are **assumptions** too: on the cockpit cushions, clear of the table and the sprayhood.

| Assumption | Value used | Status |
|---|---|---|
| Behind each wheel (`helm`) | x −7.85, z ±0.88 on the cockpit sole, facing forward; the wheel plane is at x −7.2 | **Assumption** |
| Beside the winch (`winch`) | x −7.75, z ±1.08, facing the winch (45° to the side) | **Assumption** |
| The way out of the cockpit (`aftCentre`, `binTop`, `sideDeckWinch`, `sideDeckClutch`) | behind the wheels between the two helms (`aftCentre`); up over the rope box behind the winch (`binTop`, on the box top at the coaming's height) and out onto the side deck outside the coaming beside the winch and the clutch bank (z 1.93) (owner, PR 264: not across the sprayhood) | **Assumption** |
| The side decks (`sideDeckAft`, `sideDeckRoof`, `sideDeckMast`, `sideDeckFwd`) | between the coachroof and the toerail, at least 0.15 m from each; 0.25 m or more from the shroud feet and stanchions | **Assumption** |
| On the coachroof and foredeck (`coachroofSide`, `mast`, `foredeckSide`, `bow`) | beside and behind the mast by the furling gearbox; on the foredeck behind the windlass | **Assumption** |
| One stride (`strideM`) | 1.39 m for one full walking cycle (two steps) of the figure, legs 0.85 m, thigh swing 0.42 rad | **Assumption** |
| Walking speed (`walkSpeedMps`) | 2 m/s: a brisk walk on a moving deck, one hand for the boat (owner, PR 264: 0.8 m/s was too slow); from the winch to the bow about 9 s | **Assumption** |

### Real area (M125)

The real sailing area round Trogir and Split ([PHASE_REAL_AREA_SPEC](PHASE_REAL_AREA_SPEC.md)). The numbers of the model's rules are `REAL` in `src/model/realArea.ts`.

| Item | Value used | Status |
|---|---|---|
| Real area (M125) | origin 43.5145° N, 16.2396° E (the western entrance of the Trogir channel); sail box 43.37–43.55° N, 16.12–16.48° E; coast, rocks and sea marks from OpenStreetMap (ODbL 1.0), depths from EMODnet Bathymetry (CC BY 4.0), fetched by `npm run area:build -- trogir` | **From data** |
| Real depth near the shore | at least 4 m of water (`minDepthM`) away from the shore; 0.15 m of depth per metre from the coast (`shoreSlope`), 0.3 m of height per metre inland (`landSlope`), land at least 1 m high (`minLandM`) | **Assumption**: the 115 m depth grid cannot see the shore; 4 m keeps narrow channels navigable for the Hanse 508 |
| Real terrain in 3D (M126) | a 2,000 m square round the boat, 10 m cells (High) or 20 m (Low), rebuilt when the boat is 250 m from its centre; land above 60 m is rock-grey | **Assumption** |
| Real marina at Trogir (2026-12-22; area data, not boat values: `content/areas/trogir-harbour.json`) | piers 2 to 5 m wide with the deck 0.6 m above the water, breakwater 1.2 m, quays 1.1 m; berths 5.4 m wide, stern 1 m off the pier; lazy line's weight 25 m out in 4 m of water; castle walls 12 m, keep 25 m | **Assumptions**; the piers' places are OpenStreetMap's, the bell tower's 47 m is Wikipedia's |
| Automatic waves (2026-12-22) | fetch from the real map: five rays within 40° of the wind, weighted by the cosine squared; eases in over 20 s (`waves.fetchLagS`) | **Assumption** (that waves grow with the fetch: PT-39) |
| Calm water map (M157) | wave height: calm under 0.2 m, moving to 0.4 m, rolling to 0.7 m, rough above (`CALM.bandsM` in `src/model/calmWater.ts`); the bura, the jugo and the maestral at the top of their strength sliders | **Assumption**: teaching limits for a night at anchor, not a comfort scale from a source |
| Real horizon (M126) | highest land on each bearing from 400 m to 25 km, eye 2.5 m, refraction factor 0.87, recomputed every 300 m of travel | **Assumption** (refraction 0.87 is the usual 1/7 curvature correction) |
| Real seabed | rock within a charted rock's radius, on land and within 15 m of the coast (`rockShoreM`), sand elsewhere | **Assumption** |
| Real charted rocks | a mound 6 m in radius (`rockRadiusM`) with 0.5 m of water over its top (`rockTopM`) | **Assumption** (M127): OpenStreetMap gives no depth for a charted rock, so each is treated as hidden just below the surface |
| Real map edge (M129) | a notice within 500 m of the sail box's edge (`edgeWarnM`), shown again only after the boat was more than 700 m inside (`edgeRearmM`); the boat is held 0.5 m inside the edge (`edgeInsetM`) and loses her speed and sway moving out | **Assumption** (M129): a teaching limit of the map, not a sailing fact |
| The captain's advice (M130–M133: block `captain`) | zigzag at 50° and downwind legs at 155° off the wind; sheet settings by wind angle; less sail from 16 kn (65 %) and 22 kn (45 %); after a tack she is not stopped while she still turns out of the wind (over 0.3° a second); the way at least 25 m from land and rocks, 60 m where there is room; engine under 4 kn of wind; parking from 450 m, slower the nearer she is (under 0.3 m/s at the buoy), at most 68 m of chain, an anchor that slipped counts as holding after 10 s, 100 m of clear water to turn into the wind there ([PHASE_GOAL_SPEC](PHASE_GOAL_SPEC.md) 3.1) | **Assumption**: teaching values, tuned so that a learner who does what he says reaches the goal in the model |
| Into our berth by the captain's advice (M134, M135: block `captain.berth`) | up to 10 kn of wind, 8 kn where the fairway is under 25 m; in at 20 % of the lever, gliding from 55 m; she stops about 30 m in front of the quay, to windward by her drift (0.021 m/s for each knot across) in about 40 s; both thrusters opposite ways turn her 1.8° a second for each second pushed, the stern thruster alone 0.8°, the bow thruster 1.0°, both the same way move her about 0.5 m a second; pushes of at most 3 s (9 s sideways); astern at 0.6 m/s, 0.4 from 9 m on, 0.25 from 5 m on; stop at 3.2 m from the quay, earlier the faster she goes ([PHASE_GOAL_B_SPEC](PHASE_GOAL_B_SPEC.md) 5) | **Assumption**: the turning, gliding and drift figures are measured in this model, the rest are teaching values tuned on the runs of the spec's 5.4 and 6.4 |
| Real land objects (M126b) | buildings from OpenStreetMap footprints (as boxes of the same floor area; height from the map's `height`, else 3 m a floor + 1 m, else 6 m or 9 m by size; flat roof from 300 m² or 10 m), kept within 1 km of the coast; woods, scrub, orchards and bare rock from the map; one tree, bush (1.1–2.6 m) or stone at most per 14 m cell (High) or 22 m (Low), with the odds of `LAND.odds` in `src/model/landObjects.ts`; drawn within 950 m of the terrain's centre; stones along the coast every 4 m with 60 % odds, from 1.5 m in the water to 5 m inland; 15 % of the scattered trees are cypresses and 35 % umbrella pines | **Assumption**: the map has no tree positions in most woods, so their trees are placed by chance; the odds are chosen for the look |
| Look pass: cabin windows, cockpit furniture, rails, boom ends | two long tinted windows a side in the cabin (x −2.25 to −0.75 and −0.6 to 0.95, from 34 to 80 % of the side's height); a bench with three cushions and a low backrest on each side of the cockpit (x −3.42 to −6.2, seat 0.38 m above the floor), a fixed table 1.2 × 0.46 m, 0.7 m high, a step under the companionway; a steel rail at the bow, open in front, and one round each stern corner; dark fittings at the boom's ends (`modelDetail.coachroofWindows`, `cockpitFurniture`, `rails`, `boomEndCap`). Drawn only: nothing is solid, the captain's walkways and the ropes are kept clear | **Assumption** (the usual look of a cruising yacht this size) |
| Navigation lights (night look) | from sunset to sunrise: under sail red to port and green to starboard, each from dead ahead to 22.5° behind the beam, and white astern; with the engine running also a white light on the mast that shines ahead; at anchor one white light on the masthead, seen from all round; tied up none. On the bow rail, the starboard stern rail, 60 % up the mast and on the masthead (`modelDetail.navLights`) | Which lights and their arcs: [Wikipedia, Navigation light](https://en.wikipedia.org/wiki/Navigation_light). The places on the boat: **assumption** |
| Look pass: stern, topsides, flag, windows | a closed fold-down bathing platform 2.24 m wide on the stern, standing out 16 mm, with a ladder to starboard and the boat's name ("Aurora", made up) to port; a half-round steel strip 28 mm high just under the deck edge; a flag of no country on a 1.45 m staff at the stern; rounded edge of the cabin roof, rail ends that run down into the deck, a window in each side of the sprayhood; five hull windows a side with rounded ends (`modelDetail.sternPlatform`, `rubbingStrip`, `flag`, `roofEdgeRadiusM`, `toerailEnds`, `sprayhood.sideWindow`, `deckFittings.portlights`). Drawn only, at High detail | **Assumption** (the usual look of a cruising yacht this size) |

## 6. Open questions for the skipper / next time aboard

1. When unfurling, is the outhaul hauled together with the "out" furling line, or only tensioned at the end?
2. What does the red button on the engine lever do? (Typically: disengage the gear to rev in neutral; confirm.)
3. Is the topping lift ("Boom lift") normally eased while sailing, given the rigid vang holds the boom up?
4. How many parts does the vang tackle have (count the rope parts between the two blocks on the strut)?
5. Roughly how much main furling line comes out of the "in" clutch when the main goes from fully furled to fully out (a guess in metres is fine)?
6. How does the outhaul run along the boom, and how many parts does it have at the clew? Since M3 the app draws one part (1:1) from the clew aft to a sheave at the boom end, then inside the boom forward to the mast (owner decision). Any route that pulls the clew aft from the cockpit still needs about 21 m of rope with the sail furled (clew to boom end 6.2 m, back along the boom 6.2 m, mast and lead to the clutch about 8.3 m), more than the manual's 16 m, so the real route (or the table entry) must differ. A photo of the boom end and the outhaul exit at the mast would settle it.
7. When furling the jib on the boat, is the jib sheet's clutch simply opened so the sheet runs out? (The app now treats 100 % jib sheet as "released" for furling, owner decision after M3; rolling the jib needs about 5.7 m more working length, about 11 m of rope at 2:1.)
8. Side decks: teak or white non-slip? The owner asked for teak in M3b; the side-deck photo looks like white non-slip. Where exactly does the sprayhood start and end (fore and aft), and does the main sheet pass in front of it?
9. Where exactly do the control-line channels run on the coachroof and into the cockpit, and how high does each line leave the mast?
10. Bow and stern thrusters (owner: one at each end): ~~what is the control at the helm?~~ Answered 2026-10-15: two joysticks, left-right, one for the bow thruster and one for the stern thruster. Still open: their power (the app assumes 130 kgf and 100 kgf). The app draws both as a tunnel through the hull, halfway between the waterline and the hull bottom: at x 4.3 and at x −6.2 (owner, PR #99).
11. Roughly how fast does the electric winch pull with no load, and at what load does it stop (if the manual or a label says)? M4b draws one button beside each winch (owner: one button per winch) and uses 24 m/min and 7 kN as guesses.
12. The mast furling gearbox (M4c): which way does the IN/OUT switch stand while sailing, and does cranking the handle either way turn the sail, or only one way? Is the handle 8 or 10 inches long? (Answered after M4c: cranking either way turns the sail; about 40 turns for a full furl; the switch is a toggle, IN left, OUT right; the handle is kept at the port side; clockwise is 1st gear.)
13. The gennaker halyard (M5): when the gennaker is not up, where is the halyard's shackle end (the end at the top of the mast) parked: clipped at the mast foot, at the bow pulpit, somewhere else? Does it leave the mast at the masthead above the forestay? The app draws it down the front of the mast to the mast foot. (Owner, PR #19: the other ends, the tails of all lines, are stored in a box behind each winch; now drawn.)
14. ~~Preventer~~ Answered 2026-10-10: the boat carries no preventer.
15. ~~Speed table~~ Answered 2026-10-10: none available; Phase 2 computes speeds from a physics model (PHASE2_SPEC 6).
16. ~~Engine speed~~ Answered 2026-10-10: comfortable cruise 8 kn; maximum thought to be about 10 kn but uncomfortable. Idle rpm and the rpm for 8 kn are still unknown (the model assumes 800 rpm and about 1,850 rpm).
17. Does the engine start only with the lever in neutral (a safety switch on the Allpa control)? The M12 engine starts in any lever position and she drives off if it is ahead; if the real boat only starts in neutral, M13 should do the same (found in the M12 independent review).

18. Going astern from a standstill, which way does the stern swing (prop walk)? The app assumes to port (Phase 7, M40); one value in the boat file flips it.
19. The anchor: its type (plough, claw, Rocna-style …) and weight? The app assumes a 40 kg plough-type anchor.
20. The anchor chain: its length and size (10 mm?), and are there coloured length marks? The app assumes 70 m of 10 mm chain.
21. The windlass: how fast does it bring the chain in, does it let the chain out by motor or by a clutch (free fall), and where is the remote (at the helm, on a cable at the bow)?
22. The helm pedestals (Phase 9): what stands on top of each wheel's pedestal (compass, instruments, the engine control: at one wheel or both?), and is there a guard rail? A photo of one pedestal from behind the wheel and one from the side would replace the guesses of PHASE9_SPEC 8.2.
23. A cunningham (issue #231, Sailor feedback M100): the app assumes there is none, because the in-mast furling main's front edge sits on the furling rod and its tension comes from the main halyard. Is there any downhaul or cunningham at the mast foot?
24. The gennaker (issue #232, Rigging M105–M110): if the owner's charter boat has the option, how is it fitted: the tack on the bow roller or on a short bowsprit, the sheets to the aft winches through blocks near the stern (with or without clutches), a sock (snuffer) or a top-down furler, and which area (the manual says 200 m², the brochure 176.4 m²)? The app assumes the bow roller, blocks on the toerail near the stern, no clutches, a sock and 200 m² ([PHASE_RIGGING_SPEC](PHASE_RIGGING_SPEC.md) 7.2).

Answered from the October photos and the owner: two-line main furling (right clutch unfurls), straight track, single forestay, straight self-tacking track about 2.8 m long, one winch per side, rigid vang, topping lift line exists, bank sides. 2026-10-09: winches are electric; one winch handle, used mainly at the mast gearbox; each side's ropes go to that side's winch; winch model not marked (Lewmar only); one button per electric winch; bow and stern thrusters fitted. After M4c: the winch handle is kept at the port side; about 40 handle turns roll the main in at the gearbox; the gearbox switch is a toggle, IN left, OUT right; clockwise is 1st gear on the winch.

### Photo checklist (if you are near a Hanse 508 again)

The foredeck from above · the mainsheet from the boom to the deck, both sides · the cockpit from above showing which rope goes to which winch · the furling drum at the bow · the boom: vang, topping lift and outhaul exit · the wind instrument while sailing · the telltales on the sails · the builder's plate.

## 7. Training dinghy (issue #273, [PHASE_DINGHY_SPEC](PHASE_DINGHY_SPEC.md))

The second built-in boat, `content/boat/dinghy.json`: an overlay on the Hanse 508's file with only the keys that differ. It is a **generic** one-person trainer, not one class: every number is an **assumption** chosen between two common trainers (Wikipedia class pages, read 2026-11-23):

| | Topper | Laser Pico | Training dinghy (ours) |
|---|---|---|---|
| Length overall | 3.38 m | 3.50 m | 3.45 m |
| Beam | 1.19 m | 1.43 m | 1.30 m |
| Hull weight | 43 kg | 60 kg | 55 kg with the rig |
| Mainsail | 5.3 m² (also 4.2 and 6.4) | 5.1 m² (jib 1.57 m² optional) | 5.2 m², no jib |
| Rig | cat rig, daggerboard | — | cat rig, unstayed mast, daggerboard-type centreboard |

The sailor is one adult of 70 kg (`physics.mass.payloadKg`). The sitting arms, the hull's righting table, the centreboard's grip and the outhaul's effect are assumptions marked **tunable** in the spec (8.2); each milestone adds its rows here.

### Dinghy rows added by M113 (all assumptions)

| Value | Number | Note |
|---|---|---|
| Hull: stem x, transom x, waterline, canoe body | 1.25 m, −2.2 m, 3.2 m long, 0.16 m deep | a generic trainer's lines, between the two classes above |
| Rudder | stock at x −2.27 m, blade 0.9 m, ±35° | hangs on the transom |
| Mast | unstayed round tube 0.065 m, stands 1.25 m behind the bow, top 5.8 m | boom 2.4 m at 1.05 m |
| Centreboard | 0.32 m chord, 0.75 m below the hull, at x −0.65 m (just inside the cockpit, so the case shows from above), in a case 0.3 m high | daggerboard-type |
| Tiller | 1.0 m, extension 0.75 m, pivot at x −2.27 m, 0.42 m high | |
| Cockpit | floor 0.14 m, 0.96 m wide, from x −2.1 m to −0.45 m; side decks 0.16 m wide | |
| Toe straps, ratchet block, hand | straps at ±0.2 m from x −1.6 m to −0.6 m; ratchet block at x −1.55 m; hand 0.45 m to the side | |
| Bow tip, label points (decided in the M113 PR) | `hull.bowFittingTipX` 1.25 m (the camera frames the hull up to it); `visual.labels3d.list` names only the dinghy's parts | the Hanse's would frame a boat 8 m long and name a keel and a jib |
| Drawn sizes (decided in the M113 PR) | boom 0.06 × 0.045 m, gooseneck 0.05 m, block radius 0.025 m, rudder 0.03 m thick, rope radius 8 mm, kicker offset 0.03 m | the Hanse's sizes would look huge on 3.45 m; these only change the picture |

### Dinghy rows added by M114 (all assumptions, marked **tunable** in the spec, 8.2)

| Value | Number | Note |
|---|---|---|
| Sailor's arm (distance of his centre of mass from the centreline) | sitting in 0.15 m, on the side deck 0.6 m, leaning out 1.0 m | sitting on the floor against the high side, on the side deck, feet under the toe straps; moving the crew's weight to windward increases the moment against heeling (Hiking (sailing)) |
| Hull's own righting moment | 0, 110, 200, 260, 290, 260, 170, 100 Nm at 0, 5, 10, 15, 20, 30, 40, 50° (the last value was 60 in the spec; 100 lets a sailor sitting in right her from 50° in light wind) | with the sailor on the centreline; small, because a dinghy has no ballast keel; peaks at 20° as the side goes under; `dimensions.rightingMomentKNmAt30Deg` is 0.26 (the table at 30°) |
| Centreboard | wetted surface 0.5 m² when down; sideways grip 30 N per (m/s · m/s) with it up, the Hanse's keel value (700) with it down | the grip is a straight mix of the two by the board's position; raising it cuts drag when it is not needed (Centreboard) |
| Outhaul | hauled tight the sail gives 85 % of the force of a full one | |
| Heel warning | towards the sailor by more than 10° for 1 s | "Heeling towards you: sit further in"; the warning's two numbers are in the `dinghy` block |

### Dinghy rows added by M115 (all assumptions, chosen to look right; `dinghy.seats`, `sailorHands`, `crossS`, `sailorEye`)

| Value | Number | Note |
|---|---|---|
| Sailor's hip (x, y, z, starboard side; z is mirrored for port) | sitting in (−1.25, 0.26, 0.3) m, on the side deck (−1.25, 0.43, 0.6) m, leaning out (−1.25, 0.45, 0.72) m | the pelvis the figure is drawn from |
| Sailor's feet | (−0.9, 0.14, 0.05), (−0.95, 0.14, 0.3), (−1.0, 0.16, 0.2) m | leaning out: under the toe straps (`toeStraps.halfZ` 0.2 m) |
| Lean outboard | 0°, 15°, 60° | the whole body, about the boat's length axis through the hip |
| Facing | across the boat, turned 30° towards the bow (`dinghy.faceTurnDeg`) | so he looks forward past the mast |
| Hands, from the hip (forward, up, across inboard) | tiller extension hand (0.1, 0.35, 0.25) m; mainsheet hand (0.35, 0.3, 0.15) m (`dinghy.sailorHands`) | the mainsheet's tail ends in the second one; the extension points at the first. The M113 value `dinghy.sheetHand` is gone |
| Crossing the boat | 1.5 s (`dinghy.crossS`), the hip dips 0.1 m in the middle, upright in the middle | drawing only: the model's weight moves at once (M114) |
| Sailor view | eye 0.75 m above the hip, looking 10° down and 15° towards the side he is not on (`dinghy.sailorEye`) | |
| The sailor in the middle for a tack (issue #283) | out on his side beyond 25° of apparent wind, in the middle within 10° (`dinghy.crew.tack`), smooth between | a close-hauled dinghy sails at about 30°, so steady sailing is untouched; without it his side-deck weight tipped the luffing boat over to windward and she could not turn through the wind. **Tunable** |
| Turning (issue #283) | `physics.steering.turnLengthM` 2.5 m (was 4 m) | at 30° of rudder the turning circle is about 9 m across; with 4 m she stalled head to wind before the bow was through it. **Tunable** |

### Dinghy rows added by M116 (all assumptions; `dinghy.capsize`)

| Value | Number | Note |
|---|---|---|
| Goes over at | 48° of heel either way, then lies at 85° | the heel clamp is 50°, so a heel that reaches the clamp always goes over; either way: to leeward from too much wind, to windward from sitting out in a lull |
| Going over, swimming round, coming up | 1.5 s, 4 s, 3 s | the swim goes round the stern to the board's side |
| Centreboard needed to stand on it | at least 50 % down | standing on a board that is up does nothing (Capsizing: a dinghy is righted by standing or pulling down on the centreboard) |
| Over | no sail, steering or engine force; her way dies away with a time constant of 2 s; she drifts downwind at 0.25 m/s | she lies with the mast and sail on the water |
| Sailor's hip in a capsize (x, y, z, in the heading frame, z times the side she lies on) | in the water (−1.0, −0.45, 1.1) m; astern (−2.9, −0.45, 0); at the board (−0.65, −0.45, −1.3); standing on it (−0.65, 1.05, −1.0), feet (−0.65, 0.22, −0.7) | chosen to look right (x follows the board, issue #282); he leans back 25° while standing |

### Dinghy rows added by M118 (assumption; `physics.gybe.minReportJ`)

| Value | Number | Note |
|---|---|---|
| A gybe bump worth reporting | 0 J (the Hanse: 50 J) | a light dinghy boom swings with about 10 J from 13° and 20 J from 20°, and none at all with the sheet fully in, so at 50 J no controlled gybe (boom within 20° of the middle) was ever reported and the Gybe exercise could not be finished. Every gybe is now reported; one from more than 20° is reported as accidental. **Tunable** |

### Dinghy rows added by the review fixes of issues #282 and #286 (drawing only; assumptions)

| Value | Number | Note |
|---|---|---|
| Centreboard position | x −0.65 m (was −0.15 m): the case spans x −0.83 to −0.47 m | the spec's −0.15 put the case under the foredeck, which starts at x −0.45 m; now the case is in the open cockpit, forward of the sailor's feet (x −0.9 m) |
| Cockpit floor and forward wall | the floor runs from the transom to x −0.45 m out to the hull's side at 0.14 m; a wall closes the cockpit there, up to the foredeck | drawing only: before, the water showed under the side decks and the foredeck |
| The boom in a capsize towards the wind | drawn swinging to the low side as she goes over, back as she comes up | drawing only: the model's boom stays on the side away from the wind, which stood it up in the air when she lay on the other side |
| Leaning out with nobody at the tiller (issue #286, finding 2) | no change | at 16 kn she turns slowly away from the wind and the heel towards the sailor grows until she goes over: plausible, and the texts already tell the learner to sit in when she leans towards them (the Heel and Leaning out entries) |
