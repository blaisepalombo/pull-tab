import { useMemo, useState } from 'react';
import { FlatList, Pressable, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCatalog, useCollection } from '../src/data/services';
import { formatCatalogNumber } from '../src/format/format';
import { searchCatalog } from '../src/log/searchCatalog';
import { minTapTarget, opacity, radius, space, stroke, text, useTheme } from '../src/theme';
import { Button } from '../src/ui/Button';
import { CheckIcon } from '../src/ui/Icons';
import { Screen } from '../src/ui/Screen';
import { ScreenHeader } from '../src/ui/ScreenHeader';
import { platformText, Text } from '../src/ui/Text';

const REGION = 'US';

/** "Can't scan it? Search": find the drink by name or typed barcode; a result opens its page, where Add logs it (D-36). */
export default function SearchScreen() {
  const router = useRouter();
  // From "What are you drinking?" (D-39): a result opens the post composer, not the drink page.
  const { for: purpose } = useLocalSearchParams<{ for?: string }>();
  const forPost = purpose === 'post';
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const catalog = useCatalog();
  const { entries } = useCollection();
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchCatalog(catalog, REGION, query), [catalog, query]);

  return (
    <Screen>
      <View style={{ flex: 1, gap: space.sm }}>
        <ScreenHeader title="Search" small />
        <TextInput
          accessibilityLabel="Search by brand, flavor or barcode"
          value={query}
          onChangeText={(t) => {
            setQuery(t);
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
            const logged = entries.has(item.id);
            const brand = catalog.brand(item.brandId)?.name ?? '';
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${brand} ${item.flavor}${logged ? ', in your collection' : ''}`}
                onPress={() =>
                  forPost
                    ? router.replace({ pathname: '/post/compose', params: { drinkId: item.id } })
                    : router.push({ pathname: '/drink/[id]', params: { id: item.id } })
                }
                style={({ pressed }) => ({
                  minHeight: minTapTarget,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space.sm,
                  paddingVertical: space.xs,
                  paddingHorizontal: space.xs,
                  borderBottomWidth: stroke.hairline,
                  borderBottomColor: colors.line,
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
                {logged ? <CheckIcon small color="logged" /> : null}
              </Pressable>
            );
          }}
        />
      </View>
      <View style={{ gap: space.xs, paddingTop: space.sm, paddingBottom: insets.bottom + space.lg }}>
        <Button kind="plain" label="Cancel" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}
