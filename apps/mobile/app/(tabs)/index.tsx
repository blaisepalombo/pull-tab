import { useCallback, useMemo } from 'react';
import { FlatList, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Drink } from '@app/shared/types';
import { FilterBar } from '../../src/collection/FilterBar';
import { applyFilter, completion } from '../../src/collection/filters';
import { setFilter, useFilter } from '../../src/collection/filterStore';
import { useCatalog, useCollection, useSession } from '../../src/data/services';
import { SpecimenCard } from '../../src/drink/SpecimenCard';
import { formatPercent } from '../../src/format/format';
import { size, space } from '../../src/theme';
import { Button } from '../../src/ui/Button';
import { Screen } from '../../src/ui/Screen';
import { ScreenHeader } from '../../src/ui/ScreenHeader';
import { Text } from '../../src/ui/Text';

const REGION = 'US';
const ROW_HEIGHT = size.gridCardHeight + space.xs;

type Cell = Drink | { id: string; filler: true };

export default function CollectionScreen() {
  const router = useRouter();
  const catalog = useCatalog();
  const { entries } = useCollection();
  const session = useSession();
  const filter = useFilter();
  const { width: screenWidth } = useWindowDimensions();
  const cardWidth = Math.floor((screenWidth - 2 * space.gutter - (size.gridColumns - 1) * space.xs) / size.gridColumns);

  const regionDrinks = useMemo(() => catalog.drinksInRegion(REGION), [catalog]);
  const { logged, total } = completion(regionDrinks, entries);
  const visible = useMemo(() => applyFilter(regionDrinks, entries, filter), [regionDrinks, entries, filter]);
  const cells = useMemo(() => padRow(visible, size.gridColumns), [visible]);
  const brand = filter.brandId ? catalog.brand(filter.brandId) : undefined;

  const open = useCallback((id: string) => router.push(`/drink/${id}`), [router]);

  return (
    <Screen gutter={false}>
      <View style={{ paddingHorizontal: space.gutter, gap: space.sm }}>
        <ScreenHeader title="Collection" aside={`${REGION} SET`} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text variant="dataSmall">{`${logged} of ${total} in your collection`}</Text>
          <Text variant="dataSmall" color="textMuted">
            {formatPercent(logged, total)}
          </Text>
        </View>
        <FilterBar
          filter={filter}
          brandName={brand?.name ?? null}
          onStatus={(status) => setFilter({ status })}
          onBrands={() => router.push('/brands')}
        />
      </View>
      <FlatList
        data={cells}
        keyExtractor={(c) => c.id}
        numColumns={size.gridColumns}
        renderItem={({ item }) =>
          'filler' in item ? (
            <View style={{ width: cardWidth }} />
          ) : (
            <SpecimenCard
              drink={item}
              brandName={catalog.brand(item.brandId)?.name ?? ''}
              logged={entries.has(item.id)}
              width={cardWidth}
              onPress={open}
            />
          )
        }
        getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
        columnWrapperStyle={{ gap: space.xs }}
        contentContainerStyle={{ paddingHorizontal: space.gutter, paddingBottom: space.lg, gap: space.xs }}
        initialNumToRender={12}
        windowSize={7}
        ListEmptyComponent={
          <EmptyState
            status={filter.status}
            signedIn={!!session}
            onClear={() => setFilter({ status: 'all', brandId: null })}
          />
        }
      />
    </Screen>
  );
}

/** Fills the last row so cards keep their width. */
function padRow(drinks: Drink[], columns: number): Cell[] {
  const cells: Cell[] = [...drinks];
  while (cells.length % columns !== 0) cells.push({ id: `filler-${cells.length}`, filler: true });
  return cells;
}

function EmptyState({ status, signedIn, onClear }: { status: string; signedIn: boolean; onClear: () => void }) {
  const message =
    status === 'missing' && signedIn
      ? 'Every drink in this view is in your collection.'
      : 'No drinks match this filter.';
  return (
    <View style={{ paddingVertical: space.xl, gap: space.sm, alignItems: 'flex-start' }}>
      <Text variant="body" color="textMuted">
        {message}
      </Text>
      <Button kind="plain" label="Show all drinks" onPress={onClear} />
    </View>
  );
}
