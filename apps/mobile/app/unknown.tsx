import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDrinkParams } from '../src/log/typedBarcode';
import { space } from '../src/theme';
import { Button } from '../src/ui/Button';
import { Screen } from '../src/ui/Screen';
import { ScreenHeader } from '../src/ui/ScreenHeader';
import { Text } from '../src/ui/Text';

/**
 * A scanned barcode that neither the catalog nor Open Food Facts has (#11, #14). You can add it
 * (D-37), or search in case the can is listed under another barcode.
 */
export default function UnknownBarcodeScreen() {
  const { code, format } = useLocalSearchParams<{ code?: string; format?: string }>();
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
        <Text variant="body">We don't have this one yet. It may be new, or sold under a barcode we haven't added. You can add it, or search in case it's listed under another barcode.</Text>
      </View>
      <View style={{ gap: space.xs, paddingBottom: insets.bottom + space.lg }}>
        {barcode ? (
          // Logs it now as a pending drink and sends it to review (D-37).
          <Button label="Add this drink" onPress={() => router.push({ pathname: '/add-drink', params: addDrinkParams(barcode, format) })} />
        ) : null}
        <Button kind={barcode ? 'outline' : 'primary'} label="Scan another" onPress={() => router.back()} />
        <Button kind="plain" label="Search instead" onPress={() => router.replace({ pathname: '/search', params: barcode ? { code: barcode } : {} })} />
      </View>
    </Screen>
  );
}
