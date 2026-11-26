import { Platform, Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { fontFamily } from '@app/shared/tokens';
import { text, useTheme, type ColorTokens, type TextVariant } from '../theme';
import { effectiveScale, maxScaleFor, simulatesFontScale, useFontScale } from '../theme/fontScale';

const monoFamilies: readonly string[] = [fontFamily.mono, fontFamily.monoMedium];

/**
 * Android adds extra font padding above and below each line, so the same text sits
 * taller there than on iOS. Turning it off makes the token line height the real height.
 */
export const platformText: TextStyle = Platform.OS === 'android' ? { includeFontPadding: false, textAlignVertical: 'center' } : {};

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  color?: keyof ColorTokens;
  /** Forces uppercase on variants that don't set it (button labels). */
  uppercase?: boolean;
  /** Shrinks the token size, e.g. so a heading's longest word fits (WholeWordHeading). 1 = token size. */
  sizeScale?: number;
}

/**
 * The only text component. Styles come from the token `text` variants. It never sets a
 * weight, because each weight is its own registered family. Don't nest one variant
 * inside another: a line takes the smallest line height on it and clips on Android.
 * System text size is followed up to each variant's cap (D-25).
 */
export function Text({ variant = 'body', color = 'text', uppercase, sizeScale = 1, style, maxFontSizeMultiplier, ...rest }: TextProps) {
  const { colors } = useTheme();
  const fontScale = useFontScale();
  const token = text[variant];
  // Phones scale text natively; the web dev override has to do it by hand.
  const cap = maxFontSizeMultiplier ?? maxScaleFor(variant);
  const s = (simulatesFontScale() ? Math.min(effectiveScale(variant, fontScale), cap) : 1) * sizeScale;
  const base: TextStyle = {
    ...token,
    fontSize: token.fontSize * s,
    lineHeight: token.lineHeight * s,
    color: colors[color],
    ...platformText,
    ...(monoFamilies.includes(token.fontFamily) ? { fontVariant: ['tabular-nums'] } : null),
    ...(uppercase ? { textTransform: 'uppercase' } : null),
  };
  return <RNText maxFontSizeMultiplier={cap} {...rest} style={[base, style]} />;
}
