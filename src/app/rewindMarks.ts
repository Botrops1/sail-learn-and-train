/**
 * What stands on the bar of the last two minutes (PHASE_PRACTISE_SPEC 9), pure: where the trim was
 * good, from where a sheet was wrong, and what happened. The words about a sheet are the sails
 * strip's (`sheetNow`), so the bar never says anything else than the screen did then.
 */
import type { SailName } from '../model/trim';
import type { SheetNow } from '../ui/trimAdvice';

export type SheetWords = Readonly<Record<SailName, SheetNow | null>>;
export type HappenedKind =
  'tack' | 'turned' | 'gybe' | 'roundUp' | 'capsized' | 'contact' | 'exercise';
export type MarkKind = HappenedKind | 'good' | 'heels' | `${'tight' | 'loose'}.${SailName}`;
export type MarkTone = 'good' | 'warn' | 'plain';

export interface Mark {
  kind: MarkKind;
  tone: MarkTone;
  atS: number;
}

/** A trim that lasts shorter than this is on its way to another, seconds (tunable). */
const LASTS_S = 4;

const SAILS: readonly SailName[] = ['main', 'jib'];
type Trim = 'good' | 'tight' | 'loose' | 'heels' | null;

function trimOf(word: SheetNow | null): Trim {
  switch (word) {
    case 'good':
      return 'good';
    case 'tight':
      return 'tight';
    // No setting of the sheet keeps her upright: too much sail, not a sheet that is too tight.
    case 'heels':
      return 'heels';
    case 'loose':
    case 'flaps':
      return 'loose';
    default:
      return null;
  }
}

/**
 * The stretches in which `of` stayed the same for long enough, each with its start. Moments of which
 * nothing can be said (null) are passed over: the green is worked out a moment after a change.
 */
function stretches<T>(
  moments: readonly { atS: number; words: SheetWords }[],
  of: (words: SheetWords) => T | null,
): { atS: number; value: T }[] {
  const judged = moments.flatMap(({ atS, words }) => {
    const value = of(words);
    return value === null ? [] : [{ atS, value }];
  });
  const found: { atS: number; value: T }[] = [];
  let start = judged[0];
  judged.forEach((moment, i) => {
    const next = judged[i + 1];
    if (!start || next?.value === start.value) return;
    const lasting = moment.atS - start.atS >= LASTS_S;
    // What came back after a short while never went away.
    if (lasting && found.at(-1)?.value !== start.value) found.push(start);
    start = next;
  });
  return found;
}

/** Good: every sail that can be judged is good. Null: none can. */
function allGood(words: SheetWords): boolean | null {
  const trims = SAILS.map((sail) => trimOf(words[sail])).filter((trim) => trim !== null);
  return trims.length === 0 ? null : trims.every((trim) => trim === 'good');
}

/** The marks in the order they happened. */
export function marksOf(
  moments: readonly { atS: number; words: SheetWords }[],
  happened: readonly { kind: HappenedKind; atS: number }[],
): Mark[] {
  const marks: Mark[] = [];
  for (const sail of SAILS) {
    for (const { atS, value } of stretches(moments, (words) => trimOf(words[sail]))) {
      if (value === 'heels') marks.push({ kind: value, tone: 'warn', atS });
      else if (value !== 'good') marks.push({ kind: `${value}.${sail}`, tone: 'warn', atS });
    }
  }
  // Good from the start is no news: only what became good is marked.
  stretches(moments, allGood).forEach(({ atS, value }, i) => {
    if (value && i > 0) marks.push({ kind: 'good', tone: 'good', atS });
  });
  const from = moments[0]?.atS ?? Infinity;
  for (const { kind, atS } of happened) {
    if (atS < from) continue;
    marks.push({ kind, tone: kind === 'tack' || kind === 'turned' ? 'plain' : 'warn', atS });
  }
  return marks.sort((a, b) => a.atS - b.atS);
}
