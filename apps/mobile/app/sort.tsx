import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { SORTS } from '../src/collection/filters';
import { setFilter, useFilter } from '../src/collection/filterStore';
import { space } from '../src/theme';
import { Button } from '../src/ui/Button';
import { OptionRow } from '../src/ui/OptionRow';
import { Screen } from '../src/ui/Screen';
import { ScreenHeader } from '../src/ui/ScreenHeader';
import { Text } from '../src/ui/Text';

/** Sort picker for the Collection. "Most logged" orders by your own private log history (D-12). */
export default function SortScreen() {
  const router = useRouter();
  const { sort } = useFilter();
  return (
    <Screen>
      <View style={{ gap: space.md, flex: 1 }}>
        <ScreenHeader title="Sort" small />
        <View>
          {SORTS.map((s) => (
            <OptionRow
              key={s.value}
              label={s.label}
              selected={s.value === sort}
              onPress={() => {
                setFilter({ sort: s.value });
                router.back();
              }}
            />
          ))}
        </View>
        <Text variant="caption" color="textMuted">
          Drinks you haven't found yet follow in catalog order.
        </Text>
      </View>
      <View style={{ paddingBottom: space.xl }}>
        <Button kind="plain" label="Cancel" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}
