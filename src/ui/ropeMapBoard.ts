import type { MapRope, RopePlace } from '../model/ropeMap';
import { ROPE_PLACES } from '../model/ropeMap';
import { el } from './dom';
import { part, t } from './i18n';
import { ropeCss } from './ropeColours';
import { crossings, linePath, type Ends } from './ropeMapLines';

/** Sizes of the drawing in px of the style sheet; those of the text are in style.css. */
const LOOK = {
  /** Between the ropes of one place, and between the dots at the foot of the mast. */
  endGapPx: 20,
  footGapPx: 24,
  dotPx: 5.5,
} as const;

/** The little yacht of each place (a view of 124 × 112): where the ring stands and what is tinted. */
const PLACE_LOOK: Readonly<
  Record<RopePlace, { ring: readonly [number, number]; sail?: 'main' | 'jib'; boom?: true }>
> = {
  bow: { ring: [114, 90], sail: 'jib' },
  masthead: { ring: [70, 11] },
  boomEnd: { ring: [20, 82], boom: true },
  boom: { ring: [43, 82], sail: 'main', boom: true },
  mast: { ring: [70, 56], sail: 'main' },
  mainHead: { ring: [66, 16], sail: 'main' },
  jibClew: { ring: [80, 82], sail: 'jib' },
};

/** A size as the build writes those of the style sheet: it follows the monitor (M137). */
const css = (px: number) => `calc(${px} * var(--px))`;

