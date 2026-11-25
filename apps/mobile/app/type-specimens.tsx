import { Redirect } from 'expo-router';
import { useFonts } from 'expo-font';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { useCatalog } from '../src/data/services';
import { demoDrinkId } from '../src/data/seed/demoCatalog';
import { candidateFontAssets, typeCandidates } from '../src/dev/typeCandidates';
import { drinkFacts } from '../src/drink/drinkFacts';
import { SpecimenCard } from '../src/drink/SpecimenCard';
import { demoFeed } from '../src/feed/demoFeed';
import { FeedEntryRow } from '../src/feed/FeedEntryRow';
import { size, space } from '../src/theme';
import { BackButton } from '../src/ui/BackButton';
import { FontOverrideProvider } from '../src/ui/FontOverride';
import { RatingMarks } from '../src/ui/RatingMarks';
import { Rule } from '../src/ui/Rule';
import { RuledTable } from '../src/ui/RuledTable';
import { Screen } from '../src/ui/Screen';
import { ScreenHeader } from '../src/ui/ScreenHeader';
import { Text } from '../src/ui/Text';

const noop = () => undefined;

/**
 * Dev-only, temporary: the same three pieces of UI in each candidate UI + mono pairing,
 * so the owner can pick on a real phone. Headings stay Archivo Condensed in all of them.
 */
export default function TypeSpecimensScreen() {
  const [loaded] = useFonts(candidateFontAssets);
  const catalog = useCatalog();
  const { width } = useWindowDimensions();
  if (!__DEV__) return <Redirect href="/" />;

  const logged = catalog.drink(demoDrinkId(412));
  const missing = catalog.drink(demoDrinkId(414));
  const longName = catalog.drink(demoDrinkId(547));
  const entry = demoFeed(new Date()).find((e) => e.drinkId === demoDrinkId(601));
  const feedDrink = entry ? catalog.drink(entry.drinkId) : undefined;
  if (!logged || !missing || !longName || !entry || !feedDrink) return null;

  const cardWidth = Math.floor((width - 2 * space.gutter - (size.gridColumns - 1) * space.xs) / size.gridColumns);
  const brandName = (id: string) => catalog.brand(id)?.name ?? '';
  const facts = drinkFacts(logged, catalog.variantsFor(logged.id));

  return (
    <Screen>
      <BackButton />
      <ScrollView contentContainerStyle={{ gap: space.xxl, paddingTop: space.xs, paddingBottom: space.xxl }}>
        <View style={{ gap: space.xs }}>
          <ScreenHeader title="Type specimens" small />
          <Text variant="bodySmall" color="textMuted">
            Dev only. The same card, feed entry and table in each pairing. Headings stay Archivo Condensed.
            {loaded ? '' : ' Loading fonts…'}
          </Text>
        </View>
        {typeCandidates.map((c) => (
          <FontOverrideProvider key={c.key} value={c.override}>
            <View style={{ gap: space.md }}>
              <Rule weight="rule" />
              <View style={{ gap: space.xxs }}>
                <Text variant="title">{c.name}</Text>
                <Text variant="bodySmall" color="textMuted">
                  {c.why}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: space.xs }}>
                <SpecimenCard drink={logged} brandName={brandName(logged.brandId)} logged width={cardWidth} onPress={noop} />
                <SpecimenCard drink={longName} brandName={brandName(longName.brandId)} logged width={cardWidth} onPress={noop} />
                <SpecimenCard drink={missing} brandName={brandName(missing.brandId)} logged={false} width={cardWidth} onPress={noop} />
              </View>
              <FeedEntryRow
                entry={{ ...entry, photo: null }}
                drink={feedDrink}
                brand={catalog.brand(feedDrink.brandId)}
                now={new Date()}
                onOpenDrink={noop}
                onReport={noop}
              />
              <RuledTable
                rows={[
                  { label: 'Caffeine', value: facts.caffeine },
                  { label: 'Sugar', value: facts.sugar },
                  { label: 'Sizes', value: facts.sizes },
                  { label: 'Barcodes', value: facts.barcodes },
                  { label: 'Rating', value: <RatingMarks value={4} /> },
                ]}
              />
              <Text variant="dataSmall" color="textMuted">
                No.0412 · 160 mg · 355 ml · 23 NOV 2026 · 0123456789
              </Text>
            </View>
          </FontOverrideProvider>
        ))}
      </ScrollView>
    </Screen>
  );
}
