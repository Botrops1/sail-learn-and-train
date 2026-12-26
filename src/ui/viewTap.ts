/**
 * Who gets a click on the boat (PHASE_PRACTISE_SPEC 11): while the quiz asks for a part, the click is
 * its answer and selects nothing. UI state only: never in the store or the link.
 */
let taker: ((partId: string | null) => void) | null = null;

export function takeTaps(take: ((partId: string | null) => void) | null): void {
  taker = take;
}

/** Says what was clicked; true: somebody took it. */
export function tapTaken(partId: string | null): boolean {
  taker?.(partId);
  return taker !== null;
}
