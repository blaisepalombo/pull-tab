import { ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { averageRating, formatAverage } from '../../src/data/collection/ratings';
import { useCatalog, useCollection } from '../../src/data/services';
import { CanIllustration } from '../../src/drink/CanIllustration';
import { canShapeFor } from '../../src/drink/canShape';
import { creditLine } from '../../src/drink/credit';
import { drinkFacts } from '../../src/drink/drinkFacts';
import { drinkTags } from '../../src/drink/tags';
import { YourRatings } from '../../src/drink/YourRatings';
import { formatCatalogNumber, formatStampDate } from '../../src/format/format';
import { radius, size, space, stroke, useTheme } from '../../src/theme';
import { Button } from '../../src/ui/Button';
import { BackButton } from '../../src/ui/BackButton';
import { RuledTable, type Row } from '../../src/ui/RuledTable';
import { Stamp } from '../../src/ui/Stamp';
import { Text } from '../../src/ui/Text';
import { WholeWordHeading } from '../../src/ui/WholeWordHeading';

export default function DrinkScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const catalog = useCatalog();
  const collection = useCollection();
  const { entries } = collection;

  const drink = id ? catalog.drink(id) : undefined;

  if (!drink) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top + space.md, paddingHorizontal: space.gutter, gap: space.md }}>
        <BackButton />
        <Text variant="title">This drink isn't in the catalog.</Text>
        <Button kind="outline" label="Go to collection" onPress={() => router.replace('/collection')} />
      </View>
    );
  }

  const brandName = catalog.brand(drink.brandId)?.name ?? '';
  const variants = catalog.variantsFor(drink.id);
  const facts = drinkFacts(drink, variants);
  const tags = drinkTags(drink);
  const entry = entries.get(drink.id);

  const rows: Row[] = [
    ...(drink.line ? [{ label: 'Line', value: drink.line }] : []),
    { label: 'Caffeine', value: facts.caffeine },
    { label: 'Sugar', value: facts.sugar },
    { label: 'Sizes', value: facts.sizes },
    { label: 'Barcodes', value: facts.barcodes },
  ];
  // Your average of rated logs, never with a count (D-35, D-12).
  const average = entry ? averageRating(collection, drink.id) : null;
  if (average !== null) rows.push({ label: 'Your average', value: formatAverage(average) });

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View
        style={{
          paddingTop: insets.top + space.xs,
          paddingHorizontal: space.sm,
          paddingRight: space.gutter,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <BackButton />
        <Text variant="dataSmall" color="textMuted">
          {formatCatalogNumber(drink.catalogNumber)}
        </Text>
      </View>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: space.gutter, paddingTop: space.xs, paddingBottom: insets.bottom + space.xl, gap: space.lg }}
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={{
            backgroundColor: colors.card,
            borderWidth: stroke.hairline,
            borderColor: colors.line,
            borderRadius: radius.card,
            padding: space.gutter,
            gap: space.gutter,
          }}
        >
          <View style={{ flexDirection: 'row', gap: space.gutter, alignItems: 'flex-end' }}>
            <View style={{ ...size.canDetailWell, backgroundColor: colors.well, alignItems: 'center', justifyContent: 'center' }}>
              <CanIllustration colors={drink.colors} mark={brandName} flavor={drink.flavor} brandId={drink.brandId} shape={canShapeFor(catalog, drink.id)} {...size.canDetail} />
            </View>
            <View style={{ flex: 1, gap: space.xs, minWidth: 0 }}>
              {entry ? (
                <View style={{ alignSelf: 'flex-start', marginBottom: space.sm }}>
                  <Stamp lines={[formatStampDate(entry.firstLoggedAt)]} />
                </View>
              ) : null}
              <Text variant="monoLabel" color="textMuted">
                {brandName}
              </Text>
              {tags.length > 0 ? (
                // One fact per line, set apart from the brand above (D-33).
                <View style={{ marginTop: space.xs, gap: space.xxs }}>
                  {tags.map((tag) => (
                    <Text key={tag} variant="monoLabel" color="textMuted">
                      {tag}
                    </Text>
                  ))}
                </View>
              ) : null}
              {!entry ? (
                <Text variant="dataSmall" color="textMuted">
                  Not yet found
                </Text>
              ) : null}
            </View>
          </View>
          {/* Full width under the can, so long names have room; words never break (D-25). */}
          <WholeWordHeading variant="display" accessibilityRole="header">
            {drink.flavor}
          </WholeWordHeading>
          <RuledTable rows={rows} />
          {entry ? <YourRatings drinkId={drink.id} /> : null}
        </View>
        <Text variant="caption" color="textMuted">
          {creditLine(drink)}
        </Text>
      </ScrollView>
    </View>
  );
}
