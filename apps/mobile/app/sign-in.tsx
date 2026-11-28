import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SignInButtons } from '../src/auth/SignInButtons';
import { useServices } from '../src/data/services';
import { isGtin14 } from '@app/shared/gtin';
import { addDrink } from '../src/log/addDrink';
import { space } from '../src/theme';
import { Button } from '../src/ui/Button';
import { Screen } from '../src/ui/Screen';
import { ScreenHeader } from '../src/ui/ScreenHeader';
import { Text } from '../src/ui/Text';

/** Asked for the first time someone logs a drink (D-06). Browsing never needs it. */
export default function SignInScreen() {
  const { logDrinkId, gtin: scanned } = useLocalSearchParams<{ logDrinkId?: string; gtin?: string }>();
  const gtin = scanned && isGtin14(scanned) ? scanned : undefined;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const services = useServices();
  const [error, setError] = useState<string | null>(null);

  const done = async () => {
    if (!logDrinkId) {
      router.back();
      return;
    }
    try {
      // Back to the drink page, where the toast confirms it (D-36).
      await addDrink(services, logDrinkId, new Date(), gtin);
      router.back();
    } catch {
      setError("You're signed in, but the drink couldn't be added. Close this and try again.");
    }
  };

  return (
    <Screen>
      <View style={{ flex: 1, gap: space.md }}>
        <ScreenHeader title="Sign in" small />
        <Text variant="body">
          {logDrinkId ? 'Sign in to add this drink to your collection.' : 'Sign in to keep a collection.'}
        </Text>
        <Text variant="bodySmall" color="textMuted">
          Your collection, ratings and notes are saved to your account. You can browse the catalog without one.
        </Text>
      </View>
      <View style={{ gap: space.xs, paddingBottom: insets.bottom + space.lg }}>
        {error ? (
          <Text variant="bodySmall" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        <SignInButtons onSignedIn={() => void done()} />
        <Button kind="plain" label="Not now" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}
