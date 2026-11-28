import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space } from '../src/theme';
import { Button } from '../src/ui/Button';
import { Screen } from '../src/ui/Screen';
import { ScreenHeader } from '../src/ui/ScreenHeader';
import { Text } from '../src/ui/Text';

/**
 * A scanned barcode the catalog doesn't have (#11). Adding a drink is #14; until then the
 * submit action is shown but not available, and search is offered in case the can is listed
 * under another barcode.
 */
export default function UnknownBarcodeScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // The digits as scanned, so they match what's printed on the can.
  const barcode = code && /^\d{6,14}$/.test(code) ? code : null;

  return (
    <Screen>
      <View style={{ flex: 1, gap: space.md }}>
        <ScreenHeader title="Not in the catalog" small />
        {barcode ? (
          <Text variant="data" accessibilityLabel={`Barcode ${barcode.split('').join(' ')}`}>
            {barcode}
          </Text>
        ) : null}
        <Text variant="body">We don't have this one yet. It may be new, or sold under a barcode we haven't added. If you know the drink, try searching for it.</Text>
        {/* The submit action arrives with #14; until then, say so instead of showing a dead button. */}
        <Text variant="bodySmall" color="textMuted">
          Adding new drinks comes in a later update.
        </Text>
      </View>
      <View style={{ gap: space.xs, paddingBottom: insets.bottom + space.lg }}>
        <Button label="Scan another" onPress={() => router.back()} />
        <Button kind="plain" label="Search instead" onPress={() => router.replace('/search')} />
      </View>
    </Screen>
  );
}
