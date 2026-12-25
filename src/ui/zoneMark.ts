import { NO_ZONES, type TrimZones, type Zones } from '../app/trimZones';
import type { ControlId } from '../model/controls';
import type { TrimZone, ZoneSheet } from '../model/trimZone';
import { el } from './dom';
import { t } from './i18n';

/** Pure: the zone of a control: only the two sheets have one, and not where any setting is as good. */
export function zoneOf(zones: Zones, id: ControlId | null | undefined): TrimZone | null {
  if (id !== 'ctl_mainsheet' && id !== 'ctl_jib_sheet') return null;
  const zone = zones[id satisfies ZoneSheet];
  return zone === null || zone.kind === 'any' ? null : zone;
}

/** Pure: a setting inside its zone (the ends belong to it). */
export function inZone(zone: TrimZone | null, value: number): boolean {
  return zone !== null && value >= zone.from - 0.5 && value <= zone.to + 0.5;
}

/** Pure: the zone in words, for whoever does not see the picture. */
export function zoneText(zone: TrimZone): string {
  return t('zones.range', { from: String(zone.from), to: String(zone.to) });
}

/**
 * The green stretch drawn on a line's bar (PHASE_DESKTOP_SPEC 7.3): `refresh` gets the control's
 * value now. The words go to the row, which a screen reader reads.
 */
export function createZoneMark(zones: TrimZones | null, id: ControlId | null | undefined) {
  const element = el('span', { class: 'zone-mark', 'aria-hidden': 'true', hidden: '' });
  return {
    element,
    /** The zone shown, or null. */
    refresh(host: HTMLElement, value: number): TrimZone | null {
      const zone = zoneOf(zones?.now() ?? NO_ZONES, id);
      element.hidden = zone === null;
      host.classList.toggle('is-in-zone', inZone(zone, value));
      if (zone) {
        element.style.setProperty('--zone-from', (zone.from / 100).toFixed(2));
        element.style.setProperty('--zone-to', (zone.to / 100).toFixed(2));
      }
      return zone;
    },
  };
}
