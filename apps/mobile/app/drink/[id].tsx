import { useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isGtin14, type Gtin14 } from '@app/shared/gtin';
import { averageRating, formatAverage } from '../../src/data/collection/ratings';
import { useCatalog, useCollection, useServices } from '../../src/data/services';
import { CanIllustration } from '../../src/drink/CanIllustration';
import { canShapeFor } from '../../src/drink/canShape';
import { creditLine } from '../../src/drink/credit';
import { drinkFacts } from '../../src/drink/drinkFacts';
import { drinkTags } from '../../src/drink/tags';
import { YourRatings } from '../../src/drink/YourRatings';
import { formatCatalogNumber, formatStampDate } from '../../src/format/format';
import { addDrink } from '../../src/log/addDrink';
import { SizePrompt } from '../../src/scan/SizePrompt';
import { shouldAskSize } from '../../src/scan/useScanHandler';
import { radius, size, space, stroke, useTheme } from '../../src/theme';
import { Button } from '../../src/ui/Button';
import { BackButton } from '../../src/ui/BackButton';
import { CheckIcon, PlusIcon } from '../../src/ui/Icons';
import { RuledTable, type Row } from '../../src/ui/RuledTable';
import { Text } from '../../src/ui/Text';
import { ToastHost } from '../../src/ui/Toast';
import { WholeWordHeading } from '../../src/ui/WholeWordHeading';

const REGION = 'US';

/**
 * A drink's page. Scanning or searching opens it, and Add (bottom, in thumb reach) logs it (D-36):
 * a light tap and a short toast, never another screen. Rating is a quiet extra further down.
 */
export default function DrinkScreen() {
  const { id, gtin: scanned } = useLocalSearchParams<{ id: string; gtin?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const services = useServices();
  const catalog = useCatalog();
  const collection = useCollection();
  const { entries } = collection;
  const [busy, setBusy] = useState(false);
  const adding = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [askSizeFor, setAskSizeFor] = useState<Gtin14 | null>(null);

  const drink = id ? catalog.drink(id) : undefined;
  const brandDrinks = useMemo(
    // Pending drinks (D-37) count once review adds them to the catalog.
    () => (drink ? catalog.drinksInRegion(REGION).filter((d) => d.brandId === drink.brandId && d.status !== 'pending') : []),
    [catalog, drink],
  );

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
  // The scanned barcode, so Add logs that variant (a multipack maps to its drink, D-02).
  const gtin = scanned && isGtin14(scanned) ? scanned : undefined;
  // Collection progress for the brand, one quiet line (D-36). It counts drinks, not logs (D-12).
  const inBrand = brandDrinks.filter((d) => entries.has(d.id)).length;
  const pending = drink.status === 'pending';
  const brandLine = pending || brandDrinks.length === 0 ? brandName : `${brandName} · ${inBrand} of ${brandDrinks.length}`;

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

  const add = async () => {
    // A ref, not state: a second tap before the re-render must not log twice.
    if (adding.current) return;
    adding.current = true;
    setBusy(true);
    setError(null);
    try {
      // The toast offers a quiet Post for this log (D-39); the page itself has no Post button.
      const onPost = (clientLogId: string) => router.push({ pathname: '/post/compose', params: { clientLogId, drinkId: drink.id } });
      const { outcome } = await addDrink(services, drink.id, new Date(), gtin, { onPost });
      if (outcome === 'needsSignIn') router.push({ pathname: '/sign-in', params: { logDrinkId: drink.id, ...(gtin ? { gtin } : null) } });
      else if (outcome === 'unknownDrink') setError("This drink can't be added yet.");
      else if (gtin && shouldAskSize(services, drink.id, gtin)) setAskSizeFor(gtin);
    } catch {
      setError("Couldn't add this drink. Try again.");
    } finally {
      adding.current = false;
      setBusy(false);
    }
  };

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
        {/* A pending drink (D-37) has no place in the catalog yet: its line below says so instead. */}
        {drink.status === 'pending' ? null : (
          <Text variant="dataSmall" color="textMuted">
            {formatCatalogNumber(drink.catalogNumber)}
          </Text>
        )}
      </View>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: space.gutter, paddingTop: space.xs, paddingBottom: space.xl, gap: space.lg }}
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
              <Text
                variant="monoLabel"
                color="textMuted"
                accessibilityLabel={brandLine === brandName ? brandName : `${brandName}, ${inBrand} of ${brandDrinks.length} in your collection`}
              >
                {brandLine}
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
              {entry ? (
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.xxs, marginTop: space.xs }} accessible>
                  {/* Never squeezed by the wrapping text; sits on the first line. */}
                  <View style={{ flexShrink: 0 }}>
                    <CheckIcon small color="logged" />
                  </View>
                  <Text variant="dataSmall" color="logged" style={{ flexShrink: 1 }}>
                    {`In your collection since ${formatStampDate(entry.firstLoggedAt)}`}
                  </Text>
                </View>
              ) : (
                <Text variant="dataSmall" color="textMuted">
                  Not yet found
                </Text>
              )}
              {pending ? (
                // You added it (#14); only you see it until review adds it to the catalog.
                <Text variant="dataSmall" color="textMuted">
                  Pending review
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
      {/* In thumb reach and always visible (D-36). */}
      <View
        style={{
          paddingHorizontal: space.gutter,
          paddingTop: space.sm,
          paddingBottom: insets.bottom + space.md,
          gap: space.sm,
          borderTopWidth: stroke.hairline,
          borderTopColor: colors.line,
          backgroundColor: colors.background,
        }}
      >
        {askSizeFor ? <SizePrompt gtin={askSizeFor} /> : null}
        {error ? (
          <Text variant="bodySmall" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        <Button
          label="Drinking this"
          icon={<PlusIcon color="onPrimary" />}
          accessibilityLabel={`Drinking this: ${brandName} ${drink.flavor}`}
          disabled={busy}
          onPress={() => void add()}
        />
      </View>
      {/* Inside the page, not the root: a page opened from a modal (search) sits above the root
          on iOS, so a root-level toast would be hidden behind it. */}
      <ToastHost />
    </View>
  );
}
