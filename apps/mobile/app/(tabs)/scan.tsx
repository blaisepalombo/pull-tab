import { View } from 'react-native';
import { DEMO_LOGGING } from '../../src/log/logDrink';
import { space } from '../../src/theme';
import { Screen } from '../../src/ui/Screen';
import { ScreenHeader } from '../../src/ui/ScreenHeader';
import { Text } from '../../src/ui/Text';

/** Placeholder until scanning lands in milestone 4. */
export default function ScanScreen() {
  return (
    <Screen>
      <View style={{ gap: space.md }}>
        <ScreenHeader title="Scan" />
        <Text variant="body">Scan a can's barcode to log it.</Text>
        <Text variant="bodySmall" color="textMuted">
          Scanning isn't in this build yet. Until it is, open a drink in your collection to see its details{DEMO_LOGGING ? ' or log it from the drink page' : ''}.
        </Text>
      </View>
    </Screen>
  );
}
