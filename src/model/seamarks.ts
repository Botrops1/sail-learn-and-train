import type { AreaData } from './area';
import type { RealAreaData, RealLight, RealSeamark, SeamarkKind } from './realArea';

/**
 * The real area's sea marks as numbers (PHASE_REAL_AREA_SPEC 9.2): when a light is on in its
 * rhythm, when lights are lit, which Learn entry a mark opens and the marks near a point.
 */

/** One flash pattern: flashes of `onS` starting every `stepS`, `g` of them in a period. */
function groupOn(t: number, g: number, stepS: number, onS: number): boolean {
  for (let k = 0; k < g; k += 1) {
    const start = k * stepS;
    if (t >= start && t < start + onS) return true;
  }
  return false;
}

/** The period a light's group needs at least (section 9.2's table), s. */
function minPeriodS(light: RealLight): number {
  const g = Math.max(1, light.group);
  switch (light.character) {
    case 'F':
      return 0;
    case 'Fl':
      return g === 1 ? 1 : 1.5 * g + 1.5;
    case 'LFl':
      return g === 1 ? 3 : 3 * g + 2;
    case 'Q':
      return g + 1;
    case 'VQ':
      return 0.5 * g + 0.5;
    case 'Iso':
      return 2;
    case 'Oc':
      return g === 1 ? 2 : 2 * g + 1;
  }
}

/** Whether a light is on at the app's time `timeS`, in its character's rhythm. */
export function lightOn(light: RealLight, timeS: number): boolean {
  const g = Math.max(1, light.group);
  const p = Math.max(light.periodS, minPeriodS(light));
  const mod = (x: number, m: number) => ((x % m) + m) % m;
  const t = mod(timeS, p);
  switch (light.character) {
    case 'F':
      return true;
    case 'Fl':
      return groupOn(t, g, 1.5, 0.5);
    case 'LFl':
      return groupOn(t, g, 3, 2);
    case 'Q':
      return g === 1 ? mod(timeS, 1) < 0.3 : groupOn(t, g, 1, 0.3);
    case 'VQ':
      return g === 1 ? mod(timeS, 0.5) < 0.15 : groupOn(t, g, 0.5, 0.15);
    case 'Iso':
      return t < p / 2;
    case 'Oc':
      return !groupOn(t, g, 2, 1);
  }
}

/** Lights are lit while the sun is below the horizon. */
export function lightsLit(sunElevationDeg: number): boolean {
  return sunElevationDeg < 0;
}

/** A mark's light colour (the build script already made a lateral mark's its own). */
export function markLightColour(mark: RealSeamark): RealLight['colour'] | null {
  return mark.light?.colour ?? null;
}

/** The registry id of the Learn entry a mark of this kind opens. */
export function markPartId(kind: SeamarkKind): string {
  switch (kind) {
    case 'port':
      return 'env_mark_port';
    case 'starboard':
      return 'env_mark_starboard';
    case 'north':
    case 'east':
    case 'south':
    case 'west':
      return 'env_mark_cardinal';
    case 'danger':
      return 'env_mark_danger';
    case 'special':
      return 'env_mark_special';
    case 'safe':
      return 'env_mark_safe';
    case 'light':
      return 'env_light';
  }
}

/** The bucket size of the marks' index, m. */
const MARK_BUCKET_M = 250;

const markCache = new WeakMap<RealAreaData, Map<string, RealSeamark[]>>();

function markBuckets(real: RealAreaData): Map<string, RealSeamark[]> {
  const found = markCache.get(real);
  if (found) return found;
  const built = new Map<string, RealSeamark[]>();
  for (const mark of real.seamarks) {
    const key = `${Math.floor(mark.eastM / MARK_BUCKET_M)},${Math.floor(mark.northM / MARK_BUCKET_M)}`;
    const list = built.get(key);
    if (list) list.push(mark);
    else built.set(key, [mark]);
  }
  markCache.set(real, built);
  return built;
}

/** The sea marks within `maxM` of a map point; none outside the real area. */
export function marksNear(
  areaData: AreaData,
  eastM: number,
  northM: number,
  maxM: number,
): RealSeamark[] {
  const real = areaData.real;
  if (!real) return [];
  const buckets = markBuckets(real);
  const span = Math.ceil(maxM / MARK_BUCKET_M);
  const c = Math.floor(eastM / MARK_BUCKET_M);
  const r = Math.floor(northM / MARK_BUCKET_M);
  const out: RealSeamark[] = [];
  for (let dr = -span; dr <= span; dr += 1) {
    for (let dc = -span; dc <= span; dc += 1) {
      for (const mark of buckets.get(`${c + dc},${r + dr}`) ?? []) {
        if (Math.hypot(mark.eastM - eastM, mark.northM - northM) <= maxM) out.push(mark);
      }
    }
  }
  return out;
}
