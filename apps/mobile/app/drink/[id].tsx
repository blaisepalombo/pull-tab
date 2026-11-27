import { useEffect, useRef, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { CollectionEntry, Drink } from '@app/shared/types';
import { NOTES_MAX_LENGTH } from '../../src/data/collection/CollectionStore';
import { useCatalog, useCollection, useServices } from '../../src/data/services';
import { CanIllustration } from '../../src/drink/CanIllustration';
import { canShapeFor } from '../../src/drink/canShape';
import { creditLine } from '../../src/drink/credit';
import { drinkFacts } from '../../src/drink/drinkFacts';
import { drinkTags } from '../../src/drink/tags';
import { formatCatalogNumber, formatStampDate } from '../../src/format/format';
import { radius, size, space, stroke, text, useTheme } from '../../src/theme';
import { Button } from '../../src/ui/Button';
import { BackButton } from '../../src/ui/BackButton';
import { RatingMarks } from '../../src/ui/RatingMarks';
import { RuledTable, type Row } from '../../src/ui/RuledTable';
import { Stamp } from '../../src/ui/Stamp';
import { platformText, Text } from '../../src/ui/Text';
import { WholeWordHeading } from '../../src/ui/WholeWordHeading';

export default function DrinkScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const services = useServices();
  const catalog = useCatalog();
  const { entries } = useCollection();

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
  if (entry) {
    rows.push({
      label: 'Rating',
      value: (
        <RatingMarks
          value={entry.rating}
          onChange={(rating) => void services.collection.update(drink.id, { rating }, new Date().toISOString())}
        />
      ),
    });
  }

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
          {entry ? <Notes drink={drink} entry={entry} /> : null}
        </View>
        <Text variant="caption" color="textMuted">
          {creditLine(drink)}
        </Text>
      </ScrollView>
    </View>
  );
}

function Notes({ drink, entry }: { drink: Drink; entry: CollectionEntry }) {
  const { collection } = useServices();
  const { colors } = useTheme();
  const [value, setValue] = useState(entry.notes ?? '');
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const latest = useRef({ value, saved: entry.notes ?? '' });
  latest.current = { value, saved: entry.notes ?? '' };

  // Leaving the screen doesn't always blur the field first, so save on the way out too.
  useEffect(
    () => () => {
      const { value: v, saved } = latest.current;
      if (saved !== v.trim()) void collection.update(drink.id, { notes: v }, new Date().toISOString()).catch(() => undefined);
    },
    [collection, drink.id],
  );

  const save = async () => {
    if ((entry.notes ?? '') === value.trim()) return;
    try {
      await collection.update(drink.id, { notes: value }, new Date().toISOString());
      setStatus('saved');
    } catch {
      setStatus('error');
    }
  };

  return (
    <View style={{ gap: space.xxs }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text variant="monoLabel" color="textMuted" nativeID="notes-label">
          Notes
        </Text>
        {status !== 'idle' ? (
          <Text variant="monoLabel" color="textMuted" accessibilityLiveRegion="polite">
            {status === 'saved' ? 'Saved' : 'Not saved. Tap outside the box to try again.'}
          </Text>
        ) : null}
      </View>
      <TextInput
        accessibilityLabelledBy="notes-label"
        accessibilityLabel="Notes"
        value={value}
        onChangeText={(t) => {
          setValue(t);
          setStatus('idle');
        }}
        onBlur={() => void save()}
        placeholder="How was it?"
        placeholderTextColor={colors.textMuted}
        maxLength={NOTES_MAX_LENGTH}
        multiline
        style={{
          ...text.body,
          ...platformText,
          color: colors.text,
          minHeight: size.notesMinHeight,
          textAlignVertical: 'top',
          borderWidth: stroke.hairline,
          borderColor: colors.line,
          borderRadius: radius.control,
          padding: space.sm,
        }}
      />
    </View>
  );
}
