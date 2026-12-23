import { linesHere, pullGauge, type GearPart } from '../app/harbourGuide';
import type { AppState } from '../app/store';
import { lineTension, type LineCode } from '../model/mooringLines';
import { el } from './dom';
import { t, type StringKey } from './i18n';
import { setText } from './stepper';

const SVG_NS = 'http://www.w3.org/2000/svg';

type Point = readonly [number, number];

/** One way the drawing lies: across the card, or upright (bow up) where the card is narrow. */
interface Layout {
  id: 'across' | 'upright';
  size: Point;
  /** Turns the hull's own drawing (bow to the right) into place. */
  hull: string;
  quay: { x: number; y: number; width: number; height: number; edge: string };
  shore: string;
  /** Each line: from the boat's cleat to its far end, and the bend between them. */
  lines: Record<LineCode, { from: Point; via: Point; to: Point }>;
  anchor: { at: Point; from: Point };
  /** The middle of each name, the button that chooses the part. */
  names: Record<LineCode | 'anchor', Point>;
}

/** Drawing units are CSS px at the size the layout gives it. Bow to the right: port is up. */
const ACROSS: Layout = {
  id: 'across',
  size: [328, 168],
  hull: 'translate(-14 -34)',
  quay: { x: 2, y: 6, width: 26, height: 150, edge: 'M27 6 V156' },
  shore: 'M0 4 Q26 26 20 66 Q32 106 14 158 L0 158 Z',
  lines: {
    sp: { from: [70, 48], via: [48, 36], to: [27, 24] },
    ss: { from: [70, 108], via: [48, 120], to: [27, 132] },
    ll: { from: [274, 72], via: [296, 56], to: [312, 28] },
    bl: { from: [280, 78], via: [296, 62], to: [312, 34] },
    sl: { from: [66, 78], via: [44, 90], to: [21, 72] },
  },
  anchor: { at: [300, 108], from: [280, 80] },
  names: {
    sp: [82, 17],
    ss: [90, 146],
    ll: [272, 17],
    bl: [272, 17],
    sl: [62, 128],
    anchor: [290, 146],
  },
};

const UPRIGHT: Layout = {
  id: 'upright',
  size: [204, 222],
  hull: 'translate(14.5 233) rotate(-90) scale(0.78)',
  quay: { x: 10, y: 196, width: 184, height: 24, edge: 'M10 197 H194' },
  shore: 'M8 222 Q12 200 60 204 Q104 192 150 203 Q190 198 196 222 Z',
  lines: {
    sp: { from: [80, 170], via: [70, 184], to: [60, 197] },
    ss: { from: [124, 170], via: [134, 184], to: [146, 197] },
    ll: { from: [108, 16], via: [122, 26], to: [146, 14] },
    bl: { from: [104, 10], via: [124, 18], to: [148, 14] },
    sl: { from: [102, 172], via: [94, 186], to: [104, 200] },
  },
  anchor: { at: [36, 68], from: [96, 18] },
  names: {
    sp: [38, 160],
    ss: [172, 160],
    ll: [170, 44],
    bl: [170, 44],
    sl: [162, 172],
    anchor: [38, 104],
  },
};

const LINES: readonly LineCode[] = ['sp', 'ss', 'll', 'bl', 'sl'];
/** Where the drawn fenders hang along the hull (its own units), three to a side. */
const FENDERS: readonly Point[] = [112, 158, 204].flatMap((x): Point[] => [
  [x, 66],
  [x, 150],
]);

const HULL_PATH =
  'M78 80 Q78 74 86 74 L200 73 Q262 78 296 112 Q262 146 200 151 L86 150 Q78 150 78 144 Z';

function svg(tag: string, attrs: Record<string, string | number>, children: SVGElement[] = []) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  node.append(...children);
  return node;
}

function setData(node: HTMLElement | SVGElement, name: string, value: string): void {
  if (node.dataset[name] !== value) node.dataset[name] = value;
}

/** How a line is drawn: not taken, on its way with the crew, or tied, by its pull. */
export type LineLook = 'off' | 'moving' | 'slack' | 'holding' | 'tight';

export function lineLook(state: AppState, code: LineCode): LineLook {
  const line = state.lines.lines.find((candidate) => candidate.code === code);
  if (line) return pullGauge(lineTension(line, state.boat).tensionN).zone;
  return state.lines.crew?.code === code ? 'moving' : 'off';
}

export interface HarbourDrawing {
  element: HTMLElement;
  refresh(state: AppState, chosen: GearPart, glow: readonly GearPart[]): void;
}

/**
 * The boat from above in the harbour card (PHASE_CONSOLE_SPEC 15): the quay, the shore or the buoy of
 * the place, the lines as they are tied, the fenders and the anchor. The names are the buttons that
 * choose a part; the drawn parts take a tap too. Built twice, across and upright; the card's width
 * (CSS) shows one of them.
 */
export function createHarbourDrawing(
  choose: (part: GearPart) => void,
  toggleFenders: () => void,
): HarbourDrawing {
  const views = [ACROSS, UPRIGHT].map((layout) => createView(layout, choose, toggleFenders));
  const element = el(
    'div',
    { class: 'harbour-drawing', role: 'group', 'aria-label': t('harbour.parts') },
    views.map((view) => view.element),
  );
  return {
    element,
    refresh(state, chosen, glow) {
      for (const view of views) view.refresh(state, chosen, glow);
    },
  };
}

