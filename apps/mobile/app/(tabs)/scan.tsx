import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space } from '../../src/theme';
import { Button } from '../../src/ui/Button';
import { Screen } from '../../src/ui/Screen';
import { StatusLine } from '../../src/ui/StatusLine';
import { TabHeader } from '../../src/ui/TabHeader';
import { Text } from '../../src/ui/Text';

/** Scan to log (milestone 4 adds the camera). Search is the quiet fallback for cans that won't scan (D-26). */
export default function ScanScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <View style={{ flex: 1, gap: space.md }}>
        <TabHeader title="Scan" />
        <StatusLine />
        <Text variant="body">Scan a can's barcode to log it.</Text>
        <Text variant="bodySmall" color="textMuted">
          The camera isn't in this build yet. Until it is, search for the drink instead.
        </Text>
      </View>
      <View style={{ paddingBottom: insets.bottom + space.md }}>
        <Button kind="plain" label="Can't scan it? Search" onPress={() => router.push('/search')} />
      </View>
    </Screen>
  );
}
