/**
 * What is worth doing again (PHASE_PRACTISE_SPEC 11): the names not found on the boat, and what went
 * wrong in the exercises. Kept on this device only.
 */
import type { ExerciseLogEntry } from '../model/exercises';
import type { FoundMemory } from '../model/findIt';
import { baseIdOf } from '../model/ownTry';
import type { Store } from './store';

export const NAMES_KEY = 'sail-learn.names';
export const MISTAKES_KEY = 'sail-learn.mistakes';

/** Tunable: once can happen to anyone. */
const WORTH_FROM = 2;

/** How often each mistake of an exercise was made, and when the last one was (ISO time). */
export type MistakeMemory = Readonly<
  Record<string, { at: string; times: Readonly<Record<string, number>> }>
>;

function read<T extends object>(key: string, isEntry: (value: unknown) => boolean): T {
  try {
    const parsed: unknown = JSON.parse(globalThis.localStorage?.getItem(key) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null) return {} as T;
    return Object.fromEntries(Object.entries(parsed).filter(([, value]) => isEntry(value))) as T;
  } catch {
    return {} as T;
  }
}

function write(key: string, value: object): void {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked: nothing is remembered.
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export const readNames = (): FoundMemory =>
  read<FoundMemory>(
    NAMES_KEY,
    (value) => isObject(value) && typeof value.found === 'boolean' && typeof value.at === 'string',
  );

export function recordName(id: string, found: boolean): void {
  write(NAMES_KEY, { ...readNames(), [id]: { found, at: new Date().toISOString() } });
}

export const readMistakes = (): MistakeMemory =>
  read<MistakeMemory>(
    MISTAKES_KEY,
    (value) =>
      isObject(value) &&
      typeof value.at === 'string' &&
      isObject(value.times) &&
      Object.values(value.times).every((n) => typeof n === 'number'),
  );

/**
 * Pure: the memory after these new entries of a run's log. A run sailed to its end without a mistake
 * clears its exercise: it is learned.
 */
export function withLog(
  memory: MistakeMemory,
  id: string,
  log: readonly ExerciseLogEntry[],
  from: number,
  nowIso: string,
): MistakeMemory {
  let next = memory;
  for (const entry of log.slice(from)) {
    if (entry.kind === 'mistake') {
      const times = next[id]?.times ?? {};
      const n = (times[entry.mistakeId] ?? 0) + 1;
      next = { ...next, [id]: { at: nowIso, times: { ...times, [entry.mistakeId]: n } } };
    }
    if (entry.kind === 'finish' && !log.some(({ kind }) => kind === 'mistake')) {
      next = Object.fromEntries(Object.entries(next).filter(([key]) => key !== id));
    }
  }
  return next;
}

export interface WorthRepeating {
  id: string;
  mistakeId: string;
  times: number;
}

/** Pure: what went wrong most often, from the second time on; of two the later one. */
export function worthRepeating(memory: MistakeMemory): WorthRepeating | null {
  let worst: (WorthRepeating & { at: string }) | null = null;
  for (const [id, { at, times }] of Object.entries(memory)) {
    for (const [mistakeId, n] of Object.entries(times)) {
      if (n < WORTH_FROM) continue;
      if (worst && (n < worst.times || (n === worst.times && at <= worst.at))) continue;
      worst = { id, mistakeId, times: n, at };
    }
  }
  return worst && { id: worst.id, mistakeId: worst.mistakeId, times: worst.times };
}

/** Remembers the mistakes of every run the learner sails; what the app plays does not count. */
export function watchMistakes(store: Store): void {
  store.subscribe((state, previous) => {
    const run = state.exercise;
    const before = previous.exercise;
    if (!run || run.demo) return;
    const same = before?.id === run.id ? before.log.length : 0;
    if (run.log.length === same) return;
    const memory = readMistakes();
    const next = withLog(
      memory,
      baseIdOf(run.id),
      run.log,
      // A new run of the same exercise begins with an empty log.
      same < run.log.length ? same : 0,
      new Date().toISOString(),
    );
    if (next !== memory) write(MISTAKES_KEY, next);
  });
}
