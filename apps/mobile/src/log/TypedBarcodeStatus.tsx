import { View } from 'react-native';
import { space } from '../theme';
import { Button } from '../ui/Button';
import { Text } from '../ui/Text';
import { canRetry, typedLookupMessage, type TypedLookup } from './typedBarcode';

interface Props {
  state: TypedLookup;
  onAdd: (digits: string, format: string) => void;
  onRetry: () => void;
}

/**
 * The one line under search for typed digits (principle 9): looking, not found with "Add this
 * drink", or why it couldn't look. The digits as typed stay in the field above, so nothing is lost.
 */
export function TypedBarcodeStatus({ state, onAdd, onRetry }: Props) {
  const message = typedLookupMessage(state);
  if (!message) return null;
  return (
    <View style={{ gap: space.sm, paddingTop: space.sm }}>
      <Text variant="bodySmall" color={state.kind === 'looking' || state.kind === 'hint' ? 'textMuted' : 'text'} accessibilityLiveRegion="polite">
        {message}
      </Text>
      {state.kind === 'unknown' ? (
        <View style={{ gap: space.xs }}>
          <Text variant="data" accessibilityLabel={`Barcode ${state.digits.split('').join(' ')}`}>
            {state.digits}
          </Text>
          {/* Logs it now as a pending drink and sends it to review (D-37). */}
          <Button label="Add this drink" onPress={() => onAdd(state.digits, state.format)} />
        </View>
      ) : null}
      {canRetry(state) ? <Button kind="outline" label="Try again" onPress={onRetry} /> : null}
    </View>
  );
}
