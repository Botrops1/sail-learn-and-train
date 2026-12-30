import type { AppState, Store } from '../app/store';
import { goalAllowed, goalProblem } from '../app/goal';
import { area } from '../model/area';
import { compassDeg, wrap180 } from '../model/angles';
import {
  CALM,
  CALM_BANDS,
  calmBand,
  calmBays,
  calmReason,
  calmWinds,
  growFetchField,
  newFetchField,
  startSizeKn,
  wavesAt,
  type CalmBand,
  type CalmWind,
  type CalmWindId,
  type FetchField,
  type PlaceWaves,
} from '../model/calmWater';
import { localWindMean, windMean } from '../model/localWinds';
import { depthAt } from '../model/seabed';
import { paintCalm } from './calmPaint';
import { el } from './dom';
import { t, type StringKey } from './i18n';
import { ringsOf } from './mapChart';
import { mapToScreen, screenToMap, type MapViewport, type ScreenPoint } from './mapGeometry';
import type { NameBox } from './mapNames';
import { setText } from './stepper';

/**
 * The calm water map (PHASE_DESKTOP2_SPEC 6): a button and a card on the big map of the real area.
 * The learner picks a wind and the bay to anchor in; then the water is coloured by the waves that
 * wind makes, every bay shows their height, and the card says why. On the console only.
 */

/** Presentation values (canvas px unless noted). */
const LOOK = {
  colours: {
    calm: [58, 190, 140],
    some: [250, 214, 92],
    rolling: [244, 152, 66],
    rough: [222, 92, 74],
  } as Readonly<Record<CalmBand, readonly [number, number, number]>>,
  /** The colour goes over the chart twice: as a tint that keeps its lines, and as a thin coat. */
  tintAlpha: 0.9,
  coatAlpha: 0.34,
  fadeMs: 600,
  /** The rows of the field worked out per slice, and how long a frame may spend on it, ms. */
  sliceRows: 4,
  sliceMs: 8,
  /** Labels: font, height, room beside the text, the swatch, and how far over the bay they stand. */
  labelFontPx: 13,
  labelHeightPx: 26,
  labelPadPx: 9,
  swatchPx: 11,
  labelUpPx: 30,
  dotPx: 4.5,
  /** A tap this near a bay's dot chooses it. */
  hitPx: 16,
  /** Room kept free round the bays when the map is fitted to them: their labels stand over the dots. */
  fitPx: { left: 64, right: 64, top: 48, bottom: 44 },
  /** The time widget at the top, the zoom buttons at the right and the row at the bottom, px. */
  edgePx: { top: 60, right: 60, bottom: 56 },
  /** The card: low windows up to this height and from this width, and the lowest, where it covers the left column (page px); the gap; its narrowest and widest (drawn px). */
  card: { lowUpTo: 720, lowFrom: 1101, lowestUpTo: 559, gap: 8, leastPx: 330, mostPx: 464 },
} as const;

type WindChoice = CalmWindId | 'now';
interface Place {
  /** A bay's id, or null for a spot of the learner's own. */
  id: string | null;
  eastM: number;
  northM: number;
}

export interface CalmMap {
  viewport(): MapViewport;
  /** A point of the page in the map's own px. */
  onCanvas(point: { clientX: number; clientY: number }): ScreenPoint;
  /** Shows this middle and scale, north up. */
  look(eastM: number, northM: number, metresPerPx: number): void;
  /** Back to where the map was looking before the last `look`. */
  lookBack(): void;
  sailTo(target: { eastM: number; northM: number }): void;
  redraw(): void;
}

export interface CalmLayer {
  /** The button that opens the card, for the map's row of buttons. */
  button: HTMLButtonElement;
  /** The colour on the water, over the chart and under everything else. */
  drawWater(ctx: CanvasRenderingContext2D, view: MapViewport): void;
  /** The bays' labels, over everything else. */
  drawLabels(ctx: CanvasRenderingContext2D, view: MapViewport): void;
  /** Where the labels stand, so that no other word is written there. */
  boxes(view: MapViewport): NameBox[];
  /** A tap on the map: true when the card used it. */
  tap(x: number, y: number): boolean;
  /** A slice of the sum, once a frame. */
  work(): void;
  open(): boolean;
  close(): void;
}

