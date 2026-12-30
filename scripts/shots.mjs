// Browser checks and screenshots (PHASE1_SPEC 11, "Visual").
// Usage: npm run shots   (builds first, then serves dist/ and drives headless Chromium)
// Fails on any console error, a wrong layout mode, a page that scrolls, a tap that shows an
// unknown part, a camera/URL problem or a failed live check. Writes PNGs into shots/ (not
// committed; the agent looks at the ones it needs).
//
// Options (environment variables):
//   SHOTS_ONLY=m10       only the scenes and live checks of these milestones (comma list; a merged
//                        milestone, e.g. m7, runs its group, m6)
//   SHOTS_SIZES=phone    each scene at one size (CI): phone size, or the scene's own `ciSize` for a
//                        screen that is not for a phone; live checks and tap checks unchanged
//   SHOTS_SCENE=<text>   only the scenes whose name contains <text>
//   SHOTS_ONLY_LIVE=1    only the live checks;  SHOTS_ONLY_SMALL=1  only the small-parts taps
//   SHOTS_NO_SCENES=1    no scenes;  SHOTS_KEEP=1  keep the files already in the folder
//   SHOTS_NO_TAPS=1      no tap sweep, small-parts taps or sketch comparison
//   SHOTS_NO_LIVE=1      no live checks;  SHOTS_SKIP=general,m4b  skip these live-check groups
//   SHOTS_SHARD=1/2      only every 2nd scene, starting with the 1st (CI's two scene parts)
//   (CI splits the full run into parallel parts with these; see .github/workflows/ci.yml)
//   SHOTS_OUT=<dir>      output folder (default shots/)
//   SHOTS_FAILED_FILE=<file>  on a failed run, write which groups (or other units) failed and
//                        their WRONG lines there as JSON (scripts/ci-shots.mjs retries those)
//   SHOTS_TEST_FLAKY=once|always  adds the live group "flakytest", which fails on its first run
//                        only (marker file SHOTS_TEST_FLAKY_MARKER) or every time: it tests the retry
//   SHOTS_VERBOSE=1      print every line; by default the lines of a scene, a tap sweep or a live
//                        group are printed only when it went wrong (scripts/quiet-log.mjs)
import { existsSync, writeFileSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { createServer, preview } from 'vite';
import { liveM4aChecks, M4A_SCENES } from './shots-m4a.mjs';
import { liveM4bChecks, liveM4bFixChecks, liveM4bTouchChecks, M4B_SCENES } from './shots-m4b.mjs';
import { liveM4cChecks, M4C_SCENES } from './shots-m4c.mjs';
import { liveM5Checks, M5_SCENES } from './shots-m5.mjs';
import { liveM6Checks, M6_SCENES } from './shots-m6.mjs';
import { liveM7Checks, M7_SCENES } from './shots-m7.mjs';
import { liveM8Checks, M8_SCENES } from './shots-m8.mjs';
import { liveM9Checks, M9_SCENES } from './shots-m9.mjs';
import { liveM10Checks, M10_SCENES } from './shots-m10.mjs';
import { liveM11Checks, M11_SCENES } from './shots-m11.mjs';
import { liveM12Checks, M12_SCENES } from './shots-m12.mjs';
import { liveM13Checks, M13_SCENES } from './shots-m13.mjs';
import { liveM14Checks, M14_SCENES } from './shots-m14.mjs';
import { liveM15Checks, M15_SCENES } from './shots-m15.mjs';
import { liveM16Checks, M16_SCENES } from './shots-m16.mjs';
import { liveM17Checks, M17_SCENES } from './shots-m17.mjs';
import { liveM18Checks, M18_SCENES } from './shots-m18.mjs';
import { liveM104Checks, M104_SCENES } from './shots-m104.mjs';
import { liveM108Checks, M108_SCENES } from './shots-m108.mjs';
import { liveM109Checks, M109_SCENES } from './shots-m109.mjs';
import { liveM110Checks, M110_SCENES } from './shots-m110.mjs';
import { liveM105Checks, M105_SCENES } from './shots-m105.mjs';
import { liveM19Checks, M19_SCENES } from './shots-m19.mjs';
import { liveM20Checks, M20_SCENES } from './shots-m20.mjs';
import { liveM21Checks, M21_SCENES } from './shots-m21.mjs';
import { liveM22Checks, M22_SCENES } from './shots-m22.mjs';
import { liveM23Checks, M23_SCENES } from './shots-m23.mjs';
import { liveM24Checks, M24_SCENES } from './shots-m24.mjs';
import { liveM25Checks, M25_SCENES } from './shots-m25.mjs';
import { liveM26Checks, M26_SCENES } from './shots-m26.mjs';
import { liveM106Checks, M106_SCENES } from './shots-m106.mjs';
import { liveM107Checks, M107_SCENES } from './shots-m107.mjs';
import { liveM27Checks, M27_SCENES } from './shots-m27.mjs';
import { liveM28Checks, M28_SCENES } from './shots-m28.mjs';
import { liveM29Checks } from './shots-m29.mjs';
import { liveM30Checks, M30_SCENES } from './shots-m30.mjs';
import { liveM31Checks, M31_SCENES } from './shots-m31.mjs';
import { liveM32Checks, M32_SCENES } from './shots-m32.mjs';
import { liveM33Checks, M33_SCENES } from './shots-m33.mjs';
import { liveM34Checks, M34_SCENES } from './shots-m34.mjs';
import { liveM35Checks, M35_SCENES } from './shots-m35.mjs';
import { liveM36Checks, M36_SCENES } from './shots-m36.mjs';
import { liveM37Checks, M37_SCENES } from './shots-m37.mjs';
import { liveM38Checks, M38_SCENES } from './shots-m38.mjs';
import { liveM40Checks, M40_SCENES } from './shots-m40.mjs';
import { liveM41Checks, M41_SCENES } from './shots-m41.mjs';
import { liveM42Checks, M42_SCENES } from './shots-m42.mjs';
import { liveM43Checks, M43_SCENES } from './shots-m43.mjs';
import { liveM44Checks, M44_SCENES } from './shots-m44.mjs';
import { liveM45Checks, M45_SCENES } from './shots-m45.mjs';
import { liveM46Checks, M46_SCENES } from './shots-m46.mjs';
import { liveM47Checks, M47_SCENES } from './shots-m47.mjs';
import { liveM48Checks, M48_SCENES } from './shots-m48.mjs';
import { liveM49Checks, M49_SCENES } from './shots-m49.mjs';
import { liveM50Checks, M50_SCENES } from './shots-m50.mjs';
import { liveM52Checks, M52_SCENES } from './shots-m52.mjs';
import { liveM53Checks, M53_SCENES } from './shots-m53.mjs';
import { liveM55Checks, M55_SCENES } from './shots-m55.mjs';
import { liveM56Checks, M56_SCENES } from './shots-m56.mjs';
import { liveM57Checks, M57_SCENES } from './shots-m57.mjs';
import { liveM58Checks, M58_SCENES } from './shots-m58.mjs';
import { liveM113Checks, M113_SCENES } from './shots-m113.mjs';
import { liveM114Checks, M114_SCENES } from './shots-m114.mjs';
import { liveM115Checks, M115_SCENES } from './shots-m115.mjs';
import { liveM116Checks, M116_SCENES } from './shots-m116.mjs';
import { liveM117Checks, M117_SCENES } from './shots-m117.mjs';
import { liveM118Checks, M118_SCENES } from './shots-m118.mjs';
import { liveM119Checks, M119_SCENES } from './shots-m119.mjs';
import { liveM120Checks, M120_SCENES } from './shots-m120.mjs';
import { liveM121Checks, M121_SCENES } from './shots-m121.mjs';
import { liveM122Checks, M122_SCENES } from './shots-m122.mjs';
import { liveM123Checks, M123_SCENES } from './shots-m123.mjs';
import { liveM124Checks } from './shots-m124.mjs';
import { liveM125Checks, M125_SCENES } from './shots-m125.mjs';
import { liveM126Checks, M126_SCENES } from './shots-m126.mjs';
import { liveM126bChecks, M126B_SCENES } from './shots-m126b.mjs';
import { liveM128Checks, M128_SCENES } from './shots-m128.mjs';
import { liveM130Checks, M130_SCENES } from './shots-m130.mjs';
import { liveM131Checks, M131_SCENES } from './shots-m131.mjs';
import { liveM132Checks, M132_SCENES } from './shots-m132.mjs';
import { liveM133Checks, M133_SCENES } from './shots-m133.mjs';
import { liveM134Checks } from './shots-m134.mjs';
import { liveM136Checks, M136_SCENES } from './shots-m136.mjs';
import { liveM137Checks, M137_SCENES } from './shots-m137.mjs';
import { liveM138Checks, M138_SCENES } from './shots-m138.mjs';
import { liveM139Checks, M139_SCENES } from './shots-m139.mjs';
import { liveM140Checks, M140_SCENES } from './shots-m140.mjs';
import { liveM141Checks } from './shots-m141.mjs';
import { liveM142Checks } from './shots-m142.mjs';
import { liveM143Checks, M143_SCENES } from './shots-m143.mjs';
import { liveM144Checks, M144_SCENES } from './shots-m144.mjs';
import { liveM145Checks } from './shots-m145.mjs';
import { liveM146Checks } from './shots-m146.mjs';
import { liveM147Checks } from './shots-m147.mjs';
import { liveM148Checks } from './shots-m148.mjs';
import { liveM157Checks, M157_SCENES } from './shots-m157.mjs';
import { liveM158Checks } from './shots-m158.mjs';
import { liveM159Checks } from './shots-m159.mjs';
import { liveM160Checks } from './shots-m160.mjs';
import { liveM161Checks, M161_SCENES } from './shots-m161.mjs';
import { liveM167Checks, M167_SCENES } from './shots-m167.mjs';
import { liveM168Checks } from './shots-m168.mjs';
import { liveM169Checks } from './shots-m169.mjs';
import { liveM170Checks, M170_SCENES } from './shots-m170.mjs';
import { liveM171Checks, M171_SCENES } from './shots-m171.mjs';
import { liveM172Checks, M172_SCENES } from './shots-m172.mjs';
import { liveM173Checks, M173_SCENES } from './shots-m173.mjs';
import { liveM165Checks } from './shots-m165.mjs';
import { liveM164Checks } from './shots-m164.mjs';
import { liveM163Checks } from './shots-m163.mjs';
import { liveM162Checks } from './shots-m162.mjs';
import { liveM59Checks, M59_SCENES } from './shots-m59.mjs';
import { liveM60Checks, M60_SCENES } from './shots-m60.mjs';
import { liveM60bChecks, M60B_SCENES } from './shots-m60b.mjs';
import { liveM61Checks, M61_SCENES } from './shots-m61.mjs';
import { liveM62Checks, M62_SCENES } from './shots-m62.mjs';
import { liveM63Checks, M63_SCENES } from './shots-m63.mjs';
import { liveM64Checks, M64_SCENES } from './shots-m64.mjs';
import { liveM65Checks, M65_SCENES } from './shots-m65.mjs';
import { liveM66Checks, M66_SCENES } from './shots-m66.mjs';
import { liveM67Checks, M67_SCENES } from './shots-m67.mjs';
import { liveM68Checks, M68_SCENES } from './shots-m68.mjs';
import { liveM69Checks, M69_SCENES } from './shots-m69.mjs';
import { liveM70Checks, M70_SCENES } from './shots-m70.mjs';
import { liveM71Checks, M71_SCENES } from './shots-m71.mjs';
import { liveM72Checks, M72_SCENES } from './shots-m72.mjs';
import { liveM73Checks, M73_SCENES } from './shots-m73.mjs';
import { liveM111Checks, M111_SCENES } from './shots-m111.mjs';
import { liveM112Checks, M112_SCENES } from './shots-m112.mjs';
import { liveM74Checks, M74_SCENES } from './shots-m74.mjs';
import { liveM75Checks, M75_SCENES } from './shots-m75.mjs';
import { liveM76Checks, M76_SCENES } from './shots-m76.mjs';
import { liveM77Checks, M77_SCENES } from './shots-m77.mjs';
import { liveM78Checks, M78_SCENES } from './shots-m78.mjs';
import { liveM79Checks, M79_SCENES } from './shots-m79.mjs';
import { liveM80Checks, M80_SCENES } from './shots-m80.mjs';
import { liveM81Checks, M81_SCENES } from './shots-m81.mjs';
import { liveM82Checks, M82_SCENES } from './shots-m82.mjs';
import { liveM85Checks } from './shots-m85.mjs';
import { liveM87Checks } from './shots-m87.mjs';
import { liveM88Checks } from './shots-m88.mjs';
import { liveM89Checks } from './shots-m89.mjs';
import { liveM90Checks } from './shots-m90.mjs';
import { liveM91Checks } from './shots-m91.mjs';
import { liveM92Checks, M92_SCENES } from './shots-m92.mjs';
import { liveM93Checks, M93_SCENES } from './shots-m93.mjs';
import { liveM94Checks, M94_SCENES } from './shots-m94.mjs';
import { liveM95Checks, M95_SCENES } from './shots-m95.mjs';
import { liveM96Checks, M96_SCENES } from './shots-m96.mjs';
import { liveM97Checks, M97_SCENES } from './shots-m97.mjs';
import { liveM98Checks, M98_SCENES } from './shots-m98.mjs';
import { liveM99Checks, M99_SCENES } from './shots-m99.mjs';
import { liveM101Checks, M101_SCENES } from './shots-m101.mjs';
import { liveM103Checks, M103_SCENES } from './shots-m103.mjs';
import { checkBudget } from './budget.mjs';
import { createQuietLog } from './quiet-log.mjs';
import { GROUP_ALIASES, groupOf } from './ci-plan.mjs';
import {
  closeSettings,
  isStacked,
  openSettings,
  setCamera,
  setMode,
  setSheet,
  showInstruments,
  showSection,
  showTab,
  viewBottom,
  isConsole,
} from './ui.mjs';

const OUT_DIR = process.env.SHOTS_OUT ?? 'shots';
const PREFIX = process.env.SHOTS_PREFIX ?? '';
const BASE_PATH = '/sail-learn-and-train/';

/** The three sizes from the spec, a landscape phone (the rotation switch) and an unfolded phone. */
const VIEWPORTS = [
  { name: 'phone-390x844', width: 390, height: 844, layout: 'stacked' },
  { name: 'foldable-820x1000', width: 820, height: 1000, layout: 'console' },
  { name: 'desktop-1440x900', width: 1440, height: 900, layout: 'console' },
  {
    name: 'phone-landscape-844x390',
    width: 844,
    height: 390,
    layout: 'stacked',
    only: [
      'wind-beam-side-port',
      'pt11-jib-sheet-100-bow',
      'm3-jib-fully-furled-sheet-released',
      'm4a-select-vang-side',
      'm4b-port-station-helm',
      'm4c-mast-station-handle-in',
      'm5-labels-side-port',
      'm5-realistic-rope-wrapped-helm',
      'm7-map-close-hauled',
      'm7-instrument',
      'm8-heeled-bow',
      'm8-load',
      'm9-sails-panel-good',
      'm10-wind-tab-gusty',
      'm10-time-bar',
    ],
  },
  {
    name: 'fold6-904x840',
    width: 904,
    height: 840,
    layout: 'console',
    only: ['m136-starboard', 'm136-port', 'm136-helm'],
  },
];

/** Wind presets (PHASE1_SPEC 6.3), shot from the side (port) and from the top (spec 11). */
const WIND_PRESETS = [
  { name: 'head', wd: 0 },
  { name: 'close', wd: 45 },
  { name: 'beam', wd: 90 },
  { name: 'broad', wd: 135 },
  { name: 'run', wd: 175 },
];

/** What to show at each size. `tab` is clicked before the shot. */
const SCENES = [
  ...WIND_PRESETS.flatMap((preset) =>
    ['side-port', 'top'].map((cam) => ({
      name: `wind-${preset.name}-${cam}`,
      query: `?wd=${preset.wd}&ws=12&cam=${cam}`,
    })),
  ),
  // The presets change only the wind (easing is the learner's job). A realistic trim downwind:
  ...['broad', 'run'].flatMap((name) => {
    const wd = WIND_PRESETS.find((preset) => preset.name === name)?.wd;
    return ['side-port', 'top'].map((cam) => ({
      name: `wind-${name}-sheet-eased-${cam}`,
      query: `?wd=${wd}&ws=12&ms=80&cam=${cam}`,
    }));
  }),
  // WORKFLOW M3 checklist, one picture per check.
  { name: 'pt10-wind30-car-port-top', query: '?wd=30&ws=12&cam=top' },
  { name: 'pt10-wind-30-car-stbd-top', query: '?wd=-30&ws=12&cam=top' },
  { name: 'pt10-wind30-bow', query: '?wd=30&ws=12&cam=bow' },
  // M3 review: fully hauled, the car still sits at the leeward end of the track (PT-10).
  { name: 'pt10-sheet-0-wind30-top', query: '?wd=30&ws=12&js=0&cam=top' },
  { name: 'pt10-sheet-0-wind-30-top', query: '?wd=-30&ws=12&js=0&cam=top' },
  { name: 'm3-head-to-wind-jib-flaps-bow', query: '?wd=0&ws=12&cam=bow' },
  { name: 'pt11-jib-sheet-0-top', query: '?wd=90&ws=12&js=0&cam=top' },
  { name: 'pt11-jib-sheet-100-top', query: '?wd=90&ws=12&js=100&cam=top' },
  { name: 'pt11-jib-sheet-0-bow', query: '?wd=90&ws=12&js=0&cam=bow' },
  { name: 'pt11-jib-sheet-100-bow', query: '?wd=90&ws=12&js=100&cam=bow' },
  {
    name: 'pt13-furl-blocked-ropes-tab',
    query: '?js=0&jf=0&cam=side-port&sel=rope_jib_furling_line',
    scrollTo: '.rope-strip',
  },
  {
    name: 'pt13-furl-sheet-90-ropes-tab',
    query: '?js=90&jf=0&cam=side-port&sel=rope_jib_furling_line',
    scrollTo: '.rope-strip',
  },
  // Owner decision after M3: 100 % jib sheet = released, so the jib rolls away completely.
  {
    name: 'm3-jib-fully-furled-sheet-released',
    query: '?js=100&jf=0&cam=side-port&sel=rope_jib_furling_line',
    scrollTo: '.rope-strip',
  },
  { name: 'm3-jib-fully-furled-bow', query: '?js=100&jf=0&cam=bow' },
  // M3 review: released sheet, half furled: the jib keeps its angle and flaps.
  {
    name: 'review-released-half-furled-top',
    query: '?wd=90&ws=12&js=100&jf=50&cam=top&sel=rope_jib_sheet',
    scrollTo: '.rope-strip',
  },
  // M3 review: on a run the panel says the main would block the jib's wind (Phase 2).
  {
    name: 'review-run-jib-note-ropes-tab',
    query: '?wd=175&ws=12&ms=80&cam=top&sel=rope_jib_sheet',
    scrollTo: '.rope-strip',
  },
  // M2 follow-ups: an eased topping lift hangs slack; a hauled one fights the main sheet.
  { name: 'm2fix-topping-lift-eased-sags-side', query: '?wd=90&ws=12&ms=40&cam=side-port' },
  {
    name: 'm2fix-pt06-lift-hauled-sheet-fighting',
    query: '?wd=60&ws=12&tl=0&ms=5&cam=side-port&sel=rope_mainsheet',
    scrollTo: '.rope-strip',
  },
  { name: 'card-jib-sheet', query: '?wd=60&ws=12&cam=side-port&sel=rope_jib_sheet' },
  { name: 'settings-debug', query: '?cam=top&debug=1', settings: 'help' },
  ...M4A_SCENES.map((scene) => ({ ...scene, name: `m4a-${scene.name}` })),
  ...M4B_SCENES.map((scene) => ({ ...scene, name: `m4b-${scene.name}` })),
  ...M4C_SCENES.map((scene) => ({ ...scene, name: `m4c-${scene.name}` })),
  ...M5_SCENES.map((scene) => ({ ...scene, name: `m5-${scene.name}` })),
  ...M6_SCENES.map((scene) => ({ ...scene, name: `m6-${scene.name}` })),
  ...M7_SCENES.map((scene) => ({ ...scene, name: `m7-${scene.name}` })),
  ...M8_SCENES.map((scene) => ({ ...scene, name: `m8-${scene.name}` })),
  ...M9_SCENES.map((scene) => ({ ...scene, name: `m9-${scene.name}` })),
  ...M10_SCENES.map((scene) => ({ ...scene, name: `m10-${scene.name}` })),
  ...M11_SCENES.map((scene) => ({ ...scene, name: `m11-${scene.name}` })),
  ...M12_SCENES.map((scene) => ({ ...scene, name: `m12-${scene.name}` })),
  ...M13_SCENES.map((scene) => ({ ...scene, name: `m13-${scene.name}` })),
  ...M14_SCENES.map((scene) => ({ ...scene, name: `m14-${scene.name}` })),
  ...M15_SCENES.map((scene) => ({ ...scene, name: `m15-${scene.name}` })),
  ...M16_SCENES.map((scene) => ({ ...scene, name: `m16-${scene.name}` })),
  ...M17_SCENES.map((scene) => ({ ...scene, name: `m17-${scene.name}` })),
  ...M18_SCENES.map((scene) => ({ ...scene, name: `m18-${scene.name}` })),
  ...M104_SCENES.map((scene) => ({ ...scene, name: `m104-${scene.name}` })),
  ...M105_SCENES.map((scene) => ({ ...scene, name: `m105-${scene.name}` })),
  ...M19_SCENES.map((scene) => ({ ...scene, name: `m19-${scene.name}` })),
  ...M20_SCENES.map((scene) => ({ ...scene, name: `m20-${scene.name}` })),
  ...M21_SCENES.map((scene) => ({ ...scene, name: `m21-${scene.name}` })),
  ...M22_SCENES.map((scene) => ({ ...scene, name: `m22-${scene.name}` })),
  ...M23_SCENES.map((scene) => ({ ...scene, name: `m23-${scene.name}` })),
  ...M24_SCENES.map((scene) => ({ ...scene, name: `m24-${scene.name}` })),
  ...M25_SCENES.map((scene) => ({ ...scene, name: `m25-${scene.name}` })),
  ...M26_SCENES.map((scene) => ({ ...scene, name: `m26-${scene.name}` })),
  ...M106_SCENES.map((scene) => ({ ...scene, name: `m106-${scene.name}` })),
  ...M107_SCENES.map((scene) => ({ ...scene, name: `m107-${scene.name}` })),
  ...M108_SCENES.map((scene) => ({ ...scene, name: `m108-${scene.name}` })),
  ...M125_SCENES.map((scene) => ({ ...scene, name: `m125-${scene.name}` })),
  ...M126_SCENES.map((scene) => ({ ...scene, name: `m126-${scene.name}` })),
  ...M126B_SCENES.map((scene) => ({ ...scene, name: `m126b-${scene.name}` })),
  ...M128_SCENES.map((scene) => ({ ...scene, name: `m128-${scene.name}` })),
  ...M130_SCENES.map((scene) => ({ ...scene, name: `m130-${scene.name}` })),
  ...M131_SCENES.map((scene) => ({ ...scene, name: `m131-${scene.name}` })),
  ...M132_SCENES.map((scene) => ({ ...scene, name: `m132-${scene.name}` })),
  ...M133_SCENES.map((scene) => ({ ...scene, name: `m133-${scene.name}` })),
  ...M136_SCENES.map((scene) => ({ ...scene, name: `m136-${scene.name}` })),
  ...M137_SCENES.map((scene) => ({ ...scene, name: `m137-${scene.name}` })),
  ...M138_SCENES.map((scene) => ({ ...scene, name: `m138-${scene.name}` })),
  ...M143_SCENES.map((scene) => ({ ...scene, name: `m143-${scene.name}` })),
  ...M144_SCENES.map((scene) => ({ ...scene, name: `m144-${scene.name}` })),
  ...M139_SCENES.map((scene) => ({ ...scene, name: `m139-${scene.name}` })),
  ...M140_SCENES.map((scene) => ({ ...scene, name: `m140-${scene.name}` })),
  ...M157_SCENES.map((scene) => ({ ...scene, name: `m157-${scene.name}` })),
  ...M161_SCENES.map((scene) => ({ ...scene, name: `m161-${scene.name}` })),
  ...M167_SCENES.map((scene) => ({ ...scene, name: `m167-${scene.name}` })),
  ...M109_SCENES.map((scene) => ({ ...scene, name: `m109-${scene.name}` })),
  ...M110_SCENES.map((scene) => ({ ...scene, name: `m110-${scene.name}` })),
  ...M27_SCENES.map((scene) => ({ ...scene, name: `m27-${scene.name}` })),
  ...M28_SCENES.map((scene) => ({ ...scene, name: `m28-${scene.name}` })),
  ...M30_SCENES.map((scene) => ({ ...scene, name: `m30-${scene.name}` })),
  ...M31_SCENES.map((scene) => ({ ...scene, name: `m31-${scene.name}` })),
  ...M32_SCENES.map((scene) => ({ ...scene, name: `m32-${scene.name}` })),
  ...M33_SCENES.map((scene) => ({ ...scene, name: `m33-${scene.name}` })),
  ...M34_SCENES.map((scene) => ({ ...scene, name: `m34-${scene.name}` })),
  ...M35_SCENES.map((scene) => ({ ...scene, name: `m35-${scene.name}` })),
  ...M36_SCENES.map((scene) => ({ ...scene, name: `m36-${scene.name}` })),
  ...M37_SCENES.map((scene) => ({ ...scene, name: `m37-${scene.name}` })),
  ...M38_SCENES.map((scene) => ({ ...scene, name: `m38-${scene.name}` })),
  ...M40_SCENES.map((scene) => ({ ...scene, name: `m40-${scene.name}` })),
  ...M41_SCENES.map((scene) => ({ ...scene, name: `m41-${scene.name}` })),
  ...M42_SCENES.map((scene) => ({ ...scene, name: `m42-${scene.name}` })),
  ...M43_SCENES.map((scene) => ({ ...scene, name: `m43-${scene.name}` })),
  ...M44_SCENES.map((scene) => ({ ...scene, name: `m44-${scene.name}` })),
  ...M45_SCENES.map((scene) => ({ ...scene, name: `m45-${scene.name}` })),
  ...M46_SCENES.map((scene) => ({ ...scene, name: `m46-${scene.name}` })),
  ...M47_SCENES.map((scene) => ({ ...scene, name: `m47-${scene.name}` })),
  ...M48_SCENES.map((scene) => ({ ...scene, name: `m48-${scene.name}` })),
  ...M49_SCENES.map((scene) => ({ ...scene, name: `m49-${scene.name}` })),
  ...M50_SCENES.map((scene) => ({ ...scene, name: `m50-${scene.name}` })),
  ...M170_SCENES.map((scene) => ({ ...scene, name: `m170-${scene.name}` })),
  ...M171_SCENES.map((scene) => ({ ...scene, name: `m171-${scene.name}` })),
  ...M172_SCENES.map((scene) => ({ ...scene, name: `m172-${scene.name}` })),
  ...M173_SCENES.map((scene) => ({ ...scene, name: `m173-${scene.name}` })),
  ...M52_SCENES.map((scene) => ({ ...scene, name: `m52-${scene.name}` })),
  ...M53_SCENES.map((scene) => ({ ...scene, name: `m53-${scene.name}` })),
  ...M55_SCENES.map((scene) => ({ ...scene, name: `m55-${scene.name}` })),
  ...M56_SCENES.map((scene) => ({ ...scene, name: `m56-${scene.name}` })),
  ...M57_SCENES.map((scene) => ({ ...scene, name: `m57-${scene.name}` })),
  ...M58_SCENES.map((scene) => ({ ...scene, name: `m58-${scene.name}` })),
  ...M113_SCENES.map((scene) => ({ ...scene, name: `m113-${scene.name}` })),
  ...M114_SCENES.map((scene) => ({ ...scene, name: `m114-${scene.name}` })),
  ...M115_SCENES.map((scene) => ({ ...scene, name: `m115-${scene.name}` })),
  ...M116_SCENES.map((scene) => ({ ...scene, name: `m116-${scene.name}` })),
  ...M117_SCENES.map((scene) => ({ ...scene, name: `m117-${scene.name}` })),
  ...M118_SCENES.map((scene) => ({ ...scene, name: `m118-${scene.name}` })),
  ...M119_SCENES.map((scene) => ({ ...scene, name: `m119-${scene.name}` })),
  ...M120_SCENES.map((scene) => ({ ...scene, name: `m120-${scene.name}` })),
  ...M121_SCENES.map((scene) => ({ ...scene, name: `m121-${scene.name}` })),
  ...M122_SCENES.map((scene) => ({ ...scene, name: `m122-${scene.name}` })),
  ...M123_SCENES.map((scene) => ({ ...scene, name: `m123-${scene.name}` })),
  ...M59_SCENES.map((scene) => ({ ...scene, name: `m59-${scene.name}` })),
  ...M60_SCENES.map((scene) => ({ ...scene, name: `m60-${scene.name}` })),
  ...M60B_SCENES.map((scene) => ({ ...scene, name: `m60b-${scene.name}` })),
  ...M61_SCENES.map((scene) => ({ ...scene, name: `m61-${scene.name}` })),
  ...M62_SCENES.map((scene) => ({ ...scene, name: `m62-${scene.name}` })),
  ...M63_SCENES.map((scene) => ({ ...scene, name: `m63-${scene.name}` })),
  ...M64_SCENES.map((scene) => ({ ...scene, name: `m64-${scene.name}` })),
  ...M65_SCENES.map((scene) => ({ ...scene, name: `m65-${scene.name}` })),
  ...M66_SCENES.map((scene) => ({ ...scene, name: `m66-${scene.name}` })),
  ...M67_SCENES.map((scene) => ({ ...scene, name: `m67-${scene.name}` })),
  ...M68_SCENES.map((scene) => ({ ...scene, name: `m68-${scene.name}` })),
  ...M69_SCENES.map((scene) => ({ ...scene, name: `m69-${scene.name}` })),
  ...M70_SCENES.map((scene) => ({ ...scene, name: `m70-${scene.name}` })),
  ...M71_SCENES.map((scene) => ({ ...scene, name: `m71-${scene.name}` })),
  ...M72_SCENES.map((scene) => ({ ...scene, name: `m72-${scene.name}` })),
  ...M73_SCENES.map((scene) => ({ ...scene, name: `m73-${scene.name}` })),
  ...M111_SCENES.map((scene) => ({ ...scene, name: `m111-${scene.name}` })),
  ...M112_SCENES.map((scene) => ({ ...scene, name: `m112-${scene.name}` })),
  ...M74_SCENES.map((scene) => ({ ...scene, name: `m74-${scene.name}` })),
  ...M75_SCENES.map((scene) => ({ ...scene, name: `m75-${scene.name}` })),
  ...M76_SCENES.map((scene) => ({ ...scene, name: `m76-${scene.name}` })),
  ...M77_SCENES.map((scene) => ({ ...scene, name: `m77-${scene.name}` })),
  ...M78_SCENES.map((scene) => ({ ...scene, name: `m78-${scene.name}` })),
  ...M79_SCENES.map((scene) => ({ ...scene, name: `m79-${scene.name}` })),
  ...M80_SCENES.map((scene) => ({ ...scene, name: `m80-${scene.name}` })),
  ...M81_SCENES.map((scene) => ({ ...scene, name: `m81-${scene.name}` })),
  ...M82_SCENES.map((scene) => ({ ...scene, name: `m82-${scene.name}` })),
  ...M92_SCENES.map((scene) => ({ ...scene, name: `m92-${scene.name}` })),
  ...M93_SCENES.map((scene) => ({ ...scene, name: `m93-${scene.name}` })),
  ...M94_SCENES.map((scene) => ({ ...scene, name: `m94-${scene.name}` })),
  ...M95_SCENES.map((scene) => ({ ...scene, name: `m95-${scene.name}` })),
  ...M96_SCENES.map((scene) => ({ ...scene, name: `m96-${scene.name}` })),
  ...M97_SCENES.map((scene) => ({ ...scene, name: `m97-${scene.name}` })),
  ...M98_SCENES.map((scene) => ({ ...scene, name: `m98-${scene.name}` })),
  ...M99_SCENES.map((scene) => ({ ...scene, name: `m99-${scene.name}` })),
  ...M101_SCENES.map((scene) => ({ ...scene, name: `m101-${scene.name}` })),
  ...M103_SCENES.map((scene) => ({ ...scene, name: `m103-${scene.name}` })),
];

/** Parts a tap must find somewhere in the sweep (WORKFLOW.md M1 checklist). */
const MUST_IDENTIFY = [
  'part_boom',
  'part_keel',
  'part_hull',
  'part_forestay',
  'part_backstay',
  'part_shroud',
  'sail_main',
  'sail_jib',
  'helm_port',
  'helm_starboard',
  'winch_primary_port',
  'winch_primary_starboard',
  'clutch_bank_a',
  'clutch_bank_b',
  'part_vang_strut',
  'fit_sprayhood',
  'part_lifelines',
  'fit_self_tacking_track',
  'rope_mainsheet',
  'rope_vang',
  'rope_topping_lift',
  'rope_jib_sheet',
  'part_windex',
];

/** Small fittings with an enlarged hit area, by side; each must respond where it is visible. */
const SMALL_CENTRELINE = [
  'part_gooseneck',
  'part_main_furling_gearbox',
  'fit_self_tacking_car',
  'fit_mainsheet_boom_blocks',
  'fit_mainsheet_deck_blocks',
  'fit_mast_base_turning_blocks',
  'part_jib_furler',
];
const SMALL_PORT = ['clutch_bank_b', 'clutch_jib_roll', 'winch_primary_port'];
const SMALL_STARBOARD = ['clutch_bank_a', 'winch_primary_starboard'];
const SMALL_PART_VIEWS = [
  { cam: 'side-port', expected: [...SMALL_CENTRELINE, ...SMALL_PORT] },
  { cam: 'side-starboard', expected: [...SMALL_CENTRELINE, ...SMALL_STARBOARD] },
  // M3b: the furling gearbox is on the mast's aft face under the gooseneck: hidden from above.
  {
    cam: 'top',
    expected: [
      ...SMALL_CENTRELINE.filter((id) => id !== 'part_main_furling_gearbox'),
      ...SMALL_PORT,
      ...SMALL_STARBOARD,
    ],
  },
];

/** Parts that must never be drawn (not on the reference boat). */
const MUST_NOT_IDENTIFY = ['winch_secondary_port', 'winch_secondary_starboard'];

const LAUNCH_ARGS = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
];

