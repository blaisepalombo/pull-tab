import { useCallback, useMemo, useRef } from 'react';
import { FlatList } from 'react-native';
import { useRouter } from 'expo-router';
import type { FeedEntry } from '@app/shared/types';
import { useCatalog } from '../../src/data/services';
import { demoFeed } from '../../src/feed/demoFeed';
import { FeedEntryRow } from '../../src/feed/FeedEntryRow';
import { canShapeFor } from '../../src/drink/canShape';
import { space } from '../../src/theme';
import { Screen } from '../../src/ui/Screen';
import { useTabBarClearance } from '../../src/ui/tabBarLayout';
import { useTabPressScrollToTop } from '../../src/ui/useTabPressScrollToTop';
import { TabHeader } from '../../src/ui/TabHeader';
import { Text } from '../../src/ui/Text';

/** Feed, the first tab (D-29): what people are drinking (D-20). Example entries until the feed API lands. */
export default function FeedScreen() {
  const router = useRouter();
  const catalog = useCatalog();
  const clearance = useTabBarClearance();
  const list = useRef<FlatList<FeedEntry>>(null);
  // Tapping Feed while on it scrolls back to the top.
  useTabPressScrollToTop(list);
  const [entries, now] = useMemo(() => {
    const n = new Date();
    return [demoFeed(n, catalog.drinks), n] as const;
  }, [catalog]);

  const openDrink = useCallback((id: string) => router.push(`/drink/${id}`), [router]);
  const report = useCallback(
    (e: FeedEntry) =>
      router.push({ pathname: '/report', params: { entryId: e.id, hasPhoto: e.photo ? '1' : '0', hasNote: e.note ? '1' : '0' } }),
    [router],
  );

  return (
    <Screen>
      <TabHeader title="Feed" aside="EXAMPLE" />
      <FlatList
        ref={list}
        data={entries}
        keyExtractor={(e) => e.id}
        ListHeaderComponent={
          <Text variant="bodySmall" color="textMuted" style={{ paddingTop: space.sm }}>
            Recent logs from people who share them. These are example entries until accounts are live.
          </Text>
        }
        renderItem={({ item }) => {
          const drink = catalog.drink(item.drinkId);
          if (!drink) return null;
          return (
            <FeedEntryRow
              entry={item}
              drink={drink}
              brand={catalog.brand(drink.brandId)}
              now={now}
              onOpenDrink={openDrink}
              onReport={report}
              shape={canShapeFor(catalog, drink.id)}
            />
          );
        }}
        // The tab bar floats over the list; the last entry rests above it.
        contentContainerStyle={{ paddingBottom: clearance }}
        scrollIndicatorInsets={{ bottom: clearance }}
      />
    </Screen>
  );
}
