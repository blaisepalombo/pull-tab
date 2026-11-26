import { text, type TextVariant } from '@app/shared/tokens';
import { archivoCondensedExtraBold, textWidth } from '../theme/fontMetrics';
import { effectiveScale } from '../theme/fontScale';

/** Smallest a display heading shrinks to (as a share of its token size) to keep words whole. */
export const MIN_DISPLAY_SCALE = 0.55;
/** Antialiasing and kerning vary a little from the advance widths. */
const SAFETY = 0.95;

/**
 * How much a display heading must shrink so its longest word fits `width` on one line, so
 * it never breaks inside a word (D-25 addendum). 1 when it already fits. Accounts for the
 * system text size the heading will be drawn at (capped at the display max scale).
 */
export function wholeWordScale(value: string, variant: TextVariant, width: number, fontScale: number): number {
  if (width <= 0) return 1;
  const token = text[variant];
  const size = token.fontSize * effectiveScale(variant, fontScale);
  const spacing = 'letterSpacing' in token ? token.letterSpacing : 0;
  const words = value.toUpperCase().split(/\s+/).filter(Boolean);
  const widest = Math.max(0, ...words.map((w) => textWidth(archivoCondensedExtraBold, w, size, spacing)));
  if (widest === 0) return 1;
  const scale = (width * SAFETY) / widest;
  return Math.max(MIN_DISPLAY_SCALE, Math.min(1, Math.floor(scale * 100) / 100));
}