// Vite's note about the config's extensionless import would print on every run (quiet output).
process.env.VITE_CONFIG_NATIVE_IGNORE_WARNING = 'true';
const server = await preview({ preview: { port: 4173, strictPort: false }, logLevel: 'warn' });
const origin =
  server.resolvedUrls?.local[0]?.replace(/\/sail-learn-and-train\/?$/, '') ??
  'http://localhost:4173';
const browser = await chromium.launch({
  args: LAUNCH_ARGS,
  executablePath: process.env.SHOTS_CHROMIUM || undefined,
});

// SHOTS_KEEP=1 keeps the files already there (re-shooting one scene with SHOTS_SCENE).
if (process.env.SHOTS_KEEP !== '1') await rm(OUT_DIR, { recursive: true, force: true });
await mkdir(OUT_DIR, { recursive: true });

const problems = [];
// Quiet by default: the lines of a scene, a tap sweep or a live group are held back and printed only
// if that unit went wrong. Every check calls console.log directly, so the runner swaps it (log.begin
// and log.end below mark the units); `live group <name>: <n> s`, the failures and the last line
// always print.
const log = createQuietLog({ verbose: process.env.SHOTS_VERBOSE === '1', problems });
log.install();
let sceneShots = 0;

/**
 * The test clock (live checks of M4a, M4b and M4c; CLAUDE.md, "Running the browser checks"). The app's
 * time (timers, animation frames, `performance.now`, `Date`) stands still and moves only when a
 * check waits: `page.waitForTimeout(ms)` then moves it on by exactly `ms`, in animation frames of
 * at most TEST_FRAME_MS. So a check gets the same app time on any machine: a busy runner is slower
 * but no longer changes what the app did (the M4c crank check failed at random before, because
 * its finger moves came slower than the app's 200 ms crank stop). The paused app also stops
 * drawing between steps, which makes mouse and finger drags much faster.
 */
