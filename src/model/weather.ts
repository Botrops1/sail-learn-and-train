import type { WindModeId } from './windModes';

/**
 * The weather over the sea: how much cloud and rain there is. For the picture only: the wind, the
 * waves and the boat do not know about it. `auto` follows the wind that blows: the bura brings a
 * clear sky, the jugo clouds and rain, any other wind fair weather. Pure.
 */
export type SkySetting = 'auto' | 'clear' | 'cloudy' | 'rain';

export const SKY_SETTINGS: readonly SkySetting[] = ['auto', 'clear', 'cloudy', 'rain'];

export function isSkySetting(value: string): value is SkySetting {
  return (SKY_SETTINGS as readonly string[]).includes(value);
}

export type SkyKind = 'clear' | 'fair' | 'cloudy' | 'rain';

/** The sky that shows: the one chosen, or the wind's own. */
export function skyKind(setting: SkySetting, windMode: WindModeId): SkyKind {
  if (setting !== 'auto') return setting;
  if (windMode === 'bura') return 'clear';
  if (windMode === 'jugo') return 'rain';
  return 'fair';
}
