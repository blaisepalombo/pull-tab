import { View } from 'react-native';
import { stroke, useTheme, type ColorTokens } from '../theme';

/** A horizontal rule: `hairline` (1px, line color) or `rule` (2px, ink). */
export function Rule({ weight = 'hairline', color }: { weight?: 'hairline' | 'rule'; color?: keyof ColorTokens }) {
  const { colors } = useTheme();
  const c = colors[color ?? (weight === 'rule' ? 'text' : 'line')];
  return <View style={{ height: stroke[weight], backgroundColor: c }} />;
}
