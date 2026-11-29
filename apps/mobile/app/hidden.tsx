import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';
import type { HiddenUser } from '@app/shared';
import { NetworkFailure } from '../src/data/api/ApiClient';
import { useServices, useSession } from '../src/data/services';
import { listHidden, unhideUser } from '../src/feed/feedApi';
import { space, stroke, useTheme } from '../src/theme';
import { BackButton } from '../src/ui/BackButton';
import { Button } from '../src/ui/Button';
import { Screen } from '../src/ui/Screen';
import { ScreenHeader } from '../src/ui/ScreenHeader';
import { Text } from '../src/ui/Text';

/** People you've hidden from your feed (D-20), each with Show again. */
export default function HiddenScreen() {
  const services = useServices();
  const session = useSession();
  const { colors } = useTheme();
  const [items, setItems] = useState<HiddenUser[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (after?: string) => {
      if (!services.api || !session) return;
      try {
        const page = await listHidden(services.api, after);
        setItems((was) => (after && was ? [...was, ...page.items] : page.items));
        setCursor(page.nextCursor);
        setError(null);
      } catch (e) {
        setError(e instanceof NetworkFailure ? "Couldn't load this list. Check your connection and try again." : "Couldn't load this list. Try again.");
      }
    },
    [services.api, session],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const show = async (userId: string) => {
    if (!services.api) return;
    try {
      await unhideUser(services.api, userId);
      setItems((was) => (was ?? []).filter((h) => h.user.id !== userId));
    } catch {
      setError("Couldn't change that. Try again.");
    }
  };

  return (
    <Screen>
      <View style={{ paddingTop: space.xs }}>
        <BackButton />
      </View>
      <ScreenHeader title="Hidden from your feed" small />
      {!session ? (
        <Text variant="bodySmall" color="textMuted" style={{ paddingTop: space.md }}>
          Sign in to see who you've hidden from your feed.
        </Text>
      ) : null}
      {error ? (
        <View style={{ gap: space.xs, paddingTop: space.sm }}>
          <Text variant="bodySmall" accessibilityLiveRegion="polite">
            {error}
          </Text>
          <Button kind="outline" compact label="Try again" onPress={() => void load()} />
        </View>
      ) : null}
      <FlatList
        data={items ?? []}
        keyExtractor={(h) => h.user.id}
        onEndReached={() => cursor && void load(cursor)}
        ListEmptyComponent={
          items ? (
            <Text variant="bodySmall" color="textMuted" style={{ paddingTop: space.md }}>
              You haven't hidden anyone.
            </Text>
          ) : session && !error ? (
            <ActivityIndicator color={colors.textMuted} style={{ paddingTop: space.lg }} />
          ) : undefined
        }
        renderItem={({ item }) => (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: space.sm,
              paddingVertical: space.xs,
              borderBottomWidth: stroke.hairline,
              borderBottomColor: colors.line,
            }}
          >
            <Text variant="body" numberOfLines={1} style={{ flex: 1 }}>
              {item.user.displayName}
            </Text>
            <Button kind="plain" label="Show again" compact onPress={() => void show(item.user.id)} />
          </View>
        )}
      />
    </Screen>
  );
}