const TEST_CLOCK_START = Date.parse('2026-06-21T12:00:00Z');
/** One animation frame per this many ms of app time: the app's longest step (MAX_STEP_S). */
const TEST_FRAME_MS = 100;

/**
 * Moves the test clock on by `ms`, one animation frame per TEST_FRAME_MS (or less). Each frame is
 * drawn to the end before the next one starts: nothing else paces the frames of a paused clock,
 * and at desktop size a backlog of 3D frames made the next screenshot wait for over 15 s.
 */
async function runTestClock(page, ms) {
  for (let left = ms; left > 0; left -= TEST_FRAME_MS) {
    await page.clock.fastForward(Math.min(TEST_FRAME_MS, left));
    await waitForGpu(page);
  }
}

/**
 * Waits until the GPU has done the 3D view's drawing so far (a WebGL fence, polled from here: the
 * page's own timers stand still on the test clock; reading a pixel instead logs a warning).
 */
async function waitForGpu(page) {
  const fenced = await page.evaluate(() => {
    const gl = document.querySelector('canvas.scene-canvas')?.getContext('webgl2');
    if (!gl) return false;
    window.__testFence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    return window.__testFence !== null;
  });
  while (fenced) {
    const done = await page.evaluate(() => {
      const gl = document.querySelector('canvas.scene-canvas')?.getContext('webgl2');
      if (!gl || gl.getSyncParameter(window.__testFence, gl.SYNC_STATUS) === gl.SIGNALED) {
        gl?.deleteSync(window.__testFence);
        return true;
      }
      return false;
    });
    if (done) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

/**
 * Opens a page. `testClock: true` puts it on the test clock (above). A check that waits for
 * something that does not depend on the app's time (a CSS transition) uses a real wait instead:
 * `page.realWaitForTimeout(ms)`. `welcome: true` leaves the welcome card (M85) unmarked as seen;
 * `closeUp: true` lets the close-up window (M143) open by itself. It stands in the corner that the
 * other checks tap, so they start with it closed.
 */
async function openPage(
  viewport,
  label,
  query,
  { testClock = false, welcome = false, touch = false, closeUp = false } = {},
) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 1,
    hasTouch: viewport.width < 1000 || touch,
    isMobile: false,
    // The worker for use without internet (M162) would load every file once more on every page.
    serviceWorkers: 'block',
  });
  if (!welcome) {
    // The welcome card (M85) would cover older pages: mark it seen, as a returning visitor.
    await context.addInitScript(() => {
      try {
        localStorage.setItem('sail-learn.welcome', '1');
      } catch {
        // Storage blocked: nothing to mark.
      }
    });
  }
  if (!closeUp) {
    await context.addInitScript(() => {
      try {
        const kept = JSON.parse(localStorage.getItem('sail-learn.teaching') ?? '{}');
        const closed = { 'closeUp.easy': false, 'closeUp.realistic': false };
        localStorage.setItem('sail-learn.teaching', JSON.stringify({ ...closed, ...kept }));
      } catch {
        // Storage blocked: the window opens by itself.
      }
    });
  }
  if (testClock) {
    await context.clock.install({ time: TEST_CLOCK_START });
    await context.clock.pauseAt(TEST_CLOCK_START + 1000);
  }
  const page = await context.newPage();
  if (testClock) {
    page.realWaitForTimeout = page.waitForTimeout.bind(page);
    page.waitForTimeout = (ms) => runTestClock(page, ms);
  }
  // A picture of the high detail can take longer than Playwright's 30 s on a slow GitHub machine. A
  // ceiling, not a pause: it returns as soon as the picture is there.
  const takeScreenshot = page.screenshot.bind(page);
  page.screenshot = (options) => takeScreenshot({ timeout: 120_000, ...options });
  page.on('console', (message) => {
    // Playwright's own word for `serviceWorkers: 'block'` above.
    if (message.text() === 'Service Worker registration blocked by Playwright') return;
    if (message.type() === 'error' || message.type() === 'warning') {
      problems.push(`${label}: console ${message.type()}: ${message.text()}`);
    }
  });
  page.on('response', (response) => {
    if (response.status() >= 400)
      console.log(`${label}: HTTP ${response.status()} ${response.url()}`);
  });
  page.on('pageerror', (error) => problems.push(`${label}: page error: ${error.message}`));
  // Since M6 the app opens Sailing. The older scenes and checks are about the ropes and sails,
  // so they open Held still (the Phase 1 picture); Phase 2 ones (label contains "m6" … "m19")
  // Phase 5 ones ("m25" …), the M36 … M39 ones and Phase 7's ("m40" …) sail.
  const held =
    /m([6-9]|1\d|2[5-9]|3[6-9]|4[0-7]|4[89]|5\d|6\d|7\d|8\d|9\d)/.test(label) ||
    /[?&]held=/.test(query);
  let url = held ? query : `${query}${query.includes('?') ? '&' : '?'}held=1`;
  // Since M14 the water is Coastal by default. Everything older keeps its Phase 2 picture on
  // flat water (the boat would rock under the tap sweeps), unless it is about the waves itself.
  if (
    !/m(1[4-9]|2[5-9]|3[6-9]|4[0-7]|4[89]|5\d|6\d|7\d|8\d|9\d)/.test(label) &&
    !/[?&]sea=/.test(query)
  ) {
    url += `${url.includes('?') ? '&' : '?'}sea=flat`;
  }
  // Since M17 the clock chip shows. Everything older hides it, so the tap sweeps do not open
  // the clock card.
  if (
    !/m(1[7-9]|2[5-9]|3[6-9]|4[0-7]|4[89]|5\d|6\d|7\d|8\d|9\d)/.test(label) &&
    !/[?&]clock=/.test(query)
  ) {
    url += `${url.includes('?') ? '&' : '?'}clock=0`;
  }
  // Since M28 the mini-map shows while sailing. Everything but the M28, M29 and M38 checks hides it,
  // so it never changes an older picture or tap.
  if (
    !/m(17\d|28|29|38|39|4[0-7]|4[89]|5\d|6\d|7\d|8\d|9\d)/.test(label) &&
    !/[?&]mm=/.test(query)
  ) {
    url += `${url.includes('?') ? '&' : '?'}mm=0`;
  }
  await page.goto(`${origin}${BASE_PATH}${url}`, { waitUntil: 'networkidle' });
  // On the map (M7) the 3D canvas is hidden but still in the page.
  // A ceiling, not a pause: it returns as soon as the canvas is in the page (a loaded runner can
  // take longer than 10 s to start a page while other pages are still drawing).
  await page.waitForSelector('canvas.scene-canvas', { state: 'attached', timeout: 30_000 });
  // Since M35 every section starts folded. The checks older than that were written for the panel
  // with Ropes (Learn mode: Learn) open, so they start from that; the M27, M29, M35, M36, M37 and M38 checks are
  // about the folded start and open what they need themselves.
  if (
    !/m(17\d|27|29|35|36|37|38|39|4[89]|5\d|6\d|7\d|8\d|9\d)/.test(label) &&
    !/^budget /.test(label) &&
    (await page.locator('[data-open="true"]').count()) === 0
  ) {
    await showSection(page, /[?&](m=learn|learn=)/.test(query) ? 'learn' : 'ropes');
    // Opening raised a half-height sheet; the older checks start with it at half.
    await setSheet(page, 'half');
  }
  return { context, page };
}

