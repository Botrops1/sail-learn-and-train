import { inZone, NO_ZONES, zoneOf, type TrimZones } from '../app/trimZones';
import type { ControlId } from '../model/controls';
import type { TrimZone } from '../model/trimZone';
import { el } from './dom';
import { t } from './i18n';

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
