/**
 * Which photos may give a drink its colors (#28). A photo the image gate rejected for how it was
 * taken (cut off, a hand in it, tilted, blurry) still shows the right can. One that shows something
 * else (the back label, a multipack box, several products, a tub) would give the wrong colors.
 */
import type { RejectReason } from '../images/gate';
import type { ImageEntry } from '../images/manifest';
import type { ImageReview } from '../images/review';

/** Gate reasons meaning the photo is not the front of the single drink. */
export const WRONG_SUBJECT: ReadonlySet<RejectReason> = new Set(['back_label', 'packaging', 'several_products', 'not_a_can', 'no_subject']);

/** Owner vetoes whose note says the photo shows something other than the can's front. */
const WRONG_SUBJECT_NOTE = /\b(back|nutrition|ingredient|not a can|tub|powder|concentrate|packaging|multipack|box)\b/i;

/**
 * Null when the drink's photo may be sampled, else the reason it may not. Owner vetoes (committed)
 * apply even before the gate has run; a gate verdict counts only for the photo it judged.
 */
export function colorSkipReason(drinkKey: string, photoUrl: string, entry: ImageEntry | undefined, review: ImageReview): string | null {
  const note = review.rejected[drinkKey];
  if (note !== undefined && WRONG_SUBJECT_NOTE.test(note)) return `owner veto: ${note}`;
  if (!entry || entry.originalUrl !== photoUrl) return null;
  const wrong = entry.reasons.filter((r) => WRONG_SUBJECT.has(r));
  return wrong.length > 0 ? `photo is not the can's front (${wrong.join(', ')})` : null;
}
