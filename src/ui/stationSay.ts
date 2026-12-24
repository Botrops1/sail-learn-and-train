import type { AppState } from '../app/store';
import { boat } from '../model/boat';
import { entryFor } from '../model/panelEntries';
import {
  isOpen,
  shownTailSpecs,
  stationWinch,
  tailSpec,
  tailSpecs,
  type StationId,
  type TailSpec,
} from '../model/realistic';
import type { Side } from './consoleLines';
import { t, type StringKey } from './i18n';

/**
 * The one line of text of the station card (PHASE_CONSOLE_SPEC 16.4): what the line is doing, or
 * why the last thing did not work, in at most 36 characters. No DOM.
 */
export interface Say {
  key: StringKey;
  params?: Record<string, string>;
  tone: 'plain' | 'good' | 'warn';
}

/** A line's short name on the card ("Jib sheet"). */
export function shortLineName(key: string): string {
  return t(`lines.short.${key}` as StringKey);
}

/** The lines on the card of a side: the bank's clutches by slot, JIB ROLL, the winch leads. */
export function cardLines(side: Side, gennakerStage: AppState['gennaker']['stage']): TailSpec[] {
  const roll = boat.cockpitHardware.jibRollClutch?.id;
  const rank = (spec: TailSpec) => (!spec.clutch ? 2 : spec.bankId === roll ? 1 : 0);
  return shownTailSpecs(gennakerStage)
    .filter((spec) => spec.station === side && spec.controlId !== null)
    .sort((a, b) => rank(a) - rank(b) || a.slot - b.slot);
}

/** The line the winch's controls speak of: the selected one, else the one on the winch. */
export function cardLine(state: AppState, side: Side, selected: string | null): string | null {
  return selected ?? state.realistic.winches[stationWinch(side) ?? '']?.tail ?? null;
}

/** The motor's load against its cut-out, in kN with one decimal. */
export function strainNumbers(strain: number): { kn: string; max: string } {
  const cutOut = boat.realisticMode.electricWinch.cutOutLoadN;
  const kn = (newtons: number) => (newtons / 1000).toFixed(1);
  return { kn: kn(strain * cutOut), max: kn(cutOut) };
}

/** The station whose clutch holds the selected rope, when it is not this one. */
export function otherStationFor(selection: string, station: StationId): StationId | null {
  const entry = entryFor(selection);
  if (entry?.controlId === 'ctl_rudder') return station === 'helm' ? null : 'helm';
  const spec = tailSpecs().find(
    (s) => s.ropeId === selection || (entry !== undefined && entry.partIds.includes(s.ropeId)),
  );
  return spec && spec.station !== station ? spec.station : null;
}

/** The first thing worth saying at this side (16.4). `selected` is the key of a tail, or null. */
export function stationSay(state: AppState, side: Side, selected: string | null): Say {
  const real = state.realistic;
  const winch = real.winches[stationWinch(side) ?? ''];
  const line = cardLine(state, side, selected);
  const spec = line ? tailSpec(line) : undefined;
  const report = line ? real.reports[line] : undefined;

  if (report?.note) return { key: `real.say.note.${report.note}`, tone: 'warn' };
  const running = cardLines(side, state.gennaker.stage).find(
    (candidate) => real.reports[candidate.key]?.motion === 'running',
  );
  if (running) {
    return {
      key: state.paused ? 'real.say.runningPaused' : 'real.say.running',
      params: { line: shortLineName(running.key) },
      tone: 'warn',
    };
  }
  const notice = real.notice;
  // The self-tailer works the line on the winch, also while another one is chosen.
  const winchNotice = notice?.key === 'needTurns' || notice?.key === 'wrongWayJaw';
  if (
    notice &&
    (notice.tail === null || notice.tail === line || (winchNotice && notice.tail === winch?.tail))
  ) {
    return { key: `real.say.notice.${notice.key}`, tone: 'warn' };
  }
  if (real.handle.place === 'carried') {
    return { key: 'real.say.notice.handleInHand', tone: 'warn' };
  }
  if (report?.motion === 'hauling') {
    return winch?.tail === line && winch.button && winch.strain !== null
      ? { key: 'real.say.haulingLoad', params: strainNumbers(winch.strain), tone: 'good' }
      : { key: 'real.say.hauling', tone: 'good' };
  }
  if (report?.motion === 'easing') return { key: 'real.say.easing', tone: 'good' };

  if (state.paused) return { key: 'real.say.paused', tone: 'plain' };
  // The wheel is chosen like a rope, but it is no line.
  const rope = state.selection && entryFor(state.selection)?.controlId !== 'ctl_rudder';
  const elsewhere = !selected && rope ? otherStationFor(state.selection as string, side) : null;
  if (elsewhere) {
    return {
      key: 'real.say.elsewhere',
      params: { side: t(`real.station.${elsewhere}`) },
      tone: 'plain',
    };
  }
  if (!line || !spec) return { key: 'real.say.choose', tone: 'plain' };
  if (!spec.controlId) return { key: 'real.say.static', tone: 'plain' };
  if (winch?.tail && winch.tail !== line) {
    return { key: 'real.say.busy', params: { line: shortLineName(winch.tail) }, tone: 'plain' };
  }
  if (!isOpen(real, spec)) return { key: 'real.say.closed', tone: 'plain' };
  if (winch?.tail === line) {
    return { key: winch.selfTailer ? 'real.say.jaw' : 'real.say.hand', tone: 'plain' };
  }
  return { key: spec.clutch ? 'real.say.loose' : 'real.say.lead', tone: 'plain' };
}
