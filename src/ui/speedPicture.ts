import type { SpeedCurve, SpeedPictureData } from '../app/speedPicture';
import type { AppState } from '../app/store';
import { mpsToKn, wrap180 } from '../model/angles';
import {
  COURSE_STEP_DEG,
  curveKn,
  curveWords,
  noGoDeg,
  sailedShare,
  type CurveWords,
  type Sailed,
  type WindSide,
} from '../model/speedPicture';
import { el } from './dom';
import { t, type StringKey } from './i18n';
import { placeAt, svg, type Spot } from './overlay';

/**
 * The speed picture (PHASE_DESKTOP2_SPEC 14): a round diagram with the wind from above. The black
 * line is how fast she can sail on every course, the blue area how near the learner has come to it,
 * the orange point where she is now.
 */

/** The drawing's own size; it is scaled to the card, the words on it are not. */
const SIZE = { width: 440, height: 394 };
const CENTRE: Spot = [220, 200];
const RADIUS = 168;
/** A ring every so many knots. */
const RING_KN = 2;
/** The lines go from point to point every so many degrees. */
const DRAW_DEG = 2.5;
/** Slower than this she lies still: no point for now. */
const MOVES_FROM_KN = 0.3;

/** The place of a course and a speed; a positive angle is the wind from the right, so she sails left. */
function spotOf(twaDeg: number, kn: number, ringsKn: number): Spot {
  const angle = (twaDeg * Math.PI) / 180;
  const r = (RADIUS * Math.min(kn, ringsKn)) / ringsKn;
  return [CENTRE[0] - Math.sin(angle) * r, CENTRE[1] - Math.cos(angle) * r];
}

const text = (spots: readonly Spot[]): string =>
  spots.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');

/** The black line on one side, in pieces where she cannot sail in between. */
function linePieces({ points }: SpeedCurve, sign: 1 | -1, ringsKn: number): string[] {
  const pieces: Spot[][] = [];
  let piece: Spot[] = [];
  for (let deg = 0; deg <= 180; deg += DRAW_DEG) {
    const kn = curveKn(points, deg);
    if (kn === null) {
      if (piece.length > 0) pieces.push(piece);
      piece = [];
      continue;
    }
    // Beside the no-go zone the line comes from the middle.
    if (piece.length === 0 && deg <= noGoDeg()) piece.push(CENTRE);
    piece.push(spotOf(sign * deg, kn, ringsKn));
  }
  if (piece.length > 0) pieces.push(piece);
  return pieces.map((spots) => `M${text(spots)}`);
}

/** The blue area on one side: a slice for each course that was sailed. */
function slices(curve: SpeedCurve, sailed: Sailed, side: WindSide, ringsKn: number): string[] {
  const sign = side === 'starboard' ? 1 : -1;
  return sailed[side].flatMap((reached, i) => {
    if (reached === 0) return [];
    const middle = i * COURSE_STEP_DEG;
    const spots: Spot[] = [];
    for (let off = -COURSE_STEP_DEG / 2; off <= COURSE_STEP_DEG / 2; off += DRAW_DEG) {
      const deg = middle + off;
      const kn = curveKn(curve.points, deg);
      if (kn === null || deg > 180) continue;
      spots.push(spotOf(sign * deg, sailedShare(sailed, side, deg) * kn, ringsKn));
    }
    return spots.length > 1 ? [`M${text([CENTRE, ...spots])}Z`] : [];
  });
}

interface Now {
  twaDeg: number;
  kn: number;
}

/** Whole tenths and degrees, so that the picture is drawn again only when it looks different. */
function nowOf(state: AppState): Now | null {
  if (state.boat.mode !== 'sailing') return null;
  const kn = Math.round(mpsToKn(state.boat.speedMps) * 10) / 10;
  if (kn < MOVES_FROM_KN) return null;
  return { twaDeg: Math.round(wrap180(state.wind.dirDeg - state.boat.headingDeg)), kn };
}

