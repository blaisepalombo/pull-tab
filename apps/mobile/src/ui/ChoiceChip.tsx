import { Pressable } from 'react-native';
import { minTapTarget, opacity, radius, space, stroke, useTheme } from '../theme';
import { Text } from './Text';

/** One choice in a small set (sizes): outlined, filled when chosen. At least 44pt. */
export function ChoiceChip({ label, spoken, selected, onPress }: { label: string; spoken?: string; selected: boolean; onPress: () => void }) {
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
        paddingHorizontal: space.sm,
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