/** `openPage` on the test clock (the M4a, M4b and M4c live checks). */
const openOnTestClock = (viewport, label, query, options = {}) =>
  openPage(viewport, label, query, { ...options, testClock: true });

const cardPart = (page) =>
  page.evaluate(() => {
    const card = document.querySelector('[data-testid="info-card"]');
    // Stacked layout: a rope shown in the Ropes tab's strip keeps the card away (M4a).
    if (!card || (card.hidden && !card.hasAttribute('data-in-panel'))) return null;
    return {
      id: card.getAttribute('data-part-id'),
      name: card.querySelector('.card-name')?.textContent ?? '',
    };
  });

/** Text of the mainsheet control's lines ("… paid out", "Mainsail filled, boom 34° out"). */
const mainsheetMeta = (page) =>
  page.locator('.rope-strip [data-part-id="rope_mainsheet"] .control-meta').innerText();

const boomAngle = async (page) => {
  const text = await mainsheetMeta(page);
  const match = /boom (\d+)° out/.exec(text);
  return match ? Number(match[1]) : NaN;
};

/**
 * M2 live checks (WORKFLOW M2): presets, rope controls and keyboard reach the URL; easing the
 * sheet from the centre moves the boom more than easing far out (PT-06); wind 170 → 180 →
 * −170 → −165 gives a gybe (PT-05); a held + button repeats.
 */
