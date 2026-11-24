import { View, type ViewStyle } from 'react-native';
import { logMoment, opacity, radius, space, stroke, useTheme, withAlpha } from '../theme';
import { Text } from './Text';

const rotate: ViewStyle = { transform: [{ rotate: `${logMoment.stamp.rotationDeg}deg` }] };

/** The LOGGED stamp on the drink page: cobalt border, uppercase mono lines, rotated −8°. */
export function Stamp({ lines }: { lines: string[] }) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`Logged. ${lines.join(', ')}`}
      style={[
        {
          borderWidth: stroke.stamp,
          borderColor: colors.stamp,
          borderRadius: radius.control,
          paddingVertical: space.xxs,
          paddingHorizontal: space.xs,
          alignItems: 'center',
          backgroundColor: withAlpha(colors.card, opacity.stampBackdrop),
        },
        rotate,
      ]}
    >
      <Text variant="stampDetail" color="stamp">
        LOGGED
      </Text>
      {lines.map((line) => (
        <Text key={line} variant="stampDetail" color="stamp">
          {line}
        </Text>
      ))}
    </View>
  );
}

/** The large stamp in the "added to your collection" moment. Animated by its parent. */
export function LargeStamp() {
  const { colors } = useTheme();
  return (
    <View
      style={[
        {
          borderWidth: stroke.stampLarge,
          borderColor: colors.stamp,
          borderRadius: radius.control,
          paddingVertical: space.xxs,
          paddingHorizontal: space.sm,
          backgroundColor: withAlpha(colors.background, opacity.stampBackdrop),
        },
        rotate,
      ]}
    >
      <Text variant="displaySmall" color="stamp">
        Logged
      </Text>
    </View>
  );
}
