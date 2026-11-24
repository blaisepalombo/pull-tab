import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SignInButtons } from '../src/auth/SignInButtons';
import { useServices } from '../src/data/services';
import { logDrink } from '../src/log/logDrink';
import { space } from '../src/theme';
import { Button } from '../src/ui/Button';
import { Screen } from '../src/ui/Screen';
import { ScreenHeader } from '../src/ui/ScreenHeader';
import { Text } from '../src/ui/Text';

/** Asked for the first time someone logs a drink (D-06). Browsing never needs it. */
export default function SignInScreen() {
  const { logDrinkId } = useLocalSearchParams<{ logDrinkId?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const services = useServices();

  const done = async () => {
    if (!logDrinkId) {
      router.back();
      return;
    }
    const outcome = await logDrink(services, logDrinkId, new Date());
    if (outcome === 'added') router.replace(`/added/${logDrinkId}`);
    else router.back();
  };

  return (
    <Screen>
      <View style={{ flex: 1, gap: space.md }}>
        <ScreenHeader title="Sign in" small />
        <Text variant="body">
          {logDrinkId ? 'Sign in to log this drink.' : 'Sign in to keep a collection.'}
        </Text>
        <Text variant="bodySmall" color="textMuted">
          Your collection, ratings and notes are saved to your account. You can browse the catalog without one.
        </Text>
      </View>
      <View style={{ gap: space.xs, paddingBottom: insets.bottom + space.lg }}>
        <SignInButtons onSignedIn={() => void done()} />
        <Button kind="plain" label="Not now" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}