async function liveM2Checks() {
  const phone = VIEWPORTS[0];
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M2 ${what}: ${detail}`);
    console.log(`live M2 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };

  // PT-06: angle per 10 % of sheet, near the centre and far out (beam reach, vang eased).
  const angles = {};
  for (const ms of [0, 10, 70, 80]) {
    const { context, page } = await openPage(
      phone,
      `pt06 ms=${ms}`,
      `?wd=90&ws=12&vg=100&ms=${ms}&sel=rope_mainsheet`,
    );
    await page.waitForTimeout(400);
    angles[ms] = await boomAngle(page);
    await context.close();
  }
  const first = angles[10] - angles[0];
  const late = angles[80] - angles[70];
  check('PT-06 first vs late 10 %', first > late, `${first}° vs ${late}°`);

  // Gybe: wind 170 → 180 → −170 → −165 with the dial's keyboard (step 5).
  {
    const { context, page } = await openPage(phone, 'gybe', '?wd=170&ws=12&ms=100&cam=top');
    await showSection(page, 'conditions');
    const dial = page.getByTestId('wind-dial');
    await dial.focus();
    const gybeShown = () => page.getByTestId('gybe-label').isVisible();
    const leeShown = () => page.getByTestId('by-the-lee-label').isVisible();
    for (let i = 0; i < 4; i += 1) {
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(400);
    }
    const url = await page.evaluate(() => window.location.search);
    check('dial wd 170 → −170', url.includes('wd=-170'), url);
    check('no gybe at −170', !(await gybeShown()), 'label hidden');
    check('by the lee at −170', await leeShown(), 'label shown');
    await page.screenshot({
      path: path.join(OUT_DIR, `${PREFIX}live-phone-by-the-lee-wd-170.png`),
    });
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(250);
    check('gybe at −165', await gybeShown(), 'label shown');
    await page.screenshot({ path: path.join(OUT_DIR, `${PREFIX}live-phone-gybe-wd-165.png`) });
    await context.close();
  }

  // Tack: wind 40 → −40 across the bow with the dial keys: "Tack", never "GYBE".
  {
    const { context, page } = await openPage(phone, 'tack', '?wd=40&ws=12&ms=20&cam=top');
    await showSection(page, 'conditions');
    await page.getByTestId('wind-dial').focus();
    let sawGybe = false;
    let sawTack = false;
    for (let i = 0; i < 16; i += 1) {
      await page.keyboard.press('ArrowLeft');
      await page.waitForTimeout(120);
      sawGybe ||= await page.getByTestId('gybe-label').isVisible();
      sawTack ||= await page.getByTestId('tack-label').isVisible();
    }
    await page.waitForTimeout(500);
    const url = await page.evaluate(() => window.location.search);
    check('dial wd 40 → −40', url.includes('wd=-40'), url);
    check('tack shows "Tack", not "GYBE"', sawTack && !sawGybe, `tack ${sawTack}, gybe ${sawGybe}`);
    await page.screenshot({ path: path.join(OUT_DIR, `${PREFIX}live-phone-tack-wd-40.png`) });
    await context.close();
  }

  // Presets, slider keyboard, held + button.
  {
    const { context, page } = await openPage(phone, 'controls', '?wd=0&ws=5&ms=30');
    await showSection(page, 'conditions');
    await page.getByRole('button', { name: 'Beam, starboard' }).click();
    await page.waitForTimeout(500);
    let url = await page.evaluate(() => window.location.search);
    check('preset beam', url.includes('wd=90&ws=12'), url);
    await showSection(page, 'ropes');
    await page.locator('[data-select="rope_mainsheet"]').click();
    await page.getByLabel('Mainsheet', { exact: true }).focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(500);
    url = await page.evaluate(() => window.location.search);
    check('slider arrow key', url.includes('ms=35'), url);
    await page.locator('[data-select="rope_vang"]').click();
    const plus = page.getByRole('button', { name: 'More: Vang' });
    const box = await plus.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(1500);
    await page.mouse.up();
    await page.waitForTimeout(500);
    url = await page.evaluate(() => window.location.search);
    const vg = Number(/vg=(\d+)/.exec(url)?.[1]);
    check('held + repeats', vg >= 70, `vg=${vg}`);
    await page.waitForTimeout(800);
    await page.screenshot({
      path: path.join(OUT_DIR, `${PREFIX}live-phone-after-preset-and-controls.png`),
    });
    await context.close();
  }
}

/** Text of a rope control's lines, by its rope id (selected first, so the strip shows it). */
const controlMeta = async (page, ropeId) => {
  await page.locator(`[data-select="${ropeId}"]`).click();
  return page.locator(`.rope-strip [data-part-id="${ropeId}"] .control-meta`).innerText();
};

/**
 * M3 live checks (WORKFLOW M3): the car slides across when the wind crosses the bow (PT-10);
 * furling with the sheet hauled stops with a hint, easing the sheet lets it continue (PT-13).
 */
async function liveM3Checks() {
  const phone = VIEWPORTS[0];
  const check = (what, ok, detail) => {
    if (!ok) problems.push(`live M3 ${what}: ${detail}`);
    console.log(`live M3 ${what}: ${detail} ${ok ? 'ok' : 'WRONG'}`);
  };

  // PT-10: wind 30 → −30 with the dial keys (step 5): the car crosses to starboard.
  {
    const { context, page } = await openPage(phone, 'pt10', '?wd=30&ws=12&js=0&cam=top');
    const before = await controlMeta(page, 'rope_jib_sheet');
    check('car at port end at +30', before.includes('port end'), before.replace(/\n/g, ' | '));
    await showSection(page, 'conditions');
    await page.getByTestId('wind-dial').focus();
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press('ArrowLeft');
      await page.waitForTimeout(80);
    }
    await page.waitForTimeout(1200);
    const url = await page.evaluate(() => window.location.search);
    check('dial wd 30 → −30', url.includes('wd=-30'), url);
    await page.screenshot({ path: path.join(OUT_DIR, `${PREFIX}live-phone-pt10-after-wd-30.png`) });
    await showSection(page, 'ropes');
    const after = await controlMeta(page, 'rope_jib_sheet');
    check(
      'car at starboard end at −30',
      after.includes('starboard end'),
      after.replace(/\n/g, ' | '),
    );
    await context.close();
  }

  // PT-13: sheet hauled, furl the jib with the keyboard (Home = 0 %): stops with the hint.
  {
    const { context, page } = await openPage(phone, 'pt13', '?wd=60&ws=12&js=0&cam=side-port');
    await page.locator('[data-select="rope_jib_furling_line"]').click();
    await page.getByLabel('Jib out', { exact: true }).focus();
    await page.keyboard.press('Home');
    await page.waitForTimeout(1500);
    let meta = await controlMeta(page, 'rope_jib_furling_line');
    check(
      'furl blocked with the sheet hauled',
      meta.includes('Ease the jib sheet'),
      meta.replace(/\n/g, ' | '),
    );
    await page.locator('.rope-strip').scrollIntoViewIfNeeded();
    await page.screenshot({
      path: path.join(OUT_DIR, `${PREFIX}live-phone-pt13-furl-blocked.png`),
    });
    // Sheet 90 %: the furl continues, but stops again with the hint.
    await page.locator('[data-select="rope_jib_sheet"]').click();
    const sheet = page.getByLabel('Jib sheet', { exact: true });
    await sheet.focus();
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(3000);
    meta = await controlMeta(page, 'rope_jib_furling_line');
    await page.locator('[data-select="rope_jib_sheet"]').click();
    const stopped = Number(/stopped at (\d+) %/.exec(meta)?.[1] ?? NaN);
    check('sheet 90 %: the furl continues, then stops', stopped < 80, meta.replace(/\n/g, ' | '));
    // 100 % = released: the furl completes, the hint goes away, the furling line is all in.
    await sheet.focus();
    await page.keyboard.press('End');
    await page.waitForTimeout(3000);
    meta = await controlMeta(page, 'rope_jib_furling_line');
    check(
      'sheet 100 % (released): the jib furls completely',
      !meta.includes('Ease the jib sheet') && meta.includes('0.0 m of line paid out'),
      meta.replace(/\n/g, ' | '),
    );
    await page.locator('.rope-strip').scrollIntoViewIfNeeded();
    await page.screenshot({
      path: path.join(OUT_DIR, `${PREFIX}live-phone-pt13-sheet-released-furled.png`),
    });
    await context.close();
  }
}

const ONLY_LIVE = process.env.SHOTS_ONLY_LIVE === '1';
const ONLY_SMALL = process.env.SHOTS_ONLY_SMALL === '1';
/** SHOTS_ONLY=m9,m10: only these milestones' scenes and live checks. */
const ONLY = [
  ...new Set(
    (process.env.SHOTS_ONLY ?? '')
      .split(',')
      .map((m) => m.trim().toLowerCase())
      .filter(Boolean)
      // A group merged into another one (GROUP_ALIASES) runs as part of that one.
      .map(groupOf),
  ),
];
/** The milestones whose scenes belong to those groups: the groups and the ones merged into them. */
const ONLY_SCENES = ONLY.flatMap((name) => [
  name,
  ...Object.keys(GROUP_ALIASES).filter((alias) => GROUP_ALIASES[alias] === name),
]);
const QUICK = ONLY_LIVE || ONLY.length > 0 || process.env.SHOTS_NO_TAPS === '1';
const NO_LIVE = process.env.SHOTS_NO_LIVE === '1';
/** SHOTS_SKIP=general,m4b: live-check groups to leave out (another CI part runs them). */
const SKIP = (process.env.SHOTS_SKIP ?? '')
  .split(',')
  .map((m) => m.trim().toLowerCase())
  .filter(Boolean)
  .map(groupOf);
