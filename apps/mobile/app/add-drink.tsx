import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { randomUUID } from 'expo-crypto';
import { NEW_DRINK_BRAND_MAX, NEW_DRINK_CAFFEINE_MAX_MG, NEW_DRINK_FLAVOR_MAX, NEW_DRINK_SUGAR_MAX_G } from '@app/shared';
import type { BarcodeFormat } from '@app/shared/gtin';
import { takeFrontPhoto } from '../src/addDrink/frontPhoto';
import { canSubmit, parseCaffeine, parseSugar, submitNewDrink, type NewDrinkResult } from '../src/addDrink/submitNewDrink';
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
const FORMATS: readonly BarcodeFormat[] = ['ean13', 'ean8', 'upc_a', 'upc_e', 'gtin14', 'itf14'];

const MESSAGES: Record<Exclude<NewDrinkResult['kind'], 'added' | 'needsSignIn'>, string> = {
  noServer: "Adding drinks needs a connection to Pull Tab, and this build doesn't have one.",
  offline: "Couldn't add this drink. Check your connection and try again.",
  inCatalog: 'This drink is in the catalog now. Scan it or search for it to open it.',
  invalid: "Couldn't add this drink. Check the brand, flavor and barcode.",
  rateLimited: "You've added a lot of drinks just now. Try again in a minute.",
  failed: "Couldn't add this drink. Try again.",
};

/**
 * "Add this drink" (#14, D-37): a barcode that neither the catalog nor Open Food Facts has. It goes
 * into your collection at once, marked "Pending review", and to review (#15). Opened from "Not in
 * the catalog" after a scan, or from search after typed digits found nothing (D-42).
 */
