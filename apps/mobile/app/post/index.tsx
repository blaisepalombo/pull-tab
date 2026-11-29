import { useMemo } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCatalog, useCollection } from '../../src/data/services';
import { CanIllustration } from '../../src/drink/CanIllustration';
import { canShapeFor } from '../../src/drink/canShape';
import { formatAgo } from '../../src/format/format';
import { postIntent } from '../../src/post/postIntent';
import { todaysLogs } from '../../src/post/todaysLogs';
import { minTapTarget, opacity, radius, size, space, stroke, useTheme } from '../../src/theme';
import { Button } from '../../src/ui/Button';
import { Screen } from '../../src/ui/Screen';
import { ScreenHeader } from '../../src/ui/ScreenHeader';
import { Text } from '../../src/ui/Text';

/**
 * "What are you drinking?" (D-39): the first step of a post. Today's logs come first, one tap
 * each; otherwise search or scan, and the drink is logged when the post goes out.
 */
export default function PostPickScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const catalog = useCatalog();
  const collection = useCollection();
  const now = useMemo(() => new Date(), []);
  const today = useMemo(() => todaysLogs(collection, now).filter((l) => catalog.drink(l.drinkId)), [collection, catalog, now]);

  return (
    <Screen>
      <View style={{ flex: 1, gap: space.md }}>
        <ScreenHeader title="What are you drinking?" small />
        <FlatList
          data={today}
          // Clear of a web scrollbar over the times at the right.
          contentContainerStyle={{ paddingRight: space.xs }}
          keyExtractor={(l) => l.clientLogId}
          ListHeaderComponent={
            <Text variant="monoLabel" color="textMuted" style={{ paddingBottom: space.xs }}>
              {today.length > 0 ? 'Logged today' : 'Nothing logged today yet'}
            </Text>
          }
          renderItem={({ item }) => {
            const drink = catalog.drink(item.drinkId)!;
            const brand = catalog.brand(drink.brandId)?.name ?? '';
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Post ${brand} ${drink.flavor}, logged ${formatAgo(item.seenAt, now)}`}
                onPress={() => router.replace({ pathname: '/post/compose', params: { clientLogId: item.clientLogId, drinkId: drink.id } })}
                style={({ pressed }) => ({
                  minHeight: minTapTarget,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space.sm,
                  paddingVertical: space.xs,
                  borderBottomWidth: stroke.hairline,
                  borderBottomColor: colors.line,
                  opacity: pressed ? opacity.pressed : 1,
                })}
              >
                <View style={{ backgroundColor: colors.well, borderRadius: radius.card, padding: space.xxs }}>
                  <CanIllustration colors={drink.colors} mark={brand} brandId={drink.brandId} shape={canShapeFor(catalog, drink.id)} {...size.canGrid} />
                </View>
                <View style={{ flex: 1, gap: space.xxs }}>
                  <Text variant="brandTag" color="textMuted">
                    {brand}
                  </Text>
                  <Text variant="body" numberOfLines={2}>
                    {drink.flavor}
                  </Text>
                </View>
                <Text variant="dataSmall" color="textMuted">
                  {formatAgo(item.seenAt, now)}
                </Text>
              </Pressable>
            );
          }}
        />
      </View>
      <View style={{ gap: space.xs, paddingTop: space.sm, paddingBottom: insets.bottom + space.lg }}>
        <Button kind="outline" label="Search for a drink" onPress={() => router.push({ pathname: '/search', params: { for: 'post' } })} />
        <Button
          kind="outline"
          label="Scan a can"
          onPress={() => {
            // The next scan that finds a drink opens the composer for it (postIntent).
            postIntent.start();
            router.dismissAll();
            router.navigate('/scan');
          }}
        />
        <Button kind="plain" label="Cancel" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}
