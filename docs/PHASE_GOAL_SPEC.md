# Sail to a goal with advice from the captain, part A (M130–M133)

The learner picks a goal; a dotted line on the water shows a way a yacht can really sail; the captain's speech bubble gives one instruction at a time until she is parked. Issue #352, planned with `/plan issue 352` on 2026-12-22 (owner's answers: section 10). Part B (parking in a marina berth, M134–M135): [PHASE_GOAL_B_SPEC](PHASE_GOAL_B_SPEC.md).

## 0. How to use this spec

- One milestone per PR, built in order: M130, M131, M132, M133. PR title `M<N>: <name>` (section 5). Each PR says `Closes #<its milestone issue>`; M133's also `Closes #352`.
- Read sections 0–5, then your milestone's section only. Names (files, functions, fields, keys, `data-testid`s, strings, ids) are required. Numbers are final unless marked **tunable**.
- **The code blocks and rule tables are tested.** Sections 6.3, 7.3, 8.3, 8.4 and 9.3 are the planning prototype's code and rules, in their order: it sailed more than 100 runs to their goal through the real store. Type it in as it stands, make `tsc` and ESLint happy, and change behaviour only for a bug you can show in a test.
- If a band fails: read 3.4 first, then tune only keys marked **tunable** and report before and after values in the PR. Never widen a band.
- **Text is data.** The English strings are final. German, Norwegian and Russian are AI drafts the builder writes (`textStatus: "draft"`); run `npm run review-doc -- de`, `-- no` and `-- ru` after changing them.
- **Without a goal nothing changes.** `state.goal` is `null` unless the learner or a link sets one; every exercise, old link and test then behaves as before.
- **No work for upright phones** (owner, 2026-12-23, while M131 was built: "this kind of exercise is only for desktop mode or landscape tablets and foldable"). Sailing to a goal is made for and checked on the console layout: a computer, a landscape tablet, an unfolded foldable. Where a section below says "phone" for a scene, a live check or the checklist, use a foldable or a landscape tablet with touch (2.1), in the builder's and the reviewer's work; do not adjust anything for the stacked layout. What M130 and M131 already do there stays.
- Write decisions back as "decided in the M<N> PR" in your section.

## 1. Goal and scope

**In scope (part A):** goals from a list or from a tap on the big map; the sailable way (zigzag upwind, gybing legs downwind, round land, rocks and piers); the dotted line in 3D and on both maps; the captain's advice for sailing, motoring, leaving the Trogir marina, anchoring and picking up a mooring buoy; Easy and Realistic ropes; both areas; the Hanse 508 and boats imported on its layout.

**Out of scope:** the phone layout (2.1); parking in a berth (part B); a "do it for me" button; a course of several goals; scores, races, other moving boats; an online AI; wind bent by land; the Training dinghy (section hidden, keys ignored); goals during an exercise or in Learn mode; the gennaker (the captain ignores it).

## 2. Conventions

- **Points** are `[eastM, northM]` in the area's map frame. Bearings and headings are compass degrees, [0, 360). `wrap180` from `src/model/angles.ts` gives (−180, 180].
- **TWA** = `wrap180(windDir − heading)`, signed: **+ = wind from starboard = starboard tack**. `tack`: `1` starboard, `-1` port, `0` none.
- **Wind for planning** is the goal's own smoothed wind (`goal.windDeg`, `goal.twsKn`, lag `windLagS`), so a gust does not redraw the line. The advice's angles use `state.wind.dirDeg` (now).
- **Sheets** 0 = hauled in, 100 = eased. **Furl** 100 = fully out. **Lever** −100 … 100. **Rudder** + = to starboard. Speeds in the code are m/s unless a name ends in `Kn`.
- "Port (left)" and "starboard (right)" are written out in every steering text.

### 2.1 Which screens (owner, 2026-12-23)

