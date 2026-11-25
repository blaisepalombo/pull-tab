import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { fontFamily } from '@app/shared/tokens';
import { text, useTheme, type ColorTokens, type TextVariant } from '../theme';

const monoFamilies: readonly string[] = [fontFamily.mono, fontFamily.monoMedium];

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  color?: keyof ColorTokens;
  /** Forces uppercase on variants that don't set it (button labels). */
  uppercase?: boolean;
}

/**
 * The only text component. Styles come from the token `text` variants. It never sets a
 * weight, because each weight is its own registered family.
 */
export function Text({ variant = 'body', color = 'text', uppercase, style, ...rest }: TextProps) {
  const { colors } = useTheme();
  const token = text[variant];
  const base: TextStyle = {
    ...token,
    color: colors[color],
    ...(monoFamilies.includes(token.fontFamily) ? { fontVariant: ['tabular-nums'] } : null),
    ...(uppercase ? { textTransform: 'uppercase' } : null),
  };
  return <RNText {...rest} style={[base, style]} />;
}
