import { tailSpecs, type Notice, type TailSpec } from '../model/realistic';
import { part, t, type StringKey } from './i18n';

/** Text of a clutch for screen readers: label, our name, open or closed. */
export function clutchAriaLabel(spec: TailSpec, open: boolean): string {
  const name = part(spec.ropeId)?.name ?? spec.ropeId;
  const tail = spec.tail ? `, ${t(`clutch.tail.${spec.tail}` as StringKey)}` : '';
  return `${t('clutch.aria', { label: spec.label, name })}${tail}, ${t(
    open ? 'real.clutch.open' : 'real.clutch.closed',
  )}`;
}

/** The accessible name of a rope that runs to the winch with no clutch (the gennaker's sheet, M107). */
export function leadAriaLabel(spec: TailSpec): string {
  const name = part(spec.ropeId)?.name ?? spec.ropeId;
  return t('real.lead.aria', { label: spec.label, name });
}

/** The message for an action that could not be done. */
export function noticeText(notice: Notice): string {
  const spec = notice.tail ? tailSpecs().find((s) => s.key === notice.tail) : undefined;
  const label = spec?.label ?? '';
  const where = notice.station ?? spec?.station;
  const station = where ? t(`real.station.${where}` as StringKey) : '';
  return t(`real.notice.${notice.key}` as StringKey, { label, station });
}
