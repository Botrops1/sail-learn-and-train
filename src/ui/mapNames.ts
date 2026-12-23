import NAMES from '../../content/areas/names.json';
import { area, marinaOf } from '../model/area';
import { mapToScreen, type MapViewport } from './mapGeometry';
import { t } from './i18n';

/**
 * The names on the chart: the real area's towns, villages, islands, bays and channels from
 * `content/areas/names.json` (written as on Croatian charts, in every language), and the practice
 * waters' marina and bay in the learner's language. Which ones show depends on the zoom: the big
 * ones first, and none that would lie on another word.
 */

export type NameKind = 'town' | 'village' | 'island' | 'water';
export interface MapName {
  name: string;
  kind: NameKind;
  eastM: number;
  northM: number;
  /** Shown up to this scale, metres per px. */
  toM: number;
}
/** Text that was placed: its middle and size, canvas px. */
export interface NameBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Fonts and colours by kind: water in blue italics, islands in spaced capitals, as charts do. */
const STYLE: Readonly<
  Record<NameKind, { font: string; colour: string; capitals?: boolean; dot?: boolean }>
> = {
  town: { font: '700 14px', colour: '#2b2417', dot: true },
  village: { font: '600 12px', colour: '#40382a', dot: true },
  island: { font: '700 13px', colour: '#5d5133', capitals: true },
  water: { font: 'italic 600 13px', colour: '#1b5180' },
};
const NAME = { heightPx: 15, spacingPx: 2, dotPx: 2.5, aboveDotPx: 11 } as const;

/** The names of an area, the ones for the widest scale first. */
export function areaNames(areaId: string = area.id): MapName[] {
  const found = (NAMES as unknown as Record<string, { names?: MapName[] } | undefined>)[areaId];
  if (found?.names) return [...found.names].sort((a, b) => b.toM - a.toM);
  if (!area.bay || !area.marina) return [];
  const { quayFaceNorthM, quayWidthM } = marinaOf();
  const bay = area.places.find((place) => place.id === 'bay');
  return [
    {
      name: t('place.marina'),
      kind: 'town',
      eastM: 0,
      northM: quayFaceNorthM + quayWidthM + 45,
      toM: 32,
    },
    {
      name: t('place.bay'),
      kind: 'water',
      eastM: (bay?.eastM ?? 0) - 160,
      northM: (bay?.northM ?? 0) + 60,
      toM: 32,
    },
  ];
}

/** Draws the names for a view. `claim` says whether a name's box is still free, and keeps it. */
export function drawNames(
  ctx: CanvasRenderingContext2D,
  view: MapViewport,
  claim: (box: NameBox) => boolean,
): void {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const name of areaNames()) {
    if (view.metresPerPx > name.toM) continue;
    const at = mapToScreen(name.eastM, name.northM, view);
    if (at.x < -80 || at.y < -20 || at.x > view.widthPx + 80 || at.y > view.heightPx + 20) continue;
    const style = STYLE[name.kind];
    const text = style.capitals ? name.name.toUpperCase() : name.name;
    ctx.font = `${style.font} system-ui, sans-serif`;
    ctx.letterSpacing = style.capitals ? `${NAME.spacingPx}px` : '0px';
    const y = style.dot ? at.y - NAME.aboveDotPx : at.y;
    if (claim({ x: at.x, y, w: ctx.measureText(text).width, h: NAME.heightPx })) {
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgb(255 255 255 / 0.8)';
      ctx.fillStyle = style.colour;
      if (style.dot) {
        ctx.beginPath();
        ctx.arc(at.x, at.y, NAME.dotPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fill();
      }
      ctx.strokeText(text, at.x, y);
      ctx.fillText(text, at.x, y);
    }
    ctx.letterSpacing = '0px';
  }
}
