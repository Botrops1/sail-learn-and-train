# v1.2.0: what changed since v1.1.0

For the release description on GitHub (Releases → v1.2.0 → Edit) and for the announcement. v1.1.0 was published on 27 November 2026. Everything below was merged between then and 8 December 2026 (PRs #293 to #336, milestones M119 to M129).

## For learners

**A new screen on a computer: the console** (also a tablet held sideways or an unfolded Fold; the phone is unchanged)

- The boat fills the whole window. A dark console along the bottom holds what you use while sailing: the port (left) lines, the wheel and autopilot, the engine with the thrusters (the small sideways propellers at bow and stern) and the starboard (right) lines. The old side columns are gone (M119).
- A wheel you drag round, an engine lever (Ahead, Neutral, Astern) with Start/Stop and rpm, and the two thrusters. With the engine running, the ↑ ↓ keys move the lever. Small key caps show which key does what (M120).
- The lines sit in a Port block and a Starboard block, each with a value bar and − / +. In Realistic ropes the block where the captain stands draws that side's clutches (the clamps that hold a rope) and winch; the other side offers "Walk to …". A "?" next to a line explains it (M121).
- Fenders, mooring lines and the anchor are one Harbour gear block at the right end, folded until you tap it. The anchor winch now works from there in Realistic ropes too. A small wind compass in the instruments card opens Conditions; its controls change the wind only after you turn on Set up, so a stray tap changes nothing (M122).
- A short menu on the left opens Exercises, Learn, Sails, Location and Status in a column on the right, at most a third of the screen, so the boat stays in view (M119, #320).

**Exercises on the console**

- No step bar over the boat. The exact control the step needs gets a slow orange outline and the rest is dimmed, but still works. A control you cannot see yet comes into view by itself (M123).
- The step card has ▶ Show me; Enter presses it, also after a mouse click. The arrow keys steer during an exercise (M123, #321).
- Step texts name the place as it is on your screen: "in the Wheel block" on a computer, "in the Steering section" on a phone (#321).

**Mode is now two choices** (M124)

- What you are doing: Learn, Sail freely or Exercise. And the controls: Easy or Realistic. The chip reads e.g. "Sail freely · Easy".
- Harbour mode is now Sail freely at the marina or in the bay. Every old link still opens.

**Real waters: Trogir and Split** (M125 to M129)

- A second sailing area made from open map data: the real coast of Trogir, Čiovo, Split and Šolta (OpenStreetMap) and the real sea depth (EMODnet). Four places to start from: Trogir, the Split channel, Saldun bay and Nečujam bay. The made-up practice waters are unchanged.
- In 3D: the real shore, hills and sea bottom, the real mountains on the horizon, about 30,000 houses and buildings, trees, bushes and stones along the water.
- The boat touches the shore, runs aground in shallow water and on charted rocks, and the anchor uses the real depth.
- The real buoys, beacons and lights stand on the water and on the maps, and the lights flash at night in their own rhythm and colour. Tap one to learn what it means.
- Near the edge of the map a note warns you; at the edge the boat stops until you turn back.
- New Learn entries: seven on buoys, beacons and lights, plus Buildings, Trees and bushes, and Edge of the map (drafts until a sailor checks them).
- Settings → About credits the map data. The real area is for training, not for navigation. It has no exercises yet: those are built for the practice waters.

**Location** (#336)

- "Place" is now called Location, and the area chooser moved there from Settings. The dinghy has Location too, with only the area.
- A first visit to the site's plain address opens the real Trogir map. Every link (exercise, checklist and shared links) still opens the practice waters, and a device keeps the area chosen on it. The welcome card's "Watch the first exercise" still works from Trogir: it reloads in the practice waters.

**Exercises: 26**, as in v1.1.0.

**Fixes**

- The console's line card: a one-line header, help behind "?", the line's state in its name, and no winch handle on the Hanse's electric winches (#305).
- The harbour gear opens inside the console at every size and fits without scrolling; the anchor controls are no longer hidden in Realistic (#309).
- Pause now stops the captain figure at once (#322).
- The German and Russian mode chip fits on a narrow console (#321).

## For contributors and the owner (nothing changes in the app)

- The plans: `docs/UI_CONCEPT_ANALYSIS.md` with a clickable mockup (#293), `docs/PHASE_CONSOLE_SPEC.md` (#295), `docs/PHASE_REAL_AREA_SPEC.md` and `docs/REAL_AREA_ANALYSIS.md` (#329).
- The real map's data is built once by a script and saved in the repository (`content/areas/`), so the app never calls a map service.
- Three flaky nightly checks now run on the test clock or wait for the result (#320, #322, #323). The AI-footer cleanup no longer fails on PR description edits (#316). Cheaper milestone sessions (#294, #310).
- The README pictures are retaken with the console, and a picture of Trogir is added.

## Known limitations

- The phone keeps its old layout; its Watch screen (console part B) is planned later.
- The real area has no exercises and no real marina yet.
- The German, Norwegian and Russian texts, and the new Learn entries, are AI drafts until a sailor reviews them (issue #233).
- Issue #224 (exercise text covering the boat on a small phone) is still open.
- The sound and the physics are simplified on purpose. Sailors' corrections are welcome (Settings → Share links to exactly what you see).
