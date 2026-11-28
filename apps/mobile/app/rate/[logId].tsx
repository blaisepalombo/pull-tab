import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NOTES_MAX_LENGTH } from '../../src/data/collection/CollectionStore';
import type { LogRecord } from '../../src/data/collection/ratings';
import { useCatalog, useCollection, useServices, useSession } from '../../src/data/services';
import { formatStampDate } from '../../src/format/format';
import { minTapTarget, radius, size, space, stroke, text, useTheme } from '../../src/theme';
import { Button } from '../../src/ui/Button';
import { RatingMarks } from '../../src/ui/RatingMarks';
import { Screen } from '../../src/ui/Screen';
import { ScreenHeader } from '../../src/ui/ScreenHeader';
import { platformText, Text } from '../../src/ui/Text';

/**
 * Rate one log (D-35): five squares that only select, an optional note, then Save. Nothing is
 * saved until Save; Cancel or swiping the sheet down discards. Opened from "Rate now", the drink
 * page, or a rating reminder.
 */
export default function RateScreen() {
  const { logId } = useLocalSearchParams<{ logId: string }>();
  const { logs } = useCollection();
  const live = logId ? logs.get(logId) : undefined;
  // Kept once seen, so a sign-out mid-edit doesn't throw the draft away.
  const [seen, setSeen] = useState<LogRecord | undefined>(live);
  if (live && live !== seen && !seen) setSeen(live);
  const log = live ?? seen;
  // Keyed: the form starts from the log's saved rating as soon as the log is on the phone.
  return log ? <RateForm key={log.clientLogId} log={log} /> : <NotHere />;
}

function NotHere() {
  const router = useRouter();
  const session = useSession();
  return (
    <Screen>
      <View style={{ gap: space.md }}>
        <ScreenHeader title="Rate it" small />
        <Text variant="body">{session ? "This log isn't on this phone." : 'Sign in to rate this.'}</Text>
        {!session ? <Button label="Sign in" onPress={() => router.replace('/sign-in')} /> : null}
        <Button kind="outline" label="Close" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}

function RateForm({ log }: { log: LogRecord }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { collection } = useServices();
  const session = useSession();
  const catalog = useCatalog();
  const [rating, setRating] = useState<number | null>(log.rating);
  const [note, setNote] = useState(log.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const drink = catalog.drink(log.drinkId);
  const brand = drink ? catalog.brand(drink.brandId)?.name : undefined;
  const changed = rating !== log.rating || note.trim() !== (log.note ?? '');
  const canSave = !!session && rating !== null && changed && !busy;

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
        <ScreenHeader title={log.rating === null ? 'Rate it' : 'Edit rating'} aside={formatStampDate(log.seenAt)} small />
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
          {rating === null && note.trim() ? (
            <Text variant="bodySmall" color="textMuted">
              Pick a rating to save.
            </Text>
          ) : null}
          {!session ? (
            <View style={{ gap: space.xs }}>
              <Text variant="bodySmall" accessibilityLiveRegion="polite">
                You've been signed out. Sign in to save this rating.
              </Text>
              <Button kind="outline" label="Sign in" onPress={() => router.push('/sign-in')} />
            </View>
          ) : null}
          {error ? (
            <Text variant="bodySmall" accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          {/* Away from Cancel and confirmed, so a missed tap can't wipe a rating (D-35). */}
          {log.rating !== null && session ? (
            confirmClear ? (
              <View style={{ gap: space.xs }}>
                <Text variant="bodySmall">Clear this rating and its note?</Text>
                <View style={{ flexDirection: 'row', gap: space.sm }}>
                  {/* Keeping it is the stronger choice; clearing is the quiet one. */}
                  <Button kind="outline" label="Keep it" onPress={() => setConfirmClear(false)} />
                  <Button kind="plain" label="Clear" disabled={busy} onPress={() => void save(null)} />
                </View>
              </View>
            ) : (
              <View style={{ alignItems: 'flex-start', marginLeft: -space.lg }}>
                <Button kind="plain" label="Clear rating" onPress={() => setConfirmClear(true)} />
              </View>
            )
          ) : null}
        </ScrollView>
        <View style={{ gap: space.xs, paddingTop: space.sm, paddingBottom: insets.bottom + space.md }}>
          <Button label="Save" disabled={!canSave} onPress={() => void save(rating)} />
          <Button kind="plain" label="Cancel" onPress={() => router.back()} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
