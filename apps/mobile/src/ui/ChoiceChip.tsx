import { Pressable } from 'react-native';
import { minTapTarget, opacity, radius, space, stroke, useTheme } from '../theme';
import { Text } from './Text';

interface Props {
  label: string;
  spoken?: string;
  selected: boolean;
  onPress: () => void;
  /** Share the row evenly with the other chips, edge to edge (like the size prompt). */
  even?: boolean;
}

/** One choice in a small set (sizes): outlined, filled when chosen. At least 44pt. */
export function ChoiceChip({ label, spoken, selected, onPress, even }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={spoken ?? label}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: minTapTarget,
        minWidth: minTapTarget,
        ...(even ? { flexGrow: 1, flexBasis: 0 } : { paddingHorizontal: space.sm }),
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: stroke.hairline,
        borderColor: colors.text,
        borderRadius: radius.control,
        backgroundColor: selected ? colors.primary : 'transparent',
        opacity: pressed ? opacity.pressed : 1,
      })}
    >
      <Text variant="data" color={selected ? 'onPrimary' : 'text'}>
        {label}
      </Text>
    </Pressable>
  );
}
