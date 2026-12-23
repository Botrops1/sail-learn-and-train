import type { AppState, Store } from '../app/store';
import { boat } from '../model/boat';
import {
  isKeyOpen,
  isOpen,
  shownTailSpecs,
  stationWinch,
  type RealisticAction,
  type StationId,
  type TailSpec,
} from '../model/realistic';
import { SCENE } from '../render3d/sceneConfig';
import { el } from './dom';
import { t } from './i18n';
import { ropeColorKey, ROPE_DASH } from './ropeColours';
import { setText } from './stepper';
import {
  clutchAriaLabel,
  leadAriaLabel,
  noticeText,
  type StationDrawing,
  type StationDrawingOptions,
} from './stationDrawing';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * The console's station drawing (PHASE_CONSOLE_SPEC 9.4a): the same station as `stationDrawing.ts`
 * seen from above, but small enough for a console block. Its clutches stand in one row with their
 * names over them (14 units, so 12.5 px or more on screen at the smallest height the layout gives
 * it), the winch below with the turns as rings and its words beside it, and the
 * selected rope's path from its clutch to the drum. Tap a clutch to choose it, tap the chosen one
 * again to open or close it; every other action (turns, self-tailer, the winch button, the handle)
 * is a button of the tools beside the drawing.
 */
const D = {
  width: 360,
  height: 208,
  margin: 4,
  gap: 4,
  /** Stripe of the rope's colour, then the clutch body under it. */
  stripe: 7,
  labelTop: 15,
  labelStep: 16,
  clutchTop: 38,
  clutchHeight: 70,
  font: 14,
  lever: { top: 9, height: 40, knob: 9 },
  tailDrop: 14,
  bend: 126,
  /** Right of the middle: the words left of it need the room ("keine Leine auf der Winsch"). */
  winch: { cx: 260, cy: 163, radius: 24, jaw: 8, ringStep: 4, hand: { dx: 44, dy: 22 } },
  /** The winch's name and its turns, right-aligned clear of the most rings (5 turns). */
  words: { gap: 24, name: -6, turns: 15 },
} as const;

function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
  children: (SVGElement | string)[] = [],
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  node.append(...children);
  return node;
}

function attr(node: Element, name: string, value: string): void {
  if (node.getAttribute(name) !== value) node.setAttribute(name, value);
}

function ropeColor(ropeId: string): string {
  return SCENE.ropes.colors[ropeColorKey(ropeId)];
}

/** A label in at most two lines, split at the space nearest the middle ("Main / furling"). */
function labelLines(label: string): string[] {
  const words = label.split(' ');
  if (words.length < 2) return [label];
  let best = 1;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i += 1) {
    const diff = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length);
    if (diff < bestDiff) {
      best = i;
      bestDiff = diff;
    }
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}

interface Node {
  spec: TailSpec;
  mid: number;
  group: SVGGElement;
  knob: SVGCircleElement | null;
  state: SVGTextElement | null;
  tail: SVGPathElement;
}

