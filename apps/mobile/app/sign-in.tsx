import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SignInButtons } from '../src/auth/SignInButtons';
import { useServices } from '../src/data/services';
import { isGtin14 } from '@app/shared/gtin';
import { addDrink, confirmAdded } from '../src/log/addDrink';
import { remindAbout } from '../src/log/logDrink';
import { space } from '../src/theme';
import { Button } from '../src/ui/Button';
import { Screen } from '../src/ui/Screen';
import { ScreenHeader } from '../src/ui/ScreenHeader';
import { Text } from '../src/ui/Text';

/** Asked for the first time someone logs a drink (D-06). Browsing never needs it. */
export default function SignInScreen() {
  const { logDrinkId, gtin: scanned, addingDrink } = useLocalSearchParams<{ logDrinkId?: string; gtin?: string; addingDrink?: string }>();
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
      const result = await addDrink(services, logDrinkId, new Date(), gtin, { confirm: false });
      if (result.outcome === 'unknownDrink') {
        setError("You're signed in, but this drink can't be added yet.");
        return;
      }
      // Back on the drink page first, so its confirmation panel shows there (D-41).
      router.back();
      confirmAdded(services, logDrinkId, result, gtin);
      await remindAbout(services, logDrinkId, result, new Date());
    } catch {
      setError("You're signed in, but the drink couldn't be added. Close this and try again.");
    }
  };

  return (
    <Screen>
      <View style={{ flex: 1, gap: space.md }}>
        <ScreenHeader title="Sign in" small />
        <Text variant="body">
          {logDrinkId || addingDrink ? 'Sign in to add this drink to your collection.' : 'Sign in to keep a collection.'}
        </Text>
        <Text variant="bodySmall" color="textMuted">
          {services.mode === 'seed'
            ? 'This is a demo: signing in makes a demo user on this device. Nothing goes to Google or Apple.'
            : 'Your collection, ratings and notes are saved to your account. You can browse the catalog without one.'}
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
