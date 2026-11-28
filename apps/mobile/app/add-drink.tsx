import { useMemo, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { randomUUID } from 'expo-crypto';
import { takeFrontPhoto } from '../src/addDrink/frontPhoto';
import { canSubmit, submitNewDrink, type NewDrinkResult } from '../src/addDrink/submitNewDrink';
import { useCatalog, useServices, useSession } from '../src/data/services';
import { SIZE_CHOICES } from '../src/scan/SizeAnswerStore';
import { minTapTarget, opacity, radius, size, space, stroke, text, useTheme } from '../src/theme';
import { Button } from '../src/ui/Button';
import { ChoiceChip } from '../src/ui/ChoiceChip';
import { Screen } from '../src/ui/Screen';
import { ScreenHeader } from '../src/ui/ScreenHeader';
import { platformText, Text } from '../src/ui/Text';

/** How many brand matches to offer under the field. */
const BRAND_SUGGESTIONS = 4;

const MESSAGES: Record<Exclude<NewDrinkResult['kind'], 'added' | 'needsSignIn'>, string> = {
  noServer: "Adding drinks needs a connection to Pull Tab, and this build doesn't have one.",
  offline: "Couldn't add this drink. Check your connection and try again.",
  inCatalog: 'This drink is in the catalog now. Scan it again to open it.',
  failed: "Couldn't add this drink. Try again.",
};

/**
 * "Add this drink" (#14): a barcode the catalog and Open Food Facts don't have. It goes into your
 * collection at once, marked "Pending review", and to review (#15). Opened from "Not in the catalog".
 */
export default function AddDrinkScreen() {
  const { code = '' } = useLocalSearchParams<{ code?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const services = useServices();
  const session = useSession();
  const catalog = useCatalog();

  const [brandName, setBrandName] = useState('');
  const [brandId, setBrandId] = useState<string | null>(null);
  const [flavor, setFlavor] = useState('');
  const [sizeMl, setSizeMl] = useState<number | null>(null);
  const [sugarFree, setSugarFree] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The catalog's brands and your own pending ones; a typed name matching one is also matched on the server.
  const suggestions = useMemo(() => {
    const q = brandName.trim().toLowerCase();
    if (q.length === 0 || brandId) return [];
    return catalog.brands.filter((b) => b.name.toLowerCase().includes(q)).slice(0, BRAND_SUGGESTIONS);
  }, [catalog, brandName, brandId]);

  const form = { code, brandId, brandName, flavor, sizeMl, sugarFree, photoUri };
  const ready = canSubmit(form) && !busy;

  const submit = async () => {
    if (!ready) return;
    if (!session) {
      router.push('/sign-in');
      return;
    }
    setBusy(true);
    setError(null);
    const result = await submitNewDrink(services, form, new Date(), randomUUID);
    setBusy(false);
    if (result.kind === 'added') {
      // Off the "not in the catalog" screens and onto the drink's page, where the toast shows.
      router.dismissAll();
      router.push({ pathname: '/drink/[id]', params: { id: result.drinkId } });
    } else if (result.kind === 'needsSignIn') router.push('/sign-in');
    else setError(MESSAGES[result.kind]);
  };

  const input = {
    ...text.body,
    ...platformText,
    color: colors.text,
    minHeight: minTapTarget,
    borderWidth: stroke.hairline,
    borderColor: colors.text,
    borderRadius: radius.control,
    paddingHorizontal: space.sm,
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <ScreenHeader title="Add this drink" aside={code} small />
        <ScrollView contentContainerStyle={{ paddingTop: space.md, gap: space.md, paddingBottom: space.lg }} keyboardShouldPersistTaps="handled">
          <Text variant="bodySmall" color="textMuted">
            It goes into your collection now, marked pending review, and we check it before it joins the catalog.
          </Text>

          <View style={{ gap: space.xxs }}>
            <Text variant="monoLabel" color="textMuted" nativeID="brand-label">
              Brand
            </Text>
            <TextInput
              accessibilityLabelledBy="brand-label"
              accessibilityLabel="Brand"
              value={brandName}
              onChangeText={(t) => {
                setBrandName(t);
                setBrandId(null);
              }}
              placeholder="Brand name"
              placeholderTextColor={colors.textMuted}
              autoCorrect={false}
              style={input}
            />
            {suggestions.map((b) => (
              <Pressable
                key={b.id}
                accessibilityRole="button"
                accessibilityLabel={`Use ${b.name}`}
                onPress={() => {
                  setBrandName(b.name);
                  setBrandId(b.id);
                }}
                style={({ pressed }) => ({
                  minHeight: minTapTarget,
                  justifyContent: 'center',
                  borderBottomWidth: stroke.hairline,
                  borderBottomColor: colors.line,
                  opacity: pressed ? opacity.pressed : 1,
                })}
              >
                <Text variant="body">{b.name}</Text>
              </Pressable>
            ))}
          </View>

          <View style={{ gap: space.xxs }}>
            <Text variant="monoLabel" color="textMuted" nativeID="flavor-label">
              Flavor
            </Text>
            <TextInput
              accessibilityLabelledBy="flavor-label"
              accessibilityLabel="Flavor"
              value={flavor}
              onChangeText={setFlavor}
              placeholder="As printed on the can"
              placeholderTextColor={colors.textMuted}
              style={input}
            />
          </View>

          <View style={{ gap: space.xs }} accessibilityRole="radiogroup" accessibilityLabel="Size">
            <Text variant="monoLabel" color="textMuted">
              Size, fl oz
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
              {SIZE_CHOICES.map(({ oz, ml }) => (
                <ChoiceChip key={oz} label={String(oz)} spoken={`${oz} fluid ounces`} selected={sizeMl === ml} onPress={() => setSizeMl(ml)} />
              ))}
              <ChoiceChip label="Not sure" selected={sizeMl === null} onPress={() => setSizeMl(null)} />
            </View>
          </View>

          <View style={{ minHeight: minTapTarget, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="body" nativeID="sugar-free-label">
              Sugar-free
            </Text>
            <Switch
              accessibilityLabelledBy="sugar-free-label"
              accessibilityLabel="Sugar-free"
              value={sugarFree}
              onValueChange={setSugarFree}
              trackColor={{ false: colors.line, true: colors.text }}
              thumbColor={colors.card}
            />
          </View>

          {Platform.OS !== 'web' ? (
            <View style={{ gap: space.xs }}>
              {photoUri ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <Image source={{ uri: photoUri }} accessibilityLabel="Photo of the front" style={{ ...size.canGrid, borderRadius: radius.card }} />
                  <Button kind="plain" label="Remove photo" onPress={() => setPhotoUri(null)} />
                </View>
              ) : (
                <Button kind="outline" label="Add a photo of the front" onPress={() => void takeFrontPhoto().then((uri) => uri && setPhotoUri(uri))} />
              )}
              <Text variant="caption" color="textMuted">
                Optional. It stays on your phone for now, without location data.
              </Text>
            </View>
          ) : null}

          {error ? (
            <Text variant="bodySmall" accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
        </ScrollView>
        <View style={{ gap: space.xs, paddingTop: space.sm, paddingBottom: insets.bottom + space.md }}>
          <Button label={session ? 'Add to my collection' : 'Sign in to add it'} disabled={!ready} onPress={() => void submit()} />
          <Button kind="plain" label="Cancel" onPress={() => router.back()} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
