import { useMemo } from 'react';
import { FlatList, View } from 'react-native';
import { useRouter } from 'expo-router';
import { completion } from '../src/collection/filters';
import { setFilter, useFilter } from '../src/collection/filterStore';
import { useCatalog, useCollection } from '../src/data/services';
import { space } from '../src/theme';
import { Button } from '../src/ui/Button';
import { Screen } from '../src/ui/Screen';
import { ScreenHeader } from '../src/ui/ScreenHeader';
import { OptionRow } from '../src/ui/OptionRow';

const REGION = 'US';

/** Brand picker for the Collection filter, with how much of each brand you have. */
export default function BrandsScreen() {
  const router = useRouter();
  const catalog = useCatalog();
  const { entries } = useCollection();
  const { brandId } = useFilter();

  const rows = useMemo(() => {
    const drinks = catalog.drinksInRegion(REGION);
    const all = { id: null, name: 'All brands', ...completion(drinks, entries) };
    const brands = catalog.brands
      .map((b) => ({ id: b.id, name: b.name, ...completion(drinks.filter((d) => d.brandId === b.id), entries) }))
      .filter((b) => b.total > 0);
    return [all, ...brands];
  }, [catalog, entries]);

  const choose = (id: string | null) => {
    setFilter({ brandId: id });
    router.back();
  };

  return (
    <Screen>
      <View style={{ gap: space.md, flex: 1 }}>
        <ScreenHeader title="Brands" small />
        <FlatList
          data={rows}
          keyExtractor={(r) => r.id ?? 'all'}
          renderItem={({ item }) => (
            <OptionRow
              label={item.name}
              detail={`${item.logged} / ${item.total}`}
              selected={item.id === brandId}
              accessibilityLabel={`${item.name}, ${item.logged} of ${item.total} collected`}
              onPress={() => choose(item.id)}
            />
          )}
        />
        <View style={{ paddingBottom: space.xl }}>
          <Button kind="plain" label="Cancel" onPress={() => router.back()} />
        </View>
      </View>
    </Screen>
  );
}
