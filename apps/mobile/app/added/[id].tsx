import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { isGtin14 } from '@app/shared/gtin';
import { lastLog } from '../../src/data/collection/ratings';
import { useCatalog, useCollection, useServices } from '../../src/data/services';
import { ReminderPrompt } from '../../src/reminders/ReminderPrompt';
import { SizePrompt } from '../../src/scan/SizePrompt';
import { shouldAskSize } from '../../src/scan/useScanHandler';
import { CanIllustration } from '../../src/drink/CanIllustration';
import { canShapeFor } from '../../src/drink/canShape';
import { drinkTags } from '../../src/drink/tags';
import { formatCatalogNumber, formatStampDate } from '../../src/format/format';
import { SetProgress } from '../../src/log/SetProgress';
import { useLogMoment } from '../../src/log/useLogMoment';
import { logMoment, radius, size, space, stroke, useTheme } from '../../src/theme';
import { Button } from '../../src/ui/Button';
import { ScreenHeader } from '../../src/ui/ScreenHeader';
import { LargeStamp } from '../../src/ui/Stamp';
import { Text } from '../../src/ui/Text';
import { WholeWordHeading } from '../../src/ui/WholeWordHeading';

const REGION = 'US';

/** "Added to your collection": the card files in, a beat of stillness, then the stamp lands (principle 6). */
export default function AddedScreen() {
  const { id, gtin, log } = useLocalSearchParams<{ id: string; gtin?: string; log?: string }>();
  // Keyed, so a new log always gets a fresh moment and its own size question.
  return <AddedMoment key={`${id}:${gtin ?? ''}:${log ?? ''}`} id={id} scanned={gtin} logId={log || undefined} />;
}

function AddedMoment({ id, scanned, logId }: { id: string | undefined; scanned: string | undefined; logId: string | undefined }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const catalog = useCatalog();
  const collection = useCollection();
  const { entries } = collection;
  const services = useServices();
  const { cardStyle, stampStyle } = useLogMoment();

  const drink = id ? catalog.drink(id) : undefined;
  const entry = drink ? entries.get(drink.id) : undefined;

  const setDrinks = useMemo(
    () => (drink ? catalog.drinksInRegion(REGION).filter((d) => d.brandId === drink.brandId) : []),
    [catalog, drink],
  );

  // Decided once on arrival, so answering shows the thanks instead of hiding the prompt.
  const [askSizeFor] = useState(() => {
    const gtin = scanned && isGtin14(scanned) ? scanned : null;
    return gtin && id && shouldAskSize(services, id, gtin) ? gtin : null;
  });

  // Once the stamp has landed, bring the size question into view on short screens.
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (!askSizeFor) return;
    const timer = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), logMoment.stamp.delayMs + logMoment.stamp.durationMs);
    return () => clearTimeout(timer);
  }, [askSizeFor]);

  useEffect(() => {
    if (!drink || !entry) router.replace('/');
  }, [drink, entry, router]);
  if (!drink || !entry) return null;

  const brandName = catalog.brand(drink.brandId)?.name ?? '';
  const inSet = setDrinks.filter((d) => entries.has(d.id)).length;
  const tags = drinkTags(drink);
  // The log this screen is for; the drink's newest only when opened without one.
  const justLogged = (logId && collection.logs.get(logId)) || lastLog(collection, drink.id);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top + space.md, paddingHorizontal: space.gutter }}>
      <ScreenHeader title="New entry" aside={formatStampDate(entry.firstLoggedAt)} small />
      {/* The gutter sits inside the scroll area, so the stamp's overhang past the card isn't clipped. */}
      <ScrollView
        ref={scroll}
        style={{ flex: 1, marginHorizontal: -space.gutter }}
        contentContainerStyle={{ paddingTop: space.lg, paddingBottom: space.md, paddingHorizontal: space.gutter, gap: space.lg }}
      >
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
            style={[{ position: 'absolute', right: space.md, top: size.canHeroWellHeight / 2 }, stampStyle]}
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
        {askSizeFor ? <SizePrompt gtin={askSizeFor} /> : null}
        {justLogged ? <ReminderPrompt clientLogId={justLogged.clientLogId} loggedAt={justLogged.seenAt} flavor={drink.flavor} /> : null}
      </ScrollView>
      <View style={{ gap: space.xs, paddingTop: space.sm, paddingBottom: insets.bottom + space.lg }}>
        <Button label="Done" onPress={() => router.dismissTo('/collection')} />
        {/* Quiet: most people log a can before drinking it, so a rating isn't asked for here (D-35). */}
        {justLogged ? <Button kind="plain" label="Rate now" onPress={() => router.push(`/rate/${justLogged.clientLogId}`)} /> : null}
      </View>
    </View>
  );
}
