import { wrap360 } from './angles';
import { normalizeWindFrom } from './controls';
import type { ExerciseCheck, ExerciseDef, ExerciseTarget } from './exercises';

/**
 * M163 (PHASE_DESKTOP2_SPEC section 12): an exercise once more, by yourself. The same steps, seen in a
 * mirror (the wind from the other side) and in a little less or a little more wind. Such a run has
 * an id of its own, made here: `tacking.own1` in the lighter wind, `tacking.own2` in the stronger. Pure.
 */
const OWN_ID = /^(.+)\.own([12])$/;

/** The exercise an own try is made from; the id itself for any other. */
export function baseIdOf(id: string): string {
  return OWN_ID.exec(id)?.[1] ?? id;
}

export function isOwnTry(id: string): boolean {
  return OWN_ID.test(id);
}

/** The ids of an exercise's own tries, the lighter wind first; empty for one that has none. */
export function ownTryIds(def: ExerciseDef): string[] {
  return (def.own?.wind ?? []).map((_factor, i) => `${def.id}.own${i + 1}`);
}

function mirroredCheck(check: ExerciseCheck, mirror: (deg: number) => number): ExerciseCheck {
  const { tack, headingDeg } = check;
  return {
    ...check,
    ...(tack ? { tack: tack === 'port' ? ('starboard' as const) : ('port' as const) } : {}),
    ...(headingDeg ? { headingDeg: { ...headingDeg, to: mirror(headingDeg.to) } } : {}),
  };
}

/** The wind the start link names, else the first point of the exercise's own wind, else null. */
function startWindDeg(def: ExerciseDef): number | null {
  const wd = new URLSearchParams(def.start).get('wd');
  return wd !== null ? Number(wd) : (def.wind?.points[0]?.fromDeg ?? null);
}

/** The own try with that id, made from its exercise; undefined for another id or a wind it has not. */
export function ownTryDef(
  id: string,
  find: (id: string) => ExerciseDef | undefined,
): ExerciseDef | undefined {
  const match = OWN_ID.exec(id);
  const base = match ? find(match[1] as string) : undefined;
  const factor = base?.own?.wind[Number(match?.[2]) - 1];
  if (base === undefined || factor === undefined) return undefined;
  const axis = base.own?.axisDeg ?? startWindDeg(base) ?? 0;
  const mirror = (deg: number) => wrap360(2 * axis - deg);
  const mirrorWind = (deg: number) => normalizeWindFrom(2 * axis - deg);
  const wind = (kn: number) => Math.round(kn * factor);
  const start = new URLSearchParams(base.start);
  const change = (key: string, to: (value: number) => number) => {
    const old = start.get(key);
    if (old !== null) start.set(key, String(to(Number(old))));
  };
  change('hdg', mirror);
  change('wd', mirrorWind);
  change('ws', wind);
  change('apt', (deg) => (start.get('ap') === 'wind' ? -deg : mirror(deg)));
  const gybe = start.get('gx');
  if (gybe !== null) start.set('gx', gybe === 'p' ? 's' : 'p');
  const mirroredTarget = (target: ExerciseTarget): ExerciseTarget => {
    if (target.shape !== 'circle') return target;
    const r = (2 * axis * Math.PI) / 180;
    const { eastM: e, northM: n } = target;
    return {
      ...target,
      eastM: Math.round((-Math.cos(r) * e + Math.sin(r) * n) * 10) / 10 + 0,
      northM: Math.round((Math.sin(r) * e + Math.cos(r) * n) * 10) / 10 + 0,
    };
  };
  const { feelIt, levels, own, ...rest } = base;
  void feelIt;
  void levels;
  void own;
  const twa = wrap360((startWindDeg(base) ?? axis) - Number(start.get('hdg') ?? 0));
  return {
    ...rest,
    id,
    ownTry: {
      otherSide: twa % 180 !== 0 || base.targets !== undefined,
      strength: factor < 1 ? 'lighter' : factor > 1 ? 'stronger' : 'same',
    },
    start: `?${start.toString()}`,
    ...(base.targets ? { targets: base.targets.map(mirroredTarget) } : {}),
    ...(base.wind
      ? {
          wind: {
            points: base.wind.points.map((p) => ({
              ...p,
              fromDeg: mirrorWind(p.fromDeg),
              kn: wind(p.kn),
            })),
          },
        }
      : {}),
    steps: base.steps.map((step) => ({
      ...step,
      check: mirroredCheck(step.check, mirror),
      ...(step.start
        ? {
            start: {
              headingDeg: mirror(step.start.headingDeg),
              controls: {
                ...step.start.controls,
                ...(step.start.controls.ctl_wind_dir === undefined
                  ? {}
                  : { ctl_wind_dir: mirrorWind(step.start.controls.ctl_wind_dir) }),
              },
            },
          }
        : {}),
    })),
    mistakes: base.mistakes.map((m) =>
      'condition' in m.on
        ? { ...m, on: { ...m.on, condition: mirroredCheck(m.on.condition, mirror) } }
        : m,
    ),
  };
}
