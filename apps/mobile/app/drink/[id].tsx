import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { CollectionEntry, Drink } from '@app/shared/types';
import { NOTES_MAX_LENGTH } from '../../src/data/collection/CollectionStore';
import { useCatalog, useCollection, useServices } from '../../src/data/services';
import { CanIllustration } from '../../src/drink/CanIllustration';
import { creditLine } from '../../src/drink/credit';
import { drinkFacts } from '../../src/drink/drinkFacts';
import { formatCatalogNumber, formatStampDate } from '../../src/format/format';
import { DEMO_LOGGING, logDrink } from '../../src/log/logDrink';
import { minTapTarget, opacity, radius, size, space, stroke, text, useTheme } from '../../src/theme';
import { Button } from '../../src/ui/Button';
import { BackIcon } from '../../src/ui/Icons';
import { RatingMarks } from '../../src/ui/RatingMarks';
import { RuledTable, type Row } from '../../src/ui/RuledTable';
import { Stamp } from '../../src/ui/Stamp';
import { Text } from '../../src/ui/Text';

export default function DrinkScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const services = useServices();
  const catalog = useCatalog();
  const { entries } = useCollection();
  const [logging, setLogging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const drink = id ? catalog.drink(id) : undefined;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (!drink) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top + space.md, paddingHorizontal: space.gutter, gap: space.md }}>
        <BackButton onPress={back} />
        <Text variant="title">This drink isn't in the catalog.</Text>
        <Button kind="outline" label="Go to collection" onPress={() => router.replace('/')} />
      </View>
    );
  }

  const brandName = catalog.brand(drink.brandId)?.name ?? '';
  const variants = catalog.variantsFor(drink.id);
  const facts = drinkFacts(drink, variants);
  const entry = entries.get(drink.id);

  const onLog = async () => {
    if (logging) return;
    setLogging(true);
    setNotice(null);
    try {
      const outcome = await logDrink(services, drink.id, new Date());
      if (outcome === 'needsSignIn') router.push({ pathname: '/sign-in', params: { logDrinkId: drink.id } });
      else if (outcome === 'added') router.push(`/added/${drink.id}`);
      else if (outcome === 'alreadyLogged') setNotice('Already in your collection.');
      else setNotice("This drink can't be logged yet.");
    } catch {
      setNotice("Couldn't log this drink. Try again.");
    } finally {
      setLogging(false);
    }
  };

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
        <BackButton onPress={back} />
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
            <View style={{ ...size.canDetailWell, backgroundColor: colors.well, alignItems: 'center', justifyContent: 'flex-end' }}>
              <CanIllustration colors={drink.colors} mark={brandName} {...size.canDetail} />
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
              <Text variant={longestWord(drink.flavor) > DISPLAY_WORD_FIT ? 'displaySmall' : 'display'} accessibilityRole="header">
                {drink.flavor}
              </Text>
              <Text variant="label">{facts.rarity}</Text>
              {!entry ? (
                <Text variant="dataSmall" color="textMuted">
                  Not yet found
                </Text>
              ) : null}
            </View>
          </View>
          <RuledTable rows={rows} />
          {entry ? <Notes drink={drink} entry={entry} /> : null}
        </View>
        {!entry && DEMO_LOGGING ? (
          <View style={{ gap: space.xs }}>
            <Button label="Log this drink" disabled={logging} onPress={() => void onLog()} />
            {notice ? (
              <Text variant="bodySmall" color="textMuted" accessibilityLiveRegion="polite">
                {notice}
              </Text>
            ) : null}
          </View>
        ) : null}
        <Text variant="caption" color="textMuted">
          {creditLine(drink)}
        </Text>
      </ScrollView>
    </View>
  );
}

/** Longest word (in characters) that fits the name column at the `display` size without breaking. */
const DISPLAY_WORD_FIT = 8;

function longestWord(s: string): number {
  return Math.max(...s.split(/\s+/).map((w) => w.length));
}

function BackButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      onPress={onPress}
      hitSlop={space.xs}
      style={({ pressed }) => ({
        minHeight: minTapTarget,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xxs,
        opacity: pressed ? opacity.pressed : 1,
      })}
    >
      <BackIcon small />
      <Text variant="body">Back</Text>
    </Pressable>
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
