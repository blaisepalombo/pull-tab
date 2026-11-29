import { useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { POST_NOTE_MAX, type NoteProblem } from '@app/shared';
import { isGtin14 } from '@app/shared/gtin';
import { useCatalog, useCollection, useServices, useSession } from '../../src/data/services';
import { CanIllustration } from '../../src/drink/CanIllustration';
import { canShapeFor } from '../../src/drink/canShape';
import { pickPhoto, type PhotoSource } from '../../src/photo/pickPhoto';
import { noteProblem, submitPost, type PostResult } from '../../src/post/submitPost';
import { minTapTarget, radius, size, space, stroke, text, useTheme } from '../../src/theme';
import { Button } from '../../src/ui/Button';
import { RatingMarks } from '../../src/ui/RatingMarks';
import { Screen } from '../../src/ui/Screen';
import { ScreenHeader } from '../../src/ui/ScreenHeader';
import { platformText, Text } from '../../src/ui/Text';

const NOTE_HINTS: Record<NoteProblem, string> = {
  too_long: `Notes are up to ${POST_NOTE_MAX} characters.`,
  link: "Notes can't contain links.",
  blocked_word: "Notes can't include that word.",
};

function failureText(result: Exclude<PostResult, { kind: 'posted' } | { kind: 'needsSignIn' }>, loggedHere: boolean): string {
  const saved = loggedHere ? ' It is saved in your collection.' : '';
  switch (result.kind) {
    case 'noServer':
      return "Posting needs a connection to Pull Tab, and this build doesn't have one.";
    case 'offline':
      return `Couldn't post. Check your connection and try again.${saved}`;
    case 'alreadyPosted':
      return `You've posted this drink in the last day. Delete that post in the feed to post it again.${saved}`;
    case 'note':
      return NOTE_HINTS[result.problem];
    case 'photo':
      return "Couldn't use that photo. Try another, or post without one.";
    case 'rateLimited':
      return "You've posted a lot just now. Try again in a minute.";
    case 'failed':
      return `Couldn't post. Try again.${saved}`;
  }
}

/**
 * The post composer (D-39): an optional photo, note and rating for one log, then Post. The rating
 * is the log's own (D-35): set or changed here, never cleared. Opened from "What are you
 * drinking?" or the Post action on the toast after an Add.
 */
export default function ComposeScreen() {
  const params = useLocalSearchParams<{ clientLogId?: string; drinkId?: string; gtin?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const services = useServices();
  const session = useSession();
  const catalog = useCatalog();
  const collection = useCollection();

  // A log made by an earlier attempt is kept, so trying again never logs twice.
  const [clientLogId, setClientLogId] = useState<string | null>(params.clientLogId ?? null);
  const log = clientLogId ? collection.logs.get(clientLogId) : undefined;
  const drinkId = log?.drinkId ?? params.drinkId ?? '';
  const drink = catalog.drink(drinkId);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [rating, setRating] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cameraOff, setCameraOff] = useState(false);
  const sending = useRef(false);
  const loggedHere = useRef(false);

  const shownRating = rating ?? log?.rating ?? null;
  const problem = noteProblem(note);
  const length = [...note.trim()].length;

  if (!drink) {
    return (
      <Screen>
        <View style={{ flex: 1, gap: space.md }}>
          <ScreenHeader title="Post" small />
          <Text variant="body">This drink isn't on this phone yet. Try again after the catalog updates.</Text>
        </View>
        <Button kind="plain" label="Close" onPress={() => router.back()} />
      </Screen>
    );
  }
  const brand = catalog.brand(drink.brandId)?.name ?? '';

  const choose = async (source: PhotoSource) => {
    setCameraOff(false);
    const result = await pickPhoto(source);
    if (result.kind === 'picked') setPhotoUri(result.photo.uri);
    else if (result.kind === 'noCamera') setCameraOff(true);
  };

  const post = async () => {
    if (sending.current || problem) return;
    if (!session) {
      router.push('/sign-in');
      return;
    }
    sending.current = true;
    setBusy(true);
    setError(null);
    const gtin = params.gtin && isGtin14(params.gtin) ? params.gtin : undefined;
    const result = await submitPost(services, { clientLogId, drinkId: drink.id, ...(gtin ? { gtin } : null), photoUri, note, rating }, new Date());
    sending.current = false;
    setBusy(false);
    if (result.kind === 'needsSignIn') {
      router.push('/sign-in');
      return;
    }
    if (!clientLogId && result.clientLogId) {
      loggedHere.current = true;
      setClientLogId(result.clientLogId);
    }
    if (result.kind === 'posted') {
      if (router.canDismiss()) router.dismissAll();
      router.navigate('/');
      return;
    }
    setError(failureText(result, loggedHere.current));
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <ScreenHeader title="Post" small />
        <ScrollView contentContainerStyle={{ paddingTop: space.md, gap: space.lg, paddingBottom: space.lg }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }} accessible accessibilityLabel={`${brand} ${drink.flavor}`}>
            <View style={{ backgroundColor: colors.well, borderRadius: radius.card, padding: space.xxs }}>
              <CanIllustration colors={drink.colors} mark={brand} brandId={drink.brandId} shape={canShapeFor(catalog, drink.id)} {...size.canGrid} />
            </View>
            <View style={{ flex: 1, gap: space.xxs }}>
              <Text variant="brandTag" color="textMuted">
                {brand}
              </Text>
              <Text variant="title">{drink.flavor}</Text>
            </View>
          </View>

          {Platform.OS !== 'web' ? (
            <View style={{ gap: space.xs }}>
              <Text variant="monoLabel" color="textMuted">
                Photo
              </Text>
              {photoUri ? (
                <View style={{ gap: space.xs }}>
                  <Image source={{ uri: photoUri }} accessibilityLabel="Your photo" style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.card }} />
                  <Button kind="plain" label="Remove photo" onPress={() => setPhotoUri(null)} />
                </View>
              ) : (
                <View style={{ flexDirection: 'row', gap: space.xs }}>
                  <View style={{ flex: 1 }}>
                    <Button kind="outline" label="Take a photo" onPress={() => void choose('camera')} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button kind="outline" label="Choose a photo" onPress={() => void choose('library')} />
                  </View>
                </View>
              )}
              <Text variant="caption" color={cameraOff ? 'text' : 'textMuted'}>
                {cameraOff ? 'Camera access is off. You can choose a photo instead, or post without one.' : 'Optional. Location and other details are removed.'}
              </Text>
            </View>
          ) : null}

          <View style={{ gap: space.xs }}>
            <Text variant="monoLabel" color="textMuted" nativeID="post-note-label">
              Note
            </Text>
            <TextInput
              accessibilityLabel="Note"
              value={note}
              onChangeText={setNote}
              placeholder="Optional"
              placeholderTextColor={colors.textMuted}
              multiline
              style={{
                ...text.body,
                ...platformText,
                color: colors.text,
                minHeight: minTapTarget * 2,
                borderWidth: stroke.hairline,
                borderColor: colors.text,
                borderRadius: radius.control,
                paddingHorizontal: space.sm,
                paddingVertical: space.xs,
                textAlignVertical: 'top',
              }}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
              <Text variant="caption" accessibilityLiveRegion="polite" style={{ flex: 1 }}>
                {problem ? NOTE_HINTS[problem] : ''}
              </Text>
              <Text variant="dataSmall" color={problem === 'too_long' ? 'text' : 'textMuted'}>{`${length} of ${POST_NOTE_MAX}`}</Text>
            </View>
          </View>

          <View style={{ gap: space.xs }}>
            <Text variant="monoLabel" color="textMuted">
              Rating
            </Text>
            <RatingMarks value={shownRating} onChange={setRating} />
            <Text variant="caption" color="textMuted">
              {log?.rating ? 'Your rating for this log. Change it here if you like.' : 'Optional.'}
            </Text>
          </View>
        </ScrollView>
        <View style={{ gap: space.xs, paddingTop: space.sm, paddingBottom: insets.bottom + space.md }}>
          {error ? (
            <Text variant="bodySmall" accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          <Button label={busy ? 'Posting…' : session ? 'Post' : 'Sign in to post'} disabled={busy || !!problem} onPress={() => void post()} />
          <Button kind="plain" label="Cancel" disabled={busy} onPress={() => router.back()} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
