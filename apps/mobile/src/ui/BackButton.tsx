import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { minTapTarget, opacity, space } from '../theme';
import { BackIcon } from './Icons';
import { Text } from './Text';

/** "‹ Back" at the top left of pushed screens. Falls back to the Feed when there's nothing to go back to. */
export function BackButton() {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      hitSlop={space.xs}
      style={({ pressed }) => ({
        minHeight: minTapTarget,
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xxs,
        opacity: pressed ? opacity.pressed : 1,
      })}
    >
      {/* The caret's glyph has built-in side space; pull it out so its ink lines up with the gutter. */}
      <View style={{ marginLeft: -space.xxs }}>
        <BackIcon small />
      </View>
      <Text variant="body">Back</Text>
    </Pressable>
  );
}
