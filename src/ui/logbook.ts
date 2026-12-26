import { logbookOf, fitChart, spreadBadges, trackRuns, type Logbook } from '../app/logbook';
import type { Store } from '../app/store';
import { PRACTISE, type Moment } from '../app/tripLog';
import { readTrips } from '../app/tripMemory';
import { area } from '../model/area';
import { localParts } from '../model/clock';
import { exerciseDef } from '../model/exercises';
import { localWindMean } from '../model/localWinds';
import type { TripDef } from '../model/trips';
import { clockTime } from './clockPanel';
import { el } from './dom';
import { loadExercise } from './exercisePanel';
import { exerciseTextHere } from './exercisePlaces';
import { createFullPage } from './fullPage';
import { t, type StringKey } from './i18n';
import type { LayoutShell } from './layout';
import { drawChart } from './mapChart';
import { mapToScreen, type MapViewport } from './mapGeometry';
import { drawNames, type NameBox } from './mapNames';
import { svg } from './overlay';
import { milesText, momentText, onLogbookAsked, openPart, tripsHere } from './tripCard';

/**
 * The chart, px: room round the track for the numbers, their size, how far apart they stand, and how
 * far the track may leave the middle.
 */
const CHART = { roomPx: 60, badgePx: 14, apartPx: 31, slidePx: 34 };
/** The curve of the wind, px and hours: at least so long, at most two days. */
const WIND = {
  heightPx: 150,
  left: 28,
  right: 12,
  top: 24,
  bottom: 22,
  leastH: 14,
  mostH: 48,
  stepMin: 10,
  /** Knots between two lines of the grid; hours between two times under it. */
  gridKn: 10,
  timeH: 4,
  /** Moments closer than this share one dot. */
  apartPx: 18,
};
const HOUR_MS = 3_600_000;

/**
 * The logbook (PHASE_DAYOUT_SPEC 6): a page over the whole console with her track on the chart, the
 * moments of the day as numbers on it and in a list, the wind of the day, and what to do next.
 */
export function createLogbook(store: Store, layout: LayoutShell): void {
  const full = createFullPage(store, layout);

  function build(
    trips: readonly TripDef[],
    book: Logbook,
  ): { page: HTMLElement; focus: HTMLElement } {
    const back = el('button', { type: 'button', class: 'course-back', 'data-testid': 'log-back' }, [
      t('course.back'),
    ]);
    back.addEventListener('click', () => full.close());
    const chart = chartOf(book);
    const wind = windOf(trips[0] as TripDef, book.moments);
    const { day, month } = localParts(book.moments[0]?.utcMs ?? store.getState().clock.utcMs);
    const miles = milesText(book);
    const list = book.moments.map((moment, i) => {
      const item = el('li', { 'data-ok': String(moment.ok) }, [
        el('span', { class: 'log-n' }, [String(i + 1)]),
        el('span', { class: 'log-time' }, [clockTime(moment.utcMs)]),
        el('span', {}, [momentText(moment)]),
      ]);
      item.addEventListener('pointerenter', () => chart.point(i));
      // A finger has no way to point without lifting: its number stays until the next tap.
      item.addEventListener('pointerleave', (event) => {
        if (event.pointerType === 'mouse') chart.point(null);
      });
      return item;
    });
    const page = el(
      'div',
      {
        class: 'course logbook',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'logbook-title',
        'data-testid': 'logbook',
        tabindex: '-1',
      },
      [
        chart.root,
        el('div', { class: 'log-side' }, [
          el('div', { class: 'course-head' }, [
            el('div', {}, [
              el('h2', { id: 'logbook-title' }, [
                t('logbook.title', { day, month: t(`clock.month.${month}` as StringKey) }),
              ]),
              ...(miles ? [el('p', {}, [miles])] : []),
            ]),
            back,
          ]),
          el('div', { class: 'log-scroll', tabindex: '0' }, [
            el('ol', { class: 'log-list' }, list),
            el('h3', {}, [t('logbook.wind')]),
            wind.root,
          ]),
          el('div', { class: 'log-buttons' }, nextSteps(trips, book)),
        ]),
      ],
    );
    // The drawings follow the size of the window, and end with the page.
    const watch = new ResizeObserver(() => {
      if (!page.isConnected) {
        watch.disconnect();
        return;
      }
      chart.draw();
      wind.draw();
    });
    watch.observe(chart.root);
    watch.observe(wind.root);
    return { page, focus: back };
  }

  function nextSteps(trips: readonly TripDef[], book: Logbook): HTMLElement[] {
    const steps: { id: string; text: string; go: () => void }[] = [];
    const def = exerciseDef((book.worth && PRACTISE[book.worth.kind]) ?? '');
    if (def) {
      const { title } = exerciseTextHere(def.id, def.ropes);
      steps.push({
        id: 'log-practise',
        text: t('trip.log.again', { title }),
        go: () => loadExercise(store, def.id, def.ropes),
      });
    }
    // The way back, until it is sailed.
    const sailed = readTrips();
    const next = trips.slice(1).flatMap((trip) => trip.parts)[0];
    if (next && !(next.id in sailed)) {
      steps.push({
        id: 'log-way-back',
        text: t('logbook.wayBack'),
        go: () => openPart(store, next.id),
      });
    }
    return steps.map(({ id, text, go }, i) => {
      const button = el(
        'button',
        { type: 'button', class: i === 0 ? 'log-go' : 'course-back', 'data-testid': id },
        [text],
      );
      button.addEventListener('click', () => {
        full.close(true);
        go();
      });
      return button;
    });
  }

  onLogbookAsked(() => {
    const trips = tripsHere();
    // The part that just ended counts also where the browser keeps nothing.
    const { trip } = store.getState();
    const last = trip?.phase === 'end' && trip.log ? { [trip.log.part]: trip.log } : {};
    const book = logbookOf(trips, { ...readTrips(), ...last });
    if (book) full.show(() => build(trips, book));
  });
}