// SHOTS_SHARD=1/2: every 2nd scene starting with the 1st (CI splits the scenes in two parts).
const SHARD = /^(\d+)\/(\d+)$/.exec(process.env.SHOTS_SHARD ?? '');
const inShard = (index) => !SHARD || index % Number(SHARD[2]) === Number(SHARD[1]) - 1;
/** SHOTS_SIZES=phone (CI): each scene at one size, the phone's or its own `ciSize`. */
const ONE_SIZE = process.env.SHOTS_SIZES === 'phone';
const atSceneSize = (scene, viewport) =>
  !ONE_SIZE || viewport.name === (scene.ciSize ?? VIEWPORTS[0].name);

/**
 * Live checks on one page, no reload (M0–M4a): layout follows resizes; camera buttons and
 * dragging reach the URL; then the M2, M3 and M4a checklists.
 */
async function liveGeneralChecks() {
  // Labels in 3D off (M5), so the drag starts on the boat, not on a label.
  const { context, page } = await openPage(VIEWPORTS[0], 'live', '?lb=0');
  const steps = [
    { width: 390, height: 844, layout: 'stacked' },
    { width: 844, height: 390, layout: 'stacked' },
    { width: 699, height: 600, layout: 'stacked' },
    { width: 800, height: 600, layout: 'console' },
    { width: 800, height: 1001, layout: 'stacked' },
    { width: 820, height: 1000, layout: 'console' },
    { width: 904, height: 840, layout: 'console' },
    { width: 1440, height: 900, layout: 'console' },
  ];
  for (const step of steps) {
    await page.setViewportSize({ width: step.width, height: step.height });
    // Software WebGL in the headless browser is slow: give the resize event time to land.
    await page.waitForTimeout(800);
    const layout = await page.evaluate(() => document.documentElement.dataset.layout);
    const ok = layout === step.layout;
    if (!ok)
      problems.push(`live resize ${step.width}x${step.height}: ${layout}, expected ${step.layout}`);
    console.log(`live resize ${step.width}x${step.height} -> ${layout} ${ok ? 'ok' : 'WRONG'}`);
  }
  const expectUrl = async (what, expected) => {
    // The address bar follows after a 300 ms debounce; at High detail one software-rendered
    // frame can take longer than that, so wait up to 3 s for it rather than a fixed 0.5 s.
    await page
      .waitForFunction((want) => window.location.search === want, expected, { timeout: 3000 })
      .catch(() => undefined);
    const search = await page.evaluate(() => window.location.search);
    const ok = search === expected;
    if (!ok) problems.push(`live ${what}: got ${search}, expected ${expected}`);
    console.log(`live ${what} -> ${search} ${ok ? 'ok' : 'WRONG'}`);
  };
  const c = 'ms=30&js=30&vg=50&tl=100&mf=100&jf=100&rd=0&wd=60&ws=12';
  await setCamera(page, 'top');
  // The phone-sized screen starts at low detail (M3b).
  await expectUrl('Top button', `?v=1&${c}&cam=top&step=5&detail=low&mm=0&held=1&sea=flat&clock=0`);
  const canvas = await page.locator('canvas.scene-canvas').boundingBox();
  const cx = canvas.x + canvas.width / 2;
  const cy = canvas.y + canvas.height / 3;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let i = 1; i <= 10; i += 1) await page.mouse.move(cx + i * 15, cy + i * 4);
  await page.mouse.up();
  await expectUrl('drag', `?v=1&${c}&cam=free&step=5&detail=low&mm=0&held=1&sea=flat&clock=0`);
  // The camera is set before the settings open (the card covers part of the view).
  await setCamera(page, 'side-starboard');
  await openSettings(page, 'boat');
  await page.getByText('1 %', { exact: true }).click();
  await openSettings(page, 'help');
  await page.locator('#debug-toggle').check();
  await expectUrl(
    'View tab',
    `?v=1&${c}&cam=side-starboard&step=1&detail=low&mm=0&held=1&sea=flat&clock=0&debug=1`,
  );
  // Detail: High rebuilds the boat with shadows and reflections; the overlay says so.
  await openSettings(page, 'see');
  await page.getByText('High', { exact: true }).click();
  await expectUrl(
    'Detail high',
    `?v=1&${c}&cam=side-starboard&step=1&detail=high&mm=0&held=1&sea=flat&clock=0&debug=1`,
  );
  await page.waitForTimeout(1500);
  const overlay = await page.getByTestId('debug-overlay').innerText();
  const ok = /Detail\s+high/.test(overlay) && /Draw calls\s+\d+/.test(overlay);
  if (!ok) problems.push(`live Detail high: overlay says ${overlay.replace(/\n/g, ' | ')}`);
  console.log(`live Detail high -> overlay ${ok ? 'ok' : 'WRONG'}`);
  await page.screenshot({
    path: path.join(OUT_DIR, `${PREFIX}live-desktop-settings-detail-high.png`),
  });
  await page.getByText('Low', { exact: true }).click();
  await expectUrl(
    'Detail low',
    `?v=1&${c}&cam=side-starboard&step=1&detail=low&mm=0&held=1&sea=flat&clock=0&debug=1`,
  );
  await closeSettings(page);
  await context.close();

  await liveM2Checks();
  await liveM3Checks();
  await liveM4aChecks({
    openPage: openOnTestClock,
    viewports: VIEWPORTS,
    outDir: OUT_DIR,
    prefix: PREFIX,
    problems,
  });
}

