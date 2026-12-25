import type { RunColour, RunFinding, RunPicture, RunSample } from '../model/runPicture';
import { el } from './dom';
import { t, type StringKey } from './i18n';

/**
 * The picture of a finished run (PHASE_DESKTOP2_SPEC 13): the way she sailed from above, coloured by
 * how well the sails pulled, and under it the one or two things that cost most speed.
 */

/** The drawing's own size; it is scaled to the card, the words on it are not. */
const WIDTH = 640;
const HEIGHT = 175;
/** Room round the track: for the numbers, and on the right for the wind. */
const ROOM = { left: 60, right: 130, top: 38, bottom: 22 };
/** A run that hardly moved is not blown up to fill the picture, m. */
const SMALLEST_SPAN_M = 60;
/** The numbers stand beside the track, and apart from each other. */
const BADGE_OFF = 24;
const BADGE_APART = 34;

const COLOURS = ['good', 'some', 'much', 'none'] as const satisfies readonly RunColour[];

const SVG_NS = 'http://www.w3.org/2000/svg';
function svg(tag: string, attributes: Record<string, string | number>): SVGElement {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

type Spot = readonly [x: number, y: number];

/** North up, the whole track in the middle of its room. */
function project(samples: readonly RunSample[]): (sample: RunSample) => Spot {
  const range = (values: number[]) => {
    const [low, high] = [Math.min(...values), Math.max(...values)];
    return { middle: (low + high) / 2, span: Math.max(high - low, SMALLEST_SPAN_M) };
  };
  const east = range(samples.map((s) => s.eastM));
  const north = range(samples.map((s) => s.northM));
  const [w, h] = [WIDTH - ROOM.left - ROOM.right, HEIGHT - ROOM.top - ROOM.bottom];
  const scale = Math.min(w / east.span, h / north.span);
  return (s) => [
    ROOM.left + w / 2 + (s.eastM - east.middle) * scale,
    ROOM.top + h / 2 - (s.northM - north.middle) * scale,
  ];
}

/** Words or a number on the picture, at a spot of the drawing. */
function place(node: HTMLElement, [x, y]: Spot): HTMLElement {
  node.style.left = `${(100 * x) / WIDTH}%`;
  node.style.top = `${(100 * y) / HEIGHT}%`;
  return node;
}

function drawing({ samples, parts, findings, wind }: RunPicture): HTMLElement {
  const at = project(samples);
  const spots = samples.map(at);
  const line = (from: number, to: number) =>
    spots
      .slice(from, to + 1)
      .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
      .join(' ');
  const root = svg('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, 'aria-hidden': 'true' });
  for (const { from, to } of parts) {
    root.append(svg('polyline', { points: line(from, to), class: 'way-edge' }));
  }
  // The costly parts last, so that they lie on top where the track crosses itself.
  for (const colour of ['none', 'good', 'some', 'much'] as const) {
    for (const part of parts.filter((p) => p.colour === colour)) {
      root.append(svg('polyline', { points: line(part.from, part.to), class: `way ${colour}` }));
    }
  }
  const map = el('div', { class: 'run-map' });
  const last = samples[samples.length - 1];
  const [start, end] = [spots[0], spots[spots.length - 1]];
  if (start && end && last) {
    root.append(
      svg('circle', { cx: start[0], cy: start[1], r: 6, class: 'start' }),
      svg('path', {
        d: 'M0 -13C5 -6 6 2 4 11H-4C-6 2 -5 -6 0 -13Z',
        transform: `translate(${end[0]} ${end[1]}) rotate(${last.windDirDeg - last.twaDeg})`,
        class: 'boat',
      }),
    );
    const left = start[0] <= end[0];
    map.append(
      place(el('span', { class: `run-start${left ? ' left' : ''}` }, [t('picture.start')]), [
        start[0] + (left ? -11 : 11),
        start[1],
      ]),
    );
  }
  root.append(
    svg('path', {
      d: 'M0 -17V11M-8 4L0 15L8 4',
      transform: `translate(${WIDTH - 24} 30) rotate(${wind.fromDeg})`,
      class: 'wind',
    }),
  );
  map.prepend(root);
  map.append(
    place(el('span', { class: 'run-wind' }, [t('picture.wind', { kn: Math.round(wind.kn) })]), [
      WIDTH - 48,
      30,
    ]),
  );
  const badges: Spot[] = [];
  findings.forEach((finding, i) => {
    const [x, y] = spots[finding.at] ?? [0, 0];
    const free = (spot: Spot) =>
      badges.every((b) => Math.hypot(b[0] - spot[0], b[1] - spot[1]) >= BADGE_APART);
    const around: Spot[] = [
      [x, y - BADGE_OFF],
      [x, y + BADGE_OFF],
      [x - BADGE_OFF, y],
      [x + BADGE_OFF, y],
    ];
    const spot = around.find((s) => s[1] < HEIGHT - 12 && free(s)) ?? [x, y - BADGE_OFF];
    badges.push(spot);
    map.append(place(badge(finding, i), spot));
  });
  return map;
}

const badge = (finding: RunFinding, i: number): HTMLElement =>
  el('span', { class: `run-badge ${finding.colour}`, 'aria-hidden': 'true' }, [String(i + 1)]);

const duration = (seconds: number): string =>
  seconds < 90
    ? t('picture.seconds', { n: Math.round(seconds) })
    : t('picture.minutes', { n: Math.round(seconds / 60) });

function findingItem(finding: RunFinding, i: number): HTMLElement {
  const { how, sheets } = finding.cause;
  return el('li', { 'data-testid': 'run-finding', 'data-cause': `${how}.${sheets}` }, [
    badge(finding, i),
    el('p', {}, [
      el('strong', {}, [`${t(`picture.${how}.${sheets}`)}.`]),
      ' ',
      t('picture.text', {
        course: t(`picture.course.${finding.course}` as StringKey),
        kn: finding.kn.toFixed(1),
        time: duration(finding.seconds),
        fix: t(`picture.fix.${how === 'tight' ? 'ease' : 'pull'}.${sheets}`),
        possible: finding.possibleKn.toFixed(1),
      }),
    ]),
  ]);
}

/** The whole block; 'working' while the sums are not done. */
export function createRunPicture(picture: RunPicture | 'working'): HTMLElement {
  const root = el('div', { class: 'run-picture', 'data-testid': 'run-picture' });
  if (picture === 'working') {
    root.dataset.working = 'true';
    root.append(el('p', { class: 'hint' }, [t('picture.working')]));
    return root;
  }
  const map = drawing(picture);
  map.setAttribute('role', 'img');
  map.setAttribute('aria-label', t('picture.label'));
  const shown = COLOURS.filter((colour) => picture.parts.some((part) => part.colour === colour));
  root.append(
    map,
    el(
      'ul',
      { class: 'run-legend' },
      shown.map((colour) =>
        el('li', {}, [el('span', { class: `run-swatch ${colour}` }), t(`picture.${colour}`)]),
      ),
    ),
    picture.findings.length > 0
      ? el('ol', { class: 'run-findings' }, picture.findings.map(findingItem))
      : el('p', { 'data-testid': 'run-clean' }, [t('picture.clean')]),
  );
  return root;
}