export default function AddDrinkScreen() {
  const params = useLocalSearchParams<{ code?: string; format?: string }>();
  const code = params.code ?? '';
  const format = FORMATS.find((f) => f === params.format) ?? null;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const services = useServices();
  const session = useSession();
  const catalog = useCatalog();

  const [brandName, setBrandName] = useState('');
  const [brandId, setBrandId] = useState<string | null>(null);
  const [flavor, setFlavor] = useState('');
  // Null is "not sure" (D-30): nothing chosen.
  const [sizeMl, setSizeMl] = useState<number | null>(null);
  const [sugarFree, setSugarFreeState] = useState(false);
  const [caffeine, setCaffeine] = useState('');
  const [sugar, setSugarText] = useState('');
  // Sugar-free and a sugar amount never disagree: setting one adjusts the other.
  // An amount set aside by turning sugar-free on, given back if it's turned off again.
  const setAsideSugar = useRef('');
  const setSugarFree = (on: boolean) => {
    setSugarFreeState(on);
    if (on && parseSugar(sugar) !== 0 && parseSugar(sugar) !== null) {
      setAsideSugar.current = sugar;
      setSugarText('');
    } else if (!on && sugar === '' && setAsideSugar.current) {
      setSugarText(setAsideSugar.current);
      setAsideSugar.current = '';
    }
  };
  const setSugar = (t: string) => {
    setSugarText(t);
    setAsideSugar.current = '';
    const g = parseSugar(t);
    if (typeof g === 'number' && g > 0) setSugarFreeState(false);
  };
  const caffeineBad = parseCaffeine(caffeine) === 'invalid';
  const sugarBad = parseSugar(sugar) === 'invalid';
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One quick-add per form: a second tap or a resend is the same log on the server.
  const clientLogId = useRef(randomUUID()).current;
  // A ref, not state: a second tap before the re-render must not send twice.
  const sending = useRef(false);
  // A guest who tapped Add signs in first; the add then finishes on its own (D-06).
  const submitAfterSignIn = useRef(false);

  // Brands that start with what's typed come first, then ones that contain it.
  const suggestions = useMemo(() => {
    const q = brandName.trim().toLowerCase();
    if (q.length === 0 || brandId) return [];
    const matches = catalog.brands.filter((b) => b.name.toLowerCase().includes(q));
    const starts = matches.filter((b) => b.name.toLowerCase().startsWith(q));
    return [...starts, ...matches.filter((b) => !starts.includes(b))].slice(0, BRAND_SUGGESTIONS);
  }, [catalog, brandName, brandId]);

  const form = { code, format, brandId, brandName, flavor, sizeMl, sugarFree, caffeine, sugar, photoUri };
  const ready = canSubmit(form) && !busy;

  const signInFirst = () => {
    submitAfterSignIn.current = true;
    router.push({ pathname: '/sign-in', params: { addingDrink: '1' } });
  };

  const submit = async () => {
    if (!canSubmit(form) || sending.current) return;
    if (!services.auth.getSnapshot()) return signInFirst();
    sending.current = true;
    setBusy(true);
    setError(null);
    const result = await submitNewDrink(services, form, new Date(), clientLogId);
    sending.current = false;
    setBusy(false);
    if (result.kind === 'added') {
      // Off the "not in the catalog" screens and onto the drink's page, where its confirmation shows (D-41).
      if (router.canDismiss()) router.dismissAll();
      router.push({ pathname: '/drink/[id]', params: { id: result.drinkId } });
    } else if (result.kind === 'needsSignIn') signInFirst();
    else setError(MESSAGES[result.kind]);
  };

  useEffect(() => {
    if (session && submitAfterSignIn.current) {
      submitAfterSignIn.current = false;
      void submit();
    }
    // Only when the session appears; `submit` reads the latest form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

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
            It goes into your collection now, marked pending review, and we check it before it joins the catalog. Brand and flavor are needed.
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
              maxLength={NEW_DRINK_BRAND_MAX}
              style={input}
            />
            {brandId ? (
              <Text variant="caption" color="textMuted">
                A brand in the catalog
              </Text>
            ) : null}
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
              maxLength={NEW_DRINK_FLAVOR_MAX}
              style={input}
            />
          </View>

          <View style={{ gap: space.xs }}>
            <Text variant="monoLabel" color="textMuted">
              Size, fl oz
            </Text>
            <View style={{ flexDirection: 'row', gap: space.xs }} accessibilityRole="radiogroup" accessibilityLabel="Size">
              {SIZE_CHOICES.map(({ oz, ml }) => (
                <ChoiceChip
                  key={oz}
                  label={String(oz)}
                  spoken={`${oz} fluid ounces`}
                  selected={sizeMl === ml}
                  // Tapping the chosen size again clears it back to "not sure".
                  onPress={() => setSizeMl(sizeMl === ml ? null : ml)}
                  even
                />
              ))}
            </View>
            <Text variant="caption" color="textMuted">
              {sizeMl === null ? 'Not sure? Leave it blank.' : 'Tap it again to clear it.'}
            </Text>
          </View>

          {/* The whole row toggles, so the target is 44pt tall like every control. */}
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel="Sugar-free"
            accessibilityState={{ checked: sugarFree }}
            onPress={() => setSugarFree(!sugarFree)}
            style={{ minHeight: minTapTarget, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <Text variant="body">Sugar-free</Text>
            <Switch
              importantForAccessibility="no-hide-descendants"
              accessibilityElementsHidden
              value={sugarFree}
              onValueChange={setSugarFree}
              trackColor={{ false: colors.lineStrong, true: colors.text }}
              thumbColor={colors.card}
            />
          </Pressable>

          <View style={{ gap: space.xs }}>
            <Text variant="monoLabel" color="textMuted">
              From the can, per can
            </Text>
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <View style={{ flex: 1, gap: space.xxs }}>
                <Text variant="caption" color="textMuted" nativeID="caffeine-label">
                  Caffeine, mg
                </Text>
                <TextInput
                  accessibilityLabel="Caffeine in milligrams"
                  value={caffeine}
                  onChangeText={setCaffeine}
                  keyboardType="decimal-pad"
                  maxLength={6}
                  style={input}
                />
              </View>
              <View style={{ flex: 1, gap: space.xxs }}>
                <Text variant="caption" color="textMuted" nativeID="sugar-label">
                  Sugar, g
                </Text>
                <TextInput
                  accessibilityLabel="Sugar in grams"
                  value={sugar}
                  onChangeText={setSugar}
                  keyboardType="decimal-pad"
                  maxLength={6}
                  style={input}
                />
              </View>
            </View>
            <Text variant="caption" color={caffeineBad || sugarBad ? 'text' : 'textMuted'} accessibilityLiveRegion="polite">
              {caffeineBad || sugarBad
                ? [
                    caffeineBad ? `Caffeine is a number from 0 to ${NEW_DRINK_CAFFEINE_MAX_MG} mg.` : '',
                    sugarBad ? `Sugar is a number from 0 to ${NEW_DRINK_SUGAR_MAX_G} g.` : '',
                  ]
                    .filter(Boolean)
                    .join(' ')
                : "Optional. Leave blank if the can doesn't say."}
            </Text>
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
        </ScrollView>
        <View style={{ gap: space.xs, paddingTop: space.sm, paddingBottom: insets.bottom + space.md }}>
          {error ? (
            <Text variant="bodySmall" accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          <Button label={busy ? 'Adding…' : session ? 'Add to my collection' : 'Sign in to add it'} disabled={!ready} onPress={() => void submit()} />
          <Button kind="plain" label="Cancel" onPress={() => router.back()} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