function drawing(curve: SpeedCurve, sailed: Sailed, now: Now | null): HTMLElement {
  const place = (node: HTMLElement, spot: Spot) => placeAt(node, spot, SIZE);
  const fastest = Math.max(RING_KN, now?.kn ?? 0, ...curve.points.map((p) => p.kn ?? 0));
  /** The speed at the edge: a little more than the fastest. */
  const edgeKn = fastest * 1.04;
  const root = svg('svg', {
    viewBox: `0 0 ${SIZE.width} ${SIZE.height}`,
    'aria-hidden': 'true',
  });
  const path = (d: string, name: string) => root.append(svg('path', { d, class: name }));
  const map = el('div', { class: 'speed-map', role: 'img', 'aria-label': t('speedPicture.title') });

  const [left, right] = [spotOf(noGoDeg(), 1, 1), spotOf(-noGoDeg(), 1, 1)];
  path(`M${text([CENTRE, left])}A${RADIUS} ${RADIUS} 0 0 1 ${text([right])}Z`, 'no-go');
  for (let kn = RING_KN; kn <= edgeKn; kn += RING_KN) {
    const r = (RADIUS * kn) / edgeKn;
    root.append(svg('circle', { cx: CENTRE[0], cy: CENTRE[1], r, class: 'ring' }));
  }
  const words = el('div', { class: 'speed-words', 'aria-hidden': 'true' });
  const say = (name: string, string: string, spot: Spot) =>
    words.append(place(el('span', { class: name }, [string]), spot));
  for (const side of ['starboard', 'port'] as const) {
    const sign = side === 'starboard' ? 1 : -1;
    for (const slice of slices(curve, sailed, side, edgeKn)) path(slice, 'sailed');
    for (const piece of linePieces(curve, sign, edgeKn)) path(piece, 'can');
    // In the lower corners, where the circle leaves room.
    const corner = side === 'starboard' ? 'corner left' : 'corner right';
    const x = side === 'starboard' ? 0 : SIZE.width;
    say(corner, t(side === 'starboard' ? 'speedPicture.right' : 'speedPicture.left'), [x, 368]);
    if (sailed[side].every((share) => share === 0)) {
      say(`${corner} not-yet`, t('speedPicture.notYet'), [x, 386]);
    }
  }
  for (let kn = RING_KN; kn <= edgeKn; kn += RING_KN) {
    const y = CENTRE[1] + (RADIUS * kn) / edgeKn;
    say('ring-kn', String(kn), [CENTRE[0], y - 9]);
  }
  say('no-go-words', t('speedPicture.noGo'), [CENTRE[0], CENTRE[1] - RADIUS * 0.78]);
  path(`M${CENTRE[0]} 4V26M${CENTRE[0] - 7} 18L${CENTRE[0]} 27L${CENTRE[0] + 7} 18`, 'wind');
  say('wind-kn', t('picture.wind', { kn: curve.windKn }), [CENTRE[0] + 16, 13]);
  if (now) {
    const [x, y] = spotOf(now.twaDeg, now.kn, edgeKn);
    root.append(svg('circle', { cx: x, cy: y, r: 8, class: 'now' }));
    const under = y < SIZE.height - 30;
    say('now-kn', t('speedPicture.now', { kn: now.kn.toFixed(1) }), [
      Math.min(Math.max(x, 50), SIZE.width - 50),
      y + (under ? 20 : -20),
    ]);
  }
  map.append(root, words);
  return map;
}

const sentence = (key: 'fastest' | 'slowest', { course, kn }: CurveWords): HTMLElement =>
  el('li', {}, [
    t(`speedPicture.${key}`, {
      course: t(`picture.course.${course}` as StringKey),
      kn: kn.toFixed(1),
    }),
  ]);

export interface SpeedPictureView {
  root: HTMLElement;
  /** Draws again what has changed; called while the picture shows. */
  update(state: AppState): void;
}

export function createSpeedPictureView(data: SpeedPictureData): SpeedPictureView {
  const body = el('div', { class: 'speed-body' });
  const root = el('div', { class: 'speed-picture', 'data-testid': 'speed-picture' }, [
    el('h4', {}, [t('speedPicture.title')]),
    el('p', { class: 'hint' }, [t('speedPicture.intro')]),
    body,
  ]);
  let shown = '';
  let shownCurve: SpeedCurve | null = null;
  let shownSailed: Sailed | null = null;

  function update(state: AppState): void {
    const curve = data.curve();
    const sailed = data.sailed();
    const now = nowOf(state);
    const key = `${now?.twaDeg}|${now?.kn}`;
    if (
      body.childElementCount > 0 &&
      key === shown &&
      curve === shownCurve &&
      sailed === shownSailed
    )
      return;
    [shown, shownCurve, shownSailed] = [key, curve, sailed];
    root.dataset.working = String(curve === null);
    if (curve === null) {
      body.replaceChildren(el('p', { class: 'hint' }, [t('speedPicture.working')]));
      return;
    }
    const words = curveWords(curve.points);
    const sails = curve.points.map((p) => p.kn !== null);
    const broken = sails.slice(sails.indexOf(true)).includes(false);
    body.replaceChildren(
      drawing(curve, sailed, now),
      el('ul', { class: 'run-legend' }, [
        el('li', {}, [el('span', { class: 'speed-swatch can' }), t('speedPicture.can')]),
        el('li', {}, [el('span', { class: 'speed-swatch sailed' }), t('speedPicture.you')]),
      ]),
      el('ul', { class: 'speed-facts', 'data-testid': 'speed-facts' }, [
        ...(words ? [sentence('fastest', words.fastest)] : []),
        // Beside a gap the slowest course is only the last one before she heels too far.
        ...(words && !broken ? [sentence('slowest', words.slowest)] : []),
        el('li', {}, [t('speedPicture.never')]),
        ...(broken ? [el('li', {}, [t('speedPicture.tooFar')])] : []),
      ]),
      el('p', { class: 'hint' }, [t('speedPicture.polar')]),
    );
  }
  return { root, update };
}