- **Made for the console layout** (`layoutModeFor` in `src/ui/layoutMode.ts` gives `console`): a computer, a tablet held sideways, an unfolded foldable. On the phone layout (`stacked`) *Sail to* stays as M130 and M131 left it (owner, by merging PR #361) and gets no adjustments and no checks.
- **Checks:** scenes at `foldable-820x1000` and `desktop-1440x900`, written `viewports: [FOLD, WIDE], ciSize: FOLD`: CI takes each picture at one size, and without `ciSize` that is the phone's. Finger checks at the foldable's size or M131's `tablet-1180x820`.
- **PR description:** the heading "How to check on your phone" stays (a check wants it); the first line under it is "Open these on the unfolded foldable, a tablet held sideways or a computer, not on a phone."

## 3. Shared data, helpers and mistakes

### 3.1 `content/boat/hanse508.json`: new top-level block `captain` (M130 adds it whole)

```json
"captain": {
  "$comment": "PHASE_GOAL_SPEC: how the way to a goal is planned and what the captain advises. Teaching values, assumptions, tuned with the planning prototype against the model.",
  "upwindTwaDeg": 50, "downwindTwaDeg": 155,
  "maxBoardM": 800, "minBoardM": 120, "boardsPerLeg": 5,
  "clearM": 60, "boardClearM": 40, "tightClearM": 25, "hugClearM": 18, "cellM": 50, "sampleM": 15, "mapEdgeM": 60,
  "passM": 25, "passLeadS": 3, "arriveM": 50,
  "windLagS": 20, "replanWindDeg": 12, "replanCrossM": 80, "replanAngleDeg": 6, "replanAfterS": 6,
  "steerOnDeg": 8, "steerOffDeg": 4, "landAheadS": 40, "landAheadMinM": 60, "landAheadClearM": 15,
  "turningOutDegS": 0.3,
  "tackMinKn": { "light": 2.5, "normal": 4.5, "lightBelowKn": 8 },
  "sheets": [[45, 12, 0], [50, 12, 0], [70, 30, 50], [90, 40, 100], [120, 80, 100], [150, 100, 100], [180, 100, 100]],
  "strongWindKn": 16, "strongMainEasePct": 8, "rolledJibMaxPct": 75,
  "reef": [[0, 100, 100], [16, 65, 65], [22, 45, 45]], "reefBackKn": 2,
  "calm": { "belowKn": 4, "aboveKn": 5 }, "cruiseLeverPct": 40,
  "parkM": 450, "parkLeaveM": 800, "gates": [[90, 0], [45, 0], [90, 30], [90, -30], [45, 30], [45, -30]], "gateClearM": 50, "maxChainM": 68,
  "park": {
    "coneDeg": 35, "coneM": 130, "gateReachedM": 20, "gateFarM": 60, "missConeDeg": 80, "missFarM": 40, "missBehindDeg": 100,
    "stopM": { "buoy": 1.6, "anchor": 5 }, "stopKeepM": { "buoy": 0.8, "anchor": 4 }, "stopSpeedMps": { "buoy": 0.28, "anchor": 0.15 }, "anchorKeepMps": 0.25,
    "approach": [[50, 1.2, 0.25], [20, 0.7, 0.25], [8, 0.4, 0.25], [0, 0.2, 0.08]], "slowLeverPct": 15, "slowLeverWindyPct": 25, "stopLeverPct": -20,
    "digLeverPct": -40, "digS": 12, "holdS": 10, "turnRoomM": 100, "chainSpareM": 2
  }
}
```

`sheets` rows: |TWA|, main sheet %, jib sheet %. `reef` rows: from this wind (kn), main out %, jib out %. **Tunable:** `sheets`, `reef`, `passLeadS`, `replan*`, `steerOnDeg`, `steerOffDeg`, `landAheadS`. `BoatData` takes its type from the file by itself. Add `'captain'` to `ADDED_KEYS` in `src/model/boatProfile.ts`, so that an older imported profile gets the block (the existing test walks that list). `docs/BOAT_REFERENCE.md` already lists the block.

### 3.2 `content/areas/goals.json` (new, M130)

```json
{
  "$comment": "Goals offered in the list (PHASE_GOAL_SPEC 3.2). Metres east and north of the area's origin. kind: point = arrive; anchor = drop the anchor there; buoy = pick up a mooring buoy. place: the place whose rules apply there. exits: the way out of a marina, in order.",
  "adriatic": {
    "goals": [
      { "id": "sea", "kind": "point", "eastM": 300, "northM": 1100 },
      { "id": "offshore", "kind": "point", "eastM": 1500, "northM": -1200 },
      { "id": "bay-anchor", "kind": "anchor", "eastM": -1565, "northM": 10, "place": "bay" },
      { "id": "bay-buoy", "kind": "buoy", "eastM": -1450, "northM": 0, "place": "bay" }
    ],
    "exits": { "marina": [[-300, 1380]] }
  },
  "trogir": {
    "goals": [
      { "id": "saldun", "kind": "anchor", "eastM": 550, "northM": -2025, "place": "saldun" },
      { "id": "necujam", "kind": "anchor", "eastM": 6576, "northM": -13859, "place": "necujam" },
      { "id": "channel", "kind": "point", "eastM": 5007.7, "northM": -8984.6 },
      { "id": "split", "kind": "point", "eastM": 14500, "northM": -3500 }
    ],
    "exits": { "aci": [[372, -115], [364, -60], [300, -42], [100, -45], [-150, -60], [-420, -140]] }
  }
}
```

It is a file of its own because `trogir.json` is written by a script. Until M133 a goal of kind `anchor` or `buoy` is treated as `point` by the code (it only has to be reached).

### 3.3 Where the code lives

`src/model` may not import from `src/app`, so the pure geometry is in the model and what reads `AppState` is in `src/app` (as `exerciseRun.ts` is).

| File | Milestone | What |
|---|---|---|
| `src/model/route.ts` | M130 (`around` M132) | `Point`, `bearing`, `distance`, `goPoint`, `waterOk`, `clearWay`, `legsBetween`, `around`; the goals file typed: `areaGoals(areaId?)`, `areaExits(areaId?)` |
| `src/app/goal.ts` | M130 | `GoalState`, `newGoal`, `replan`, `stepGoal`, `goalProblem`, `wayAhead` |
| `src/app/captainAdvice.ts` | M131, extended by M132, M133 | `adviseCaptain`, `sheetFor`, `reefFor`, `Advice` |
| `src/ui/goalPanel.ts` | M130 | the section *Sail to* |
| `src/render3d/goalWay.ts` | M130 | the dotted line and the flag |
| `src/ui/captainBubble.ts`, `src/ui/bubblePlace.ts` | M131 | the bubble; its place (pure) |
| `tests/goalLearner.ts` | M131 | the obedient learner (test helper) |

### 3.4 Common mistakes

- **Starboard tack's heading is `wind − θ`**, port tack's `wind + θ`.
- Degrees into `Math.sin`: every bearing is in degrees; convert once, inside `goPoint` and `legsBetween`.
- `atan2(east, north)`, not `atan2(y, x)`.
- In the real area `depthAt` never shows less than 4 m away from the shore, so the way is kept off the land by distance (`waterOk`), not by depth.
- `inPlace` and `reset` build a fresh state: a goal survives a change of place only because 4.2 copies it.
- At time-lapse one frame is many `reduce` calls: never use the frame's real time in `goal.ts` or `captainAdvice.ts`; use `next.rig.timeS − state.rig.timeS`.
- The advice needs its memory (`goal.memo`) for hysteresis: without the last advice's id the texts flicker.
- In irons going astern the rudder works the other way: hold it to the side the wind comes from (`twa ≥ 0` → starboard).

### 3.5 Sources

PT-20 to PT-26, PT-28, PT-31, PT-58, PT-84, PT-85 (built), and the new PT-86 and PT-87 ([PHYSICS_TRUTHS](PHYSICS_TRUTHS.md), "Goal rules"). The 50° and 155° courses are teaching choices inside PT-21 and PT-26.

## 4. Architecture

### 4.1 State

```ts
// src/app/goal.ts
export type GoalKind = 'point' | 'anchor' | 'buoy';
export interface GoalTarget { id: string | null; kind: GoalKind; eastM: number; northM: number } // id null: tapped on the map
export interface GoalLeg { from: Point; to: Point; kind: 'reach' | 'beat' | 'run' | 'motor'; way: number } // way: index in `way`
export interface GoalMemo { last: string | null; side: 1 | -1; calm: boolean; exit: number; out: boolean; tied: boolean; park: boolean; final: boolean; stop: boolean; digS: number; heldS: number }
export interface GoalState {
  target: GoalTarget;
  way: Point[];          // the corners round land, the target last; [] = no way
  legs: GoalLeg[];       // what is drawn and sailed; [] = no way
  leg: number;           // index of the leg being sailed
  windDeg: number; twsKn: number; planWindDeg: number;
  offS: number; checkS: number; hug: boolean; replans: number;
  done: boolean;
  memo: GoalMemo;
  advice: Advice | null; // added in M131, not in M130
}
```

An empty memo: `{ last: null, side: 1, calm: false, exit: 0, out: true, tied: false, park: false, final: false, stop: false, digS: 0, heldS: 0 }`.

`AppState.goal: GoalState | null` (default `null`). `Settings.showWay: { easy: boolean; realistic: boolean }`, default `{ easy: true, realistic: false }`. `Settings.captain: boolean`, default `true` (M131).

### 4.2 Actions and the step

- `{ type: 'setGoal'; target: { id: string } | { eastM: number; northM: number } | null }`. Ignored when `state.exercise !== null`, `isDinghy()`, `appMode` is not `easy` or `realistic`, the id is unknown, or `goalProblem(...)` is not null. In Held still it first applies `setBoatMode` `'sailing'`. `null` clears the goal.
- `{ type: 'setShowWay'; on: boolean }` sets the entry of the current `settings.ropesMode`. `{ type: 'setCaptain'; on: boolean }` (M131).
- **Step:** in `reduceUnlogged`, after `recordAlerts` and beside `stepExercise`: `if (action.type === 'step' && next.goal !== null && next.exercise === null && next.boat.mode === 'sailing') next = { ...next, goal: stepGoal(state, next) }` (only when the goal object changed).
- `inPlace` keeps the goal: `goal: state.goal === null ? null : newGoal(placedState, state.goal.target)`. `reset` clears it. Loading an exercise and `setAppMode` to `'learn'` or `'exercise'` clear it. `setBoatMode` `'held'` keeps it: the goal, flag and line stay and nothing moves on until she sails.

### 4.3 The link

| Key | Values | Written | Read |
|---|---|---|---|
| `go` | a goal id of the area, or `E,N` (the `POSITION_M` format, as `ax`) | while a goal is set | unknown id, land or off the map: ignored |
| `wy` | `0`, `1` | when `showWay` of the link's ropes mode is not that mode's default | anything else: ignored |
| `ca` | `0` (M131) | when `captain` is false | anything else: ignored |

A link sets the goal through a new `InitialOverrides.goal?: GoalTarget`; `initialState` ends with `newGoal(state, target)` when it is given (also with `held=1`, which stays Held still; also nearer than `arriveM`: the goal is then done at once). `go` is ignored when the link's mode is not Easy or Realistic, with an exercise, and on the dinghy (add the three keys to `DINGHY_IGNORED_KEYS`). Old links have none of them and open as before. `showWay` and `captain` are not remembered on the device.

### 4.4 How `stepGoal` and the advice fit together

One order for the whole part; each milestone fills in its lines. "Return" in 6.3's steps means "go on to line 7", except where line 1 says so.

1. dt ≤ 0 or `done`: return the goal as it is (its last advice, `arrived` or `parked`, stays; parked at anchor he goes on watching the anchor, 9.7b).
2. Smooth the wind (6.3 step 1).
3. `memo.calm` (M132): `replan` when it changes, but not while `memo.out` is false or `memo.park` is true (both `replan` when they end). `memo.tied` (M133).
4. While `memo.out` is false (M132): `memo.exit`, `leg`, `memo.out` (8.3); then line 7.
5. `memo.park` (M133); while true: `memo.digS`, `memo.final`, `memo.stop`, the approach's legs (9.2, 9.3); then line 7.
6. Arrival, the next leg, off the plan (6.3 steps 2–7).
7. `adviseCaptain` (M131). Advice `parked` sets `done: true` (M133).

`newGoal` ends with line 7 too, so a goal set while paused has its advice. `adviseCaptain` is pure: it returns the advice and changes only `memo.last` and `memo.side`; every other memo field is set in lines 3–5.

**`AdviceAct`:** a field that is absent means "leave it as it is", except `bow` and `stern`: absent means the thruster is let go (0), and `windlass`: absent means the button is let go (`off`). `steer` and `rudder` never come together.

**Helpers:** `at(s)` = `[s.boat.eastM, s.boat.northM]`; `norm` = `wrap360` of `src/model/angles.ts`; "main sheet" = `ctl_mainsheet`, "jib sheet" = `ctl_jib_sheet`, "main furl" = `ctl_main_furl`, "jib furl" = `ctl_jib_furl`; "the wind" in an `act` = `s.wind.dirDeg`, every heading through `norm`.

## 5. Milestones

| Milestone | What the owner sees | Rules | Depends on | Independent review | Issue |
|---|---|---|---|---|---|
| M130: A goal and the dotted line | Choose a goal from a list or on the map; flag, distance and dotted way in open water | PT-86 | — | **required** (shared state, step, URL) | #354 |
| M131: The captain's advice | The bubble beside the captain: steer, tack, gybe, trim, less sail | PT-86 (sailed), PT-22, PT-58, PT-84, PT-85 | M130 | **required** (teaches sailing) | #355 |
| M132: Round land and shallows | The way goes round land; engine in a calm and in narrow water; leaving the Trogir marina | — | M131 | **required** (routes past rocks, engine advice) | #356 |
| M133: Parking at anchor or on a buoy | Sails away, engine, slow down, anchor or buoy; sign-off of part A | PT-31, PT-87 | M132 | **required** (safety advice) | #357 |

**Browser checks.** One new live group, `m130`, on the test clock, for the whole part (no existing group covers a goal, the bubble or picking on the map); M131–M133 join it through `GROUP_ALIASES` and one `members(…)` list in `scripts/shots.mjs`. At most 120 s for all four together, and `tests/ciPlan.test.ts` holds it to that (issue #360): M130 and M131 take about 30 s, then at most 25 s each from M132 and M133. Each milestone writes the measured time of the whole group into `.github/ci-times.json`. Formulas, links and whole sails to a goal are unit tests.

## 6. M130: A goal and the dotted line

**Independent review: required** (new shared state, a change to the step, new URL keys).

PR title `M130: A goal and the dotted line`; `Closes #354`. `CI groups: all` (store, URL state, scene).

### 6.1 Files

- New: `content/areas/goals.json`, `src/model/route.ts`, `src/app/goal.ts`, `src/ui/goalPanel.ts`, `src/render3d/goalWay.ts`, `tests/route.test.ts`, `tests/goal.test.ts`, `scripts/shots-m130.mjs`.
- Changed: `content/boat/hanse508.json` (3.1), `src/model/boatProfile.ts` (`ADDED_KEYS`), `src/model/settings.ts` (`showWay`), `src/app/store.ts`, `src/app/urlState.ts`, `src/app/urlSync.ts` (writes when `goal.target` or `showWay` changes), `src/app/app.ts` (`menuLabels`), `src/ui/modes.ts`, `src/ui/consoleMenu.ts`, `src/ui/panel.ts`, `src/ui/mapView.ts`, `src/ui/miniMap.ts`, `src/render3d/scene.ts`, `src/render3d/sceneConfig.ts`, `content/registry/parts.json`, `content/lang/{en,de,no,ru}/{ui,glossary}.json`, `src/style.css`, `scripts/shots.mjs`, `scripts/budget.mjs` (only if a view passes its limit), `.github/ci-times.json`, `docs/CODE_MAP.md`.

### 6.2 Data

3.1 (the whole block) and 3.2.

### 6.3 Model

```ts
// src/model/route.ts      (C = boat.captain, read at call time)
export type Point = [number, number];
const RAD = Math.PI / 180;
export const bearing = (a: Point, b: Point) => { const d = Math.atan2(b[0] - a[0], b[1] - a[1]) / RAD; return (d + 360) % 360; };
export const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const goPoint = (from: Point, bearingDeg: number, m: number): Point =>
  [from[0] + m * Math.sin(bearingDeg * RAD), from[1] + m * Math.cos(bearingDeg * RAD)];

/** Water at least `clearM` from land, rocks and harbour walls. */
export function waterOk(e: number, n: number, clearM: number, areaData: AreaData = area): boolean {
  const real = areaData.real;
  if (real) {
    const b = real.sailBox;
    if (e < b.west + C.mapEdgeM || e > b.east - C.mapEdgeM || n < b.south + C.mapEdgeM || n > b.north - C.mapEdgeM) return false;
    const index = coastIndex(real);
    if (index.isLand(e, n) || index.nearestCoast(e, n, clearM) !== null) return false;
    return !rocksNear(real, e, n, Math.min(100, clearM)).some(([re, rn]) => Math.hypot(re - e, rn - n) < clearM);
  }
  const m = marinaOf(areaData).basin; // the whole made-up marina with its breakwater counts as closed
  if (e > m.west && e < m.east + clearM + 30 && n > m.south - clearM - 30 && n < m.north + 60) return false;
  if (bayOf(areaData).rocks.some((r) => Math.hypot(r.eastM - e, r.northM - n) < r.radiusM + clearM)) return false;
  return depthAt(e, n, areaData) >= bayOf(areaData).slope * clearM;
}
/** Every `sampleM` along the straight line (the start itself is not tested). */
export function clearWay(a: Point, b: Point, clearM: number, areaData: AreaData = area): boolean {
  const k = Math.max(1, Math.ceil(distance(a, b) / C.sampleM));
  for (let i = 1; i <= k; i += 1) {
    const t = i / k;
    if (!waterOk(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, clearM, areaData)) return false;
  }
  return true;
}
```

The goals file: `interface AreaGoal { id: string; kind: GoalKind; eastM: number; northM: number; place?: string }` (`GoalKind` is declared here and re-exported by `goal.ts`); `areaGoals(areaId = area.id): AreaGoal[]`, `areaExits(areaId = area.id): Record<string, Point[]>` (first used in M132); an area not in the file has none.

```ts
export interface Leg { to: Point; kind: 'reach' | 'beat' | 'run' | 'motor' }
/** The legs from `from` to `to` in this wind: one straight leg, or a zigzag at `upwindTwaDeg` / `downwindTwaDeg`. */
export function legsBetween(from: Point, to: Point, windDeg: number, tack: -1 | 0 | 1, areaData: AreaData = area): Leg[] {
  const d = distance(from, to);
  const abs = Math.abs(wrap180(windDeg - bearing(from, to)));
  if (abs >= C.upwindTwaDeg && abs <= C.downwindTwaDeg) return [{ to, kind: 'reach' }];
  const up = abs < C.upwindTwaDeg;
  const kind = up ? 'beat' : 'run';
  const theta = up ? C.upwindTwaDeg : C.downwindTwaDeg;
  const hs = windDeg - theta; // starboard tack
  const hp = windDeg + theta; // port tack
  const [s1, c1, s2, c2] = [Math.sin(hs * RAD), Math.cos(hs * RAD), Math.sin(hp * RAD), Math.cos(hp * RAD)];
  const E = to[0] - from[0], N = to[1] - from[1];
  const det = s1 * c2 - c1 * s2;
  const s = (E * c2 - N * s2) / det;  // metres on starboard tack
  const p = (s1 * N - c1 * E) / det;  // metres on port tack
  const first = tack !== 0 ? tack : s >= p ? 1 : -1;
  const longest = Math.max(s, p);
  const k0 = Math.max(1, Math.ceil(longest / Math.max(C.maxBoardM, d / C.boardsPerLeg)));
  for (const clearM of d > 800 ? [C.boardClearM] : [C.boardClearM, C.tightClearM]) {
    for (let k = k0; k === k0 || (longest / k >= C.minBoardM && (d <= 800 || k <= k0 + 3)); k += 1) {
      for (const f of [first, -first]) {
        const out: Leg[] = [];
        let at = from;
        let ok = true;
        for (let i = 0; i < k && ok; i += 1) {
          for (const side of [f, -f]) {
            const length = (side > 0 ? s : p) / k;
            if (length < 5) continue;
            let q = goPoint(at, side > 0 ? hs : hp, length);
            if (distance(q, to) < 8) q = to;
            if (!clearWay(at, q, clearM, areaData)) { ok = false; break; }
            out.push({ to: q, kind });
            at = q;
          }
        }
        if (ok && out.length > 0) { out[out.length - 1]!.to = to; return out; }
      }
    }
  }
  if (d > 800) { // no room for the long boards: the two halves on their own
    const mid: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    return [...legsBetween(from, mid, windDeg, tack, areaData), ...legsBetween(mid, to, windDeg, 0, areaData)];
  }
  return [{ to, kind: 'motor' }]; // too narrow to zigzag
}
```

The `800` in the last block is `maxBoardM`: write it so. `src/app/goal.ts`:

```ts
/** M130: straight there, or no way. M132 replaces the body by `around(from, to)`. */
const findWay = (from: Point, to: Point): Point[] => (clearWay(from, to, C.boardClearM) ? [to] : []);
const headingTack = (s: AppState, windDeg: number) =>
  s.boat.speedMps > 1 ? (Math.sign(wrap180(windDeg - s.boat.headingDeg)) as -1 | 0 | 1) : 0;

export function newGoal(s: AppState, target: GoalTarget): GoalState // windDeg, twsKn from s.wind; memo empty; then replan
export function replan(s: AppState, g: GoalState): GoalState {
  const at: Point = [s.boat.eastM, s.boat.northM];
  const next = g.way[0];
  const way = next && clearWay(at, next, C.boardClearM) ? g.way : findWay(at, [g.target.eastM, g.target.northM]);
  const legs: GoalLeg[] = [];
  let from = at;
  way.forEach((corner, i) => {
    for (const l of legsBetween(from, corner, g.windDeg, i === 0 ? headingTack(s, g.windDeg) : 0)) {
      legs.push({ ...l, from, way: i });
      from = l.to;
    }
  });
  return { ...g, way, legs, leg: 0, planWindDeg: g.windDeg, offS: 0, checkS: 0, hug: false };
}

export function stepGoal(prev: AppState, s: AppState): GoalState | null  // returns s.goal advanced by dt = s.rig.timeS − prev.rig.timeS
```

`stepGoal`, in this order (`g` = `s.goal`; dt ≤ 0 or `g.done`: return `g` unchanged):

1. Smooth the wind: `a = min(1, dt / windLagS)`; `windDeg += a · wrap180(s.wind.dirDeg − windDeg)` (kept in [0, 360)); `twsKn += a · (s.wind.twsKn − twsKn)`.
2. Arrived: distance to the target < `arriveM` → `done: true`. Return.
3. No legs: count `checkS`; every 5 s try `replan`. Return.
4. With the leg `l`, its bearing `b` and length `L`, and the boat's offset `(x, y)` from `l.from`: `along = x·sin b + y·cos b`, `cross = x·cos b − y·sin b`. If `along ≥ L − max(0, speedMps · passLeadS)` or the distance to `l.to` < `passM`, and there is a next leg: `leg + 1`, `offS: 0`. When the next leg's `way` differs, drop the passed corner: `way.slice(1)` and `way − 1` on every leg. Return.
5. `checkS += dt`; when > 2: reset it and set `hug` = `l.kind !== 'motor' && distance(at, l.to) > 40 && !clearWay(at, l.to, hugClearM)`.
6. `twaTo = |wrap180(windDeg − bearing(at, l.to))|`. Off the plan when any holds: `hug`; `|cross| > replanCrossM`; `|wrap180(windDeg − planWindDeg)| > replanWindDeg`; `l.kind !== 'motor'` and distance to `l.to` > 60 and (`twaTo < upwindTwaDeg − replanAngleDeg` or `twaTo > downwindTwaDeg + replanAngleDeg + 4`).
7. Off: `offS += dt`, else `offS = 0`. `offS > replanAfterS` → `replan`, `replans + 1`.

`goalProblem(s, eastM, northM): 'land' | 'near' | null`: `waterOk(…, tightClearM)` false → `'land'` (off the map too); nearer than `arriveM` → `'near'`. `turnsLeft(g)`: how often the sign of `wrap180(windDeg − bearing(from, to))` changes from the current leg to the last. `wayAhead(s): Point[]`: `[]` without legs; else the boat's foot on the current leg (`along` clamped to 0 … L), then the end of the current leg and of every later leg. Both maps and the 3D line draw this.

### 6.4 Store and URL

4.1–4.3 without `captain`, `ca` and `advice`.

### 6.5 UI: the section *Sail to* (`goalPanel.ts`)

- `SECTION_IDS` gets `'goal'` after `'mode'`; `TAB_OF.goal = 'mode'` (it stands under the mode picker on a phone's Mode tab); `SECTION_TITLES.goal = 'goal.label'`; `consolePlace('goal')` = `{ drawer: 'goal' }`; `DrawerId` and `menuLabels` get `goal` (`menu.goal`); `MENU_ORDER` = `['exercises', 'goal', 'learn', 'sails', 'place', 'status']`; every `MODE_LAYOUTS` order and `IN_PLACE_ORDER` get `'goal'` right after `'mode'`.
- `sectionAvailable('goal')`: `!isDinghy()` and `appMode` is `easy` or `realistic` (add the case; the exercise rule above it is unchanged).
- Content, from the top (`data-testid`): a hint `goal.hint`; one button per goal of the area (`goal-<id>`, full width, 44 px, name left, distance right as `goal.distance`; the chosen one `aria-pressed="true"`); a button *Choose on the map* (`goal-map`): opens the map (`setCameraPreset` `map`), starts picking, and on a phone lowers the sheet to its peek (as the welcome card does in `app.ts`); a status line (`goal-status`); a checkbox row *Show the way* (`goal-show-way`, like `place.berthArrow`); a button *Stop sailing there* (`goal-stop`), shown while a goal is set.
- Status line: no goal `goal.status.none`; no way `goal.status.noWay`; under way `goal.status.sail` with the distance and tacks left; done `goal.status.done`. Distances: straight from the boat to the target, in nautical miles with one decimal from 0.5 nm (926 m), below that in metres rounded to 10. Turns: `turnsLeft`; 0 leaves that part out (`goal.status.straight`).
- Style: the look of the Location section (`placePanel.ts`): white surface, `--line` borders, `--accent` for the pressed button. No cards with shadows, no icons, no gradients.

**The big map** (`mapView.ts`):

- `ZOOM_LEVELS` becomes `[0.1, 0.2, 0.5, 1, 2, 4, 8, 16, 32, 64]`. At more than 8 m per pixel the depth cells are not drawn: land is filled in the colour the depth cells use for land, from the coast rings in the real area and from `bay.coast` in the practice waters; the coast line, marina and buoys are drawn as now. `MAP.scaleBarMetres` gets 2000, 5000 and 10000. Measure one redraw at 32 m/px on the phone viewport and give it in the PR; over 50 ms, draw every second ring vertex there.
- **Slide the map:** one finger or the mouse moves the map's centre (pointer events, 8 px before it counts as a slide; a slide is not a tap). The offset from the boat is view state of the map only: not in the store, zero again when the map opens and after *Back to the boat* (`map-recentre`, `map.recentre`, shown while the offset is not zero, bottom centre above the hint). `MapViewport.centreEastM/NorthM` take the offset. **The boat is then not at `centreXPx/YPx`:** everything `mapView.ts` places there because the boat is there (the hull, the apparent arrow, the no-go wedge, the point-of-sail ring, `mapLayout`, `pointLabels`, `ringRoom`, the boat's ellipse in `pickMap`) must take `mapToScreen(boat.eastM, boat.northM, view)` instead: add `boatXPx`, `boatYPx` to `MapViewport` once and use them there. With no offset they equal the centre, so older pictures and tests stay the same.
- **Wiring:** `MapView` gets `pickGoal(): void` (starts picking). `goalPanel` cannot see the map, so `createGoalPanel(store, onPickOnMap)` takes a callback that `createPanel` passes through and `app.ts` fills with `() => map?.pickGoal()` (the panel is built before the map, so the callback reads the variable when it is tapped). Without 3D there is no map and the tap does nothing, as for the other map buttons.
- **Picking:** a button *Sail here…* (`map-goal-pick`, `aria-pressed`), at the top centre, only when the section is available. While pressed the hint reads `map.goal.hint` and the next tap on the canvas calls `goalProblem`: null → `setGoal` with the point rounded to 0.1 m and picking ends; `'land'` / `'near'` → the hint reads `map.goal.land` / `map.goal.near` for 4 s and picking stays. New `screenToMap(x, y, view): Point`, the inverse of `mapToScreen`.
- **Drawing** (new step `'goal'` after `'exerciseTarget'` in `drawMap`, and in `drawMiniMap`): the way as round dots (`setLineDash([0, 7])`, `lineCap: 'round'`, 4 px wide on the map; `[0, 5]`, 3 px on the mini-map), colour `COLOURS.goal` `#ffd400` over the same line 2 px wider in `#17222b` at 60 %; the goal as a filled circle, radius 6 px (mini-map 4 px), same colours, with its name on the big map (label of the existing kind). On the mini-map a goal outside it is a triangle on the rim in its direction. The way only when `showWay` is on for the ropes mode; the goal always. `pickMap` returns `env_goal` within 14 px of the goal, after the hull and before the buoys. The rim triangle: 10 px long, its tip 4 px inside the rim.

### 6.6 3D (`goalWay.ts`, wired like `exerciseTarget`)

```ts
export interface GoalWayView { object: THREE.Group; update(state: AppState, heightAt: (dE: number, dN: number) => number): void }
```

`SCENE.goal = { colour: '#ffd400', opacity: 0.9, dotRadiusM: 0.45, dotPerM: 0.004, spacingM: 6, spacingFromM: 100, maxDots: 400, toM: 1000, aboveM: 0.15, flagToM: 3000, poleM: 7, flagM: [2.4, 1.5], ringM: 5, ringTubeM: 0.15, poleRadiusM: 0.08, doneColour: '#2e9e5b' }`.

- **Dots:** one `InstancedMesh` of flat circles (12 segments, `MeshBasicMaterial`, transparent, `depthWrite: false`, no shadow). They stand still on the map: on each leg at every multiple of `spacingM` from the leg's start. A dot at distance `d` from the boat is drawn when its number is a multiple of `2^k`, `k = max(0, floor(log2(d / spacingFromM)))`, with radius `max(dotRadiusM, d · dotPerM)`; none before the boat's foot on the current leg, beyond `toM`, or past `maxDots`. Height: `heightAt(ΔE, ΔN) + aboveM`. Shown when `showWay` is on and the goal is not done.
- **Flag:** a pole (`poleRadiusM`), a flat flag at its top and a ring on the water (`ringM` = its radius, `ringTubeM` = the tube's), all in `colour`, at the target, floating like the practice buoys; scaled by `max(1, min(8, d / 150))`; to `flagToM`; all three in `doneColour` when done.
- Both carry `partId` `env_goal_way` and `env_goal`. Two extra draw calls for the flag's merged geometry and the dots: `npm run shots` with `SHOTS_ONLY=budget` must stay within `BUDGET` without raising it.

### 6.7 Strings and registry

Registry (`parts.json`, as `env_exercise_target`): `env_goal` and `env_goal_way`, `kind: "environment"`, `phase: 130`, `group: "sailing"`, `boats: ["hanse508"]`, `status: "draft"`, `sources: []`, `related`: each other and `term_no_go_zone`. Glossary:

| Id | name | short | what |
|---|---|---|---|
| `env_goal` | Goal flag | The place you chose to sail to. | Not on the real water: it is the app's way of showing your goal. It turns green when you are there. |
| `env_goal_way` | The way to the goal | A dotted line on the water: a way a yacht can really sail. | A yacht cannot sail straight into the wind, so towards the wind the line is a zigzag: each part about 50° off the wind. Straight downwind it also bends a little, so that the boom does not swing across by accident. It is drawn again when the wind turns or you leave it. |

| Key | English |
|---|---|
| `goal.label`, `menu.goal` | Sail to |
| `goal.hint` | Choose where to sail. The dotted line on the water shows a way a yacht can really sail. |
| `goal.adriatic.sea` / `.offshore` / `.bay-anchor` / `.bay-buoy` | Out at sea, north / Out at sea, south-east / The bay: anchor / The bay: mooring buoy |
| `goal.trogir.saldun` / `.necujam` / `.channel` / `.split` | Saldun bay (Čiovo) / Nečujam bay (Šolta) / Split channel / Off Split |
| `goal.tapped` | Your point |
| `goal.distance.nm` / `goal.distance.m` | {nm} nm / {m} m |
| `goal.onMap` | Choose on the map |
| `goal.showWay` | Show the way |
| `goal.stop` | Stop sailing there |
| `goal.status.none` | No goal yet. |
| `goal.status.noWay` | Land is in the way. The dotted line cannot go round it yet: sail to where you can see the goal, or choose another. |
| `goal.status.sail` | {name}: {distance} to go. Turns through the wind on the way: {turns}. |
| `goal.status.straight` | {name}: {distance} to go. |
| `goal.status.done` | You are there: {name}. |
| `map.goal.pick` | Sail here… |
| `map.goal.hint` | Tap the water where you want to go. |
| `map.goal.land` | Too close to land, a rock or the edge of the map. Tap open water. |
| `map.goal.near` | You are already there. Tap further away. |
| `map.recentre` | Back to the boat |

`goal.distance` in this section means the two `goal.distance.*` keys.

### 6.8 Tests

`tests/route.test.ts` (practice waters, wind in degrees, points within 1 m):

- `PT-86: to a goal upwind the way is a zigzag about 50° off the wind`: `legsBetween([0,0],[0,1000],0,1)` = beat to (−596, 500), beat to (0, 1000); with tack −1 the first point is (596, 500); `[0,3000]`, tack 1: six legs, the first to (−596, 500); every leg's |TWA| is 50 ± 1.
- `[500,1000]`, wind 0, tack 0: beats to (423, 355), (250, 500), (673, 855), (500, 1000). `[1000,0]`: one `reach`. Wind 180, `[0,1000]`, tack 1: runs to (233, 500), (0, 1000).
- `waterOk`: (0, 0, 25) true; (−1360, 100, 25) true; (0, 1470, 25) false; (−1565, 10, 60) true; (−1480, −60, 25) false. In the real area every goal of `goals.json` passes with 60 m.

`tests/goal.test.ts` (the store):

- `setGoal` by id and by point; refused on land, too near, with an exercise loaded, on the dinghy; Held still becomes Sailing; `goToPlace` keeps it; `reset` and `setAppMode` `'learn'` clear it.
- `stepGoal`: (states made by hand: the store's state with `rig.timeS` raised by 0.1 and the boat put on its leg each time) a wind turned by 30° gives one new plan within 60 s of app time and none by 5°; a boat put 100 m beside its leg replans after 6–9 s; past the leg's end `leg` rises; within 50 m `done` is true and stays so; paused: the same object.
- Link: `?go=sea`, `?go=300.0,1100.0`, `?go=nowhere`, `?go=0,1470` (ignored), `&wy=0`, round trips; an old link has none of the keys.

### 6.9 Browser checks (`scripts/shots-m130.mjs`, new group `m130`, test clock)

Scenes: `goal-upwind` `?wd=0&ws=12&hdg=50&go=sea` (phone and wide); `goal-map` `?wd=0&ws=12&hdg=50&go=sea&cam=map`; `goal-trogir-map` `?ar=trogir&pe=-420&pn=-140&hdg=250&go=saldun&cam=map`.

Live, on the phone page with touch, from `?wd=0&ws=12&hdg=50` (with `&cam=map` for 3 and 4; tap points after three zoom-outs, at 1 m/px: 100 px above the boat is water; for land `?pl=bay&cam=map`, 150 px left of and 200 px above the boat): (1) Mode tab → *Out at sea, north*: `goal-status` shows a distance and turns, the address gets `go=sea`; (2) *Show the way* off and on changes `wy`; (3) *Choose on the map* → a finger tap on water: a goal is set, picking ends; a tap on land shows `map.goal.land`; (4) a one-finger slide moves the map and shows *Back to the boat*, which hides after the tap; (5) in Realistic `goal-show-way` is off. On the computer page: the menu item opens the drawer.

**Since 2026-12-23** (2.1) the scenes and the finger checks above run at the foldable size, not on the phone page: (1) and (5) through the menu's *Sail to* drawer.

### 6.10 Older checks and tests this milestone changes

- `tests/map.test.ts:186`: the zoom list. `tests/modes.test.ts`: line 58 (sections outside *controls*: add `goal`), the in-place order at 176, and `sectionAvailable` cases. `tests/consoleLayout.test.ts:7` and `:43`: `goal`. `scripts/shots-m119.mjs:106`: `menu-goal` first. `tests/exercises`/`glossary` counts of registry ids: run the unit tests and `grep` for the number they name.
- `src/ui/exercisePanel.ts` lists the sections an exercise hides: leave *Sail to* out of that note, and check its test. `grep -n "map-hint\|map.hint" scripts/shots-m*.mjs`: the hint's text changes only while picking.
- PR #353 (a button that hides the console) may be merged first: then the drawer must also open with the console hidden; add nothing else for it.

### 6.10a Decided in the M130 PR (recommended; merging accepts it)

- **The view does not turn by itself.** In the Port view on a phone the way lies past the bow, outside the picture: the learner turns the view, or sees it on the mini-map. The checklist line says so.
- **Phone, Mode tab:** the mode picker and *Sail to* are both open and the tab scrolls as one page; *Sail to* does not fold there (`sharesTab` in `modes.ts`).
- **On the map** the way disappears when the goal is reached, as in 3D, and the goal turns green. The names and the apparent-wind text are kept inside the sides of the map only while the boat is on it. After a goal is picked the map's hint stays away until the map opens again.
- **Sail here… on a phone** stands at the right edge under North up / Boat up, not at the top centre: with the sheet at half height it covered the map just ahead of the boat.
- **`legsBetween` stops at the goal:** a leg moved onto the goal (closer than 8 m) was followed by one of 0 m, which counted as a turn (review of the PR).
- **Tapping** the flag or a dot in the 3D view opens its entry, as a tap on the goal on the map does.
- **The dots are drawn after the water** (`renderOrder` 2): the water is see-through and would cover them.
- **The console menu** has five items while sailing freely; where room is short its buttons go down to 24 px (28 before), so *Status* still shows.
- **One redraw of the map** at 32 m per pixel on the phone page takes 1 to 2 ms of script, so every ring vertex is drawn.

### 6.11 Done when / not in this milestone

Done when the checks of 6.8 and 6.9 and `npm run check` pass and the phone checklist works. Not here: advice, the bubble, ways round land, engine, parking.

## 7. M131: The captain's advice

**Independent review: required** (it teaches how to steer, tack, gybe, trim and reduce sail).

PR title `M131: The captain's advice`; `Closes #355`. `CI groups: all` (store, URL state, scene).

### 7.1 Files

- New: `src/app/captainAdvice.ts`, `src/ui/captainBubble.ts`, `src/ui/bubblePlace.ts`, `tests/goalLearner.ts`, `tests/captainAdvice.test.ts`, `tests/bubblePlace.test.ts`, `scripts/shots-m131.mjs`.
- Changed: `src/app/goal.ts` (calls the advice), `src/app/store.ts` and `src/model/settings.ts` (`captain`), `src/app/urlState.ts` (`ca`), `src/app/app.ts` (creates and updates the bubble as `labels3d`), `src/ui/goalPanel.ts` (the switch), `src/ui/labels3d.ts` (`BLOCKING`), `src/render3d/scene.ts` (`captainPoint`), `content/lang/{en,de,no,ru}/ui.json`, `src/style.css`, `scripts/shots.mjs`, `scripts/ci-plan.mjs` (`m131: 'm130'`), `.github/ci-times.json`, `docs/CODE_MAP.md`.

### 7.2 What the advice is

```ts
export interface AdviceAct { // what the instruction asks for, as data: the tests' learner does it; the text says it
  steer?: number;                         // hold this heading, degrees
  rudder?: number;                        // hold the wheel here
  controls?: Partial<Record<ControlId, number>>;
}
export interface Advice { id: AdviceId; act: AdviceAct; params: Record<string, number | string>; urgent: boolean }
export function adviseCaptain(s: AppState, g: GoalState): { advice: Advice; memo: GoalMemo }
```

`stepGoal` and `newGoal` call it as 4.4 says and store both. When id, act and params are unchanged the old `advice` object is kept. `AdviceId` is the element type of an exported `ADVICE_IDS` array (`as const`), which the string test walks.

### 7.3 The rules, in order (first that applies wins)

```ts
const lerp = (rows: number[][], x: number, col: number) => /* linear between rows by column 0, clamped at both ends */;
const to5 = (x: number) => Math.round(x / 5) * 5;
export const sheetFor = (twa: number, twsKn: number, jibFurlPct: number) => {
  const a = Math.abs(twa);
  const ease = twsKn >= C.strongWindKn && a < 100 ? C.strongMainEasePct : 0;
  return { main: to5(lerp(C.sheets, a, 1) + ease), jib: Math.min(jibFurlPct < 90 ? C.rolledJibMaxPct : 100, to5(lerp(C.sheets, a, 2))) };
};
/** `mainNow`: the main's furl; a reef taken is kept until the wind is `reefBackKn` below its row. */
export const reefFor = (twsKn: number, mainNow: number) => {
  let r = C.reef[0]!;
  for (const x of C.reef) if (twsKn >= x[0]! - (mainNow <= x[1]! && x[0]! > 0 ? C.reefBackKn : 0)) r = x;
  return { main: r[1]!, jib: r[2]! };
};
/** The heading that follows the plan: to the leg's end, never closer to the wind than 48°, nor deeper than 160°. */
function wantHeading(s: AppState, g: GoalState): number {
  const l = g.legs[g.leg]!;
  const b = bearing(at(s), l.to);
  if (l.kind === 'motor') return b; // M131: leave this line out; M132 adds it with the engine
  const twa = wrap180(g.windDeg - b), a = Math.abs(twa);
  const side = l.kind === 'reach' || l.kind === 'motor' ? Math.sign(twa) || 1 : Math.sign(wrap180(g.windDeg - bearing(l.from, l.to)));
  if (a < C.upwindTwaDeg - 2) return norm(g.windDeg - side * (C.upwindTwaDeg - 2));
  if (a > C.downwindTwaDeg + 5) return norm(g.windDeg - side * (C.downwindTwaDeg + 5));
  return b;
}
```

With `c = s.controls`, `v` = speed through the water in kn (`mpsToKn(s.boat.speedMps)`), `twa = wrap180(s.wind.dirDeg − heading)`, `abs = |twa|`, `want = wantHeading`, `err = wrap180(want − heading)`, `wantTwa = wrap180(s.wind.dirDeg − want)`, `last = g.memo.last`, `reef = reefFor(g.twsKn, c.ctl_main_furl)`, `tackMin = g.twsKn < C.tackMinKn.lightBelowKn ? C.tackMinKn.light : C.tackMinKn.normal`:

| # | Id | When | `act` |
|---|---|---|---|
| 1 | `arrived` | `g.done` | — |
| 2 | `noWay` | `g.legs` is empty | — |
| 3 | `irons` | (`v < 1` and `abs < 35`) or (`last` is `irons` and `abs < 45` and `v < 2`). `side`: kept while `last` is `irons`, else `twa ≥ 0 ? 1 : −1` | `rudder: side · 30`, main sheet 60, jib sheet 60 |
| 4 | `fallOff` | `last` is `irons` or `fallOff`, and `v < tackMin` | sheets `sheetFor(65, g.twsKn, c.ctl_jib_furl)`; `v < 0.2` (kn): `rudder: 0`; else `steer: wind − sign(twa) · 65` |
| 5 | `steerLand` | `speedMps > 0.5`; the straight line along `headingDeg`, `max(landAheadMinM, speedMps · landAheadS)` long, is not `clearWay` with `landAheadClearM`; `|err| > steerOnDeg`; `sign(wantTwa) = sign(twa)` | `steer: want` |
| 6 | `reefMain` | `c.ctl_main_furl > reef.main + 8` | main furl `reef.main` |
| 7 | `easeJibToRoll`, `reefJib` | `c.ctl_jib_furl > reef.jib + 8`; jib sheet < 95: the first, else the second | jib sheet 100; jib furl `reef.jib` |
| 8 | steering, below | `|err| > (last is steer, meet, tack or gybe ? steerOffDeg : steerOnDeg)` | |
| 9 | `mainOut` | `c.ctl_main_furl < reef.main − 20` | main furl `reef.main` |
| 10 | `jibOut` | `c.ctl_jib_furl < reef.jib − 20` | jib furl `reef.jib`, jib sheet 30 |
| 11 | `easeMain`, `trimMain` | the main sheet is further than 12 (3 while `last` is one of the two) from `sheetFor(wantTwa, g.twsKn, c.ctl_jib_furl).main`; below it: ease | main sheet = target |
| 12 | `easeJib`, `trimJib` | the same with 20 (3) and the jib sheet | jib sheet = target |
| 13 | `good` | — | `steer: want` |

The **steering ids** are `steer`, `meet`, `tack`, `gybe`. Row 8: `cross` = `sign(wantTwa) ≠ sign(twa)` and `|err| > steerOnDeg`; then `via` = `abs + |wantTwa| < 180 ? 'tack' : 'gybe'`, without `cross` none.
- `via` is `gybe` and the main sheet > 15: `gybePrepare`, main sheet 5.
- `via` is `tack`, `v < tackMin`, `abs > 38` and `last` not a steering id: `gainSpeed`, `steer: wind − sign(twa) · 65`.
- Autopilot off, `last` a steering id, `|rudder| > 3`, the boat turning towards `want` and `|err| < 3 · |yawRateDegS|`: `meet`, `steer: want`.
- Else `via ?? 'steer'`, `steer: want`.

`params`: `side` = `port` or `starboard` (the way to turn: the sign of `err`, for `irons` of `side`), `deg` = `|err|` to the nearest 5 (at least 5), `hdg` = the wanted heading to the nearest 5 as three digits, `pct` = the target of a sail setting, `turn` and `min` for `good` (below). To keep the text calm, `side`, `deg` and `hdg` stay as shown while the id is the same, until the new rounded `deg` differs from the shown one by 10 or more or `side` changes; then all three are taken anew. `urgent`: `irons`, `steerLand`, `tack`, `gybe`, `reefMain`, `easeJibToRoll`, `reefJib`.

`good`: `min` = minutes to the leg's end at `max(0.5, speedMps)` m/s, rounded, at most 99 (under 1: `0`). `turn`: `goal` on the last leg; else with `a` and `b` = `wrap180(g.windDeg − bearing(from, to))` of this leg and the next: same sign → `turn`; else `|a| + |b| < 180` → `tack`, else `gybe`.

**A `motor` leg** (narrow water) can already occur here; until M132 the captain steers along it like a `reach`, and `wantHeading` is then clamped at 48° from the wind for it too (M132 takes this out).

### 7.4 Store and URL

`Settings.captain`, `setCaptain`, `ca=0` (4.2, 4.3). With `captain` off the advice is still worked out (it is cheap) and the bubble hidden.

### 7.5 The bubble (`captainBubble.ts`, `bubblePlace.ts`)

**Owner: the bubble is near the captain, as if he were talking.** It may overlap the yacht a little, never a control.

- `createCaptainBubble(view, store, scene)`: a `button.captain-bubble` (`data-testid="captain-bubble"`) in the 3D view, over the canvas and under every control (`z-index: 2`; `.helm-views` has 3, `.view-bottom` 8), with the instruction (`captain-text`, 16 px, semibold), the reason (`captain-why`, 14 px, `--muted`), the goal line (`captain-goal`, 14 px: name · distance, by the exported `goalName` and `goalDistance` of `goalPanel.ts`) and a tail (`span.captain-tail`). Width `min(260px, 100vw − 24px)`, on the console 300 px; height by content, at least 44 px. White `--surface`, 1 px `--line`, radius 14 px, the info card's shadow, a 12 px triangle tail of the same white and border. No portrait, no icon, no gradient, no typing effect.
- **A tap folds it** to the instruction alone (tail stays) and back; `aria-expanded`. Not remembered. A second, visually hidden `aria-live="polite"` element beside the button holds a copy of the instruction, so a screen reader hears each new one once. The button's `aria-label` is `captain.label` + ": " + the instruction.
- **Shown** when `goal` is set, `captain` is on, no exercise, and the boat is `sailing`. Paused: it stays.
- **Calm text:** a new text replaces the old one when it has been up for 2.5 s of real time, at once when the new advice is `urgent` or the old one was `good`.
- **Realistic ropes:** the instruction without its per cent sentence (7.6); in Easy with it.

`captainPoint(): { x: number; y: number; midX: number } | null` on `SceneView`: the captain's feet (`captainLast.placement.feet`) raised by 1.95 m, through `holder.matrixWorld` and the camera, in CSS pixels of the view as `labelPoints` does; `midX` = the screen x of the point `[boat.rig.mast.x, deck height, 0]` projected the same way (the mast's x as `boat/rig.ts` reads it). Null when he is hidden (`captainLast.hidden`), behind the camera, outside the canvas, or the preset is `map`.

`placeBubble(input): { kind: 'above' | 'left' | 'right' | 'docked'; x: number; y: number; tail: 'bottom' | 'left' | 'right' | null; tailAt: number }` (pure), with `last` (the kind chosen last: `above`, `left`, `right`, `docked` or null; the function returns the new one as `kind`), `size` (bubble), `view` (width, height), `blocked` (rectangles, each grown by 6 px), `top` and `bottom` (the free height), `head` (`captainPoint`):

1. Head known. `away = head.x ≥ head.midX ? 1 : −1` (away from the sails). **Above:** `y = head.y − height − 20`, `x = head.x − width / 2 + away · (width / 2 − 28)` clamped to 8 … view width − width − 8, tail `bottom` at `head.x − x` (outside 18 … width − 18 this candidate is out).
2. **Beside:** `y = head.y − height / 2` clamped to top … bottom − height, `x = head.x + 20` (`away` 1, tail `left`) or `head.x − 20 − width` (tail `right`); then the other side. `tailAt` = `head.y − y`, kept within 18 … height − 18.
3. The first of these that lies inside `top` … `bottom` and the view and touches no blocked rectangle wins. The kind chosen last is tried first, so the bubble does not jump.
4. None, or no head: **docked**, no tail: centred, `y` from `top` downwards in 8 px steps to the first free place; none free: `y = top`. `tailAt` 0.

`top` = the lower edge of `.view-top` (phone) or `--top-chips-bottom` (console), + 8; `bottom` = the upper edge of `.view-bottom` (phone) or of the console band, − 8 (with the band hidden by the chip or C, PR #353: the upper edge of `.view-bottom`; a hidden band measures 0, so ask `ConsoleView.shown()`). `blocked`: `BLOCKING` of `labels3d.ts` (export it, and add `.captain-bubble:not([hidden])` for the labels, `.step-card:not([hidden])`, `.console-drawer:not([hidden])`, `.console-menu`, `.map-wind-box`, `.map-orient-group`, `.map-goal-pick`, `.map-recentre`, `.helm-views`, `.instrument-strip`, `.conditions-widget`, `.top-right`; check each class with `grep` in `src/ui` and use the element's real class), without the bubble itself, measured every 300 ms as there. The position is moved with `transform` each frame; `placeBubble` runs again when the head has moved 6 px or more since the last placement, or the bubble's size, `top`, `bottom` or a blocked rectangle has changed; the bubble then eases there with a time constant of 0.12 s (at once with reduced motion).

### 7.6 Strings

`captain.<id>` is the instruction, `captain.<id>.why` the reason. `{side}` = `captain.side.port` "port (left)" / `captain.side.starboard` "starboard (right)".

| Id | Instruction | Reason |
|---|---|---|
| `arrived` | You are there. Well done! | Choose the next goal under Sail to. |
| `noWay` | I see no way there. | Land is in between. Choose another goal, or sail to where you can see it. |
| `irons` | Turn the wheel to {side} and hold it. Let both sheets out. | She has stopped with her bow in the wind. Drifting back, the wheel turns her away from it. |
| `fallOff` | Pull the sheets in again and let her gain speed. | She is out of the wind's eye. The rudder needs speed to work. |
| `steerLand` | Turn {deg}° to {side} now, to {hdg}°. | Land or a rock is ahead. |
| `reefMain` | Roll some of the mainsail away. | It blows hard: with less sail she leans less and is easier to steer. |
| `easeJibToRoll` | Let the jib sheet right out. | A sail full of wind cannot be rolled up. |
| `reefJib` | Now roll part of the jib away. | Both sails smaller keeps her in balance. |
| `gybePrepare` | Pull the main sheet in. We are about to gybe. | The boom will swing across. With the sheet in it moves only a little. |
| `gybe` | Gybe: turn the stern through the wind, {side}, to {hdg}°. | The goal is on the other side of the wind. |
| `tack` | Tack: turn the bow through the wind, {side}, to {hdg}°. | We zigzag towards the wind. The jib crosses by itself. |
| `gainSpeed` | Turn a little away from the wind first. | Too slow to tack: she would stop halfway. |
| `steer` | Turn {deg}° to {side}, to {hdg}°. | That is the way along the dotted line. |
| `meet` | Bring the wheel back to the middle. | She keeps turning for a moment. |
| `mainOut` | Roll the mainsail out. | We need sail to move. |
| `jibOut` | Roll the jib out. | Both sails together pull best. |
| `easeMain` | Let the main sheet out. | The wind comes from further back now. |
| `trimMain` | Pull the main sheet in. | The closer to the wind we sail, the flatter the sail. |
| `easeJib` | Let the jib sheet out. | The jib should just stop flapping, no tighter. |
| `trimJib` | Pull the jib sheet in. | A loose jib flaps and does not pull. |
| `good` | Good. Hold this course. | by `turn`: `captain.good.tack` "Next: tack in about {min} min." · `.gybe` "Next: gybe in about {min} min." · `.turn` "Next: a small turn in about {min} min." · `.goal` "Straight to the goal, about {min} min." With `min` 0: `captain.good.soon.tack` "We tack in a moment." · `.soon.gybe` "We gybe in a moment." · `.soon.turn` "A small turn in a moment." · `.soon.goal` "Almost there." |

Added to the instruction in Easy ropes for `reefMain`, `reefJib`, `mainOut`, `jibOut`: `captain.setOut` " Set it to about {pct} % out."; for `gybePrepare`, `easeMain`, `trimMain`, `easeJib`, `trimJib`: `captain.setSheet` " Set it to about {pct} %." With the autopilot on (`heading` or `wind`), `steer`, `steerLand` and `gainSpeed` end with `captain.byAutopilot` " Use the autopilot's buttons." Section *Sail to*: `goal.captain` "Advice from the captain" (checkbox `goal-captain`, under *Show the way*). `captain.label` "The captain says" (the button's `aria-label` prefix). `goal.status.noWay` stays.

### 7.7 Tests

`tests/goalLearner.ts`: `sailToGoal(link, target, { maxS, readS = 2 })` runs the store in steps of 0.1 s. A new advice id is read for `readS` seconds before it is done; until then the learner goes on with the last one. `act.steer` is held by hand: `rudder = round(clamp(1.2 · wrap180(steer − heading) − 2.5 · yawRateDegS, −30, 30))`, also after the advice has changed to a sail setting; `act.rudder` as it is; each control moves by at most 2.5 per step towards its target. `target`: a goal id or a point (then `setGoal` by point). It returns `{ done, seconds, planM (length of the first plan's legs), replans, ids (how often each id became the advice), maxHeelDeg, minDepthM, bumps }` (`bumps`: `contact.reports` whose `obstacleId` is not `fender`).

`tests/captainAdvice.test.ts`, target the point (300, 1300) from (0, 0), sea default, wind and heading in the link, all `done`, no bumps:

| Link | Prototype | Band |
|---|---|---|
| `PT-86` upwind `?wd=0&ws=12&hdg=60` | 736 s, 3 tacks | ≤ 900 s, 2–5 `tack` |
| `?wd=0&ws=6&hdg=60` | 1,118 s, 3 tacks | ≤ 1,400 s |
| `?wd=40&ws=12&hdg=60` (starts head to wind) | 833 s | ≤ 1,050 s, `irons` seen |
| `PT-85` `?wd=0&ws=20&hdg=60` | 712 s, heel 31° | ≤ 900 s, `reefMain` and `reefJib` seen, seconds with `overpoweredS > 2` ≤ 5 |
| `?wd=0&ws=25&hdg=200` | 826 s | ≤ 1,100 s |
| beam `?wd=90&ws=12&hdg=0` | 315 s, 5 advices | ≤ 400 s, at most 8 changes of advice |
| `PT-58` `?wd=180&ws=12&hdg=0` | 525 s, 3 gybes | ≤ 650 s; each `gybe` comes after `gybePrepare`; no accidental gybe in `alerts` |
| gusty `?wd=0&ws=12&hdg=60&wm=gusty&sea=coastal` | 686 s | ≤ 900 s |
| shifty `?wd=0&ws=12&hdg=60&wm=shifty&sea=coastal` | 1,059 s, 10 plans | ≤ 1,400 s, ≤ 14 replans |

They run about 1,400 app seconds a second: keep them in this one file (about 10 s).

`PT-22` and `PT-84` stay tested where they are; here a unit case each checks that the captain follows them: in 12 kn `sheetFor` never pulls a sheet in as |TWA| grows; with the jib sheet below 95 `easeJibToRoll` comes before `reefJib`.

Unit cases: every row of 7.3 once, from a state built for it; `sheetFor(50, 12, 100)` = 10 / 0, `sheetFor(90, 18, 65)` = 50 / 75, `sheetFor(150, 12, 100)` = 100 / 100; `reefFor(15, 100)` = 100 / 100, `reefFor(18, 100)` = 65 / 65, `reefFor(15, 65)` = 65 / 65, `reefFor(13, 65)` = 100 / 100, `reefFor(24, 65)` = 45 / 45; every `AdviceId` has its strings in English. `tests/bubblePlace.test.ts`: above, beside, docked, a blocked rectangle avoided, the tail within the bubble, no jump for a 5 px move. Link: `ca=0` round trip.

### 7.8 Browser checks (`scripts/shots-m131.mjs`, joins `m130`, test clock)

Scenes (phone and wide): `captain-tack` `?wd=0&ws=12&hdg=50&go=sea`; `captain-helm` the same with `&cam=helm` (docked, no tail); `captain-map` with `&cam=map`. Live on the phone page: the bubble shows an instruction within 2 s and its box touches none of the blocked rectangles nor the sheet; from the Side view it has a tail that ends within 40 px of `captainPoint` (add it to the `__sailDebug` hook); a tap folds it; *Advice from the captain* off hides it and writes `ca=0`; in Realistic the text has no "%". On the computer page: with the drawer open it does not overlap it. **Look at** the phone and wide scenes yourself: the bubble should look as if he were speaking.

### 7.9 Older checks and tests this milestone changes

`grep -n "BLOCKING" -r src tests` (the constant moves or is exported). Checks that count the buttons over the 3D view: `grep -n "view.*button" scripts/a11y-audit.mjs scripts/shots-m*.mjs`; without a goal the bubble is `hidden`, so none should change. `tests/languages.test.ts`: the new keys in all four languages, same order.

### 7.9a Decided in the M131 PR (recommended; merging accepts it)

- **Checked on the computer, a landscape tablet and a foldable, not on an upright phone** (owner, section 0). The scenes and live checks of 7.8 run there.
- **The bubble makes room for itself.** Buttons, alerts and long texts can take the middle of the view. So a docked bubble that finds no free place in the middle tries the left and the right side; if that fails it gets narrower (224 px), then shows the instruction alone. Only when nothing fits (a very small phone with the sheet at half height) does it stand at the top, under the buttons, which still work.
- **It does not dance with the alerts** (review of the PR): it leaves a place at once when something is in the way, but takes another kind of place or a larger size only when that has been free for 4 s (`RETURN_MS`). Another camera or a tap on the bubble chooses afresh.
- **The debug panel** (`debug=1`) does not count as blocked; it covers most of a phone's view.
- **"Set it to about … % out"** has no pronoun in German and Norwegian, because the mainsail and the jib differ in gender.

### 7.10 Done when / not in this milestone

Done when 7.7, 7.8 and `npm run check` pass and the phone checklist works. Not here: the engine, land between boat and goal, parking, outlines on the controls, a voice, doing it for the learner.

## 8. M132: Round land and shallows

**Independent review: required** (it leads the boat past land and rocks and tells the learner when to use the engine).

PR title `M132: Round land and shallows`; `Closes #356`. `CI groups: m130, m125` (a change of `scripts/shots.mjs` runs the full set anyway: `.github/ci-paths.json`).

### 8.1 Files

- Changed: `src/model/route.ts` (`around`), `src/app/goal.ts`, `src/app/captainAdvice.ts`, `content/lang/{en,de,no,ru}/ui.json`, `src/ui/goalPanel.ts` and `src/ui/mapView.ts` (the planning message), `src/ui/captainBubble.ts` and `src/style.css` (8.4a), `tests/route.test.ts`, `tests/goal.test.ts`, `tests/goalLearner.ts`, `tests/captainAdvice.test.ts`, `scripts/shots.mjs`, `scripts/ci-plan.mjs` (`m132: 'm130'`), `.github/ci-times.json`, `tests/ciPlan.test.ts` (its scenes in the test of the pictures CI takes), `docs/CODE_MAP.md`. New: `scripts/shots-m132.mjs`, `scripts/shots-m132.d.mts`.

### 8.2 Data

None new: `exits` of 3.2, `calm`, `cruiseLeverPct` of 3.1.

### 8.3 Model: the way round land

```ts
/** The corners from `from` (left out) to `to` (last), round land; null when there is none. */
export function around(from: Point, to: Point, areaData: AreaData = area): Point[] | null {
  if (clearWay(from, to, C.boardClearM, areaData)) return [to];
  return search(from, to, C.clearM, areaData) ?? search(from, to, C.tightClearM, areaData);
}
```

`search(from, to, clearM)`: A* over square cells of `cellM`, a cell `(i, j)` standing for the point `(i · cellM, j · cellM)`:

1. A cell is open when `waterOk(point, clearM)`; asked only when the search meets it and remembered for this search (a `Map` keyed `i · 100000 + j`).
2. Start and end cell: the nearest open cell within 4 rings round the point; none → `null`.
3. Eight neighbours, cost `cellM` or `cellM · √2`; the heuristic is the octile distance; a binary heap; give up (`null`) after 400,000 cells.
4. The path is `from`, the cells' points, `to`. **Straighten it:** from each kept point jump to the furthest later point with `clearWay(a, b, max(tightClearM, 0.8 · clearM))`; keep that point; the first point is dropped. When no later point passes, keep the very next one. `around` first returns `null` when `waterOk(to, tightClearM)` is false; `from` is not checked (she may be close to land).

`findWay` in `goal.ts` becomes `around(from, to) ?? []`. In `replan` the test of the next corner becomes `clearWay(at, next, tightClearM)` (it was `boardClearM`): `around` runs again only when that fails, once at most in every tested sail. Measured on a computer: at most 0.36 s for the longest way in the real area (62,000 cells), once, when the goal is chosen; a tablet or foldable may stop for about 1.5 s. So `setGoal` from the UI first shows `goal.status.planning` and dispatches in the next frame (`requestAnimationFrame` twice). In `goalPanel.ts` a local `planning` flag, true until the dispatch, makes `sync` write that text instead of `goalStatus`; a second tap meanwhile replaces the target. On the map, after `goalProblem` gave null, `map-hint` shows the same text by `setHint(…, 'hold')`, and `setPicking(false)` after the dispatch takes it away.

**Out of a marina.** `areaExits(areaId?)` gives `Record<string, Point[]>` by place id; `exit` = the present place's list, `X`.

- **`newGoal`:** `memo.out` = no `X`, or (`waterOk(at, tightClearM)` and further than 60 m from every point of `X` but the last). When not out: `memo.exit` = 0 with a line on, else the end index of the piece of `X` nearest to the boat (0 for the first point itself; a tie takes the lower).
- **Legs while not out:** one `motor` leg per point of `X`, all of them (the first from the boat, the others from point to point), with `way: -1`; then the legs from the last point of `X` along `around(last point, target)`, `way` from 0. `g.way` holds only the corners of `around`. `leg` = `memo.exit`, so the drawn way starts at the boat and passed pieces are not drawn. Tacks left count as always.
- **Each step (4.4 line 4):** within 14 m of `X[memo.exit]`: `memo.exit + 1`. Out when `memo.exit = X.length`, or in the made-up marina as soon as `waterOk(at, tightClearM)`. Then `memo.out = true` and `replan` from the boat, now without exit legs. Line 4 does no other replanning. When `around` finds nothing, `legs` is `[]` (no way), without the exit legs.
- 6.3's step 4 drops a corner only between legs whose `way` is 0 or more.

### 8.4 Advice: the engine

New rows; `eng` = `s.engine.running`, `lv` = its lever, `leg` the current leg. `memo.calm`: true below `calm.belowKn` of `g.twsKn`, false above `calm.aboveKn`; `stepGoal` sets it (after step 2; `newGoal` too) and calls `replan` when it changes. While it is true `replan` makes one straight `motor` leg to each corner instead of calling `legsBetween`. `motor` = `leg.kind === 'motor'` or `memo.calm`. Rows 3 and 4 of 7.3 apply only without the engine pushing (`!(eng && lv > 10)`), and row 8's `gainSpeed` too.

Right after `noWay`, while `memo.out` is false:

| Id | When | `act` |
|---|---|---|
| `leaveMarina` | the made-up marina (its exit has one point) | — |
| `clearPropeller` | `s.lines.fouled` (also as the first row of `motor` and of parking) | — |
| `engineOn` | engine stopped | `engine: 'start'` |
| `letGoLazy`, `letGoPort`, `letGoStarboard` | the line `ll`, then `sp`, then `ss` is still on | `letGo` the code |
| `fendersIn` | `memo.exit ≥ 3` and the fenders are out | `fenders: false` |
| `turnOnSpot` | `memo.exit > 0` and `|e| > 35` (8 while `last` is `turnOnSpot`), `e` = `wrap180(bearing to the exit's next point − heading)` | `steer` there, `lever: speedMps > 1.1 ? 0 : 20`, `bow: sign(e)`, `stern: −sign(e)` |
| `motorOut` | else | `steer` there, `lever: |e| > 40 ? 20 : 30`, `bow: |e| > 4 && speedMps < 1 ? sign(e) : 0` |

Then, with an exit in this place and the fenders still out: `fendersIn`. Then:

- **`motor`** (after row 5 `steerLand`): `engineOn` (stopped); `easeJibToRoll` / `jibAway` (jib out > 5: jib sheet < 95 first, then jib furl 0); `headUp` then `mainAway` (main out > 5): `headUp` when `abs > 30`, `last` is not `mainAway` and the 120 m into the wind are `clearWay` with 20 m: `steer: wind`, `lever: 30`; `mainAway`: main furl 0, `steer: wind`, `lever: 25`; then `motorOn`: `steer` to the leg's end, `lever: cruiseLeverPct`.
- **Not `motor`, engine running, main out < 20:** `headUp` when `abs > 35`, `last` is not `mainOut` and the 150 m into the wind are clear with 20 m: `steer: wind − sign(twa) · 25`, `lever: 30`; else `mainOut`: main furl `reefFor(g.twsKn, 100).main`, main sheet 30 (heading and lever stay as they are).
- **Not `motor`, else:** 7.3's rows from 5 on. Where they give `good` and the engine runs: `leverZero` (`lever: 0`) when the lever is not 0, else `engineOff` (`engine: 'stop'`).

`AdviceAct` gets `engine?: 'start' | 'stop'`, `lever?: number`, `letGo?: LineCode`, `fenders?: boolean`, `bow?: -1 | 0 | 1`, `stern?: -1 | 0 | 1`; `GoalMemo` uses `calm`, `exit`, `out`. The thruster directions are the store's (`+1` = to starboard at that end). `turnOnSpot` and `clearPropeller` are `urgent`. Params: `side` = the way to turn (sign of `e`, or of the heading error for `headUp`), `hdg` = `steer` as in 7.3, `pct` = the lever. `engineOn` has `why`: `marina` while `memo.out` is false, `park` while `memo.park`, else `calm` when `memo.calm`, else `narrow`. `headUp` has `why`: `furl` before `mainAway`, `set` before `mainOut`.

### 8.4a Two places on the screen

- **The bubble and the harbour gear.** On a console narrower than 1,000 px the unfolded harbour gear rises over the stern, where the captain stands, and in the marina he asks for it. Add `.harbour-content:not([hidden])` to `BUBBLE_BLOCKING` in `src/ui/captainBubble.ts`.
- **The map's wind box** stands behind the console's menu at every console size. In `src/style.css`: `html[data-layout='console'] .view[data-map] .map-wind-box { top: calc(var(--view-top-h, 64px) + 54px); right: 8px; left: auto; }`, so it stands under *North up* / *Boat up*. Tried in the app at 820×1000, 1024×768 and 1440×900: it touches no other box, and the top centre stays free for the docked bubble. `scripts/shots-m7.mjs:208` clicks the box: run `m6` (its group).

### 8.5 Strings

| Id | Instruction | Reason |
|---|---|---|
| `leaveMarina` | Motor out of the marina first, to the west. | From there I can show you the way. The bow and stern thrusters turn her on the spot. |
| `engineOn` | Start the engine. | by cause: `.why.marina` "In a marina we always move under engine." · `.why.calm` "Too little wind to sail." · `.why.narrow` "Too narrow here to zigzag under sail." · `.why.park` "We park under engine: she can stop and go astern." |
| `clearPropeller` | A line is round the propeller. Clear it first (Harbour gear). | The engine cannot run with a line round the propeller. |
| `letGoLazy` | Let go of the lazy line. | It holds the bow and must be clear of the propeller. |
| `letGoPort` / `letGoStarboard` | Let go of the port (left) stern line. / Let go of the starboard (right) stern line. | `letGoPort`: The starboard line still holds the stern for a moment. `letGoStarboard`: Then nothing holds her any more. |
| `turnOnSpot` | Turn her {side}: bow thruster {side}, stern thruster the other way, a little ahead. | There is no room for a wide turn. |
| `motorOut` | Slowly ahead, lever about {pct} %. Steer {hdg}°. | Follow the dotted line between the piers. |
| `fendersIn` | Bring the fenders in. | Outside the harbour they only drag in the water. |
| `jibAway` | Roll the jib away. | Under engine the sails only flap. |
| `headUp` | Turn the bow towards the wind, {side}, to {hdg}°. | `.why.furl` "With no wind in it the mainsail rolls away easily." · `.why.set` "With the wind from ahead the mainsail comes out easily." |
| `mainAway` | Roll the mainsail away. | Under engine the sails only flap. |
| `motorOn` | Ahead with the lever at about {pct} %. Steer {hdg}°. | Follow the dotted line. |
| `leverZero` | Lever to the middle. | The sails pull now. |
| `engineOff` | Stop the engine. | Listen: only wind and water. |

`goal.status.planning` "Looking for a way…". `goal.status.noWay` becomes "No way there by water." and `captain.noWay.why` "The water does not reach there, or it is too narrow. Choose another goal." In Realistic ropes the instructions are the same.

### 8.6 Tests

`tests/route.test.ts`, real area, `around` (band: ± 3 % of the length, exact number of corners ± 1): (−420, −140) → `saldun` 1 corner, 2,120 m; → `necujam` 5, 18,693 m; → `channel` 5, 13,953 m; → `split` 7, 21,535 m; `necujam` → `split` 2, 13,104 m. Every way is `clearWay` with 25 m on each piece. A point on land gives `null`. Practice waters: (−300, 1380) → `bay-anchor` 2 corners. Each search under 1,500 ms.

`tests/captainAdvice.test.ts` with the learner (it also does the new acts, the lever at once): the real area, `?ar=trogir&pl=trogir&pe=…&pn=…&mf=100&jf=100&bs=3&eng=0`, done, no bumps, depth never under 2.6 m:

| Run | Wind | Prototype | Band |
|---|---|---|---|
| (−420, −140), `hdg=270` → `saldun` (as a point: 550, −1900) | `wd=0&ws=20` | 561 s | ≤ 750 s |
| the same | `wd=135&ws=20` | 1,013 s | ≤ 1,300 s |
| `pl=saldun&hdg=270` → (−420, −140) | `wd=-45&ws=9` | 1,401 s | ≤ 1,800 s |
| (−420, −140), `hdg=270` → `necujam` as a point | `wd=60&ws=14` | about 4,700 s, depth ≥ 3.0 m | ≤ 6,000 s |
| `?ar=trogir&pl=aci` → `saldun` as a point (550, −1900) | `wd=-90&ws=12`, `wd=90&ws=15`, `wd=0&ws=10` | 994 s, 932 s, 1,298 s | ≤ 1,600 s; contacts only of severity `fender` or `touch`, at most 3; the first advices are `engineOn` (only when stopped), `letGoLazy`, `letGoPort`, `letGoStarboard`; both sails set and the engine stopped at the end |
| calm: `?wd=0&ws=3&hdg=60` → (300, 1300) | | 447 s | ≤ 600 s; `engineOn`, `jibAway`, `mainAway`, `motorOn` seen; none of `tack`, `irons` |

Split the long run into its own `it` so that Vitest shows its time.

### 8.7 Browser checks (`scripts/shots-m132.mjs`, joins `m130`, test clock)

Scenes (2.1): `goal-aci` `?ar=trogir&pl=aci&go=necujam`, `goal-necujam-map` `?ar=trogir&pl=aci&go=necujam&cam=map` after eight taps on zoom out. The taps go into the scene's `click` list (`map-zoom-out` eight times). Live (foldable page, touch), from `?ar=trogir&pl=aci&debug=1`: choose Nečujam in the *Sail to* drawer: after `page.waitForTimeout(500)` `goal-status` shows a distance (the search runs inside one frame); close the drawer (`drawer-close`); the bubble says to let go of the lazy line; unfold the harbour gear (`harbour-toggle`) and let it go there (`lineAction(page, 'll', 'letGo')`): within 3 s of app time the text changes, and the bubble does not touch `.harbour-content`.

### 8.8 Older checks and tests this milestone changes

`tests/goal.test.ts`, *land in the way: no way, and she finds one once the line is clear*: a way round is now found, so its first half goes; keep a case of no way at all with a goal on land set by hand. No browser check names `noWay`.

### 8.8a Decided in the M132 PR (recommended; merging accepts it)

- **Never across a spit of land.** The nearest open cell (8.3 step 2) counts only with clear water between it and the point (5 m from land at the start, `tightClearM` at the goal), and in the `tightClearM` search the middle of a step is tested too. As first specified, about 1 in 20 ways between random points near the shore crossed land. In a few narrow creeks he now says there is no way.
- **No way: she looks again only 200 m further on** (`triedAt`), not every 5 s: a search without a result takes up to 1.3 s and stopped the picture.
- **In a calm or narrow water the engine comes before `irons` and `fallOff`** (rows 3 and 4 also need `motor` to be false): with the bow in the wind and no wind to speak of, he would have waited for the sails.
- **`mainAway` with land close to windward** keeps her on her way (`steer: want`) instead of turning her to the wind.
- **Beyond the last point of the marina's way out she is out**, however far to the side she passed it (review of the PR): it lies in open water, and he kept sending her back to it.
- **Tied up, he begins with the lines** also while paused: `tiedGoal` words the advice again once the lines are on.
- **The sails in the real area** are in `tests/captainAdviceReal.test.ts`, so that they run beside the other tests.

### 8.9 Done when / not in this milestone

Done when 8.6, 8.7 and `npm run check` pass and the checklist works. Not here: step-by-step advice out of the made-up marina (the exercise *Turning in her own length* teaches it), other boats, the buoyed side of a channel (the way keeps clear of land and rocks but does not know port and starboard marks: say so under Known limitations), wind shadow.

## 9. M133: Parking at anchor or on a buoy

**Independent review: required** (safety: a dragging anchor, a boat on a lee shore).

PR title `M133: Parking at anchor or on a buoy`; `Closes #357` and `Closes #352`. `CI groups: m130, m44, m125` (`src/app/store.ts` runs the full set anyway).

### 9.1 Files

- Changed: `src/app/goal.ts`, `src/app/captainAdvice.ts`, `src/app/store.ts`, `src/ui/goalPanel.ts`, `content/lang/{en,de,no,ru}/ui.json`, `tests/goal.test.ts`, `tests/goalLearner.ts`, `tests/captainAdvice.test.ts`, the phase's rule test file (`tests/physicsTruthsGoal.test.ts`, new), `scripts/shots.mjs`, `scripts/ci-plan.mjs` (`m133: 'm130'`), `.github/ci-times.json`, `docs/CODE_MAP.md`, `docs/ROADMAP.md` (phase row), `docs/archive/CHECKLISTS.md` and `docs/WORKFLOW.md` (sign-off: move M132), `tests/ciPlan.test.ts` (its scenes in the test of the pictures CI takes). New: `scripts/shots-m133.mjs`, `scripts/shots-m133.d.mts`.

### 9.2 Parking begins

- `memo.park`: for kind `anchor` or `buoy`, true once the boat is within `parkM` (450 m) of the target, false again beyond `parkLeaveM` (800 m). While it is true there is no arrival by distance and no replanning (4.4 line 5), and the dotted line shows the approach (`legs` = `motor` legs boat → gate → target, or boat → target while `final`; set with `leg: 0`, `way: -1`, `offS: 0` when parking begins and when `final` changes). When `park` becomes true or false, `final`, `stop` and `digS` start afresh, and on false `replan` runs. `gateFor(s, g)` and the angles of 9.3 are exported by `captainAdvice.ts` and used by both files.
- When parking begins the store sets `harbour.place` to the goal's `place` (goals from the list only; position, lines, anchor and everything else unchanged), so that the buoy's line can be taken and the panels show the harbour gear. It does not go through `inPlace`. Only when the present place is of kind `open` or `bay`, or `memo.out` is true. The harbour sections then show and the link gets `pl`, `pe` and `pn`, as in any bay: a test reloads such a link and finds the same goal and position.
- `done` for these kinds comes from the advice (`parked`), which stays shown. So the test of `arriveM` (in `newGoal`, and 6.3's arrival) is for kind `point` only: a link that opens over the anchorage parks her there, it is not done at once (4.3's sentence holds for `point`).
- `memo.digS` grows by dt while the anchor is not `stowed` and the lever is at or below `digLeverPct + 5`; it is 0 while the anchor is `stowed` or `hanging`.

### 9.3 Advice while parking

These rows stand right after `noWay`, `castOff` and the marina's (8.4), before `steerLand`. `castOff` (new, right after `noWay`): while `memo.tied`: no act. `memo.tied` is set by `newGoal` when the anchor is not `stowed` or a line `bl` or `sl` is on, and becomes false for good once all are clear. `v` = `speedMps`, `T` = the target, `at` the boat, `bow` = `boatPoint(s.boat, 'bow')`, `dB` = distance bow to `T`, `down` = `norm(g.windDeg + 180)`, `gate` = the first of `gates` (metres, degrees added to `down`) whose straight line from `T` is `clearWay` with `gateClearM`; null when none is.

The numbers below are the keys of `captain.park` (3.1); `strongWindKn` is `captain.strongWindKn`. All angles are from the target: `coneOff` = `|wrap180(bearing(T, at) − down)|`; distances to `gate` are the boat's.

**The anchor is out** (kind `anchor`, `s.anchor.phase` not `stowed`); `need` (whole metres, rounded up) `= min(maxChainM, scopeNeededM(depthAt(anchor, or T while hanging), g.twsKn))`:

| Id | When | `act` |
|---|---|---|
| `anchorDown` | chain out < `need`, phase `hanging` | lever 0, rudder 0, windlass `down` |
| `payOut` | chain out < `need` | windlass `down`, rudder 0, lever `v > −0.3 ? −15 : 0` |
| `windlassOff` | the windlass runs | windlass `off`, lever 0 |
| `digIn` | phase not `set`, or `memo.digS < 12` | lever −40, rudder 0 |
| `neutral` | lever not 0 | lever 0 |
| `dragging` | `s.anchor.dragging` | lever 0 |
| `silence` | `s.anchor.alarm` | `silence: true` |
| `parked` | — | sets `done` |

**The buoy's line is on** (kind `buoy`, a line `bl`): `neutral` (lever not 0), `engineOff` (running), `parked`.

**Neither (these rows come after the two tables above, so a parked boat's engine is not started again):** `clearPropeller`; `engineOn`; `easeJibToRoll` / `jibAway`; `headUp` / `mainAway` (8.4's `motor` rows); then:

1. `memo.final` (the last run, against the wind), worked out in this order. True when `coneOff < 35` and `dB < 130`, or within 20 m of `gate`. False again, unless `memo.stop`, when she has gone wrong: (`dB > 40` and `coneOff > 80`), or (`stopM + 1 < dB < 40`, `v > −0.05` and `|wrap180(bearing(at, T) − heading)| > 100`: she has passed it, so round again). Always true when `gate` is null.
2. Not `final`: `toGate`: `steer` to `gate`, lever 35 further than 60 m from it, else `v > 1.2 ? 0 : 20`.
3. `final` and (`dB < stopM`, or `memo.stop` and `dB < stopM + stopKeepM`): `memo.stop = true` (false when neither holds). `stopM` = 1.6 and `stopKeepM` = 0.8 for a buoy, 5 and 4 for an anchor. Still moving, buoy: speed and sway together > 0.28 m/s, anchor: `|v| > 0.15`: `stop`: lever `v > 0.12 ? −20 : v < −0.12 ? 15 : 0`, rudder 0, `bow: |twa| > 4 ? sign(twa) : 0` (the bow thruster keeps her head to wind); else `takeBuoy` (lever 0, `take: 'bl'`) or `anchorDown`.
4. Else `approach`: wanted speed 1.2 (`dB > 50`), 0.7 (> 20), 0.4 (> 8), 0.2 m/s (`over` = 0.25, on the last 8 m 0.08: 9.7a); `steer` = `bearing(at, T)`, `err` = the heading error to it; lever `v < wanted − 0.1 ? (g.twsKn ≥ strongWindKn ? 25 : 15) : v > wanted + over ? −15 : 0`; `bow: |err| > 6 && v < 0.8 ? sign(err) : 0`.

`AdviceAct` gets `windlass?: 'off' | 'down'`, `take?: LineCode`, `silence?: true`. The text of `approach` and `stop` follows the lever: above 0 `.ahead`, 0 `.coast` (`approach`) or `.wait` (`stop`), below 0 `.astern`; params `pct` = |lever|, `hdg`. `toGate` with lever 0 says `.coast`. `{m}` is `need` in `payOut` and the chain out, rounded, in `windlassOff`. `castOff` and `dragging` are `urgent`.

### 9.4 Strings

| Id | Instruction | Reason |
|---|---|---|
| `toGate` | Steer {hdg}°, lever about {pct} %. · `.coast` "Steer {hdg}°, lever to the middle." | We go round to the side the wind blows to, then come up slowly against the wind. |
| `approach` | `.ahead` "A little ahead, lever about {pct} %. Steer {hdg}°." · `.coast` "Lever to the middle and let her glide. Steer {hdg}°." · `.astern` "A little astern: she is too fast." | Against the wind she slows down by herself. |
| `stop` | `.astern` "Lever a little astern until she stops." · `.ahead` "A little ahead until she stops." · `.wait` "Wait until she stands still." Each followed by `.bow` " Hold her bow into the wind with the bow thruster." while `bow` is not 0 | anchor: "She must stand still before the anchor goes down." · buoy: "The crew can only reach a buoy that stands still." |
| `takeBuoy` | Pick up the buoy. | The bow is right above it. |
| `anchorDown` | Let the anchor down: hold Chain out. | It must reach the bottom first. |
| `payOut` | Keep holding Chain out until {m} m, and go slowly astern. | At least four times the depth: a long chain pulls flat along the bottom. |
| `windlassOff` | Enough chain. Let go of the button. | {m} m are out. |
| `digIn` | Astern, lever about 40 %, and wait. | The engine pulls the anchor into the bottom. |
| `neutral` | Lever to the middle. | We are held now. |
| `dragging` | The anchor is slipping. Wait a moment. | If it goes on slipping, take it up and try another place. |
| `silence` | It holds. Switch the anchor alarm off. | It rang while the anchor was digging in. |
| `castOff` | First take the anchor up, or let go of the buoy. | Then I can show you the way. |
| `parked` | anchor: "Parked! She lies safely at anchor." · buoy: "Parked! She hangs on the buoy." | Choose the next goal under Sail to. |

`goal.status.park` "{name}: parking, {distance} to go." (while `memo.park`); `goal.status.done` stays. In Realistic ropes `anchorDown` and `payOut` begin with `captain.atWindlass` "At the Bow station or the wheel's windlass buttons: ".

### 9.5 Tests

`tests/physicsTruthsGoal.test.ts`: `PT-87: she comes to the anchor's place against the wind, stops, and only then the anchor goes down`: in the first run below, at the first `anchorDown` `|TWA| ≤ 40` and speed ≤ 0.2 m/s; the chain at `parked` ≥ `scopeNeededM` or 68 m (PT-31).

`tests/captainAdvice.test.ts`, the learner (it holds the windlass button, takes the line and silences the alarm at once when the advice has been read), `readS = 1.5`; every link also has `&eng=0&mf=100&jf=100&bs=3` (engine stopped, sails out); all `done`, no bumps, depth never under 2.6 m:

| Run | Wind | Prototype | Band |
|---|---|---|---|
| `?pl=bay&pe=-1100&pn=60&hdg=270` → `bay-anchor` | `wd=-90&ws=12` | 549 s, 64 m chain | ≤ 800 s |
| the same | `wd=90&ws=12` (wind on the shore) | 619 s, depth ≥ 7.1 m | ≤ 900 s |
| the same | `wd=45&ws=24` | 533 s, 69 m, depth ≥ 6.8 m | ≤ 800 s |
| the same → `bay-buoy` | `wd=90&ws=12` | 389 s | ≤ 600 s |
| the same | `wd=0&ws=8` | 319 s | ≤ 600 s |
| the same | `wd=45&ws=24` | 559 s | ≤ 900 s |
| `?ar=trogir&pl=trogir&pe=300&pn=-1300&hdg=180` → `saldun` | `wd=90&ws=12` | 522 s, 55 m | ≤ 750 s |
| the same | `wd=0&ws=3` (motoring) | 665 s | ≤ 900 s |
| `?ar=trogir&pl=trogir&pe=6500&pn=-13000&hdg=180` → `necujam` | `wd=-45&ws=20` | 674 s, 69 m | ≤ 950 s |

`tests/goal.test.ts`: from open water a goal of place `bay` sets `harbour.place` at 450 m and moves nothing else; drifting back to 500 m keeps `park`; a tapped goal never parks.

### 9.6 Browser checks (`scripts/shots-m133.mjs`, joins `m130`, test clock)

Scenes (2.1): `goal-anchor` `?pl=bay&pe=-1500&pn=10&hdg=270&wd=-90&ws=10&go=bay-anchor`, `goal-buoy` the same with `go=bay-buoy` from `pe=-1380`. Live (foldable page, touch): from `?pl=bay&pe=-1557.5&pn=10.0&hdg=270&bs=0&wd=-90&ws=10&go=bay-anchor` the bubble asks for the chain; after unfolding the harbour gear (`harbour-toggle`), holding *Chain out* (`windlass-down`) (`holdWindlass(page, 'down', 9000)`, with `&tx=4` in the link: 36 s of chain at 0.5 m/s, more than the depth there) changes it to `payOut` with the metres.

### 9.7 Older checks and tests this milestone changes

Tests and scenes of M130–M132 that sail to an `anchor` or `buoy` goal by id and expect `arrived`: `grep -n "saldun\|necujam\|bay-" tests/goal.test.ts tests/captainAdvice.test.ts scripts/shots-m13*.mjs`; sail to the same point as a tapped goal instead (8.6 already does). Run `SHOTS_ONLY=m130,m44` locally.

### 9.7a Decided in the M133 PR (recommended; merging accepts it)

- **Parking begins only when the way to the gate lies open** (straight, 40 m from land), not 450 m off as the crow flies: behind the bay's headlands he sent her straight across the land. Drifted behind land while the sails are rolled away, she is led round it to the gate (`around`, looked at every 2 s).
- **Near land she is not turned into the wind** to roll the mainsail away: with less than 100 m of clear water round her (`turnRoomM`) it is rolled away on the way she goes, as in M132. Turning back she had touched the shore.
- **On the last 8 m he asks for astern sooner** (from 0.28 instead of 0.45 m/s; third column of `approach`): in a calm no wind slows her, and she ran past the buoy again and again.
- **Once he has asked for the anchor he stays with it** up to 0.25 m/s (`anchorKeepMps`); at one threshold the text jumped between *stop* and *anchorDown*.
- **Lying at the goal's own place is no reason to cast off.** A link opened with the anchor down there, or on the goal's buoy, goes on parking (a dug-in anchor counts as dug in); `tied` is for any other goal. Choosing a parking goal from less than 50 m away is allowed.
- **An anchor dropped on the way does not count** (review of the PR): lying more than 50 m (`arriveM`) from the goal, or on the way to a buoy, he says to take it up first. In deep water her chain is too short, and he had called that safe.
- **Two metres of chain to spare** (`chainSpareM`, review of the PR), at most 68 m in all: digging in, the anchor slides into deeper water, and he asked for one more metre after "Enough chain".
- **A stopped engine digs nothing in** (review of the PR): `engineOn` comes before `digIn`, and `digS` counts only while the engine runs.
- **The parking sails** in the made-up bay are in `tests/captainAdvicePark.test.ts`, those in the real bays in `tests/captainAdviceReal.test.ts`.

### 9.7b After the reviews (issues #362, #365, #367; recommended, merging accepts it)

What the independent reviews of M131 to M133 had left for later. Where this differs from 7.3, 7.5, 7.6, 8.4 or 9.3, this holds.

- **Tacks in strong wind** (#362): she did get through; he gave up too early. Slow after the turn, but still turning out of the wind, she counted as stopped (row 3 of 7.3), and he had the wheel turned back into the wind. `irons` now also needs that she does not go ahead while turning out of the wind faster than `turningOutDegS`. Measured with the learner, 9 tacks each: at 16 to 25 kn of steady wind 3 to 8 stops before, none after. In a wind that changes direction some stay, because it turns onto the bow. More speed before a tack (`tackMinKn`) was tried and helped little.
- **The smallest bubble** (#362): a tap shows the reason in the instruction's place, another tap (or a new instruction) the instruction. `aria-expanded` says whether the reason can be read.
- **The mainsail out under engine** (#365): once asked for, `mainOut` stays until the sail is within 8 % of its target; before, it ended at 20 %.
- **The autopilot's buttons** (#365) are also named in `motorOut`, `motorOn`, `headUp`, `toGate` and `approach` (not in "A little astern", which names no course).
- **The anchor slips after she is parked** (#367): the goal stays reached, but when the anchor alarm rings he says `dragging`, until the anchor has held for `holdS`; then `silence` (reason `captain.silence.why.slipped`; the one while parking is `.digging`), then `parked` again. A short slip without the alarm, as she swings to a new wind, he leaves unsaid.
- **No more chain than she carries** (#367): PHASE_CONSOLE_SPEC 15, item 4.

### 9.8 Sign-off, done when, not in this milestone

The owner sails one goal in each area by the captain's advice alone and says in the PR what was unclear. Done when 9.5, 9.6 and `npm run check` pass and the checklist works. Not here: a berth (part B), a line ashore, step-by-step advice for taking the anchor up.

## 10. Decided

**Owner, in the planning chat, 2026-12-22: "Accept all. For 5 bubble to be near captain like he is talking."**

1. Upwind the line is a zigzag she can sail.
2. The line is on in Easy and off in Realistic, with a switch *Show the way* in both; the advice works in both.
3. Advice only, no "do it for me" button.
4. The present Easy mode, not a new one where the sails set themselves (#272 keeps that idea).
5. The bubble floats beside the captain with its tail to him (7.5); only when he is out of sight or there is no room does it stand at a fixed place at the top.
6. A list of goals and a tap on the big map, which slides and zooms further out.
7. A track of several goals: later.
8. The captain uses the engine for leaving a marina, in narrow water, in a calm and for parking.
9. The Hanse 508 in both areas; the dinghy later.
10. Two parts: A (M130–M133, this file), B (M134 a berth in calm weather, M135 in wind), planned with `/plan goal b`.
11. Not for upright phones (2026-12-23, while M131 was built): see section 0.

**Planning choices (recommended; merging accepts them)**

- The section *Sail to* stands in the console's menu, because it is something you do, as an exercise is (M130 put it on the phone's Mode tab too).
- Zigzag at 50° and downwind at 155° off the wind: a little less close and less deep than she can sail, easier to hold, and away from an accidental gybe.
- The captain names the setting in per cent in Easy ropes ("about 40 %"), because the sliders show per cent.
- The anchor goals lie in the open part of each bay, at least 100 m from the shore, so that she can swing.
- A parked boat in a strong wind gets 68 of her 70 m of chain even where the rule asks for more.
- Out of the made-up practice marina the captain only says "motor out to the west": its fairway is too tight for step-by-step advice that never bumps, and an exercise teaches the turn.
- The advice is worked out by the app's own rules; no online service.