try {
  for (const viewport of ONLY_LIVE || ONLY_SMALL || process.env.SHOTS_NO_SCENES === '1'
    ? []
    : VIEWPORTS) {
    for (const scene of SCENES) {
      if (!atSceneSize(scene, viewport)) continue;
      if (viewport.only && !viewport.only.includes(scene.name)) continue;
      if (scene.viewports && !scene.viewports.includes(viewport.name)) continue;
      if (ONLY.length > 0 && !ONLY_SCENES.some((m) => scene.name.startsWith(`${m}-`))) continue;
      if (process.env.SHOTS_SCENE && !scene.name.includes(process.env.SHOTS_SCENE)) continue;
      if (!inShard(SCENES.indexOf(scene))) continue;
      const label = `${viewport.name}/${scene.name}`;
      log.begin(label);
      const { context, page } = await openPage(viewport, label, scene.query, {
        closeUp: scene.closeUp,
      });
      if (scene.mode) await setMode(page, scene.mode);
      if (scene.section) await showSection(page, scene.section);
      // M170: a place of the phone (a no-op at the wider sizes).
      if (scene.tab) await showTab(page, scene.tab);
      // M52: the mode card (a no-op on the phone, which has its places).
      if (scene.card === 'mode' && !(await isStacked(page))) {
        await page.getByTestId('mode-chip').click();
      }
      // The settings: `true` for the front page, or the page to open.
      if (scene.settings)
        await openSettings(page, scene.settings === true ? undefined : scene.settings);
      if (scene.sheet) await setSheet(page, scene.sheet);
      // Only the phone's strips fold these; the console has none.
      if (scene.open && (await isStacked(page))) {
        await page.locator(`.rope-strip > :not([hidden]) ${scene.open} summary`).click();
      }
      // `clickConsole`: the ids where the console has another button for it.
      const clicks = (await isConsole(page)) ? (scene.clickConsole ?? scene.click) : scene.click;
      for (const id of clicks ?? []) {
        if (id === 'time-open' || id === 'clock-chip') await showInstruments(page);
        await page.getByTestId(id).click();
      }
      // `type`: fill an input after the tab and click steps (M21's search box).
      if (scene.type) await page.getByTestId(scene.type.testId).fill(scene.type.text);
      // Since M35 sections start folded: open the one that holds the target (the sheet goes
      // back to the scene's height, since opening raises a half-height sheet).
      for (const target of [scene.scrollTo, scene.centre]) {
        const holder = target
          ? await page
              .locator(target)
              .first()
              .evaluate((el) => el.closest('[data-section]')?.dataset.section ?? null)
          : null;
        if (holder) {
          await showSection(page, holder);
          await setSheet(page, scene.sheet ?? 'half');
        }
      }
      if (scene.scrollTo) await page.locator(scene.scrollTo).scrollIntoViewIfNeeded();
      // `centre`: scroll the panel so this part sits in the middle of it (M4c).
      if (scene.centre) {
        await page.locator(scene.centre).evaluate((el) => el.scrollIntoView({ block: 'center' }));
      }
      await page.waitForTimeout(scene.waitMs ?? 1200);

      const facts = await page.evaluate(() => ({
        layout: document.documentElement.dataset.layout,
        scrollWidth: document.documentElement.scrollWidth,
        scrollHeight: document.documentElement.scrollHeight,
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        sceneError: document.querySelector('.scene-error')?.textContent ?? null,
        panelOverflow: (() => {
          return Math.max(
            0,
            ...[...document.querySelectorAll('.panel-scroll, .section-body')].map(
              (node) => node.scrollWidth - node.clientWidth,
            ),
          );
        })(),
        version: document.querySelector('[data-testid="build-version"]')?.textContent ?? null,
        url: window.location.search,
      }));
      if (facts.layout !== viewport.layout) {
        problems.push(`${label}: layout ${facts.layout}, expected ${viewport.layout}`);
      }
      if (facts.scrollWidth > facts.innerWidth) {
        problems.push(
          `${label}: page scrolls sideways (${facts.scrollWidth} > ${facts.innerWidth})`,
        );
      }
      if (facts.scrollHeight > facts.innerHeight) {
        problems.push(
          `${label}: page scrolls vertically (${facts.scrollHeight} > ${facts.innerHeight})`,
        );
      }
      if (facts.sceneError) problems.push(`${label}: ${facts.sceneError}`);
      if (facts.panelOverflow > 0) {
        problems.push(`${label}: panel content is ${facts.panelOverflow} px too wide`);
      }

      const file = path.join(OUT_DIR, `${PREFIX}${viewport.name}-${scene.name}.png`);
      await page.screenshot({ path: file });
      console.log(`${file}  layout=${facts.layout}  ${facts.version}  ${facts.url}`);
      await context.close();
      sceneShots += 1;
      log.end();
    }
  }

  // Tap-to-identify sweep: tap a grid over the 3D view in several presets and collect what the
  // card shows. Every tap must give a registered part with a name (or nothing, for the sky).
  const found = new Map();
  const sweeps = QUICK
    ? []
    : [
        { viewport: VIEWPORTS[0], cam: 'side-port' },
        { viewport: VIEWPORTS[0], cam: 'bow' },
        { viewport: VIEWPORTS[0], cam: 'helm' },
        // M32: the port winch was found by a single tap in the starboard view before the cleats
        // and fairleads came; from the helm on the desktop it is large on screen.
        { viewport: VIEWPORTS[2], cam: 'helm' },
        { viewport: VIEWPORTS[2], cam: 'side-starboard' },
        { viewport: VIEWPORTS[2], cam: 'top' },
        // M34: the backstay's two ends now run in a V over the starboard wheel in the top view,
        // which is edge-on there (a thin line), so the 24 px sweep may miss it. A finer sweep
        // of the same view finds it (5 taps at 12 px).
        { viewport: VIEWPORTS[2], cam: 'top', step: 12 },
      ];
  for (const { viewport, cam, step: fixedStep } of sweeps) {
    const label = `taps ${viewport.name}/${cam}${fixedStep ? ` (${fixedStep} px)` : ''}`;
    log.begin(label);
    // Labels in 3D off (M5): they are tappable and would stand in front of the parts.
    const { context, page } = await openPage(viewport, label, `?cam=${cam}&lb=0`);
    // The boat is framed largest with the sheet at its lowest (M26).
    await setSheet(page, 'peek');
    await page.waitForTimeout(800);
    const box = await page.locator('canvas.scene-canvas').boundingBox();
    const barTop = await viewBottom(page);
    const step = fixedStep ?? (viewport.width < 500 ? 14 : 24);
    let taps = 0;
    // M99: two taps close in time and place are a double tap (it centres the camera and does not
    // select). The grid is visited with a stride, so consecutive taps are more than 24 px apart
    // (SCENE.picking.doubleTapMaxPx).
    const stride = Math.floor(24 / step) + 1;
    const recent = [];
    const sweepStart = Date.now();
    let changedAt = '';
    for (let y = box.y + step / 2; y < barTop - 4; y += step) {
      const columns = [];
      for (let x = box.x + step / 2; x < box.x + box.width; x += step) columns.push(x);
      const order = [];
      for (let first = 0; first < stride; first += 1) {
        for (let i = first; i < columns.length; i += stride) order.push(columns[i]);
      }
      for (const x of order) {
        await page.mouse.click(x, y);
        taps += 1;
        // Issue #205: on a camera change, name the taps just before it (page.url() costs no round trip).
        recent.push(`#${taps} (${Math.round(x)},${Math.round(y)}) +${Date.now() - sweepStart} ms`);
        if (recent.length > 6) recent.shift();
        if (!changedAt && !page.url().includes(`cam=${cam}`)) changedAt = recent.join(', ');
        // M170: a tap on the gear raises the sheet, which would then take the taps below it (the
        // settings show the language buttons): lower it again.
        if (
          viewport.layout === 'stacked' &&
          (await page.getByTestId('sheet').getAttribute('data-sheet')) !== 'peek'
        ) {
          await setSheet(page, 'peek');
        }
        const part = await cardPart(page);
        if (!part) continue;
        if (!part.id || !part.name) problems.push(`${label}: tap at ${x},${y} gave an empty card`);
        found.set(part.id, (found.get(part.id) ?? 0) + 1);
        await page.keyboard.press('Escape');
      }
    }
    const search = await page.evaluate(() => window.location.search);
    if (!search.includes(`cam=${cam}`))
      problems.push(`${label}: taps changed the camera (${search}); last taps: ${changedAt}`);
    console.log(`${label}: ${taps} taps`);
    await context.close();
    log.end();
  }
  // Issue #203: a finger-long tap on the 3D view while a helm view button's glide runs must not
  // turn the camera to Free (the gesture used to take the glide's own movement for a hand move).
  if (!QUICK) {
    const label = `taps ${VIEWPORTS[0].name}/helm tap during glide`;
    log.begin(label);
    const { context, page } = await openPage(VIEWPORTS[0], label, '?cam=helm&lb=0');
    await setSheet(page, 'peek');
    await page.waitForTimeout(800);
    const box = await page.locator('canvas.scene-canvas').boundingBox();
    await page.getByTestId('helm-other-wheel').click();
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.45);
    await page.mouse.down();
    await page.waitForTimeout(100);
    await page.mouse.up();
    await page.waitForTimeout(800);
    const search = await page.evaluate(() => window.location.search);
    if (!search.includes('cam=helm'))
      problems.push(`${label}: the tap changed the camera (${search})`);
    console.log(`${label}: ${search.includes('cam=helm') ? 'camera kept' : 'camera changed'}`);
    await context.close();
    log.end();
  }
  log.begin('tap sweep summary');
  console.log(
    `identified by tapping: ${[...found.entries()].map(([id, n]) => `${id}×${n}`).join(', ')}`,
  );
  for (const id of QUICK ? [] : MUST_IDENTIFY) {
    if (!found.has(id)) problems.push(`tap sweep never identified ${id}`);
  }
  for (const id of MUST_NOT_IDENTIFY) {
    if (found.has(id)) problems.push(`tap sweep found ${id}, which should not be drawn`);
  }
  log.end();

  // Small fittings: in the default Side and Top views, a real tap on each one's hit-area centre
  // (positions from the debug-only hook) must show its card.
  for (const viewport of QUICK && !ONLY_SMALL ? [] : VIEWPORTS.slice(0, 3)) {
    for (const view of SMALL_PART_VIEWS) {
      const label = `small parts ${viewport.name}/${view.cam}`;
      log.begin(label);
      const { context, page } = await openPage(viewport, label, `?cam=${view.cam}&debug=1&lb=0`);
      await setSheet(page, 'peek');
      await page.waitForTimeout(800);
      const box = await page.locator('canvas.scene-canvas').boundingBox();
      const barTop = await viewBottom(page);
      const centres = await page.evaluate(() => window.__sailDebug.hitCentres());
      const missing = [];
      for (const id of view.expected) {
        let ok = false;
        let tried = 0;
        let covered = 0;
        for (const c of centres.filter((centre) => centre.partId === id)) {
          const x = box.x + c.x;
          const y = box.y + c.y;
          if (y > barTop - 4 || x < box.x || x > box.x + box.width) continue;
          // A point under one of the page's own buttons (the console's menu column) is a tap on
          // that button, not on the part: it is not a hit-test failure.
          const onCanvas = await page.evaluate(
            ([px, py]) => document.elementFromPoint(px, py) instanceof HTMLCanvasElement,
            [x, y],
          );
          if (!onCanvas) {
            covered += 1;
            continue;
          }
          tried += 1;
          await page.mouse.click(x, y);
          const part = await cardPart(page);
          if (part) await page.keyboard.press('Escape');
          // M99: two taps closer than 350 ms are a double tap (centre), not a second tap.
          await page.waitForTimeout(400);
          if (part?.id === id) {
            ok = true;
            break;
          }
        }
        if (!ok && !(covered > 0 && tried === 0)) missing.push(id);
      }
      // The mast is thin and sits between the sails' edges: a tap right on it must find it.
      if (view.cam !== 'top') {
        const mast = await page.evaluate(() => window.__sailDebug.project(0, 10, 0));
        await page.mouse.click(box.x + mast.x, box.y + mast.y);
        const part = await cardPart(page);
        if (part) await page.keyboard.press('Escape');
        if (part?.id !== 'part_mast') missing.push(`part_mast (got ${part?.id ?? 'nothing'})`);
      }
      if (missing.length > 0) problems.push(`${label}: no card for ${missing.join(', ')}`);
      console.log(
        `${label}: ${view.expected.length - missing.length}/${view.expected.length} respond`,
      );
      await context.close();
      log.end();
    }
  }

  // Live checks: layout, camera and URL, the M2–M4a checklists, then M4b (Realistic mode).
  const live = {
    openPage,
    browser,
    origin,
    viewports: VIEWPORTS,
    outDir: OUT_DIR,
    prefix: PREFIX,
    problems,
  };
  const onTestClock = { ...live, openPage: openOnTestClock };
  /**
   * The members of a merged group, one after the other. One that throws is a problem of its own
   * (named by its milestone) and the others still run, as they did when each was a group.
   */
  const members =
    (...list) =>
    async () => {
      for (const [label, run] of list) {
        try {
          await run();
        } catch (error) {
          problems.push(`live ${label} stopped: ${error instanceof Error ? error.message : error}`);
          console.log(`live ${label} STOPPED: ${error instanceof Error ? error.stack : error}`);
          for (const context of browser.contexts()) await context.close().catch(() => undefined);
        }
      }
    };
  /** Live checks per milestone; "general" covers M0–M4a (layout, camera, URL, M2–M4a). */
  const liveGroups = {
    general: () => liveGeneralChecks(),
    m4b: async () => {
      await liveM4bChecks(onTestClock);
      await liveM4bTouchChecks(onTestClock);
      await liveM4bFixChecks(onTestClock);
    },
    m4c: () => liveM4cChecks(onTestClock),
    m5: () => liveM5Checks(live),
    // Groups merged in H2 run the checks of the milestones named in `GROUP_ALIASES`
    // (scripts/ci-plan.mjs), one after the other, each on its own pages and clock.
    m6: members(['m6', () => liveM6Checks(live)], ['m7', () => liveM7Checks(live)]),
    m8: members(
      ['m8', () => liveM8Checks(live)],
      ['m105', () => liveM105Checks(onTestClock)],
      ['m114', () => liveM114Checks(onTestClock)],
    ),
    m9: () => liveM9Checks(live),
    m10: () => liveM10Checks(live),
    m11: () => liveM11Checks(live),
    m12: members(
      ['m12', () => liveM12Checks(live)],
      ['m13', () => liveM13Checks(live)],
      ['m19', () => liveM19Checks(live)],
    ),
    m14: members(
      ['m14', () => liveM14Checks(live)],
      ['m72', () => liveM72Checks(onTestClock)],
      ['m80', () => liveM80Checks(onTestClock)],
    ),
    m15: () => liveM15Checks(live),
    m16: () => liveM16Checks(live),
    m17: members(['m17', () => liveM17Checks(live)], ['m112', () => liveM112Checks(onTestClock)]),
    m18: members(['m18', () => liveM18Checks(live)], ['m104', () => liveM104Checks(live)]),
    m20: members(
      ['m20', () => liveM20Checks(live)],
      ['m21', () => liveM21Checks(live)],
      ['m22', () => liveM22Checks(live)],
    ),
    m23: members(['m23', () => liveM23Checks(live)], ['m117', () => liveM117Checks(live)]),
    m24: () => liveM24Checks(live),
    m25: members(
      ['m25', () => liveM25Checks(live)],
      ['m167', () => liveM167Checks(live)],
      ['m168', () => liveM168Checks(live)],
    ),
    m26: members(['m26', () => liveM26Checks(live)], ['m106', () => liveM106Checks(onTestClock)]),
    m27: () => liveM27Checks(live),
    m28: () => liveM28Checks(live),
    m29: () => liveM29Checks(live),
    m30: () => liveM30Checks(live),
    m31: () => liveM31Checks(live),
    m32: () => liveM32Checks(live),
    m33: members(['m33', () => liveM33Checks(live)], ['m107', () => liveM107Checks(onTestClock)]),
    m34: () => liveM34Checks(live),
    m35: () => liveM35Checks(live),
    m36: members(
      ['m36', () => liveM36Checks(onTestClock)],
      ['m110', () => liveM110Checks(onTestClock)],
    ),
    m37: () => liveM37Checks(onTestClock),
    m38: members(
      ['m38', () => liveM38Checks(onTestClock)],
      ['m124', () => liveM124Checks(onTestClock)],
    ),
    m40: members(
      ['m40', () => liveM40Checks(onTestClock)],
      ['m41', () => liveM41Checks(onTestClock)],
      ['m42', () => liveM42Checks(onTestClock)],
      ['m43', () => liveM43Checks(onTestClock)],
    ),
    m44: members(
      ['m44', () => liveM44Checks(onTestClock)],
      ['m45', () => liveM45Checks(onTestClock)],
      ['m46', () => liveM46Checks(onTestClock)],
    ),
    m47: members(
      ['m47', () => liveM47Checks(onTestClock)],
      ['m57', () => liveM57Checks(live)],
      ['m162', () => liveM162Checks(live)],
      ['m59', () => liveM59Checks(onTestClock)],
    ),
    m48: () => liveM48Checks(live),
    m49: () => liveM49Checks(onTestClock),
    m50: () => liveM50Checks(onTestClock),
    m51: members(
      ['m170', () => liveM170Checks(onTestClock)],
      ['m171', () => liveM171Checks(onTestClock)],
      ['m53', () => liveM53Checks(onTestClock)],
      ['m55', () => liveM55Checks(onTestClock)],
    ),
    m52: () => liveM52Checks(live),
    m56: () => liveM56Checks(live),
    m58: members(['m58', () => liveM58Checks(live)], ['m113', () => liveM113Checks(live)]),
    m60: () => liveM60Checks(live),
    m60b: () => liveM60bChecks(live),
    m61: () => liveM61Checks(live),
    m62: () => liveM62Checks(live),
    m63: () => liveM63Checks(onTestClock),
    m64: () => liveM64Checks(onTestClock),
    m65: () => liveM65Checks(live),
    m66: () => liveM66Checks(onTestClock),
    m67: () => liveM67Checks(onTestClock),
    m68: members(
      ['m68', () => liveM68Checks(onTestClock)],
      ['m164', () => liveM164Checks(onTestClock)],
      ['m165', () => liveM165Checks(onTestClock)],
    ),
    m69: () => liveM69Checks(onTestClock),
    m70: () => liveM70Checks(onTestClock),
    m71: () => liveM71Checks(onTestClock),
    m73: members(
      ['m73', () => liveM73Checks(onTestClock)],
      ['m111', () => liveM111Checks(onTestClock)],
      ['m115', () => liveM115Checks(onTestClock)],
    ),
    m74: () => liveM74Checks(onTestClock),
    m75: () => liveM75Checks(onTestClock),
    m76: () => liveM76Checks(onTestClock),
    m77: () => liveM77Checks(onTestClock),
    m78: () => liveM78Checks(onTestClock),
    m79: members(
      ['m79', () => liveM79Checks(onTestClock)],
      ['m169', () => liveM169Checks(onTestClock)],
    ),
    m81: () => liveM81Checks(onTestClock),
    m82: () => liveM82Checks(onTestClock),
    m85: members(
      ['m85', () => liveM85Checks(onTestClock)],
      ['m91', () => liveM91Checks(onTestClock)],
      ['m92', () => liveM92Checks(onTestClock)],
      ['m95', () => liveM95Checks(onTestClock)],
      ['m161', () => liveM161Checks(onTestClock)],
      ['m163', () => liveM163Checks(onTestClock)],
      ['m147', () => liveM147Checks(onTestClock)],
      ['m148', () => liveM148Checks(onTestClock)],
    ),
    // M87 opens some pages on the real clock (the audio context runs in real time): `openPlain`.
    m87: members(
      ['m87', () => liveM87Checks({ ...onTestClock, openPlain: openPage })],
      ['m88', () => liveM88Checks(onTestClock)],
      ['m89', () => liveM89Checks(onTestClock)],
      ['m90', () => liveM90Checks(onTestClock)],
    ),
    m93: members(
      ['m93', () => liveM93Checks(onTestClock)],
      ['m123', () => liveM123Checks(onTestClock)],
    ),
    m94: () => liveM94Checks(onTestClock),
    m96: members(
      ['m96', () => liveM96Checks(onTestClock)],
      ['m172', () => liveM172Checks(onTestClock)],
      ['m173', () => liveM173Checks(onTestClock)],
    ),
    m97: () => liveM97Checks(onTestClock),
    m98: () => liveM98Checks(onTestClock),
    m99: () => liveM99Checks(onTestClock),
    m101: members(
      ['m101', () => liveM101Checks(onTestClock)],
      ['m109', () => liveM109Checks(onTestClock)],
      ['m116', () => liveM116Checks(onTestClock)],
      ['m137', () => liveM137Checks(onTestClock)],
      ['m160', () => liveM160Checks(onTestClock)],
      ['m140', () => liveM140Checks(onTestClock)],
      ['m145', () => liveM145Checks(onTestClock)],
      ['m146', () => liveM146Checks(onTestClock)],
    ),
    m103: members(
      ['m103', () => liveM103Checks(onTestClock)],
      ['m108', () => liveM108Checks(onTestClock)],
      ['m141', () => liveM141Checks(onTestClock)],
      ['m142', () => liveM142Checks(onTestClock)],
      ['m143', () => liveM143Checks(onTestClock)],
      ['m144', () => liveM144Checks(onTestClock)],
      ['m118', () => liveM118Checks(onTestClock)],
    ),
    m119: members(
      ['m119', () => liveM119Checks(onTestClock)],
      ['m120', () => liveM120Checks(onTestClock)],
      ['m139', () => liveM139Checks(onTestClock)],
    ),
    m121: members(
      ['m121', () => liveM121Checks(onTestClock)],
      ['m122', () => liveM122Checks(onTestClock)],
      ['m136', () => liveM136Checks(onTestClock)],
      ['m138', () => liveM138Checks(onTestClock)],
    ),
    m125: members(
      ['m125', () => liveM125Checks(live)],
      ['m126', () => liveM126Checks(live)],
      ['m126b', () => liveM126bChecks(live)],
      ['m128', () => liveM128Checks(live)],
    ),
    m130: members(
      ['m130', () => liveM130Checks(onTestClock)],
      ['m131', () => liveM131Checks(onTestClock)],
      ['m132', () => liveM132Checks(onTestClock)],
      ['m133', () => liveM133Checks(onTestClock)],
      ['m134', () => liveM134Checks(onTestClock)],
      ['m157', () => liveM157Checks(onTestClock)],
      ['m158', () => liveM158Checks(onTestClock)],
      ['m159', () => liveM159Checks(onTestClock)],
    ),
    budget: () => checkBudget(live),
  };
  // Test-only (not in CI's group list): a group that fails on its first run only, or always, so the
  // retry of scripts/ci-shots.mjs can be tried. Without SHOTS_TEST_FLAKY it does not exist.
  if (process.env.SHOTS_TEST_FLAKY) {
    liveGroups.flakytest = async () => {
      const marker = process.env.SHOTS_TEST_FLAKY_MARKER ?? path.join(OUT_DIR, 'flakytest.marker');
      const fail = process.env.SHOTS_TEST_FLAKY === 'always' || !existsSync(marker);
      writeFileSync(marker, 'ran\n');
      if (fail) problems.push('live flakytest: made to fail on purpose');
      console.log(`live flakytest first-run check: ${fail ? 'WRONG' : 'ok'}`);
    };
  }
  if (!ONLY_SMALL && !NO_LIVE) {
    for (const [name, run] of Object.entries(liveGroups)) {
      if (SKIP.includes(name)) continue;
      if (ONLY.length > 0 && !ONLY.includes(name)) continue;
      // A check that throws (a button not found) is one problem; the other groups still run.
      const started = Date.now();
      log.begin(`live group ${name}`);
      try {
        await run();
      } catch (error) {
        problems.push(`live ${name} stopped: ${error instanceof Error ? error.message : error}`);
        console.log(`live ${name} STOPPED: ${error instanceof Error ? error.stack : error}`);
        // The pages the failed check left open would keep drawing and slow the next groups.
        for (const context of browser.contexts()) await context.close().catch(() => undefined);
      }
      log.end();
      log.say(`live group ${name}: ${Math.round((Date.now() - started) / 1000)} s`);
    }
  }
} catch (error) {
  // Anything else that throws (a scene, the tap sweep) ends this part, but the summary below
  // still prints, so a watcher waiting for "problem(s)" is not left waiting.
  problems.push(`stopped: ${error instanceof Error ? error.stack : error}`);
} finally {
  log.end();
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}

