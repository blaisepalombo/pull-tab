import { useMemo, useState } from 'react';
import { FlatList, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Drink } from '@app/shared/types';
import { useCatalog, useCollection, useServices } from '../src/data/services';
import { searchCatalog } from '../src/log/searchCatalog';
import { SearchResultRow } from '../src/log/SearchResultRow';
import { addDrinkParams } from '../src/log/typedBarcode';
import { TypedBarcodeStatus } from '../src/log/TypedBarcodeStatus';
import { useTypedBarcodeLookup } from '../src/log/useTypedBarcodeLookup';
import { minTapTarget, radius, space, stroke, text, useTheme } from '../src/theme';
import { Button } from '../src/ui/Button';
import { Screen } from '../src/ui/Screen';
import { ScreenHeader } from '../src/ui/ScreenHeader';
import { platformText, Text } from '../src/ui/Text';

const REGION = 'US';

/** Barcode mode only takes what's printed under a barcode: digits, spaces and dashes. */
const barcodeChars = (t: string) => t.replace(/[^\d\s-]/g, '');

/**
 * "Can't scan it? Search": find the drink by name or typed barcode; a result opens its page,
 * where Add logs it (D-36). Typed digits the phone doesn't have are looked up like a scan, and
 * one nobody has offers "Add this drink" (D-42). A name with no results offers "Not here? Add it",
 * which asks for the barcode: every drink has one (D-37).
 */
export default function SearchScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const catalog = useCatalog();
  const { api } = useServices();
  const { entries } = useCollection();
  const [mode, setMode] = useState<'name' | 'barcode'>('name');
  const [nameQuery, setNameQuery] = useState('');
  const [barcodeQuery, setBarcodeQuery] = useState('');
  const query = mode === 'name' ? nameQuery : barcodeQuery;
  const results = useMemo(() => searchCatalog(catalog, REGION, query), [catalog, query]);
  const lookup = useTypedBarcodeLookup(query, results.length > 0);
  const { typed, state } = lookup;

  // A drink the server found that this region's search doesn't list still shows, so coming back
  // from its page leaves it on screen.
  const foundDrink = state.kind === 'found' ? catalog.drink(state.drinkId) : undefined;
  const rows: Drink[] = results.length > 0 ? results : foundDrink ? [foundDrink] : [];
  // A barcode result opens its page with that barcode, as a scan does (D-36).
  const typedGtin = typed.kind === 'ready' ? (catalog.findByBarcode(typed.digits)?.variant.gtin ?? (state.kind === 'found' ? state.gtin : undefined)) : undefined;

  const addDrink = (digits: string, format: string) => router.push({ pathname: '/add-drink', params: addDrinkParams(digits, format) });

  const askForBarcode = () => {
    setMode('barcode');
    setBarcodeQuery('');
  };

  const emptyText = (): string | null => {
    if (typed.kind !== 'none') return null;
    if (mode === 'barcode') return null;
    return query.trim() ? 'No drinks match. Check the spelling, or type the digits under the barcode.' : 'Type a brand, a flavor or the digits under the barcode.';
  };

  return (
    <Screen>
      <View style={{ flex: 1, gap: space.sm }}>
        <ScreenHeader title={mode === 'name' ? 'Search' : 'Add a drink'} small />
        <TextInput
          key={mode}
          accessibilityLabel={mode === 'name' ? 'Search by brand, flavor or barcode' : 'Barcode digits'}
          value={query}
          onChangeText={mode === 'name' ? setNameQuery : (t) => setBarcodeQuery(barcodeChars(t))}
          onSubmitEditing={lookup.submit}
          placeholder={mode === 'name' ? 'Brand, flavor or barcode' : 'Barcode digits'}
          placeholderTextColor={colors.textMuted}
          keyboardType={mode === 'barcode' ? 'number-pad' : 'default'}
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
        {mode === 'barcode' ? (
          <Text variant="caption" color="textMuted">
            The digits are printed under the barcode.
          </Text>
        ) : null}
        <FlatList
          data={rows}
          keyExtractor={(d) => d.id}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View>
              {emptyText() ? (
                <Text variant="bodySmall" color="textMuted" style={{ paddingTop: space.sm }}>
                  {emptyText()}
                </Text>
              ) : null}
              {mode === 'name' && typed.kind === 'none' && query.trim() ? (
                <View style={{ paddingTop: space.md }}>
                  <Button kind="outline" label="Not here? Add it" onPress={askForBarcode} />
                </View>
              ) : null}
              <TypedBarcodeStatus state={state} canAdd={api !== null} onAdd={addDrink} onRetry={lookup.submit} />
            </View>
          }
          renderItem={({ item }) => (
            <SearchResultRow
              drink={item}
              brand={catalog.brand(item.brandId)?.name ?? ''}
              inCollection={entries.has(item.id)}
              onPress={() =>
                router.push({
                  pathname: '/drink/[id]',
                  params: { id: item.id, ...(typedGtin ? { gtin: typedGtin } : null) },
                })
              }
            />
          )}
        />
      </View>
      <View style={{ gap: space.xs, paddingTop: space.sm, paddingBottom: insets.bottom + space.lg }}>
        {mode === 'barcode' ? <Button kind="plain" label="Search by name" onPress={() => setMode('name')} /> : null}
        <Button kind="plain" label="Cancel" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}
