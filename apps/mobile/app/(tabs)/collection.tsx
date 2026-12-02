import { useCallback, useMemo, useRef } from 'react';
import { FlatList, Pressable, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Drink } from '@app/shared/types';
import { FilterBar } from '../../src/collection/FilterBar';
import { gridLayout } from '../../src/collection/gridLayout';
import { useFontScale } from '../../src/theme/fontScale';
import { largeTextScale } from '@app/shared/tokens';
import { applyFilter, completion, SORTS, sortDrinks } from '../../src/collection/filters';
import { averageRating } from '../../src/data/collection/ratings';
import { setFilter, useFilter } from '../../src/collection/filterStore';
import { useCatalog, useCollection, useSession } from '../../src/data/services';
import { canShapeFor } from '../../src/drink/canShape';
import { SpecimenCard } from '../../src/drink/SpecimenCard';
import { formatPercent } from '../../src/format/format';
import { minTapTarget, opacity, space } from '../../src/theme';
import { Button } from '../../src/ui/Button';
import { Screen } from '../../src/ui/Screen';
import { ChevronDownIcon } from '../../src/ui/Icons';
import { CatalogEmpty } from '../../src/collection/CatalogEmpty';
import { StatusLine } from '../../src/ui/StatusLine';
import { useTabBarClearance } from '../../src/ui/tabBarLayout';
import { useTabPressScrollToTop } from '../../src/ui/useTabPressScrollToTop';
import { TabHeader } from '../../src/ui/TabHeader';
import { Text } from '../../src/ui/Text';

const REGION = 'US';

type Cell = Drink | { id: string; filler: true };

export default function CollectionScreen() {
  const router = useRouter();
  const catalog = useCatalog();
  const collection = useCollection();
  const { entries, history } = collection;
  const session = useSession();
  const filter = useFilter();
  const { width: screenWidth } = useWindowDimensions();
  const fontScale = useFontScale();
  const clearance = useTabBarClearance();
  const grid = useRef<FlatList<Cell>>(null);
  // Tapping Collection while on it scrolls back to the top.
  useTabPressScrollToTop(grid);
  const { columns, cardWidth, cardHeight, can, flavorHeight, rowHeight } = gridLayout(screenWidth, fontScale);
  const large = fontScale > largeTextScale;

  const regionDrinks = useMemo(() => catalog.drinksInRegion(REGION), [catalog]);
  const { logged, total } = completion(regionDrinks, entries);
  // Worked out once per change, not per comparison.
  const averages = useMemo(() => new Map([...entries.keys()].map((id) => [id, averageRating(collection, id)])), [collection, entries]);
  const visible = useMemo(
    () =>
      sortDrinks(applyFilter(regionDrinks, entries, filter), filter.sort, {
        entries,
        history,
        brand: (id) => catalog.brand(id),
        average: (id) => averages.get(id) ?? null,
      }),
    [regionDrinks, entries, history, filter, catalog, averages],
  );
  const sortLabel = SORTS.find((s) => s.value === filter.sort)?.label ?? '';
  const cells = useMemo(() => padRow(visible, columns), [visible, columns]);
  const brand = filter.brandId ? catalog.brand(filter.brandId) : undefined;

  const open = useCallback((id: string) => router.push(`/drink/${id}`), [router]);

  return (
    <Screen gutter={false}>
      <View style={{ paddingHorizontal: space.gutter, gap: space.xxs }}>
        <TabHeader title="Collection" aside={`${REGION} SET`} />
        <StatusLine />
        {/* Wraps at large text: the sort control drops below the counter instead of running off the edge. */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: space.sm, ...(large ? { paddingTop: space.md } : null) }}>
          <View
            accessible
            accessibilityLabel={`${logged} of ${total} collected, ${formatPercent(logged, total)}`}
            style={{ flexDirection: 'row', gap: space.xs }}
          >
            <Text variant="dataSmall">{`${logged} / ${total} collected`}</Text>
            <Text variant="dataSmall" color="textMuted">
              {formatPercent(logged, total)}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Sort: ${sortLabel}`}
            accessibilityHint="Choose how the collection is ordered"
            onPress={() => router.push('/sort')}
            style={({ pressed }) => ({
              minHeight: minTapTarget,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.xxs,
              opacity: pressed ? opacity.pressed : 1,
            })}
          >
            <Text variant="label" color="textMuted">
              {sortLabel}
            </Text>
            {/* The caret's glyph has built-in side space; pull it out so its ink meets the right edge. */}
            <View style={{ marginRight: -space.xxs }}>
              <ChevronDownIcon color="textMuted" small />
            </View>
          </Pressable>
        </View>
        <FilterBar
          filter={filter}
          brandName={brand?.name ?? null}
          onStatus={(status) => setFilter({ status })}
          onBrands={() => router.push('/brands')}
        />
      </View>
      <FlatList
        ref={grid}
        data={cells}
        keyExtractor={(c) => c.id}
        // FlatList can't change its column count in place, so a new count remounts it.
        key={`grid-${columns}`}
        numColumns={columns}
        renderItem={({ item }) =>
          'filler' in item ? (
            <View style={{ width: cardWidth }} />
          ) : (
            <SpecimenCard
              drink={item}
              shape={canShapeFor(catalog, item.id)}
              brandName={catalog.brand(item.brandId)?.name ?? ''}
              logged={entries.has(item.id)}
              width={cardWidth}
              height={cardHeight}
              can={can}
              flavorHeight={flavorHeight}
              onPress={open}
            />
          )
        }
        getItemLayout={(_, index) => ({ length: rowHeight, offset: rowHeight * index, index })}
        columnWrapperStyle={{ gap: space.xs }}
        // The tab bar floats over the grid; the last row rests above it.
        contentContainerStyle={{ paddingHorizontal: space.gutter, paddingBottom: clearance, gap: space.xs }}
        scrollIndicatorInsets={{ bottom: clearance }}
        initialNumToRender={12}
        windowSize={7}
        ListEmptyComponent={
          // Inside the list, so it scrolls and clears the tab bar at large text sizes.
          regionDrinks.length === 0 ? <CatalogEmpty /> :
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
      : status === 'logged'
        ? signedIn
          ? 'Nothing collected in this view yet. Scan a can to add it.'
          : 'Sign in and scan a can to start your collection.'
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
