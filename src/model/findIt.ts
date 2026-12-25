/**
 * The quiz Find it on the boat (PHASE_PRACTISE_SPEC 11), pure: which names it asks for, and what is
 * remembered of the answers.
 */
import file from '../../content/exercises/find-it.json';

export interface Findable {
  id: string;
  also?: readonly string[];
  show?: string;
}

/** Tunable: about a minute. */
export const FIND_IT_COUNT = 8;

/** What was found at the first click the last time it was asked, and when (ISO time). */
export type FoundMemory = Readonly<Record<string, { found: boolean; at: string }>>;

/** The names for a boat; a boat of one's own is asked for those of the yacht. */
export function findables(boatId: string): readonly Findable[] {
  return boatId === 'dinghy' ? file.dinghy : file.hanse508;
}

export const isRight = (asked: Findable, partId: string): boolean =>
  asked.id === partId || (asked.also?.includes(partId) ?? false);

/** The names that were not found last time, the ones asked longest ago first. */
export function toRepeat(list: readonly Findable[], memory: FoundMemory): string[] {
  return list
    .filter(({ id }) => memory[id]?.found === false)
    .sort((a, b) => (memory[a.id]?.at ?? '').localeCompare(memory[b.id]?.at ?? ''))
    .map(({ id }) => id);
}

/**
 * The names of one round, mixed: first those missed last time, then those never asked (the most
 * needed first), then the ones asked longest ago.
 */
export function roundOf(
  list: readonly Findable[],
  memory: FoundMemory,
  random: () => number = Math.random,
): Findable[] {
  const missed = toRepeat(list, memory);
  const rank = ({ id }: Findable): number =>
    missed.includes(id) ? 0 : memory[id] === undefined ? 1 : 2;
  const round = [...list]
    .sort(
      (a, b) => rank(a) - rank(b) || (memory[a.id]?.at ?? '').localeCompare(memory[b.id]?.at ?? ''),
    )
    .slice(0, FIND_IT_COUNT);
  for (let i = round.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [round[i], round[j]] = [round[j] as Findable, round[i] as Findable];
  }
  return round;
}
