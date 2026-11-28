import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NOTES_MAX_LENGTH } from '../../src/data/collection/CollectionStore';
import { useCatalog, useCollection, useServices } from '../../src/data/services';
import { formatStampDate } from '../../src/format/format';
import { minTapTarget, radius, size, space, stroke, text, useTheme } from '../../src/theme';
import { Button } from '../../src/ui/Button';
import { RatingMarks } from '../../src/ui/RatingMarks';
import { Screen } from '../../src/ui/Screen';
import { ScreenHeader } from '../../src/ui/ScreenHeader';
import { platformText, Text } from '../../src/ui/Text';

/**
 * Rate one log (D-35): five squares that only select, an optional note, then Save. Nothing is
 * saved until Save; Cancel or swiping the sheet down discards.
 */
export default function RateScreen() {
  const { logId } = useLocalSearchParams<{ logId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { collection } = useServices();
  const catalog = useCatalog();
  const { logs } = useCollection();
  const log = logId ? logs.get(logId) : undefined;

  const [rating, setRating] = useState<number | null>(log?.rating ?? null);
  const [note, setNote] = useState(log?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!log) {
    return (
      <Screen>
        <View style={{ gap: space.md }}>
          <ScreenHeader title="Rate it" small />
          <Text variant="body">This log isn't on this phone.</Text>
          <Button kind="outline" label="Close" onPress={() => router.back()} />
        </View>
      </Screen>
    );
  }

  const drink = catalog.drink(log.drinkId);
  const brand = drink ? catalog.brand(drink.brandId)?.name : undefined;
  const changed = rating !== log.rating || note.trim() !== (log.note ?? '');
  const canSave = rating !== null && changed && !busy;

  const save = async (next: number | null) => {
    setBusy(true);
    setError(null);
    try {
      await collection.rate(log.clientLogId, { rating: next, note: next === null ? null : note }, new Date().toISOString());
      router.back();
    } catch {
      setError("Couldn't save this rating. Try again.");
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <ScreenHeader title="Rate it" aside={formatStampDate(log.seenAt)} small />
        <ScrollView contentContainerStyle={{ paddingTop: space.md, gap: space.md }} keyboardShouldPersistTaps="handled">
          {drink ? (
            <View style={{ gap: space.xxs }}>
              {brand ? (
                <Text variant="monoLabel" color="textMuted">
                  {brand}
                </Text>
              ) : null}
              <Text variant="title">{drink.flavor}</Text>
            </View>
          ) : null}
          <View style={{ minHeight: minTapTarget, justifyContent: 'center' }}>
            <RatingMarks value={rating} onChange={setRating} />
          </View>
          <View style={{ gap: space.xxs }}>
            <Text variant="monoLabel" color="textMuted" nativeID="rating-note-label">
              Note
            </Text>
            <TextInput
              accessibilityLabelledBy="rating-note-label"
              accessibilityLabel="Note"
              value={note}
              onChangeText={setNote}
              placeholder="How was it? (optional)"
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
          {error ? (
            <Text variant="bodySmall" accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
        </ScrollView>
        <View style={{ gap: space.xs, paddingTop: space.sm, paddingBottom: insets.bottom + space.md }}>
          <Button label="Save" disabled={!canSave} onPress={() => void save(rating)} />
          <Button kind="plain" label="Cancel" onPress={() => router.back()} />
          {log.rating !== null ? <Button kind="plain" label="Clear rating" disabled={busy} onPress={() => void save(null)} /> : null}
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
