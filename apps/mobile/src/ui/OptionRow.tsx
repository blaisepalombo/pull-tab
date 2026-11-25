import { Pressable } from 'react-native';
import { minTapTarget, opacity, stroke, useTheme } from '../theme';
import { Text } from './Text';

interface Props {
  label: string;
  /** Mono value at the right, e.g. "3 / 7". */
  detail?: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
}

/** One choice in a picker sheet (brands, sort): hairline below, the chosen one in the title weight. */
export function OptionRow({ label, detail, selected, onPress, accessibilityLabel }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: minTapTarget,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottomWidth: stroke.hairline,
        borderBottomColor: colors.line,
        opacity: pressed ? opacity.pressed : 1,
      })}
    >
      <Text variant={selected ? 'title' : 'body'}>{label}</Text>
      {detail ? (
        <Text variant="data" color="textMuted">
          {detail}
        </Text>
      ) : null}
    </Pressable>
  );
}