const onConsole = (): boolean => document.documentElement.dataset.layout === 'console';

/**
 * Waves in words: "0.4 m", never "0.0 m". One decimal, or two (cut off, not rounded) where one
 * would put the number into another band.
 */
export function waveText(heightM: number): string {
  const shown = Math.max(0.1, Math.round(heightM * 10) / 10);
  const m =
    calmBand(shown) === calmBand(heightM)
      ? shown.toFixed(1)
      : (Math.floor(heightM * 100) / 100).toFixed(2);
  return t('calm.metres', { m });
}

export function createCalmLayer(host: HTMLElement, store: Store, map: CalmMap): CalmLayer {
  const bays = calmBays();
  const winds = calmWinds();
  const button = el(
    'button',
    {
      type: 'button',
      class: 'map-pick map-calm',
      'data-testid': 'map-calm',
      'aria-pressed': 'false',
    },
    [t('calm.open')],
  );
  const allowed = (state: AppState) =>
    area.real !== undefined &&
    bays.length > 0 &&
    state.exercise === null &&
    state.appMode !== 'learn';
  const syncButton = (state: AppState) => {
    button.hidden = !allowed(state);
    if (button.hidden) close();
  };

  let opened = false;
  let choice: WindChoice = 'bura';
  /** The wind that blew when Now was chosen. */
  let nowWind = { fromDeg: 0, kn: 0 };
  let place: Place | null = null;
  /** The winds whose colours were shown once: the learner has answered, or asked for them. */
  const seen = new Set<string>();
  let fadeFromMs = -Infinity;
  let picture: { key: string; canvas: HTMLCanvasElement } | null = null;
  const fields = new Map<number, FetchField>();
  let bayWaves: { key: string; waves: Map<string, PlaceWaves> } = { key: '', waves: new Map() };

  const wind = (): { fromDeg: number; kn: number } =>
    choice === 'now' ? nowWind : (winds.find((w) => w.id === choice) as CalmWind);
  const windKey = () => `${wind().fromDeg}/${wind().kn}`;
  const shown = () => seen.has(windKey());
  const wavesOf = (id: string): PlaceWaves => {
    const key = windKey();
    if (bayWaves.key !== key) {
      const at = (bay: (typeof bays)[number]) => wavesAt(bay.eastM, bay.northM, wind());
      bayWaves = { key, waves: new Map(bays.map((bay) => [bay.id, at(bay)])) };
    }
    return bayWaves.waves.get(id) as PlaceWaves;
  };

  // The card.
  const windButtons = ([...winds.map((w) => w.id), 'now'] as WindChoice[]).map((id) => {
    const from = el('span', { class: 'calm-wind-from' });
    const node = el(
      'button',
      { type: 'button', class: 'calm-wind', 'data-testid': `calm-wind-${id}` },
      [el('strong', {}, [t(`calm.wind.${id}`)]), from],
    );
    node.addEventListener('click', () => {
      choice = id;
      place = null;
      if (id === 'now') nowWind = windNowRounded();
      refresh();
    });
    return { id, node, from };
  });
  const windGroup = el(
    'div',
    { class: 'calm-winds', role: 'group', 'aria-label': t('calm.winds') },
    windButtons.map((b) => b.node),
  );
  const question = el('p', { class: 'calm-question', 'data-testid': 'calm-question' }, [
    t('calm.question'),
  ]);
  const bayButtons = bays
    .filter((bay) => bay.inCard)
    .map((bay) => {
      const swatch = el('span', { class: 'calm-swatch', 'aria-hidden': 'true' });
      const height = el('span', { class: 'calm-bay-height' });
      const node = el(
        'button',
        { type: 'button', class: 'calm-bay', 'data-testid': `calm-bay-${bay.id}` },
        [el('span', {}, [bay.name]), el('span', { class: 'calm-bay-waves' }, [swatch, height])],
      );
      node.addEventListener('click', () => {
        choose({ ...bay });
        bring(bay);
      });
      return { bay, node, swatch, height };
    });
  const bayGroup = el(
    'div',
    { class: 'calm-bays', role: 'group', 'aria-label': t('calm.bays') },
    bayButtons.map((b) => b.node),
  );
  const showButton = el(
    'button',
    { type: 'button', class: 'calm-show', 'data-testid': 'calm-show' },
    [t('calm.show')],
  );
  showButton.addEventListener('click', () => {
    reveal();
    refresh();
  });
  // The bands as one bar with its limits under the joints.
  const legend = el(
    'div',
    {
      class: 'calm-legend',
      'data-testid': 'calm-legend',
      role: 'group',
      'aria-label': t('calm.legend'),
    },
    CALM_BANDS.map((band, i) => {
      const limitM = CALM.bandsM[i];
      return el('span', { class: 'calm-legend-band', 'data-band': band }, [
        el('span', { class: 'calm-legend-word' }, [t(`calm.legend.${band}`)]),
        ...(limitM === undefined
          ? []
          : [el('span', { class: 'calm-legend-limit' }, [waveText(limitM)])]),
      ]);
    }),
  );
  const verdict = el('strong', { class: 'calm-verdict', 'data-testid': 'calm-verdict' });
  const why = el('span', { 'data-testid': 'calm-why' });
  const result = el('p', { class: 'calm-result', 'aria-live': 'polite' }, [verdict, ' ', why]);
  const blow = el('button', { type: 'button', class: 'calm-act', 'data-testid': 'calm-blow' }, [
    t('calm.blow'),
  ]);
  const go = el('button', { type: 'button', class: 'calm-act', 'data-testid': 'calm-go' }, [
    t('map.spot.go'),
  ]);
  const acts = el('div', { class: 'calm-acts' }, [go, blow]);
  const limit = el('p', { class: 'calm-limit' }, [t('calm.limit')]);
  const closeButton = el(
    'button',
    {
      type: 'button',
      class: 'calm-close',
      'aria-label': t('map.closeShort'),
      'data-testid': 'calm-close',
    },
    ['×'],
  );
  const card = el(
    'section',
    { class: 'calm-card', 'data-testid': 'calm-card', 'aria-label': t('calm.title') },
    [
      el('h2', { class: 'calm-title' }, [t('calm.title')]),
      closeButton,
      windGroup,
      question,
      bayGroup,
      showButton,
      result,
      acts,
      legend,
      limit,
    ],
  );
  for (const band of CALM_BANDS) {
    card.style.setProperty(`--calm-${band}`, `rgb(${LOOK.colours[band].join(' ')})`);
  }
  card.hidden = true;
  host.append(card);

  /** The wind blowing now, without its gusts, in steps one would say aloud. */
  function windNowRounded(): { fromDeg: number; kn: number } {
    const { windMode, controls, clock, rig } = store.getState();
    const mean = windMean(windMode, controls, clock.utcMs, rig.timeS, null);
    return { fromDeg: wrap180(Math.round(mean.dirDeg / 5) * 5), kn: Math.round(mean.twsKn) };
  }

  /** A local wind can be started from the card, unless it does not blow at this hour (the maestral at night). */
  function canBlow(): boolean {
    if (choice === 'now') return false;
    const { fromDeg, kn } = wind();
    const { clock } = store.getState();
    const mean = localWindMean(choice, kn, clock.utcMs, 3600);
    return Math.abs(wrap180(mean.dirDeg - fromDeg)) < 30 && mean.twsKn > kn / 2;
  }

  function reveal(): void {
    if (shown()) return;
    seen.add(windKey());
    fadeFromMs = performance.now();
  }
  function choose(next: Place): void {
    place = next;
    reveal();
    refresh();
    result.scrollIntoView({ block: 'nearest' });
  }

  /** `grown`: as it will stand with this answer on it, to measure the room it needs. */
  function refresh(grown?: { verdict: string; why: string }): void {
    const isShown = grown !== undefined || shown();
    card.dataset.state = isShown ? 'shown' : 'ask';
    for (const { id, node, from } of windButtons) {
      node.setAttribute('aria-pressed', String(id === choice));
      const w =
        id === 'now'
          ? choice === 'now'
            ? nowWind
            : windNowRounded()
          : winds.find((x) => x.id === id);
      if (w) setText(from, windWords(w));
    }
    question.hidden = isShown;
    showButton.hidden = isShown;
    legend.hidden = !isShown;
    for (const { bay, node, swatch, height } of bayButtons) {
      node.setAttribute('aria-pressed', String(place?.id === bay.id));
      swatch.hidden = !isShown;
      height.hidden = !isShown;
      if (!isShown) continue;
      const waves = wavesOf(bay.id);
      swatch.dataset.band = waves.band;
      setText(height, waveText(waves.heightM));
    }
    const chosen = isShown ? (place ?? (grown ? (bays[0] as Place) : null)) : null;
    result.hidden = chosen === null;
    if (chosen) {
      const words = grown ?? placeWords(chosen);
      setText(verdict, words.verdict);
      setText(why, words.why);
    }
    const state = store.getState();
    go.hidden =
      chosen === null ||
      !goalAllowed(state) ||
      goalProblem(state, chosen.eastM, chosen.northM) !== null;
    blow.hidden = !isShown || !canBlow();
    blow.disabled = blowing(state);
    setText(blow, t(blow.disabled ? 'calm.blowing' : 'calm.blow'));
    acts.hidden = go.hidden && blow.hidden;
    if (!grown) map.redraw();
  }

  const blowing = ({ windMode, sea, clock }: AppState): boolean =>
    choice !== 'now' &&
    windMode.mode === choice &&
    windMode.size === startSizeKn({ id: choice, kn: wind().kn }, clock.utcMs) &&
    sea.setting === 'auto';

  /** The longest answer any bay gets in any of the winds. */
  function longest(): { verdict: string; why: string } {
    const before = choice;
    let found = { verdict: '', why: '' };
    for (const { id } of winds) {
      choice = id;
      for (const bay of bays) {
        const words = placeWords(bay);
        const length = (w: typeof found) => w.verdict.length + w.why.length;
        if (length(words) > length(found)) found = words;
      }
    }
    choice = before;
    return found;
  }

  function placeWords(at: Place): { verdict: string; why: string } {
    const waves = at.id === null ? wavesAt(at.eastM, at.northM, wind()) : wavesOf(at.id);
    const name = bays.find((bay) => bay.id === at.id)?.name ?? t('calm.spot');
    const verdictText = t(`calm.verdict.${waves.band}`, { name, height: waveText(waves.heightM) });
    const km = waves.fetchKm < 1 ? waves.fetchKm.toFixed(1) : String(Math.round(waves.fetchKm));
    const why = calmReason(waves, wind().kn);
    if (why !== 'open') return { verdict: verdictText, why: t(`calm.why.${why}`, { km }) };
    const calm = bays.filter((bay) => wavesOf(bay.id).band === 'calm').map((bay) => bay.name);
    const reason = t('calm.why.open', { km });
    return {
      verdict: verdictText,
      why:
        calm.length === 0
          ? reason
          : `${reason} ${t('calm.why.calmer', { names: calm.join(', ') })}`,
    };
  }

  function windWords(w: { fromDeg: number; kn: number }): string {
    return t('calm.wind.from', {
      compass: t(`calm.compass.${Math.round(compassDeg(w.fromDeg) / 45) % 8}` as StringKey),
      kn: w.kn,
    });
  }

  /** The middle of the room the bays were fitted to, canvas px. */
  let room: ScreenPoint = { x: 0, y: 0 };
  /** Slides the map to a bay chosen on the card that is off the map, or behind the card or the menu. */
  function bring(bay: Place): void {
    const view = map.viewport();
    const dot = mapToScreen(bay.eastM, bay.northM, view);
    const box = card.getBoundingClientRect();
    const corner = map.onCanvas({ clientX: box.right, clientY: box.bottom });
    const hidden = dot.x < corner.x && dot.y < corner.y;
    const off =
      dot.x < 0 || dot.y < LOOK.edgePx.top || dot.x > view.widthPx || dot.y > view.heightPx;
    if (!hidden && !off) return;
    map.look(
      bay.eastM - (room.x - view.centreXPx) * view.metresPerPx,
      bay.northM + (room.y - view.centreYPx) * view.metresPerPx,
      view.metresPerPx,
    );
    map.redraw();
  }

  /** The bays of the first view in the middle of the room beside the grown card, or under it. */
  function fit(): void {
    const view = map.viewport();
    refresh(longest());
    const answered = card.getBoundingClientRect();
    refresh();
    const now = card.getBoundingClientRect();
    const box = answered.bottom > now.bottom ? answered : now;
    const to = map.onCanvas({ clientX: box.right, clientY: box.bottom });
    const from = map.onCanvas({ clientX: box.left, clientY: box.top });
    const tools = button.getBoundingClientRect();
    const underTools = map.onCanvas({ clientX: tools.left, clientY: tools.bottom });
    const first = bays.filter((bay) => bay.inView);
    const e = first.map((bay) => bay.eastM);
    const n = first.map((bay) => bay.northM);
    const [west, east] = [Math.min(...e), Math.max(...e)];
    const [south, north] = [Math.min(...n), Math.max(...n)];
    const { left, right, top, bottom } = LOOK.fitPx;
    const [x1, y1] = [view.widthPx - LOOK.edgePx.right, view.heightPx - LOOK.edgePx.bottom];
    const rooms = [
      { x0: to.x, y0: underTools.y, x1, y1 },
      { x0: to.x, y0: LOOK.edgePx.top, x1: underTools.x, y1 },
      { x0: from.x, y0: Math.max(to.y, underTools.y), x1, y1 },
    ].map((r) => {
      const [w, h] = [r.x1 - r.x0 - left - right, r.y1 - r.y0 - top - bottom];
      return {
        x: r.x0 + left + w / 2,
        y: r.y0 + top + h / 2,
        metresPerPx: Math.max((east - west) / Math.max(1, w), (north - south) / Math.max(1, h)),
      };
    });
    const best = rooms.reduce((a, b) => (b.metresPerPx < a.metresPerPx ? b : a));
    room = { x: best.x, y: best.y };
    // Where the middle of the canvas has to look so that the bays are in the middle of that room.
    map.look(
      (west + east) / 2 - (best.x - view.centreXPx) * best.metresPerPx,
      (south + north) / 2 + (best.y - view.centreYPx) * best.metresPerPx,
      best.metresPerPx,
    );
  }

  /**
   * Where the card stands: beside the menu, whose width goes with the language, and clear of the
   * map's own buttons; in a low window beside the numbers, where it can be taller; in the lowest
   * ones over the numbers and the menu, from the top of the view.
   */
  function stand(): void {
    const { lowUpTo, lowFrom, lowestUpTo, gap, leastPx, mostPx } = LOOK.card;
    const lowest = window.innerHeight <= lowestUpTo;
    card.toggleAttribute('data-lowest', lowest);
    const low = window.innerHeight <= lowUpTo && window.innerWidth >= lowFrom;
    card.toggleAttribute('data-low', low);
    const left = host.getBoundingClientRect().left;
    const menuBeside = host.dataset.menuPlace === 'beside';
    const beside = host.querySelector(low && !menuBeside ? '.instrument-strip' : '.console-menu');
    const from = lowest ? 0 : (beside?.getBoundingClientRect().right ?? left) - left;
    const px = (n: number) => `calc(${n} * var(--px))`;
    const most = low
      ? px(mostPx)
      : `min(${px(mostPx)}, ${Math.round(button.getBoundingClientRect().left - left - from)}px - ${px(2 * gap)})`;
    card.style.left = `calc(${Math.round(from)}px + ${px(gap)})`;
    card.style.maxWidth = `max(${px(leastPx)}, ${most})`;
  }

  function open(): void {
    opened = true;
    card.hidden = false;
    stand();
    button.setAttribute('aria-pressed', 'true');
    fit();
    card.scrollTop = 0;
    map.redraw();
  }
  function close(): void {
    if (!opened) return;
    opened = false;
    card.hidden = true;
    button.setAttribute('aria-pressed', 'false');
    map.lookBack();
    map.redraw();
  }
  button.addEventListener('click', () => (opened ? close() : open()));
  closeButton.addEventListener('click', () => {
    close();
    button.focus();
  });
  go.addEventListener('click', () => {
    if (!place) return;
    const { eastM, northM } = place;
    close();
    map.sailTo({ eastM, northM });
  });
  blow.addEventListener('click', () => {
    if (choice === 'now') return;
    const size = startSizeKn({ id: choice, kn: wind().kn }, store.getState().clock.utcMs);
    store.dispatch({ type: 'setWindMode', mode: choice });
    store.dispatch({ type: 'setWindSize', size });
    // The waves have to come from the map, or the bay would feel like any other.
    store.dispatch({ type: 'setSeaSetting', setting: 'auto' });
    refresh();
  });
  store.subscribe((state, previous) => {
    if (state.appMode !== previous.appMode || state.exercise !== previous.exercise) {
      syncButton(state);
    }
    if (
      opened &&
      (state.windMode !== previous.windMode || state.sea.setting !== previous.sea.setting)
    ) {
      refresh();
    }
  });
  // A window made narrow goes over to the phone's layout, which has no room for the card.
  window.addEventListener('resize', () => {
    if (!opened) return;
    if (onConsole()) stand();
    else close();
  });
  syncButton(store.getState());

  const label = (bay: (typeof bays)[number]): string =>
    shown() ? `${bay.name} ${waveText(wavesOf(bay.id).heightM)}` : bay.name;
  const widths = new Map<string, number>();
  const measure = document.createElement('canvas').getContext('2d');
  const font = `600 ${LOOK.labelFontPx}px system-ui, sans-serif`;
  const widthOf = (text: string): number => {
    let w = widths.get(text);
    if (w === undefined) {
      if (measure) measure.font = font;
      w = measure?.measureText(text).width ?? text.length * 7;
      widths.set(text, w);
    }
    return w;
  };
  /** Every bay's label: over its dot, or under it where another label already stands. */
  const placed = (view: MapViewport) => {
    const out: { bay: (typeof bays)[number]; text: string; dot: ScreenPoint; box: NameBox }[] = [];
    for (const bay of bays) {
      const dot = mapToScreen(bay.eastM, bay.northM, view);
      const text = label(bay);
      const w = widthOf(text) + 2 * LOOK.labelPadPx + (shown() ? LOOK.swatchPx + 6 : 0);
      const at = (y: number): NameBox => ({ x: dot.x, y, w, h: LOOK.labelHeightPx });
      const hits = (box: NameBox) =>
        out.some(
          (o) =>
            Math.abs(o.box.x - box.x) < (o.box.w + box.w) / 2 + 4 &&
            Math.abs(o.box.y - box.y) < LOOK.labelHeightPx + 4,
        );
      const above = at(dot.y - LOOK.labelUpPx);
      out.push({ bay, text, dot, box: hits(above) ? at(dot.y + LOOK.labelUpPx) : above });
    }
    return out;
  };

  /** The field of the wind being shown; it is kept, so going back to a wind shows it at once. */
  const fieldNow = (): FetchField | null => {
    const { fromDeg } = wind();
    let field = fields.get(fromDeg) ?? null;
    if (!field) {
      field = newFetchField(fromDeg);
      if (field) fields.set(fromDeg, field);
    }
    return field;
  };

  return {
    button,
    open: () => opened,
    close,
    work() {
      if (!opened) return;
      // The Now button follows the wind until it is chosen.
      const nowButton = windButtons.find((b) => b.id === 'now');
      if (nowButton && choice !== 'now') setText(nowButton.from, windWords(windNowRounded()));
      const field = fieldNow();
      const key = windKey();
      if (!field || (field.done === field.rows && picture?.key === key)) return;
      const until = performance.now() + LOOK.sliceMs;
      while (field.done < field.rows && performance.now() < until) {
        growFetchField(field, LOOK.sliceRows);
      }
      if (field.done < field.rows) return;
      const canvas = paintCalm(field, wind().kn, LOOK.colours);
      picture = canvas && { key, canvas };
      card.dataset.ready = key;
    },
    drawWater(ctx, view) {
      const field = opened && shown() ? fieldNow() : null;
      const real = area.real;
      if (!field || !real || picture?.key !== windKey()) return;
      const share = Math.min(1, (performance.now() - fadeFromMs) / LOOK.fadeMs);
      const origin = mapToScreen(0, 0, view);
      const east = mapToScreen(1000, 0, view);
      const north = mapToScreen(0, 1000, view);
      ctx.save();
      ctx.transform(
        (east.x - origin.x) / 1000,
        (east.y - origin.y) / 1000,
        (north.x - origin.x) / 1000,
        (north.y - origin.y) / 1000,
        origin.x,
        origin.y,
      );
      ctx.clip(waterPath(), 'evenodd');
      const { west, south, cellM, cols, rows } = field;
      ctx.translate(west, south);
      ctx.imageSmoothingQuality = 'high';
      for (const [mode, alpha] of [
        ['color', LOOK.tintAlpha],
        ['source-over', LOOK.coatAlpha],
      ] as const) {
        ctx.globalCompositeOperation = mode;
        ctx.globalAlpha = alpha * share;
        ctx.drawImage(picture.canvas, 0, 0, cols * cellM, rows * cellM);
      }
      ctx.restore();
    },
    boxes: (view) =>
      opened
        ? placed(view).flatMap(({ dot, box }) => [
            box,
            { ...dot, w: 4 * LOOK.dotPx, h: 4 * LOOK.dotPx },
          ])
        : [],
    drawLabels(ctx, view) {
      if (!opened) return;
      ctx.save();
      ctx.setLineDash([]);
      if (place?.id === null) drawDot(ctx, mapToScreen(place.eastM, place.northM, view), true);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      for (const { bay, text, dot, box } of placed(view)) {
        const chosen = place?.id === bay.id;
        ctx.beginPath();
        ctx.moveTo(dot.x, dot.y);
        ctx.lineTo(dot.x, box.y);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgb(18 36 54 / 0.9)';
        ctx.stroke();
        drawDot(ctx, dot, chosen);
        const left = box.x - box.w / 2;
        ctx.beginPath();
        ctx.roundRect(left, box.y - box.h / 2, box.w, box.h, 8);
        ctx.fillStyle = 'rgb(18 36 54 / 0.92)';
        ctx.fill();
        if (chosen) {
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#4fb3e8';
          ctx.stroke();
        }
        let x = left + LOOK.labelPadPx;
        if (shown()) {
          const [r, g, b] = LOOK.colours[wavesOf(bay.id).band];
          ctx.beginPath();
          ctx.roundRect(x, box.y - LOOK.swatchPx / 2, LOOK.swatchPx, LOOK.swatchPx, 3);
          ctx.fillStyle = `rgb(${r} ${g} ${b})`;
          ctx.fill();
          x += LOOK.swatchPx + 6;
        }
        ctx.font = font;
        ctx.fillStyle = '#eef4f8';
        ctx.fillText(text, x, box.y + 0.5);
      }
      ctx.restore();
    },
    tap(x, y) {
      if (!opened) return false;
      const view = map.viewport();
      const hit = placed(view).find(
        ({ dot, box }) =>
          Math.hypot(x - dot.x, y - dot.y) <= LOOK.hitPx ||
          (Math.abs(x - box.x) <= box.w / 2 && Math.abs(y - box.y) <= box.h / 2),
      );
      if (hit) {
        choose({ ...hit.bay });
        return true;
      }
      const [eastM, northM] = screenToMap(x, y, view).map((m) => Math.round(m)) as [number, number];
      const box = area.real?.sailBox;
      const inside =
        box && eastM > box.west && eastM < box.east && northM > box.south && northM < box.north;
      if (inside && depthAt(eastM, northM) > 0) choose({ id: null, eastM, northM });
      return true;
    },
  };
}

function drawDot(ctx: CanvasRenderingContext2D, at: ScreenPoint, chosen: boolean): void {
  ctx.beginPath();
  ctx.arc(at.x, at.y, LOOK.dotPx + (chosen ? 1.5 : 0), 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = chosen ? 3 : 2;
  ctx.strokeStyle = chosen ? '#1a7fb8' : 'rgb(18 36 54)';
  ctx.stroke();
}

let water: { real: object; path: Path2D } | null = null;
/** The waters one can sail in, in map metres (north up): the sail box without the land. */
function waterPath(): Path2D {
  const real = area.real;
  if (water && water.real === real) return water.path;
  const path = new Path2D();
  if (real) {
    const { west, east, south, north } = real.sailBox;
    path.rect(west, south, east - west, north - south);
    for (const { points, box } of ringsOf(real.coast)) {
      if (box.east < west || box.west > east || box.north < south || box.south > north) continue;
      for (let i = 0; i + 1 < points.length; i += 2) {
        const e = points[i] ?? 0;
        const n = points[i + 1] ?? 0;
        if (i === 0) path.moveTo(e, n);
        else path.lineTo(e, n);
      }
      path.closePath();
    }
    water = { real, path };
  }
  return path;
}
