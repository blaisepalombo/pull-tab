import { View } from 'react-native';
import { radius, space, stroke, useTheme } from '../theme';
import { Text } from './Text';

/**
 * The Logged mark on the drink page: straight, a hairline in the quiet `logged` green on a very
 * pale wash, with uppercase mono lines (owner, 2026-11-27; it replaced the tilted cobalt stamp).
 */
export function Stamp({ lines }: { lines: string[] }) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`Logged. ${lines.join(', ')}`}
      style={{
        borderWidth: stroke.hairline,
        borderColor: colors.logged,
        borderRadius: radius.card,
        backgroundColor: colors.loggedWash,
        paddingVertical: space.xxs,
        paddingHorizontal: space.xs,
        alignItems: 'center',
      }}
    >
      <Text variant="stampDetail" color="logged">
        LOGGED
      </Text>
      {lines.map((line) => (
        <Text key={line} variant="stampDetail" color="logged">
          {line}
        </Text>
      ))}
    </View>
  );
}

/** The Logged mark in the "added to your collection" moment: the same hairline treatment, larger type. Animated by its parent. */
export function LargeStamp() {
  const { colors } = useTheme();
  return (
    <View
      style={{
        borderWidth: stroke.hairline,
        borderColor: colors.logged,
        borderRadius: radius.card,
        backgroundColor: colors.loggedWash,
        paddingVertical: space.xxs,
        paddingHorizontal: space.sm,
      }}
    >
      <Text variant="displaySmall" color="logged">
        Logged
      </Text>
    </View>
  );
}
