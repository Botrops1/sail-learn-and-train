import { boat, type BoatData } from '../model/boat';
import type { ExerciseDef } from '../model/exercises';
import { panelEntries } from '../model/panelEntries';
import { tailSpecs } from '../model/realistic';
import type { RopesMode } from '../model/settings';

/**
 * What a step outlines on the console (PHASE_CONSOLE_SPEC 11.2): a `BarRowId` (`./exerciseBar`), or one of the sails
 * strip's `sail:main` / `sail:jib` / `sail:gennaker`, or `wind` (the wind compass).
 */
export type ConsoleTarget = string;

/** The Realistic stand-ins of a rope control's row: its clutches, else its winch leads (11.10a item 2). */
function realisticRows(controlId: string, data: BoatData): ConsoleTarget[] {
  const entry = panelEntries(data).find((candidate) => candidate.controlId === controlId);
  if (!entry || !data.features.winches || !data.cockpitHardware.clutchBanks) return [];
  const specs = tailSpecs(data).filter((spec) => entry.partIds.includes(spec.ropeId));
  const bankOrder = (bankId: string): number => {
    const banks = data.cockpitHardware.clutchBanks ?? [];
    const index = banks.findIndex((bank) => bank.id === bankId);
    return index < 0 ? banks.length : index;
  };
  const clutches = specs
    .filter((spec) => spec.clutch)
    .sort((a, b) => bankOrder(a.bankId) - bankOrder(b.bankId) || a.slot - b.slot)
    .map((spec) => `clutch:${spec.station}:${spec.key}`);
  if (clutches.length > 0) return clutches;
  return specs.map((spec) => `winch:${spec.station}:${spec.winchId}:${spec.key}`);
}

/** The step's targets, in the order of 11.2; [] for a step index outside the steps. */
export function consoleTargets(def: ExerciseDef, step: number, ropes: RopesMode): ConsoleTarget[] {
  const data: BoatData = boat;
  const s = def.steps[step];
  if (!s) return [];
  const realistic = ropes === 'realistic';
  const rows = realistic && s.barRealistic ? s.barRealistic : s.bar;
  const out: ConsoleTarget[] = [];
  const add = (target: ConsoleTarget): void => {
    if (!out.includes(target)) out.push(target);
  };
  for (const row of rows) {
    if (realistic && row.startsWith('control:') && row !== 'control:ctl_rudder') {
      realisticRows(row.slice('control:'.length), data).forEach(add);
    } else add(row);
  }
  const check = s.check;
  if (check.mainTrim) add('sail:main');
  if (check.jibTrim) add('sail:jib');
  if (check.gennakerTrim) add('sail:gennaker');
  if (check.twaDeg) add('wind');
  return out;
}

/** True for the targets that are not step-bar rows. */
export function isExtraTarget(target: ConsoleTarget): boolean {
  return target === 'wind' || /^sail:(main|jib|gennaker)$/.test(target);
}