// Proportion check (M1 "done when"): the model rendered at the scale of the reference sketches,
// with the sketch laid on top. Served by the Vite dev server from scripts/compare/.
const dev = await createServer({ server: { port: 5190, strictPort: false }, logLevel: 'warn' });
await dev.listen();
const compareBrowser = await chromium.launch({
  args: LAUNCH_ARGS,
  executablePath: process.env.SHOTS_CHROMIUM || undefined,
});
try {
  for (const [view, width, height] of QUICK
    ? []
    : [
        ['side', 824, 1168],
        ['plan', 792, 400],
      ]) {
    log.begin(`compare ${view}`);
    const page = await compareBrowser.newPage({ viewport: { width, height } });
    page.on('pageerror', (error) => problems.push(`compare ${view}: page error: ${error.message}`));
    await page.goto(`${dev.resolvedUrls.local[0]}scripts/compare/index.html?view=${view}`);
    await page.waitForSelector('body[data-ready="1"]', { state: 'attached', timeout: 30_000 });
    const file = path.join(OUT_DIR, `${PREFIX}compare-${view}-model-vs-sketch.png`);
    await page.screenshot({ path: file });
    console.log(file);
    log.end();
  }
} finally {
  log.end();
  await compareBrowser.close();
  await dev.close();
}

log.restore();
if (problems.length > 0 && process.env.SHOTS_FAILED_FILE) {
  // Which units failed, for scripts/ci-shots.mjs: a live group is named by its group; any other
  // unit, or a problem no unit owns (a late console error), means the whole part has to rerun.
  const owned = log.failed.reduce((sum, unit) => sum + unit.problems, 0);
  const groups = log.failed
    .filter((unit) => unit.name.startsWith('live group '))
    .map((unit) => ({
      name: unit.name.slice('live group '.length),
      lines: unit.reason.length > 0 ? unit.reason : unit.problemLines,
    }));
  const whole = groups.length < log.failed.length || problems.length > owned || groups.length === 0;
  writeFileSync(
    process.env.SHOTS_FAILED_FILE,
    JSON.stringify({ whole, groups, problems: problems.slice(0, 30) }),
  );
}
if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s):\n${problems.join('\n')}`);
  process.exit(1);
}
if (process.env.SHOTS_VERBOSE !== '1' && sceneShots > 0)
  console.log(`${sceneShots} scene shots ok`);
console.log('No console errors, layouts as expected, no page scroll, taps and camera OK.');
