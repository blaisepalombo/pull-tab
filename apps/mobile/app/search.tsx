import { useMemo, useState } from 'react';
import { FlatList, Pressable, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCatalog, useCollection, useServices } from '../src/data/services';
import { formatCatalogNumber, formatStampDate } from '../src/format/format';
import { logDrink } from '../src/log/logDrink';
import { searchCatalog } from '../src/log/searchCatalog';
import { minTapTarget, opacity, radius, space, stroke, text, useTheme } from '../src/theme';
import { Button } from '../src/ui/Button';
import { Screen } from '../src/ui/Screen';
import { ScreenHeader } from '../src/ui/ScreenHeader';
import { platformText, Text } from '../src/ui/Text';

const REGION = 'US';

/** "Can't scan it? Search": pick the drink by name or typed barcode, then log it (D-26). */
export default function SearchScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const services = useServices();
  const catalog = useCatalog();
  const { entries } = useCollection();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const results = useMemo(() => searchCatalog(catalog, REGION, query), [catalog, query]);
  const chosen = selected ? catalog.drink(selected) : undefined;

  const onLog = async () => {
    if (!chosen || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const { outcome, clientLogId } = await logDrink(services, chosen.id, new Date());
      // Replace, so after sign-in the "Added" screen sits directly on the tabs, not on a stale search.
      if (outcome === 'needsSignIn') router.replace({ pathname: '/sign-in', params: { logDrinkId: chosen.id } });
      else if (outcome === 'added') router.replace({ pathname: '/added/[id]', params: { id: chosen.id, log: clientLogId ?? '' } });
      else if (outcome === 'alreadyLogged') {
        const entry = services.collection.getSnapshot().entries.get(chosen.id);
        setNotice(entry ? `Already in your collection, logged ${formatStampDate(entry.firstLoggedAt)}.` : 'Already in your collection.');
      } else setNotice("This drink can't be logged yet.");
    } catch {
      setNotice("Couldn't log this drink. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={{ flex: 1, gap: space.sm }}>
        <ScreenHeader title="Search" small />
        <TextInput
          accessibilityLabel="Search by brand, flavor or barcode"
          value={query}
          onChangeText={(t) => {
            setQuery(t);
            setSelected(null);
            setNotice(null);
          }}
          placeholder="Brand, flavor or barcode"
          placeholderTextColor={colors.textMuted}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          style={{
            ...text.body,
            ...platformText,
            color: colors.text,
            minHeight: minTapTarget,
            borderWidth: stroke.hairline,
            borderColor: colors.text,
            borderRadius: radius.control,
            paddingHorizontal: space.sm,
          }}
        />
        <FlatList
          data={results}
          keyExtractor={(d) => d.id}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Text variant="bodySmall" color="textMuted" style={{ paddingTop: space.sm }}>
              {query.trim() ? (/^[\d\s-]+$/.test(query.trim()) ? 'No drink has this barcode yet.' : 'No drinks match. Check the spelling or type the barcode digits.') : 'Type a brand, a flavor or the digits under the barcode.'}
            </Text>
          }
          renderItem={({ item }) => {
            const isSelected = item.id === selected;
            const logged = entries.has(item.id);
            const brand = catalog.brand(item.brandId)?.name ?? '';
            return (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={`${brand} ${item.flavor}${logged ? ', in your collection' : ''}`}
                onPress={() => {
                  setSelected(item.id);
                  setNotice(null);
                }}
                style={({ pressed }) => ({
                  minHeight: minTapTarget,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space.sm,
                  paddingVertical: space.xs,
                  paddingHorizontal: space.xs,
                  borderBottomWidth: stroke.hairline,
                  borderBottomColor: colors.line,
                  ...(isSelected ? { backgroundColor: colors.well } : null),
                  opacity: pressed ? opacity.pressed : 1,
                })}
              >
                <Text variant="catalogNumber" color="textMuted">
                  {formatCatalogNumber(item.catalogNumber)}
                </Text>
                <View style={{ flex: 1 }}>
                  <Text variant="brandTag">{brand}</Text>
                  <Text variant="body" numberOfLines={1}>
                    {item.flavor}
                  </Text>
                </View>
                {logged ? (
                  <Text variant="dataSmall" color="textMuted">
                    Logged
                  </Text>
                ) : null}
              </Pressable>
            );
          }}
        />
      </View>
      <View style={{ gap: space.xs, paddingTop: space.sm, paddingBottom: insets.bottom + space.lg }}>
        {notice ? (
          <Text variant="bodySmall" accessibilityLiveRegion="polite">
            {notice}
          </Text>
        ) : null}
        <Button label={chosen ? `Log ${chosen.flavor}` : 'Log this drink'} disabled={!chosen || busy} onPress={() => void onLog()} />
        <Button kind="plain" label="Cancel" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}
