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
export type MarkKind = HappenedKind | 'good' | `${'tight' | 'loose'}.${SailName}`;
export type MarkTone = 'good' | 'warn' | 'plain';

export interface Mark {
  kind: MarkKind;
  tone: MarkTone;
  atS: number;
}

/** A trim that lasts shorter than this is on its way to another, seconds (tunable). */
const LASTS_S = 4;

const SAILS: readonly SailName[] = ['main', 'jib'];
type Trim = 'good' | 'tight' | 'loose' | null;

function trimOf(word: SheetNow | null): Trim {
  switch (word) {
    case 'good':
      return 'good';
    case 'tight':
    case 'heels':
      return 'tight';
    case 'loose':
    case 'flaps':
      return 'loose';
    default:
      return null;
  }
}

/** The stretches in which `of` stayed the same for long enough, each with its start. */
function stretches<T>(
  moments: readonly { atS: number; words: SheetWords }[],
  of: (words: SheetWords) => T,
): { atS: number; value: T; first: boolean }[] {
  const found: { atS: number; value: T; first: boolean }[] = [];
  let from = 0;
  for (let i = 1; i <= moments.length; i += 1) {
    const start = moments[from];
    const before = moments[i - 1];
    const next = moments[i];
    if (!start || !before) break;
    const value = of(start.words);
    if (next && of(next.words) === value) continue;
    if (before.atS - start.atS >= LASTS_S) {
      found.push({ atS: start.atS, value, first: from === 0 });
    }
    from = i;
  }
  return found;
}

/** The marks in the order they happened. Where the bar begins, only a fault is worth a mark. */
export function marksOf(
  moments: readonly { atS: number; words: SheetWords }[],
  happened: readonly { kind: HappenedKind; atS: number }[],
): Mark[] {
  const marks: Mark[] = [];
  for (const sail of SAILS) {
    let was: Trim = null;
    for (const { atS, value } of stretches(moments, (words) => trimOf(words[sail]))) {
      if ((value === 'tight' || value === 'loose') && value !== was)
        marks.push({ kind: `${value}.${sail}`, tone: 'warn', atS });
      was = value;
    }
  }
  /** Good: every sail that can be judged is good, and at least one can. */
  const allGood = (words: SheetWords) => {
    const trims = SAILS.map((sail) => trimOf(words[sail])).filter((trim) => trim !== null);
    return trims.length > 0 && trims.every((trim) => trim === 'good');
  };
  for (const { atS, value, first } of stretches(moments, allGood)) {
    if (value && !first) marks.push({ kind: 'good', tone: 'good', atS });
  }
  const from = moments[0]?.atS ?? Infinity;
  for (const { kind, atS } of happened) {
    if (atS < from) continue;
    marks.push({ kind, tone: kind === 'tack' || kind === 'turned' ? 'plain' : 'warn', atS });
  }
  return marks.sort((a, b) => a.atS - b.atS);
}
