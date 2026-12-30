import type { AppState, Store } from '../app/store';
import { compassDeg, mpsToKn, wrap180 } from '../model/angles';
import { SAIL_LEARN, wornSail } from '../model/alerts';
import { el } from './dom';
import { t } from './i18n';
import { setText } from './stepper';
import { sideLetter } from './autopilotPanel';
import { boat as boatData, hasFeature } from '../model/boat';
import { pointToMap } from '../model/lowSpeed';
import { isClockWind } from '../model/windModes';
import { depthAt } from '../model/seabed';
import { rpmNumber } from './enginePanel';
import type { LayoutShell } from './layout';
import { isRealArea } from '../model/area';
import { placeKind } from '../model/places';

/** Collapses the space left where a wind straight ahead or astern has no side letter. */
function tidy(text: string): string {
  return text.replace(/\s{2,}/g, ' ').replace(/ $/, '');
}

function windText(
  key: 'instruments.true' | 'instruments.apparent',
  angleDeg: number,
  speedKn: number,
): string {
  return tidy(
    t(key, {
      deg: Math.round(Math.abs(wrap180(angleDeg))),
      side: sideLetter(angleDeg),
      speed: Math.round(speedKn),
    }),
  );
}

/**
 * A cell of the strip that keeps its width: `ghost` is the widest text it can show (3-digit
 * angles, 2-digit speeds), drawn invisibly in the same place, so the box does not change width
 * when the numbers do (issue #86). `wideGhost` is a wider text that is reserved beside the panel only.
 * `className` marks the cells that exist only while sailing (heel, autopilot): Held still hides them.
 */
function cell(
  ghost: string,
  content: HTMLElement,
  wideGhost?: string,
  className = '',
): HTMLElement {
  const ghosts = [el('span', { class: 'strip-ghost', 'aria-hidden': 'true' }, [ghost])];
  // Reserved only where there is room (beside the panel); a phone's line is full.
  if (wideGhost) {
    ghosts.push(
      el('span', { class: 'strip-ghost strip-ghost-wide', 'aria-hidden': 'true' }, [wideGhost]),
    );
  }
  return el('span', { class: `strip-cell ${className}`.trim() }, [...ghosts, content]);
}

/**
 * A badge in the strip that opens a Learn entry (issue #88). A button of its own beside the
 * strip's main button (a button inside a button is not allowed).
 */
function chip(
  className: string,
  testId: string,
  title: string,
  learnId: () => string,
  showLearn: (id: string) => void,
  hidden: boolean,
): HTMLElement {
  const node = el('button', {
    type: 'button',
    class: className,
    'data-testid': testId,
    title,
    ...(hidden ? { hidden: '' } : {}),
  });
  node.addEventListener('click', () => showLearn(learnId()));
  return node;
}

