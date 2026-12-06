import { exerciseText, fillPlaces, type ExerciseText, type PlaceId } from '../model/exercises';
import { currentLanguage, t } from './i18n';
import { SECTION_TITLES } from './modes';

/** The screen a step text is read on: the phone (`stacked`) or the console, and the ropes mode. */
export interface PlaceScreen {
  layout: 'stacked' | 'console';
  ropes: 'easy' | 'realistic';
}

/**
 * The names of the places a step text points at (issue #314), built from the same keys as the
 * titles on the screen, so a renamed block or section renames them too. Phone: the sections (in Realistic the autopilot and the engine are in the Helm section); console: the
 * line blocks, the Wheel and Engine blocks, the sails strip and the Sails drawer.
 */
export function placeNames(screen: PlaceScreen): Record<PlaceId, string> {
  const section = (key: Parameters<typeof t>[0]) => t('exercise.where.section', { name: t(key) });
  const block = (key: Parameters<typeof t>[0]) => t('exercise.where.block', { name: t(key) });
  const path = (from: Parameters<typeof t>[0]) =>
    t('exercise.where.path', { from: t(from), to: t('gennaker.title') });
  const realistic = screen.ropes === 'realistic';
  if (screen.layout === 'console') {
    // The line blocks' titles (`linesTitle` in consoleLines.ts): "Port lines", or in Realistic the
    // station ("Port · clutch bank B").
    return {
      lines: t('exercise.where.lineBlocks', {
        port: t(realistic ? 'real.station.port' : 'lines.port'),
        starboard: t(realistic ? 'real.station.starboard' : 'lines.starboard'),
      }),
      // The dinghy's block reads Tiller (`control.tiller`): no dinghy text names {steering} yet.
      steering: block('wheel.title'),
      engine: block('engine.title'),
      sails: t('exercise.where.sailsStrip'),
      gennaker: path('menu.sails'),
    };
  }
  const helm = section(SECTION_TITLES.helm);
  return {
    lines: section(SECTION_TITLES.ropes),
    steering: realistic ? helm : section(SECTION_TITLES.autopilot),
    engine: realistic ? helm : section(SECTION_TITLES.engine),
    sails: section(SECTION_TITLES.sails),
    gennaker: t('exercise.where.stepBarOr', { place: path(SECTION_TITLES.sails) }),
  };
}

/** The screen the page shows now (`<html data-layout>`, set by `layout.ts`). */
export function currentScreen(ropes: 'easy' | 'realistic'): PlaceScreen {
  return {
    layout: document.documentElement.dataset.layout === 'console' ? 'console' : 'stacked',
    ropes,
  };
}

/** An exercise's texts in the current language, its places named for this screen. */
export function exerciseTextHere(id: string, ropes: 'easy' | 'realistic'): ExerciseText {
  return fillPlaces(exerciseText(id, currentLanguage()), placeNames(currentScreen(ropes)));
}