/** The chart with the track (dashed under engine) and the numbers of the moments. */
function chartOf(book: Logbook): {
  root: HTMLElement;
  draw: () => void;
  /** Makes one number stand out. */
  point: (index: number | null) => void;
} {
  const canvas = el('canvas', { 'aria-hidden': 'true' });
  const over = svg('svg', { class: 'log-track', 'aria-hidden': 'true' });
  const legend = el('div', { class: 'log-legend' }, [
    el('span', { class: 'log-key', 'data-engine': '' }, [t('logbook.engine')]),
    el('span', { class: 'log-key' }, [t('logbook.sails')]),
    el('small', {}, area.real?.credits[0] ? [area.real.credits[0]] : []),
  ]);
  const root = el('div', { class: 'log-chart', 'data-testid': 'log-chart' }, [canvas, legend]);
  root.append(over);
  let badges: SVGElement[] = [];
  let frame = 0;
  let pointed: number | null = null;
  const mark = () => badges.forEach((badge, i) => badge.toggleAttribute('data-on', i === pointed));

  const draw = () => {
    cancelAnimationFrame(frame);
    const { clientWidth: w, clientHeight: h } = root;
    const ctx = canvas.getContext('2d');
    if (!ctx || w === 0 || h === 0) return;
    // The track stays clear of the words at the bottom.
    const free = legend.offsetTop;
    const points = [
      ...book.tracks.flat(),
      ...book.moments.map(({ eastM, northM }) => [eastM, northM] as const),
    ];
    const { eastM, northM, metresPerPx } = fitChart(
      points,
      { w, h: free },
      CHART.roomPx,
      area.real?.sailBox,
      CHART.slidePx,
    );
    const [x, y] = [w / 2, free / 2];
    const view: MapViewport = {
      centreEastM: eastM,
      centreNorthM: northM,
      upDeg: 0,
      metresPerPx,
      widthPx: w,
      heightPx: h,
      centreXPx: x,
      centreYPx: y,
      boatXPx: x,
      boatYPx: y,
    };
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const spots = spreadBadges(
      book.moments.map((m) => mapToScreen(m.eastM, m.northM, view)),
      CHART.apartPx,
    );
    const lines = book.tracks.flatMap(trackRuns).map(({ engine, points: run }) => ({
      engine,
      points: run
        .map(([e, n]) => mapToScreen(e, n, view))
        .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join(' '),
    }));
    badges = spots.map((spot, i) => {
      const text = svg('text', { y: 5 });
      text.textContent = String(i + 1);
      const badge = svg('g', {
        class: 'log-badge',
        transform: `translate(${spot.x.toFixed(1)} ${spot.y.toFixed(1)})`,
        'data-ok': String(book.moments[i]?.ok),
      });
      badge.append(svg('circle', { r: CHART.badgePx }), text);
      return badge;
    });
    over.replaceChildren(
      ...lines.map(({ points: run }) => svg('polyline', { points: run, class: 'log-edge' })),
      ...lines.map(({ points: run, engine }) =>
        svg('polyline', {
          points: run,
          class: 'log-way',
          ...(engine ? { 'data-engine': '' } : {}),
        }),
      ),
      ...badges,
    );
    mark();
    // The chart comes in tiles, a few in each frame.
    const paint = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const missing = drawChart(ctx, view);
      const side = 2 * CHART.badgePx;
      const taken: NameBox[] = spots.map((spot) => ({ ...spot, w: side, h: side }));
      drawNames(ctx, view, (box) => {
        const free = taken.every(
          (other) =>
            Math.abs(other.x - box.x) > (other.w + box.w) / 2 + 4 ||
            Math.abs(other.y - box.y) > (other.h + box.h) / 2 + 2,
        );
        if (free) taken.push(box);
        return free;
      });
      root.dataset.missing = String(missing);
      if (missing > 0 && root.isConnected) frame = requestAnimationFrame(paint);
    };
    paint();
  };
  return {
    root,
    draw,
    point: (index) => {
      pointed = index;
      mark();
    },
  };
}

