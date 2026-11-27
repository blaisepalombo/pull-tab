import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { useCatalog, useCollection } from '../../src/data/services';
import { CanIllustration } from '../../src/drink/CanIllustration';
import { canShapeFor } from '../../src/drink/canShape';
import { drinkTags } from '../../src/drink/tags';
import { formatCatalogNumber, formatStampDate } from '../../src/format/format';
import { SetProgress } from '../../src/log/SetProgress';
import { useLogMoment } from '../../src/log/useLogMoment';
import { radius, size, space, stroke, useTheme } from '../../src/theme';
import { Button } from '../../src/ui/Button';
import { ScreenHeader } from '../../src/ui/ScreenHeader';
import { LargeStamp } from '../../src/ui/Stamp';
import { Text } from '../../src/ui/Text';
import { WholeWordHeading } from '../../src/ui/WholeWordHeading';

const REGION = 'US';

/** "Added to your collection": the card files in, a beat of stillness, then the stamp lands (principle 6). */
export default function AddedScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const catalog = useCatalog();
  const { entries } = useCollection();
  const { cardStyle, stampStyle } = useLogMoment();

  const drink = id ? catalog.drink(id) : undefined;
  const entry = drink ? entries.get(drink.id) : undefined;

  const setDrinks = useMemo(
    () => (drink ? catalog.drinksInRegion(REGION).filter((d) => d.brandId === drink.brandId) : []),
    [catalog, drink],
  );

  useEffect(() => {
    if (!drink || !entry) router.replace('/');
  }, [drink, entry, router]);
  if (!drink || !entry) return null;

  const brandName = catalog.brand(drink.brandId)?.name ?? '';
  const inSet = setDrinks.filter((d) => entries.has(d.id)).length;
  const tags = drinkTags(drink);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top + space.md, paddingHorizontal: space.gutter }}>
      <ScreenHeader title="New entry" aside={formatStampDate(entry.firstLoggedAt)} small />
      <View style={{ flex: 1, paddingTop: space.lg, gap: space.lg }}>
        <Animated.View
          style={[
            {
              backgroundColor: colors.card,
              borderWidth: stroke.hairline,
              borderColor: colors.line,
              borderRadius: radius.card,
              padding: space.md,
              gap: space.sm,
            },
            cardStyle,
          ]}
        >
          <Text variant="catalogNumber" color="textMuted">
            {formatCatalogNumber(drink.catalogNumber)}
          </Text>
          <View style={{ height: size.canHeroWellHeight, backgroundColor: colors.well, alignItems: 'center', justifyContent: 'center' }}>
            <CanIllustration colors={drink.colors} mark={brandName} flavor={drink.flavor} brandId={drink.brandId} shape={canShapeFor(catalog, drink.id)} {...size.canHero} />
          </View>
          <View style={{ borderTopWidth: stroke.hairline, borderTopColor: colors.line, paddingTop: space.xs, gap: space.xxs }}>
            <Text variant="monoLabel" color="textMuted">
              {brandName}
            </Text>
            <WholeWordHeading variant="displaySmall">{drink.flavor}</WholeWordHeading>
          </View>
          <Animated.View
            pointerEvents="none"
            accessible
            accessibilityLabel="Logged"
            style={[{ position: 'absolute', right: -space.sm, top: size.canHeroWellHeight / 2 }, stampStyle]}
          >
            <LargeStamp />
          </Animated.View>
        </Animated.View>
        <View style={{ gap: space.xs }}>
          <SetProgress drinks={setDrinks} entries={entries} />
          <Text variant="title" accessibilityRole="header">
            Added to your collection
          </Text>
          <Text variant="dataSmall" color="textMuted">{`${brandName} set · ${inSet} of ${setDrinks.length}`}</Text>
          {tags.length > 0 ? (
            <Text variant="dataSmall" color="textMuted">
              {tags.join(', ')}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={{ gap: space.xs, paddingBottom: insets.bottom + space.lg }}>
        <Button label="Rate it" onPress={() => router.dismissTo(`/drink/${drink.id}`)} />
        <Button kind="plain" label="Back to collection" onPress={() => router.dismissTo('/collection')} />
      </View>
    </View>
  );
}