export function createCompactStation(
  store: Store,
  station: Exclude<StationId, 'helm'>,
  options: StationDrawingOptions,
): StationDrawing {
  const winchId = stationWinch(station) ?? '';
  const specs = shownTailSpecs(store.getState().gennaker.stage).filter(
    (spec) => spec.station === station,
  );
  const rollSpec = specs.find((spec) => spec.bankId === boat.cockpitHardware.jibRollClutch.id);
  const bank = specs
    .filter((spec) => spec !== rollSpec && spec.clutch)
    .sort((a, b) => a.slot - b.slot);
  const leadSpec = specs.find((spec) => !spec.clutch);
  const ordered: TailSpec[] = [
    ...(rollSpec ? [rollSpec] : []),
    ...bank,
    ...(leadSpec ? [leadSpec] : []),
  ];

  const cx = D.winch.cx;
  const cy = D.winch.cy;
  const r = D.winch.radius;
  const clutchBottom = D.clutchTop + D.clutchHeight;
  const unit =
    (D.width - 2 * D.margin - (ordered.length - 1) * D.gap) / Math.max(1, ordered.length);

  const root = svg('svg', {
    viewBox: `0 0 ${D.width} ${D.height}`,
    class: 'station-compact-svg',
    role: 'group',
    'aria-label': t(station === 'port' ? 'real.drawing.port' : 'real.drawing.starboard'),
    'data-testid': `station-drawing-${station}`,
  });
  const notice = el('p', { class: 'station-notice', 'aria-live': 'polite', hidden: '' });
  const element = el('div', { class: 'station-wrap station-compact', 'data-station': station }, [
    root,
    notice,
  ]);

  // The tails go under the clutches; the winch is drawn after them.
  const tailLayer = svg('g', { class: 'cc-tails' });
  root.append(tailLayer);

  const nodes: Node[] = [];
  ordered.forEach((spec, index) => {
    const x = D.margin + index * (unit + D.gap);
    const mid = x + unit / 2;
    const isLead = !spec.clutch;
    const color = ropeColor(spec.ropeId);
    const group = svg('g', {
      class: isLead ? 'real-lead cc-pos' : 'real-clutch cc-pos',
      role: 'button',
      tabindex: '0',
      'data-key': spec.key,
      'data-rope-id': spec.ropeId,
      // What an exercise step outlines (PHASE_CONSOLE_SPEC 11.3): the clutch, or a lead's winch row.
      'data-target': isLead
        ? `winch:${station}:${winchId}:${spec.key}`
        : `clutch:${station}:${spec.key}`,
    });
    const lines = labelLines(spec.label);
    const texts = lines.map((line, i) =>
      svg(
        'text',
        {
          x: mid,
          y: D.labelTop + i * D.labelStep,
          class: 'cc-label',
          'text-anchor': 'middle',
          'font-size': D.font,
        },
        [line],
      ),
    );
    const body = svg('rect', {
      x,
      y: D.clutchTop,
      width: unit,
      height: D.clutchHeight,
      rx: 8,
      class: isLead ? 'clutch-body cc-lead-body need-shape' : 'clutch-body need-shape',
    });
    const stripe = svg('rect', {
      x: x + 4,
      y: D.clutchTop + 4,
      width: unit - 8,
      height: D.stripe,
      rx: 3,
      fill: color,
      'stroke-dasharray': ROPE_DASH[ropeColorKey(spec.ropeId)],
      class: 'cc-stripe',
    });
    const children: SVGElement[] = [
      svg('rect', {
        x: x - D.gap / 2,
        y: 0,
        width: unit + D.gap,
        height: clutchBottom + D.tailDrop,
        class: 'clutch-hit',
      }),
      ...texts,
      body,
      stripe,
    ];
    let knob: SVGCircleElement | null = null;
    let state: SVGTextElement | null = null;
    if (!isLead && spec.controlId) {
      children.push(
        svg('rect', {
          x: mid - 7,
          y: D.clutchTop + D.stripe + D.lever.top,
          width: 14,
          height: D.lever.height,
          rx: 7,
          class: 'cc-slot',
        }),
      );
      knob = svg('circle', { cx: mid, cy: 0, r: D.lever.knob, class: 'cc-knob' });
      state = svg('text', {
        x: mid,
        y: clutchBottom - 7,
        class: 'cc-state',
        'text-anchor': 'middle',
        'font-size': D.font,
      });
      children.push(knob, state);
    } else if (!isLead) {
      // A static rope's clutch "stays shut" (two lines).
      const stay = labelLines(t('real.clutch.static'));
      children.push(
        svg(
          'text',
          {
            x: mid,
            y: clutchBottom - 7 - (stay.length - 1) * D.labelStep,
            class: 'cc-state',
            'text-anchor': 'middle',
            'font-size': D.font,
          },
          stay.map((line, i) => svg('tspan', { x: mid, dy: i === 0 ? 0 : D.labelStep }, [line])),
        ),
      );
    }
    if (isLead) {
      children.push(
        svg('line', {
          x1: mid,
          y1: D.clutchTop,
          x2: mid,
          y2: clutchBottom,
          stroke: color,
          'stroke-width': 5,
          class: 'cc-lead-rope',
        }),
      );
      attr(group, 'aria-label', leadAriaLabel(spec));
    }
    group.append(...children);
    const tail = svg('path', {
      fill: 'none',
      'stroke-width': 5,
      'stroke-linecap': 'round',
      'stroke-dasharray': ROPE_DASH[ropeColorKey(spec.ropeId)],
      class: 'real-tail',
    });
    tailLayer.append(tail);
    root.append(group);
    nodes.push({ spec, mid, group, knob, state, tail });
  });

  // The winch: the drum with the turns as rings, the self-tailer's jaw on top.
  // The winch answers every rope of its station (`winch:<station>:<winch>:<key>`, 11.3).
  const winchGroup = svg('g', {
    class: 'real-winch',
    'data-part-id': winchId,
    'data-target': specs.map((spec) => `winch:${station}:${winchId}:${spec.key}`).join(' '),
  });
  const ringLayer = svg('g', { class: 'real-rings' });
  const drum = svg('circle', { cx, cy, r, class: 'real-drum need-shape' });
  const jaw = svg('circle', { cx, cy, r: D.winch.jaw, class: 'real-jaw' });
  const toHand = svg('line', { class: 'real-tail', 'stroke-width': 5, 'stroke-linecap': 'round' });
  const handKnob = svg('circle', { r: 7, class: 'real-knob' });
  const caption = svg(
    'text',
    {
      x: cx - r - D.words.gap,
      y: cy + D.words.name,
      class: 'cc-caption',
      'text-anchor': 'end',
      'font-size': D.font,
    },
    [t(station === 'port' ? 'real.winch.port' : 'real.winch.starboard')],
  );
  const turnsText = svg('text', {
    x: cx - r - D.words.gap,
    y: cy + D.words.turns,
    class: 'real-turns cc-turns',
    'text-anchor': 'end',
    'font-size': D.font,
  });
  winchGroup.append(ringLayer, drum, jaw, toHand, handKnob, caption, turnsText);
  root.append(winchGroup);

  const dispatch = (action: RealisticAction) => store.dispatch({ type: 'realistic', action });
  let selectedKey: string | null = null;
  const toggleClutch = (key: string) =>
    dispatch({ type: 'clutch', key, open: !isKeyOpen(store.getState().realistic, key) });
  const press = (node: Node) => {
    if (!node.spec.clutch || selectedKey !== node.spec.key) options.onSelect(node.spec.key);
    else toggleClutch(node.spec.key);
  };
  // A drag on a clutch: up opens it, down closes it (the same gesture as the big drawing).
  const DRAG_PX = 14;
  let dragged = false;
  for (const node of nodes) {
    if (node.spec.clutch) {
      let startY: number | null = null;
      node.group.style.touchAction = 'none';
      node.group.addEventListener('pointerdown', (event) => {
        startY = event.clientY;
      });
      node.group.addEventListener('pointerup', (event) => {
        if (startY === null) return;
        const dy = event.clientY - startY;
        startY = null;
        if (Math.abs(dy) < DRAG_PX) return;
        dragged = true;
        window.setTimeout(() => {
          dragged = false;
        }, 0);
        options.onSelect(node.spec.key);
        dispatch({ type: 'clutch', key: node.spec.key, open: dy < 0 });
      });
      node.group.addEventListener('pointercancel', () => {
        startY = null;
      });
    }
    node.group.addEventListener('click', () => {
      if (!dragged) press(node);
    });
    node.group.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        press(node);
      } else if (node.spec.clutch && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        event.preventDefault();
        options.onSelect(node.spec.key);
        dispatch({ type: 'clutch', key: node.spec.key, open: event.key === 'ArrowUp' });
      }
    });
  }

  const rings: SVGCircleElement[] = [];
  const refresh = (state: AppState, selected: string | null) => {
    selectedKey = selected;
    const real = state.realistic;
    const winch = real.winches[winchId];
    const onWinch = winch?.tail ?? null;
    for (const node of nodes) {
      const { spec } = node;
      const open = isOpen(real, spec);
      node.group.classList.toggle('is-selected', selected === spec.key);
      attr(node.group, 'aria-pressed', String(selected === spec.key));
      if (spec.clutch) {
        node.group.classList.toggle('is-open', open);
        attr(node.group, 'aria-label', clutchAriaLabel(spec, open));
        if (node.knob) {
          attr(
            node.knob,
            'cy',
            String(
              D.clutchTop +
                D.stripe +
                D.lever.top +
                (open ? D.lever.knob : D.lever.height - D.lever.knob),
            ),
          );
        }
        if (node.state) {
          setText(node.state, t(open ? 'real.clutch.openShort' : 'real.clutch.closedShort'));
        }
      }
      const report = real.reports[spec.key];
      const fighting = report !== undefined && report.loadN >= boat.realisticMode.loads.fightingN;
      attr(node.tail, 'stroke', fighting ? SCENE.ropes.fighting : ropeColor(spec.ropeId));
      node.tail.classList.toggle('is-running', report?.motion === 'running');
      const bottom = clutchBottom;
      const here = onWinch === spec.key;
      attr(
        node.tail,
        'd',
        here
          ? `M ${node.mid} ${bottom} V ${D.bend} H ${cx} V ${cy - r}`
          : `M ${node.mid} ${bottom} V ${bottom + D.tailDrop}`,
      );
    }

    // The rope on the winch: its turns as rings, the end in the jaw or in the hand.
    const spec = onWinch ? ordered.find((s) => s.key === onWinch) : undefined;
    const turns = winch?.turns ?? 0;
    const count = Math.abs(turns);
    const color = spec ? ropeColor(spec.ropeId) : 'none';
    while (rings.length < count) {
      const ring = svg('circle', { cx, cy, fill: 'none', 'stroke-width': 3.2 });
      rings.push(ring);
      ringLayer.append(ring);
    }
    rings.forEach((ring, index) => {
      attr(ring, 'visibility', index < count ? 'visible' : 'hidden');
      attr(ring, 'r', String(r + 2 + index * D.winch.ringStep));
      attr(ring, 'stroke', color);
      attr(ring, 'stroke-dasharray', turns < 0 ? '6 4' : 'none');
    });
    const inJaw = winch?.selfTailer === true;
    attr(jaw, 'class', inJaw && spec ? 'real-jaw is-full' : 'real-jaw');
    if (spec) {
      const end = inJaw
        ? { x: cx, y: cy }
        : { x: cx + D.winch.hand.dx + r * 0.7, y: cy + D.winch.hand.dy };
      attr(toHand, 'x1', String(cx));
      attr(toHand, 'y1', String(cy));
      attr(toHand, 'x2', String(end.x));
      attr(toHand, 'y2', String(end.y));
      attr(toHand, 'stroke', color);
      attr(toHand, 'visibility', inJaw ? 'hidden' : 'visible');
      attr(handKnob, 'cx', String(end.x));
      attr(handKnob, 'cy', String(end.y));
      attr(handKnob, 'fill', color);
      attr(handKnob, 'visibility', inJaw ? 'hidden' : 'visible');
      setText(
        turnsText,
        turns === 0
          ? t('real.turns.none')
          : t(turns > 0 ? 'real.turns.cw' : 'real.turns.ccw', { n: count }),
      );
    } else {
      attr(toHand, 'visibility', 'hidden');
      attr(handKnob, 'visibility', 'hidden');
      setText(turnsText, t('real.winch.empty'));
    }
    turnsText.classList.toggle('is-wrong', turns < 0);

    // The last thing that could not be done, written over the drawing.
    const n = real.notice;
    const text = n ? noticeText(n) : '';
    setText(notice, text);
    notice.hidden = text === '';
  };

  return { element, refresh };
}
