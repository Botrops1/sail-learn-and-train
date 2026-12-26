/**
 * The teaching pictures a visitor can switch on or off (PHASE_DESKTOP_SPEC 2): each has one setting
 * for Easy (on at first) and one for Realistic (off at first). Kept on this device, never in a link.
 */
import type { RopesMode } from '../model/settings';

export const TEACHING_IDS = ['zones', 'rose', 'closeUp'] as const;
export type TeachingId = (typeof TEACHING_IDS)[number];

const TEACHING_KEY = 'sail-learn.teaching';

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

const FIRST: Record<RopesMode, boolean> = { easy: true, realistic: false };
type Choices = Record<string, boolean>;

function read(): Choices {
  try {
    const value: unknown = JSON.parse(storage()?.getItem(TEACHING_KEY) ?? '{}');
    return typeof value === 'object' && value !== null ? (value as Choices) : {};
  } catch {
    return {};
  }
}

let choices: Choices | null = null;
const listeners = new Set<() => void>();

/** What the visitor chose for a teaching picture with these ropes; undefined before any choice. */
export function teachingChoice(id: TeachingId, ropes: RopesMode): boolean | undefined {
  choices ??= read();
  const chosen = choices[`${id}.${ropes}`];
  return typeof chosen === 'boolean' ? chosen : undefined;
}

/** Whether a teaching picture shows with these ropes. */
export function teachingOn(id: TeachingId, ropes: RopesMode): boolean {
  return teachingChoice(id, ropes) ?? FIRST[ropes];
}

export function setTeaching(id: TeachingId, ropes: RopesMode, on: boolean): void {
  choices = { ...(choices ?? read()), [`${id}.${ropes}`]: on };
  try {
    storage()?.setItem(TEACHING_KEY, JSON.stringify(choices));
  } catch {
    // Blocked storage: it holds until the page is closed.
  }
  for (const listener of listeners) listener();
}

const GOOD_TRIMS_KEY = 'sail-learn.goodTrims';

/** How often a learner has brought a sheet into the green (M139); after the offer to hide it: null. */
export function goodTrims(): number | null {
  try {
    const kept = storage()?.getItem(GOOD_TRIMS_KEY) ?? '0';
    return kept === 'offered' ? null : Number.parseInt(kept, 10) || 0;
  } catch {
    return 0;
  }
}

export function setGoodTrims(count: number | null): void {
  try {
    storage()?.setItem(GOOD_TRIMS_KEY, count === null ? 'offered' : String(count));
  } catch {
    // Blocked storage: nothing to count, so the offer never comes.
  }
}

/** Called after every change of a switch. */
export function onTeachingChange(listener: () => void): void {
  listeners.add(listener);
}

/** For tests: read the device again. */
export function forgetTeaching(): void {
  choices = null;
}
