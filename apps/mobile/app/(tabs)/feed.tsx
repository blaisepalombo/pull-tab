import { useMemo } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { FeedEntry } from '@app/shared/types';
import { useCatalog } from '../../src/data/services';
import { demoFeed } from '../../src/feed/demoFeed';
import { formatAgo } from '../../src/format/format';
import { opacity, radius, size, space, stroke, useTheme } from '../../src/theme';
import { RatingMarks } from '../../src/ui/RatingMarks';
import { Screen } from '../../src/ui/Screen';
import { ScreenHeader } from '../../src/ui/ScreenHeader';
import { Text } from '../../src/ui/Text';

/** What people are drinking (D-20). Placeholder entries until the feed API lands. */
export default function FeedScreen() {
  const [entries, now] = useMemo(() => {
    const n = new Date();
    return [demoFeed(n), n] as const;
  }, []);

  return (
    <Screen>
      <View style={{ gap: space.sm, flex: 1 }}>
        <ScreenHeader title="Feed" aside="EXAMPLE" />
        <Text variant="bodySmall" color="textMuted">
          Recent logs from people who share them. These are example entries until accounts are live.
        </Text>
        <FlatList
          data={entries}
          keyExtractor={(e) => e.id}
          renderItem={({ item }) => <FeedRow entry={item} now={now} />}
          contentContainerStyle={{ paddingBottom: space.lg }}
        />
      </View>
    </Screen>
  );
}

function FeedRow({ entry, now }: { entry: FeedEntry; now: Date }) {
  const router = useRouter();
  const { colors } = useTheme();
  const catalog = useCatalog();
  const drink = catalog.drink(entry.drinkId);
  if (!drink) return null;
  const brand = catalog.brand(drink.brandId)?.name ?? '';
  const ago = formatAgo(entry.loggedAt, now);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${entry.user.displayName} logged ${brand} ${drink.flavor}, ${ago}`}
      onPress={() => router.push(`/drink/${drink.id}`)}
      style={({ pressed }) => ({
        flexDirection: 'row',
        gap: space.sm,
        paddingVertical: space.sm,
        borderBottomWidth: stroke.hairline,
        borderBottomColor: colors.line,
        opacity: pressed ? opacity.pressed : 1,
      })}
    >
      <View
        style={{
          width: size.avatar,
          height: size.avatar,
          borderRadius: radius.full,
          backgroundColor: colors.well,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text variant="label" color="textMuted">
          {entry.user.displayName.charAt(0)}
        </Text>
      </View>
      <View style={{ flex: 1, gap: space.xxs }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.xs }}>
          <Text variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>
            {entry.user.displayName}
          </Text>
          <Text variant="dataSmall" color="textMuted">
            {ago}
          </Text>
        </View>
        <Text variant="body">
          <Text variant="brandTag">{brand} </Text>
          {drink.flavor}
        </Text>
        {entry.rating ? <RatingMarks value={entry.rating} /> : null}
        {entry.note ? (
          <Text variant="bodySmall" color="textMuted">
            {entry.note}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