/** The wind of the day as the app makes it, with the moments on it; the pointer reads it off. */
function windOf(
  trip: TripDef,
  moments: readonly Moment[],
): { root: HTMLElement; draw: () => void } {
  const root = el('div', { class: 'log-wind', 'data-testid': 'log-wind' });
  const sizeKn = Number(new URLSearchParams(trip.wind).get('wg'));
  const at = (utcMs: number) => localWindMean('summer', sizeKn, utcMs, 0).twsKn;
  const times = moments.map((m) => m.utcMs);
  const first = Math.floor(Math.min(...times) / HOUR_MS) * HOUR_MS;
  const hours = Math.ceil((Math.max(...times) - first) / HOUR_MS);
  const spanMs = Math.min(WIND.mostH, Math.max(WIND.leastH, hours)) * HOUR_MS;
  const topKn = Math.ceil(sizeKn / WIND.gridKn) * WIND.gridKn;

  const draw = () => {
    const w = root.clientWidth;
    if (w === 0 || moments.length === 0) return;
    const [right, bottom] = [w - WIND.right, WIND.heightPx - WIND.bottom];
    const x = (utcMs: number) => WIND.left + ((utcMs - first) / spanMs) * (right - WIND.left);
    const y = (kn: number) => bottom - (Math.min(kn, topKn) / topKn) * (bottom - WIND.top);
    const label = (text: string, attributes: Record<string, string | number>) => {
      const node = svg('text', attributes);
      node.textContent = text;
      return node;
    };
    const picture = svg('svg', { width: w, height: WIND.heightPx, 'aria-hidden': 'true' });
    for (let kn = 0; kn <= topKn; kn += WIND.gridKn) {
      picture.append(
        svg('line', { x1: WIND.left, x2: right, y1: y(kn), y2: y(kn), class: 'log-grid' }),
        label(String(kn), { x: WIND.left - 8, y: y(kn) + 4, 'text-anchor': 'end' }),
      );
    }
    // On a narrow page every second time, so that they stand apart.
    const everyH = WIND.timeH * Math.max(1, Math.ceil((spanMs / HOUR_MS / WIND.timeH) * (52 / w)));
    for (let ms = first; ms <= first + spanMs; ms += HOUR_MS) {
      if (localParts(ms).hour % everyH !== 0) continue;
      picture.append(
        label(clockTime(ms), { x: x(ms), y: WIND.heightPx - 4, 'text-anchor': 'middle' }),
      );
    }
    const curve: string[] = [];
    for (let ms = first; ms <= first + spanMs; ms += WIND.stepMin * 60_000) {
      curve.push(`${x(ms).toFixed(1)},${y(at(ms)).toFixed(1)}`);
    }
    picture.append(
      svg('polygon', {
        points: `${WIND.left},${bottom} ${curve.join(' ')} ${right},${bottom}`,
        class: 'log-area',
      }),
      svg('polyline', { points: curve.join(' '), class: 'log-curve' }),
    );
    // Moments that lie close together share a dot: "3–5".
    const dots: { ms: number; from: number; to: number }[] = [];
    times.forEach((ms, i) => {
      if (ms > first + spanMs) return;
      const last = dots.at(-1);
      if (last && Math.abs(x(ms) - x(last.ms)) < WIND.apartPx) last.to = i + 1;
      else dots.push({ ms, from: i + 1, to: i + 1 });
    });
    for (const { ms, from, to } of dots) {
      const spot = { x: x(ms), y: y(at(ms)) };
      picture.append(
        svg('circle', { cx: spot.x, cy: spot.y, r: 4.5, class: 'log-dot' }),
        label(from === to ? String(from) : `${from}–${to}`, {
          x: spot.x,
          y: spot.y - 10,
          'text-anchor': 'middle',
          class: 'log-dot-n',
        }),
      );
    }
    const read = svg('line', { y1: WIND.top - 8, y2: bottom, class: 'log-read' });
    const said = label('', { y: 11, class: 'log-said' });
    const reading = svg('g', { visibility: 'hidden' });
    reading.append(read, said);
    picture.append(reading);
    const readOff = (event: Event) => {
      const px = Math.max(
        WIND.left,
        Math.min(right, (event as PointerEvent).clientX - picture.getBoundingClientRect().left),
      );
      const ms = first + ((px - WIND.left) / (right - WIND.left)) * spanMs;
      read.setAttribute('x1', String(px));
      read.setAttribute('x2', String(px));
      said.textContent = t('trip.now', { time: clockTime(ms), kn: Math.round(at(ms)) });
      said.setAttribute('x', String(px));
      said.setAttribute(
        'text-anchor',
        px < WIND.left + 70 ? 'start' : px > right - 70 ? 'end' : 'middle',
      );
      reading.setAttribute('visibility', 'visible');
    };
    picture.addEventListener('pointerdown', readOff);
    picture.addEventListener('pointermove', readOff);
    picture.addEventListener('pointerleave', (event) => {
      if ((event as PointerEvent).pointerType === 'mouse') {
        reading.setAttribute('visibility', 'hidden');
      }
    });
    root.replaceChildren(picture);
  };
  return { root, draw };
}
