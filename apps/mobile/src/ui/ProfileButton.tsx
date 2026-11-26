import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSession } from '../data/services';
import { minTapTarget, opacity, radius, size, useTheme } from '../theme';
import { PersonIcon } from './Icons';
import { Text } from './Text';

/** Avatar at the top right of each tab that opens Profile (D-29). Guests see a line icon. */
export function ProfileButton() {
  const router = useRouter();
  const session = useSession();
  const { colors } = useTheme();
  const name = session?.user.displayName;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name ? `Profile, ${name}` : 'Profile, not signed in'}
      onPress={() => router.push('/profile')}
      style={({ pressed }) => ({
        width: minTapTarget,
        height: minTapTarget,
        alignItems: 'flex-end',
        justifyContent: 'center',
        opacity: pressed ? opacity.pressed : 1,
      })}
    >
      <View
        style={{
          width: size.avatar,
          height: size.avatar,
          borderRadius: radius.full,
          backgroundColor: colors.well,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {name ? (
          <Text variant="label" color="textMuted">
            {name.charAt(0).toUpperCase()}
          </Text>
        ) : (
          <PersonIcon color="textMuted" small />
        )}
      </View>
    </Pressable>
  );
}