/** The boat from above with an arrow that comes from where the wind blows (M170). */
function windRose(): { svg: SVGElement; turn(deg: number): void } {
  const ns = 'http://www.w3.org/2000/svg';
  const shape = (tag: string, attributes: Record<string, string>) => {
    const node = document.createElementNS(ns, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
  };
  const svg = shape('svg', {
    viewBox: '-17 -17 34 34',
    class: 'strip-rose',
    'aria-hidden': 'true',
  });
  const arrow = shape('path', {
    d: 'M0-16V-7M-3.500-10.500L0-6.500L3.500-10.500',
    class: 'strip-rose-wind',
  });
  svg.append(
    shape('circle', { r: '15', class: 'strip-rose-ring' }),
    shape('path', {
      d: 'M0-6.500c3.500 3.500 3.500 9 2 13h-4c-1.500-4-1.500-9.500 2-13z',
      class: 'strip-rose-boat',
    }),
    arrow,
  );
  let at: number | null = null;
  return {
    svg,
    turn: (deg) => {
      if (deg === at) return;
      at = deg;
      arrow.setAttribute('transform', `rotate(${deg})`);
    },
  };
}

/**
 * The instrument strip over the 3D view (PHASE2_SPEC 6.5), top left, replacing Phase 1's wind
 * chip: speed, heading, heel and the autopilot; true and apparent wind. A tap opens the
 * Conditions section. The text changes only when a displayed value does. The box has one width
 * whatever the numbers (every cell reserves its widest text; M37, issue #86). Below, a row of
 * badges shows only while one applies: a worn sail, a gust, the engine; each opens its Learn entry.
 * On a phone (M170) a short line stands in its place, and a tap on that shows these numbers.
 */
export function createInstrumentStrip(
  host: HTMLElement,
  store: Store,
  openConditions: () => void,
  showLearn: (id: string) => void,
  layout: LayoutShell,
): void {
  const speed = el('span', { class: 'strip-speed', 'data-testid': 'strip-speed' });
  const heading = el('span', { class: 'strip-heading', 'data-testid': 'strip-heading' });
  const heel = el('span', { class: 'strip-heel', 'data-testid': 'strip-heel' });
  const auto = el('span', { class: 'strip-auto', 'data-testid': 'strip-auto' });
  const gust = chip(
    'strip-gust',
    'strip-gust',
    t('instruments.gustTitle'),
    () => 'term_gust',
    showLearn,
    false,
  );
  gust.textContent = t('instruments.gust');
  const engine = chip(
    'strip-engine',
    'strip-engine',
    t('instruments.engineTitle'),
    () => 'engine_control',
    showLearn,
    true,
  );
  // The sail that is worn the most (the main when both are), as the notification centre says.
  let wornId = SAIL_LEARN.main;
  const worn = chip(
    'strip-sail',
    'strip-sail',
    t('trim.badgeTitle'),
    () => wornId,
    showLearn,
    true,
  );
  worn.textContent = t('trim.badge');
  const trueWind = el('span', { 'data-testid': 'strip-true' });
  const apparent = el('span', { 'data-testid': 'strip-apparent' });
  // The badges get a row of their own, only while one shows: the first line is full.
  // The depth under the hull (M45): shown in a place, red when it is less than the draft and a metre.
  const depth = el('span', { class: 'strip-depth', 'data-testid': 'strip-depth' });
  depth.hidden = true;
  const flags = el('span', { class: 'strip-line strip-flags' }, [worn, gust, engine, depth]);
  const main = el(
    'button',
    {
      type: 'button',
      class: 'strip-main',
      'data-testid': 'strip-main',
      'aria-label': t('instruments.label'),
    },
    [
      el('span', { class: 'strip-line strip-primary' }, [
        cell('00.0 kn', speed),
        cell('HDG 000°', heading),
        cell('Heel 00° S', heel, undefined, 'strip-cell-sailing'),
        // A boat with no autopilot (the dinghy, M113) has no place kept for its badge.
        ...(hasFeature('autopilot')
          ? [cell('AUTO 000° S', auto, 'AUTO wind 000° S', 'strip-cell-sailing')]
          : []),
      ]),
      el('span', { class: 'strip-line strip-winds' }, [
        cell('True 000° S · 00 kn', trueWind),
        cell('App 000° S · 00 kn', apparent),
      ]),
    ],
  );
  // M170: the phone's short line: the speed, and the wind with a small picture of where it comes
  // from. A tap shows the rest (`data-more`), another tap puts it away.
  const shortSpeed = el('span', { class: 'strip-short-speed', 'data-testid': 'strip-short-speed' });
  const shortWind = el('span', { class: 'strip-short-wind', 'data-testid': 'strip-short-wind' });
  const shortSide = el('span', { class: 'strip-short-side', 'data-testid': 'strip-short-side' });
  const shortAuto = el('span', { class: 'strip-short-auto', 'data-testid': 'strip-short-auto' });
  const rose = windRose();
  const short = el(
    'button',
    {
      type: 'button',
      class: 'strip-short',
      'data-testid': 'strip-short',
      'aria-expanded': 'false',
      'aria-label': t('instruments.shortLabel'),
    },
    [
      shortSpeed,
      rose.svg,
      el('span', { class: 'strip-short-winds' }, [shortWind, shortSide]),
      shortAuto,
    ],
  );
  short.addEventListener('click', () => {
    const more = !host.hasAttribute('data-more');
    host.toggleAttribute('data-more', more);
    short.setAttribute('aria-expanded', String(more));
  });
  const strip = el(
    'div',
    {
      class: 'instrument-strip',
      'data-testid': 'instrument-strip',
      'data-part-id': 'fit_instrument_display',
    },
    [short, main, flags],
  );
  main.addEventListener('click', openConditions);
  host.append(strip);

  const refresh = (state: AppState) => {
    const { boat, autopilot, rig } = state;
    const kn = Math.round(mpsToKn(boat.speedMps) * 10) / 10;
    const held = boat.mode === 'held';
    speed.classList.toggle('is-held', held);
    strip.classList.toggle('is-held', held);
    setText(
      speed,
      held
        ? t('instruments.held')
        : t('instruments.speed', { speed: (kn === 0 ? 0 : kn).toFixed(1) }),
    );
    setText(
      heading,
      t('instruments.heading', { deg: Math.round(compassDeg(boat.headingDeg)) % 360 }),
    );
    // Heel: how far she leans, and which rail is down. Upright (under 1°) shows nothing.
    const lean = Math.round(Math.abs(boat.heelDeg));
    const leanText =
      lean >= 1 ? t('instruments.heel', { deg: lean, side: sideLetter(boat.heelDeg) }) : '';
    setText(heel, leanText);
    heel.hidden = leanText === '';
    // The autopilot steers only while sailing: held still, no badge.
    let badge = '';
    if (boat.mode === 'held') badge = '';
    else if (autopilot.mode === 'heading') {
      badge = t('instruments.auto.heading', { deg: Math.round(autopilot.targetDeg) % 360 });
    } else if (autopilot.mode === 'wind') {
      const target = Math.round(autopilot.targetDeg);
      // A phone's line is full: "AUTO 150° S" without the word "wind" (the side letter tells it from a heading).
      const key =
        layout.viewport().mode === 'stacked'
          ? 'instruments.auto.windShort'
          : 'instruments.auto.wind';
      badge = tidy(t(key, { deg: Math.abs(target), side: sideLetter(target) }));
    }
    setText(auto, badge);
    setText(shortSpeed, speed.textContent ?? '');
    shortSpeed.classList.toggle('is-held', held);
    // Whole numbers with the side in words, so that nobody has to know what S and P mean.
    const { twaDeg, twsKn } = rig.wind;
    const angle = Math.round(Math.abs(wrap180(twaDeg)));
    setText(shortWind, t('instruments.short.wind', { speed: Math.round(twsKn) }));
    setText(
      shortSide,
      angle <= 2
        ? t('instruments.short.ahead')
        : angle >= 178
          ? t('instruments.short.astern')
          : t(twaDeg > 0 ? 'instruments.short.starboard' : 'instruments.short.port', {
              deg: angle,
            }),
    );
    rose.turn(Math.round(twaDeg));
    // What the autopilot steers to, without the side: the short line has no room for more.
    const aim = held || autopilot.mode === 'off' ? null : Math.round(Math.abs(autopilot.targetDeg));
    setText(shortAuto, aim === null ? '' : t('instruments.auto.heading', { deg: aim % 360 }));
    shortAuto.hidden = aim === null;
    auto.hidden = badge === '';
    // GUST: the wind is well above the average the dial sets (gusty mode and the clock winds;
    // a building wind is not a gust). The speed of time is shown in the time bar (M37, issue #87).
    const gusting =
      (state.windMode.mode === 'gusty' || isClockWind(state.windMode.mode)) &&
      state.wind.twsKn > boatData.windModes.gustBadgeFraction * state.controls.ctl_wind_speed;
    if (gust.hidden === gusting) gust.hidden = !gusting;
    // A sail worn out from flapping (M9).
    const wornSailNow = wornSail(state.sailDamage);
    const wearing = wornSailNow !== null;
    if (wornSailNow) wornId = SAIL_LEARN[wornSailNow];
    if (worn.hidden === wearing) worn.hidden = !wearing;
    // The third row exists only while a badge shows (the first row is full on a phone).
    // The engine's rpm shows while it runs (M12).
    const running = state.engine.running;
    setText(engine, running ? t('instruments.engine', { rpm: rpmNumber(state.engine.rpm) }) : '');
    engine.hidden = !running;
    // The sounder under the hull shows in the marina and the bay, also held still (the depth where
    // she lies), and everywhere in the real area (PHASE_REAL_AREA_SPEC 6.5).
    const sounding = isRealArea() || placeKind(state.harbour.place) !== 'open';
    if (sounding) {
      const metres = depthAt(...pointToMap(boat, boatData.hull.saildrive.x, 0));
      setText(depth, t('instruments.depth', { m: metres.toFixed(1) }));
      depth.classList.toggle('is-shallow', metres < boatData.dimensions.draft + 1.0);
    }
    depth.hidden = !sounding;
    const flagged = gusting || wearing || running || sounding;
    if (flags.hidden === flagged) flags.hidden = !flagged;
    const wind = rig.wind;
    setText(trueWind, windText('instruments.true', wind.twaDeg, wind.twsKn));
    setText(apparent, windText('instruments.apparent', wind.awaDeg, wind.awsKn));
  };
  store.subscribe(refresh);
  layout.onChange(() => refresh(store.getState()));
  refresh(store.getState());
}
