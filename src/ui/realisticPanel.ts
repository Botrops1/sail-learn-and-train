import type { AppState } from '../app/store';
import { boat } from '../model/boat';
import { walkSecondsLeft, type WalkState } from '../model/people';
import {
  STATION_IDS,
  isOpen,
  runningTails,
  stationWinch,
  tailSpecs,
  winchOf,
  type StationId,
  type TailReport,
  type TailSpec,
} from '../model/realistic';
import { part, quoted, t, type StringKey } from './i18n';
import { CONTROL_VIEWS, loadText, stateText, valueText } from './ropeControls';
import { strainNumbers } from './stationSay';

/**
 * Texts of Realistic lines the console's line blocks, station cards and the step bar share: what a
 * rope end is doing, what happens at the other stations, the walk between them.
 */

function kn(newtons: number): string {
  return (newtons / 1000).toFixed(1);
}

/** "Genoa sheet (jib sheet)": the label on the boat and our name where it differs. */
export function tailName(spec: TailSpec): string {
  const name = part(spec.ropeId)?.name ?? spec.ropeId;
  const tail = spec.tail ? t(`real.tailShort.${spec.tail}` as StringKey) : '';
  const plain = (text: string) => text.toLowerCase().replace(/\s+/g, '');
  const ours = plain(name) === plain(spec.label) ? '' : name.toLowerCase();
  const extra = [ours, tail].filter(Boolean).join(', ');
  return extra ? `${quoted(spec.label)} (${extra})` : quoted(spec.label);
}

/** The motor's load against its cut-out (the strain bar, M4c). */
function strainText(strain: number): string {
  return t('real.strain.motor', strainNumbers(strain));
}

/** Lines describing a rope end now: clutch, winch, load and what it is doing. */
export function statusLines(
  state: AppState,
  spec: TailSpec,
): { lines: string[]; alert: string | null } {
  if (!spec.controlId) {
    return { lines: [t(`ropes.static.${staticNote(spec.ropeId)}` as StringKey)], alert: null };
  }
  const real = state.realistic;
  const open = isOpen(real, spec);
  const winchId = winchOf(real, spec.key);
  const winch = winchId ? real.winches[winchId] : undefined;
  const report: TailReport | undefined = real.reports[spec.key];
  const lines: string[] = [];
  lines.push(
    t(
      !spec.clutch
        ? 'real.status.noClutch'
        : open
          ? 'real.status.clutchOpen'
          : 'real.status.clutchClosed',
    ),
  );
  if (winch) {
    const turns = Math.abs(winch.turns);
    const wrap =
      winch.turns === 0
        ? t('real.status.noTurns')
        : t(winch.turns > 0 ? 'real.status.turnsCw' : 'real.status.turnsCcw', { n: turns });
    lines.push(
      t(winch.selfTailer ? 'real.status.onWinchJaw' : 'real.status.onWinchHand', { wrap }),
    );
  } else {
    lines.push(t('real.status.offWinch'));
  }
  if (report) {
    const load = report.loadN;
    if (load >= boat.realisticMode.loads.fightingN) lines.push(t('real.status.loadFighting'));
    else if (load > 0) {
      // The two sheets show the same line as the Easy strip (M8).
      const sheet = spec.ropeId === 'rope_mainsheet' || spec.ropeId === 'rope_jib_sheet';
      lines.push(sheet ? loadText(load) : t('real.status.load', { kn: kn(load) }));
    } else lines.push(t('real.status.noPull'));
    // Hauling in can take more than the pull out (the out tail, the outhaul, a loaded main's
    // "in" furling tail, M4c).
    const haul = report.haulLoadN;
    if (haul < boat.realisticMode.loads.fightingN && haul > load + 1) {
      lines.push(t('real.status.haulLoad', { kn: kn(haul) }));
    }
    // While the motor works: its load against the cut-out (the strain bar, M4c).
    if (winch?.button && winch.strain !== null) lines.push(strainText(winch.strain));
    if (open && Number.isFinite(report.holdN) && report.holdN > 0) {
      lines.push(t('real.status.hold', { kn: kn(report.holdN) }));
    }
  }
  const view = CONTROL_VIEWS.find((candidate) => candidate.id === spec.controlId);
  if (view) {
    const value = valueText(view, state.controls[view.id]);
    const status = view.status?.(state);
    lines.push(
      status ? `${t(view.name)}: ${value} · ${stateText(status)}` : `${t(view.name)}: ${value}`,
    );
  }
  return { lines, alert: report ? motionText(report, state.paused) : null };
}

/** “Main outhaul” (Port), …: the clutches that block a furl, and where they are. */
function blockerLabels(keys: string[]): string {
  return keys
    .map((key) => tailSpecs().find((spec) => spec.key === key))
    .map((spec) =>
      spec ? `${quoted(spec.label)} (${t(`real.station.${spec.station}` as StringKey)})` : '',
    )
    .join(', ');
}

/** What the rope is doing, as one line (null when it is simply held). */
function motionText(report: TailReport, paused: boolean): string | null {
  const note = report.note;
  if (note === 'cutOutBlocked' || note === 'stuckBlocked') {
    return t(`real.note.${note}`, { clutches: blockerLabels(report.blockers) });
  }
  if (note) return t(`real.note.${note}` as StringKey);
  if (report.motion === 'running')
    return t(paused ? 'real.motion.runningPaused' : 'real.motion.running');
  if (report.motion === 'hauling') return t('real.motion.hauling');
  if (report.motion === 'easing') return t('real.motion.easing');
  return null;
}

interface Alert {
  station: StationId;
  text: string;
}

/** Things happening at the other stations (a rope running, a winch cut out). */
export function alertsFor(state: AppState): Alert[] {
  const real = state.realistic;
  const alerts: Alert[] = [];
  for (const spec of runningTails(real)) {
    if (spec.station === real.station) continue;
    alerts.push({
      station: spec.station,
      text: t('real.alert.running', {
        label: spec.label,
        station: t(`real.station.${spec.station}` as StringKey),
      }),
    });
  }
  for (const station of STATION_IDS) {
    if (station === real.station) continue;
    const winch = real.winches[stationWinch(station) ?? ''];
    if (winch?.cutOut) {
      alerts.push({
        station,
        text: t('real.alert.cutOut', { station: t(`real.station.${station}` as StringKey) }),
      });
    }
  }
  return alerts;
}

/** The line under the station bar while the captain walks (M112). */
export function walkText(walk: WalkState): string {
  return t('real.walking', {
    station: t(`real.station.${walk.to}` as StringKey),
    s: walkSecondsLeft(walk),
  });
}

function staticNote(ropeId: string): string {
  const notes = boat.clutchPanel.staticRopeNotes as Record<string, string | undefined>;
  return notes[ropeId] ?? 'none';
}
