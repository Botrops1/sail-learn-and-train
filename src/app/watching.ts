import type { ExerciseStep } from '../model/exercises';
import { exerciseDef } from '../model/exercises';
import { LINE_ROPE_IDS, isLineCode } from '../model/mooringLines';
import { panelEntries } from '../model/panelEntries';
import type { AppState } from './store';

/**
 * Watching on an upright phone (M173, PHASE_PHONE_SPEC 9): what the card shows and what stays
 * bright. Pure (no DOM): the DOM part is `src/ui/watchCard.ts`.
 */
export interface Watching {
  /** The step the card speaks of: the one that plays, or the one that has just ended. */
  step: number;
  /** The step has ended and time stands still until Next. */
  ended: boolean;
}

/** What the watching card shows; null: the app plays nothing, or another card has the word. */
export function watchingNow(state: AppState): Watching | null {
  const run = state.exercise;
  if (run === null || run.demo === null || run.status !== 'running') return null;
  if (run.demo === 'showMe') {
    return run.step === run.demoStep ? { step: run.step, ended: false } : null;
  }
  return run.stepPause ? { step: run.step - 1, ended: true } : { step: run.step, ended: false };
}

/** The step's first sentence (the heading) and the rest. */
export function watchText(text: string): { title: string; more: string } {
  const end = text.search(/[.!?](\s|$)/);
  if (end < 0) return { title: text, more: '' };
  return { title: text.slice(0, end + 1), more: text.slice(end + 1).trim() };
}

/** The parts a step works, and whether the view goes there (small gear at one end of the boat). */
export function watchedParts(step: ExerciseStep): { ids: string[]; close: boolean } {
  const ids = new Set<string>();
  let close = false;
  step.bar.forEach((row, i) => {
    const [kind, name = ''] = row.split(':');
    if (kind === 'control' && name !== 'ctl_rudder') {
      const entry = panelEntries().find(({ controlId }) => controlId === name);
      for (const id of [...(entry?.partIds ?? []), ...(SAIL_OF[name] ?? [])]) ids.add(id);
    } else if (kind === 'line' && isLineCode(name)) {
      ids.add(LINE_ROPE_IDS[name]);
      close = true;
    } else if (kind === 'fenders') {
      ids.add('fit_fender').add('fit_fender_ball');
    } else if (kind === 'windlass' && i === 0) {
      // (Beside the engine the chain is a side matter: there the whole boat is looked at.)
      ids.add('fit_anchor_chain').add('fit_anchor').add('fit_anchor_windlass');
      close = true;
    } else if (kind === 'gennaker') {
      for (const id of GENNAKER) ids.add(id);
    } else if (row === 'dinghy:board') ids.add('part_centreboard');
  });
  return { ids: [...ids], close };
}

/** The sail a line works on: what the line does is seen there. */
const SAIL_OF: Readonly<Record<string, readonly string[]>> = {
  ctl_mainsheet: ['sail_main', 'part_boom'],
  ctl_main_furl: ['sail_main', 'part_boom'],
  ctl_jib_sheet: ['sail_jib'],
  ctl_jib_furl: ['sail_jib'],
  ctl_gennaker_sheet: ['sail_gennaker'],
  ctl_gennaker_sock: ['sail_gennaker', 'part_gennaker_sock'],
};

const GENNAKER = [
  'part_gennaker_bag',
  'part_gennaker_sock',
  'sail_gennaker',
  'rope_gennaker_tack_line',
  'rope_gennaker_sheet_port',
  'rope_gennaker_sheet_starboard',
];

/** The step the card speaks of. */
export function watchedStep(state: AppState): ExerciseStep | undefined {
  const now = watchingNow(state);
  return now && state.exercise ? exerciseDef(state.exercise.id)?.steps[now.step] : undefined;
}