const SVG = 'http://www.w3.org/2000/svg';
function svg(tag: string, attributes: Record<string, string | number>): SVGElement {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

function yacht(place: RopePlace): SVGElement {
  const { ring, sail, boom } = PLACE_LOOK[place];
  const root = svg('svg', {
    viewBox: '0 0 124 112',
    class: 'rope-map-yacht',
    'aria-hidden': 'true',
  });
  const path = (d: string, name: string) => root.append(svg('path', { d, class: name }));
  path('M6 92H118Q112 106 98 108H20Q10 106 6 92Z', 'hull');
  path('M68 8V78L22 80Q50 44 66 10Z', sail === 'main' ? 'sail main' : 'sail');
  path('M73 14L114 88L80 82Z', sail === 'jib' ? 'sail jib' : 'sail');
  path('M70 4V92', 'spar');
  path('M70 82H20', boom ? 'spar boom' : 'spar');
  root.append(svg('circle', { cx: ring[0], cy: ring[1], r: 9, class: 'ring' }));
  return root;
}

const ropeColour = (rope: MapRope) => ropeCss(rope.ropeId) ?? 'currentColor';
/** The app's name, with a capital: some languages write rope names small. */
export function mapRopeName(rope: MapRope): string {
  const name = part(rope.ropeId)?.name ?? rope.label;
  return name.charAt(0).toLocaleUpperCase() + name.slice(1);
}
/** Under the boat's own words: the app's name; the two ends of the furling line say which. */
function appName(rope: MapRope): string {
  const name = mapRopeName(rope);
  if (rope.deed === 'mainRollIn') return t('ropemap.end.in', { name });
  if (rope.deed === 'mainRollOut') return t('ropemap.end.out', { name });
  return name.toLowerCase() === rope.label.toLowerCase() ? '' : name;
}

export interface RopeMapBoard {
  element: HTMLElement;
  places: ReadonlyMap<RopePlace, HTMLElement>;
  plates: ReadonlyMap<string, HTMLElement>;
  /** Draws the lines from where the rows stand now; `px` is the size of the board's `--px`. */
  draw(px: number): void;
}

/**
 * The board of the rope map: the places where the ropes pull, the foot of the mast, the clutches
 * and the winches, with the lines between them. With `onPlate` the clutches are buttons (the map on
 * the screen); without it they are plain boxes (the printed sheet).
 */
export function createRopeMapBoard(
  ropes: readonly MapRope[],
  onPlate?: (rope: MapRope) => void,
): RopeMapBoard {
  const firstOf = (deed: MapRope['deed']) => ropes.find((rope) => rope.deed === deed) as MapRope;
  // The rows of the board; the lines are drawn between them once they have their places.
  const lines = svg('svg', { class: 'rope-map-lines', 'aria-hidden': 'true' });
  const places = new Map<RopePlace, HTMLElement>();
  const placeRow = el(
    'div',
    { class: 'rope-map-places' },
    ROPE_PLACES.map((place) => {
      const here = ropes.filter((rope) => rope.place === place);
      const deeds = [...new Set(here.map((rope) => rope.deed))];
      const card = el('div', { class: 'rope-map-place', 'data-place': place }, [
        el('h3', {}, [t(`ropemap.place.${place}`)]),
        yacht(place) as unknown as HTMLElement,
        el(
          'ul',
          {},
          deeds.map((deed) => {
            const row = el('li', { 'data-deed': deed }, [t(`ropemap.does.${deed}`)]);
            row.style.setProperty('--rope', ropeColour(firstOf(deed)));
            return row;
          }),
        ),
      ]);
      card.style.setProperty('--rope', ropeColour(here[0] as MapRope));
      places.set(place, card);
      return card;
    }),
  );
  const foot = el('div', { class: 'rope-map-foot' }, [
    el('span', { class: 'rope-map-pill' }),
    el('p', {}, [el('strong', {}, [t('ropemap.foot')]), ' ', t('ropemap.footNote')]),
  ]);
  const deckNote = el('p', { class: 'rope-map-deck' }, [t('ropemap.sideDeck')]);
  const plates = new Map<string, HTMLElement>();
  const plateOf = (rope: MapRope) => {
    const plate = el(
      onPlate ? 'button' : 'div',
      {
        class: 'rope-map-plate',
        'data-deed': rope.deed,
        ...(onPlate && { type: 'button', 'data-testid': `rope-map-${rope.key}` }),
      },
      [
        el('span', { class: 'rope-map-label' }, [rope.label]),
        el('span', { class: 'rope-map-app' }, [appName(rope)]),
        // The one clutch that is not beside the others.
        ...(rope.mastFoot
          ? []
          : [el('span', { class: 'rope-map-forward' }, [t('ropemap.forward')])]),
      ],
    );
    plate.style.setProperty('--rope', ropeColour(rope));
    if (onPlate) plate.addEventListener('click', () => onPlate(rope));
    plates.set(rope.key, plate);
    return plate;
  };
  const side = (id: 'port' | 'starboard') =>
    el('div', { class: 'rope-map-side', 'data-side': id }, [
      el(
        'div',
        { class: 'rope-map-plates' },
        ropes.filter((rope) => rope.side === id).map(plateOf),
      ),
      el('p', { class: 'rope-map-winch' }, [
        el('strong', {}, [t(`ropemap.winch.${id}`)]),
        ' ',
        t('ropemap.winchNote'),
      ]),
    ]);
  const board = el('div', { class: 'rope-map-board' }, [
    lines as unknown as HTMLElement,
    placeRow,
    foot,
    deckNote,
    el('div', { class: 'rope-map-sides' }, [
      side('port'),
      side('starboard'),
      el('p', { class: 'rope-map-here' }, [t('ropemap.here')]),
    ]),
  ]);

  /** The lines, from where the rows stand now, in the units of the style sheet. */
  function draw(px: number): void {
    const box = board.getBoundingClientRect();
    const scale = board.offsetWidth / Math.max(1, box.width) / px;
    const rel = (node: Element) => {
      const r = node.getBoundingClientRect();
      return {
        x: ((r.left + r.right) / 2 - box.left) * scale,
        top: (r.top - box.top) * scale,
        bottom: (r.bottom - box.top) * scale,
      };
    };
    lines.setAttribute('viewBox', `0 0 ${board.offsetWidth / px} ${board.offsetHeight / px}`);
    const pill = foot.firstElementChild as HTMLElement;
    const byFoot = ropes.filter((rope) => rope.mastFoot);
    pill.style.width = css(byFoot.length * LOOK.footGapPx);
    const mast = rel(pill);
    const upper = (rope: MapRope) => {
      const same = ropes.filter((other) => other.place === rope.place);
      const k = same.indexOf(rope) - (same.length - 1) / 2;
      return rel(places.get(rope.place) as HTMLElement).x + k * LOOK.endGapPx;
    };
    const plate = (rope: MapRope) => rel(plates.get(rope.key) as HTMLElement);
    const footX = (rope: MapRope) =>
      mast.x + (byFoot.indexOf(rope) - (byFoot.length - 1) / 2) * LOOK.footGapPx;
    const yPlaces = rel(placeRow).bottom;
    const yPlates = plate(ropes[0] as MapRope).top;

    // The note stands beside the one rope that does not turn at the mast.
    const deck = ropes.find((rope) => !rope.mastFoot);
    deckNote.hidden = !deck;
    if (deck) {
      deckNote.style.left = css(upper(deck) + 12);
      deckNote.style.top = css(yPlaces + 8);
    }

    const below = byFoot.map((rope): Ends => ({ lower: plate(rope).x, upper: footX(rope) }));
    const above = byFoot.map((rope): Ends => ({ lower: footX(rope), upper: upper(rope) }));
    const [low, high] = [crossings(below), crossings(above)];
    const nodes = ropes.map((rope) => {
      const k = byFoot.indexOf(rope);
      const d =
        k < 0
          ? linePath({ lower: plate(rope).x, upper: upper(rope) }, 0.5, yPlates, yPlaces)
          : linePath(below[k] as Ends, low[k] as number, yPlates, mast.bottom) +
            linePath(above[k] as Ends, high[k] as number, mast.top, yPlaces);
      const group = svg('g', {
        'data-deed': rope.deed,
        'data-key': rope.key,
        class: rope.parked ? 'parked' : '',
      });
      group.style.setProperty('--rope', ropeColour(rope));
      group.append(
        svg('path', { d, class: 'halo' }),
        svg('path', { d, class: 'line' }),
        svg('path', { d, class: 'hit' }),
        svg('circle', { cx: upper(rope), cy: yPlaces, r: LOOK.dotPx, class: 'end' }),
      );
      if (k >= 0) {
        const cy = (mast.top + mast.bottom) / 2;
        group.append(svg('circle', { cx: footX(rope), cy, r: LOOK.dotPx, class: 'dot' }));
      }
      return group;
    });
    lines.replaceChildren(...nodes);
  }

  return { element: board, places, plates, draw };
}
