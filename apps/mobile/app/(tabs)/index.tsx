import { useCallback, useMemo } from 'react';
import { ActivityIndicator, Alert, FlatList, Platform, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import type { FeedEntry } from '@app/shared/types';
import { useCatalog, useServices, useSession } from '../../src/data/services';
import { canShapeFor } from '../../src/drink/canShape';
import { demoFeed } from '../../src/feed/demoFeed';
import { FeedEntryRow } from '../../src/feed/FeedEntryRow';
import { useFeed } from '../../src/feed/useFeed';
import { space, useTheme } from '../../src/theme';
import { Button } from '../../src/ui/Button';
import { PlusIcon } from '../../src/ui/Icons';
import { Screen } from '../../src/ui/Screen';
import { TabHeader } from '../../src/ui/TabHeader';
import { Text } from '../../src/ui/Text';
import { toasts } from '../../src/ui/toastStore';

/**
 * Feed, the first tab (D-29): what people are drinking (D-20). Posts are logs people chose to
 * share (D-39), newest first, with no counts. Post at the top starts a new one.
 */
export default function FeedScreen() {
  const services = useServices();
  // The offline demo build has no server: it shows example entries instead.
  return services.api ? <LiveFeed /> : <ExampleFeed />;
}

function LiveFeed() {
  const router = useRouter();
  const catalog = useCatalog();
  const session = useSession();
  const { colors } = useTheme();
  const feed = useFeed();
  const now = useMemo(() => new Date(), [feed.entries]);

  // Back from posting, deleting elsewhere, or another tab: show what's new.
  useFocusEffect(
    useCallback(() => {
      void feed.refresh();
    }, [feed.refresh]),
  );

  const openDrink = useCallback((id: string) => router.push(`/drink/${id}`), [router]);
  const report = useCallback(
    (e: FeedEntry) =>
      router.push({
        pathname: '/report',
        params: { postId: e.id, userId: e.user.id, name: e.user.displayName, hasPhoto: e.photo ? '1' : '0', hasNote: e.note ? '1' : '0' },
      }),
    [router],
  );
  const remove = useCallback(
    (e: FeedEntry) => {
      const run = async () => {
        if (!(await feed.remove(e.id))) toasts.show("Couldn't delete the post. Try again.");
      };
      if (Platform.OS === 'web') return void run();
      Alert.alert('Delete this post?', 'It stays in your collection.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void run() },
      ]);
    },
    [feed],
  );

  const startPost = () => (session ? router.push('/post') : router.push('/sign-in'));
  // A post of a drink this phone hasn't synced yet waits for the next catalog update.
  const shown = feed.entries.filter((e) => catalog.drink(e.drinkId));

  const empty =
    feed.status === 'loading' ? (
      <ActivityIndicator color={colors.textMuted} style={{ paddingTop: space.lg }} />
    ) : feed.status === 'offline' ? (
      <Text variant="bodySmall" color="textMuted" style={{ paddingTop: space.md }}>
        Couldn't load the feed. Check your connection, then pull to refresh.
      </Text>
    ) : feed.status === 'failed' ? (
      <Text variant="bodySmall" color="textMuted" style={{ paddingTop: space.md }}>
        Couldn't load the feed. Pull to refresh.
      </Text>
    ) : (
      <Text variant="bodySmall" color="textMuted" style={{ paddingTop: space.md }}>
        No posts yet. Post what you're drinking and it shows here.
      </Text>
    );

  return (
    <Screen>
      <TabHeader title="Feed" />
      {/* Secondary weight: Scan stays the one filled action (design principles 1 and 3). */}
      <View style={{ paddingTop: space.sm, paddingBottom: space.xs, alignItems: 'flex-end' }}>
        <Button kind="outline" compact icon={<PlusIcon />} label={session ? 'Post' : 'Sign in to post'} onPress={startPost} />
      </View>
      <FlatList
        data={shown}
        keyExtractor={(e) => e.id}
        refreshing={feed.refreshing && feed.status !== 'loading'}
        onRefresh={() => void feed.refresh()}
        onEndReached={() => void feed.loadMore()}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={empty}
        ListFooterComponent={feed.loadingMore ? <ActivityIndicator color={colors.textMuted} style={{ paddingVertical: space.md }} /> : undefined}
        renderItem={({ item }) => {
          const drink = catalog.drink(item.drinkId)!;
          return (
            <FeedEntryRow
              entry={item}
              drink={drink}
              brand={catalog.brand(drink.brandId)}
              now={now}
              onOpenDrink={openDrink}
              onReport={report}
              onDelete={remove}
              shape={canShapeFor(catalog, drink.id)}
            />
          );
        }}
        contentContainerStyle={{ paddingBottom: space.lg }}
      />
    </Screen>
  );
}

function ExampleFeed() {
  const router = useRouter();
  const catalog = useCatalog();
  const [entries, now] = useMemo(() => {
    const n = new Date();
    return [demoFeed(n, catalog.drinks), n] as const;
  }, [catalog]);
  const openDrink = useCallback((id: string) => router.push(`/drink/${id}`), [router]);

  return (
    <Screen>
      <TabHeader title="Feed" aside="EXAMPLE" />
      <FlatList
        data={entries}
        keyExtractor={(e) => e.id}
        ListHeaderComponent={
          <Text variant="bodySmall" color="textMuted" style={{ paddingTop: space.sm }}>
            Example posts. This build has no connection to Pull Tab, so posting is off.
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
              onReport={() => undefined}
              shape={canShapeFor(catalog, drink.id)}
            />
          );
        }}
        contentContainerStyle={{ paddingBottom: space.lg }}
      />
    </Screen>
  );
}
