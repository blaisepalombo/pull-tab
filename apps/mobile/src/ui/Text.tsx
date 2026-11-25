import { Platform, Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { fontFamily, maxFontScale } from '@app/shared/tokens';
import { text, useTheme, type ColorTokens, type TextVariant } from '../theme';
import { useFontOverride } from './FontOverride';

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
}

/**
 * The only text component. Styles come from the token `text` variants. It never sets a
 * weight, because each weight is its own registered family. Don't nest one variant
 * inside another: a line takes the smallest line height on it and clips on Android.
 */
export function Text({ variant = 'body', color = 'text', uppercase, style, ...rest }: TextProps) {
  const { colors } = useTheme();
  const override = useFontOverride();
  const token = text[variant];
  const display = token.fontFamily === fontFamily.display;
  const base: TextStyle = {
    ...token,
    fontFamily: override[token.fontFamily] ?? token.fontFamily,
    color: colors[color],
    ...platformText,
    ...(monoFamilies.includes(token.fontFamily) ? { fontVariant: ['tabular-nums'] } : null),
    ...(uppercase ? { textTransform: 'uppercase' } : null),
  };
  return (
    <RNText
      maxFontSizeMultiplier={display ? maxFontScale.display : maxFontScale.text}
      {...rest}
      style={[base, style]}
    />
  );
}
