import { Platform, useWindowDimensions } from 'react-native';
import { maxFontScale, smallLabelVariants, type TextVariant } from '@app/shared/tokens';
import { text } from '@app/shared/tokens';

let webOverride: number | null | undefined;

/**
 * Browsers don't report the phone's text size, so in dev builds on web `?fontScale=1.6`
 * in the URL stands in for it. Read once, so it survives in-app navigation.
 */
function readWebOverride(): number | null {
  if (webOverride !== undefined) return webOverride;
  const search = typeof globalThis.location?.search === 'string' ? globalThis.location.search : '';
  const value = Number(new URLSearchParams(search).get('fontScale'));
  webOverride = value > 0 ? value : null;
  return webOverride;
}

/** The system text-size multiplier (1 = default). */
export function useFontScale(): number {
  const { fontScale } = useWindowDimensions();
  if (Platform.OS === 'web' && __DEV__) return readWebOverride() ?? fontScale;
  return fontScale;
}

/** Whether the web dev override is on, so Text must scale sizes itself (phones do it natively). */
export function simulatesFontScale(): boolean {
  return Platform.OS === 'web' && __DEV__ && readWebOverride() !== null;
}

/** Largest multiplier a variant follows (D-25). */
export function maxScaleFor(variant: TextVariant): number {
  if ((smallLabelVariants as readonly string[]).includes(variant)) return maxFontScale.label;
  if (text[variant].fontFamily === text.display.fontFamily) return maxFontScale.display;
  return maxFontScale.text;
}

/** The scale a variant actually renders at for a given system text size. */
export function effectiveScale(variant: TextVariant, fontScale: number): number {
  return Math.min(Math.max(fontScale, 1), maxScaleFor(variant));
}