function createView(
  L: Layout,
  choose: (part: GearPart) => void,
  toggleFenders: () => void,
): HarbourDrawing {
  const [width, height] = L.size;
  const quay = svg('g', { class: 'gear-quay' }, [
    svg('rect', { x: L.quay.x, y: L.quay.y, width: L.quay.width, height: L.quay.height, rx: 2 }),
    svg('path', { d: L.quay.edge }),
  ]);
  const shore = svg('path', { d: L.shore, class: 'gear-shore' });

  const lines = new Map<LineCode, SVGElement>();
  for (const code of LINES) {
    const { from, via, to } = L.lines[code];
    const d = `M${from.join(' ')} Q${via.join(' ')} ${to.join(' ')}`;
    const end =
      code === 'bl'
        ? svg('circle', { cx: to[0], cy: to[1], r: 9, class: 'gear-buoy' })
        : svg('circle', { cx: to[0], cy: to[1], r: 5, class: 'gear-ring' });
    const group = svg('g', { class: 'gear-line' }, [
      svg('path', { d, class: 'gear-hit' }),
      svg('path', { d, class: 'gear-halo' }),
      svg('path', { d, class: 'gear-rope' }),
      end,
    ]);
    group.addEventListener('click', () => choose(code));
    lines.set(code, group);
  }

  const fenders = svg(
    'g',
    { class: 'gear-fenders' },
    FENDERS.map(([x, y]) => svg('rect', { x, y, width: 17, height: 8, rx: 4 })),
  );
  const hull = svg('g', { transform: L.hull, class: 'gear-hull' }, [
    svg('path', { d: HULL_PATH, class: 'gear-deck' }),
    svg('path', { d: 'M92 86 H150 V138 H92 Z', class: 'gear-cockpit' }),
    svg('rect', { x: 156, y: 92, width: 76, height: 40, rx: 12, class: 'gear-cabin' }),
    svg('circle', { cx: 106, cy: 98, r: 6, class: 'gear-wheel' }),
    svg('circle', { cx: 106, cy: 126, r: 6, class: 'gear-wheel' }),
    svg('circle', { cx: 196, cy: 112, r: 4, class: 'gear-mast' }),
    fenders,
  ]);
  fenders.addEventListener('click', toggleFenders);

  const [ax, ay] = L.anchor.at;
  const anchor = svg('g', { class: 'gear-anchor' }, [
    svg('path', { d: `M${L.anchor.from.join(' ')} L${ax} ${ay - 12}`, class: 'gear-chain' }),
    svg('circle', { cx: ax, cy: ay, r: 20, class: 'gear-halo' }),
    svg('g', { transform: `translate(${ax} ${ay})`, class: 'gear-anchor-shape' }, [
      svg('circle', { cx: 0, cy: -11, r: 3.5 }),
      svg('path', { d: 'M0 -7 V12 M-10 3 Q-8 12 0 12 Q8 12 10 3 M-6 -3 H6' }),
    ]),
  ]);
  anchor.addEventListener('click', () => choose('anchor'));

  const picture = svg(
    'svg',
    { viewBox: `0 0 ${width} ${height}`, 'aria-hidden': 'true', class: 'gear-picture' },
    [quay, shore, ...lines.values(), hull, anchor],
  );

  // The names: real buttons over the drawing, so they keep their size and take the keyboard.
  const names = new Map<LineCode | 'anchor', { button: HTMLElement; word: HTMLElement }>();
  for (const part of [...LINES, 'anchor'] as const) {
    const [x, y] = L.names[part];
    const word = el('span', { class: 'gear-name-word' }, [
      t(part === 'anchor' ? 'anchor.label' : (`lines.short.${part}` as StringKey)),
    ]);
    const button = el(
      'button',
      { type: 'button', class: 'gear-name', 'data-gear': part, 'aria-pressed': 'false' },
      [word],
    );
    button.style.left = `${(100 * x) / width}%`;
    button.style.top = `${(100 * y) / height}%`;
    button.addEventListener('click', () => choose(part));
    names.set(part, { button, word });
  }

  const element = el('div', { class: `gear-view gear-view-${L.id}` });
  element.append(picture, ...[...names.values()].map(({ button }) => button));

  return {
    element,
    refresh(state, chosen, glow) {
      const here = linesHere(state);
      quay.toggleAttribute('hidden', !here.includes('sp'));
      shore.toggleAttribute('hidden', !here.includes('sl'));
      for (const [code, group] of lines) {
        group.toggleAttribute('hidden', !here.includes(code));
        if (!here.includes(code)) continue;
        setData(group, 'look', lineLook(state, code));
        setData(group, 'chosen', String(chosen === code));
        setData(group, 'glow', String(glow.includes(code)));
      }
      const lost = state.harbour.fendersLost.length;
      setData(fenders, 'out', String(state.harbour.fendersOut));
      setData(fenders, 'glow', String(glow.includes('fenders')));
      Array.from(fenders.children).forEach((node, index) =>
        node.toggleAttribute('hidden', state.harbour.fendersOut && index < lost),
      );
      setData(anchor, 'phase', state.anchor.phase);
      setData(anchor, 'chosen', String(chosen === 'anchor'));
      setData(anchor, 'glow', String(glow.includes('anchor')));
      for (const [part, { button, word }] of names) {
        const shown = part === 'anchor' || here.includes(part);
        if (button.hidden === shown) button.hidden = !shown;
        if (!shown) continue;
        const next = glow.includes(part);
        const pressed = String(chosen === part);
        if (button.getAttribute('aria-pressed') !== pressed) {
          button.setAttribute('aria-pressed', pressed);
        }
        setData(button, 'glow', String(next));
        const label = part === 'anchor' ? t('anchor.label') : t(`lines.name.${part}` as StringKey);
        const full = next ? `${label}: ${t('harbour.next')}` : label;
        if (button.getAttribute('aria-label') !== full) button.setAttribute('aria-label', full);
        setText(word, t(part === 'anchor' ? 'anchor.label' : (`lines.short.${part}` as StringKey)));
      }
    },
  };
}
