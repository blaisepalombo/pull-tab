import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SignInButtons } from '../src/auth/SignInButtons';
import { completion } from '../src/collection/filters';
import { useCatalog, useCollection, useServices, useSession, useSessionEnd } from '../src/data/services';
import { formatPercent } from '../src/format/format';
import { DEMO_LOGGING } from '../src/log/logDrink';
import { space } from '../src/theme';
import { Button } from '../src/ui/Button';
import { RuledTable } from '../src/ui/RuledTable';
import { Screen } from '../src/ui/Screen';
import { averageRating } from '../src/data/collection/ratings';
import { ReminderToggle } from '../src/reminders/ReminderToggle';
import { BackButton } from '../src/ui/BackButton';
import { LinkRow } from '../src/ui/LinkRow';
import { ScreenHeader } from '../src/ui/ScreenHeader';
import { Text } from '../src/ui/Text';

const REGION = 'US';
/** Drinks the demo collection fills in, with how many days ago each was logged. */
const DEMO_COLLECTION: [catalogNumber: number, daysAgo: number][] = [
  [88, 40], [156, 33], [207, 30], [391, 21], [412, 9], [533, 6], [117, 5], [420, 3], [547, 2], [612, 1],
];

/** Profile, opened from the avatar on each tab (D-29). Collection totals only, never consumption (D-12). */
export default function ProfileScreen() {
  const services = useServices();
  const router = useRouter();
  const session = useSession();
  const ended = useSessionEnd();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const catalog = useCatalog();
  const collection = useCollection();
  const { entries } = collection;

  const drinks = catalog.drinksInRegion(REGION);
  const { logged, total } = completion(drinks, entries);
  // Drinks you've rated at least once: describes the collection, not how much you drank (D-12).
  const rated = [...entries.keys()].filter((id) => averageRating(collection, id) !== null).length;
  const brandsStarted = new Set(drinks.filter((d) => entries.has(d.id)).map((d) => d.brandId)).size;

  const loadDemo = async () => {
    const now = Date.now();
    // The seed's picks when they exist; otherwise every other drink of whatever catalog is loaded.
    const picks = DEMO_COLLECTION.map(([no, daysAgo]) => [drinks.find((d) => d.catalogNumber === no), daysAgo] as const).filter(([d]) => d);
    const chosen = picks.length > 0 ? picks : drinks.filter((_, i) => i % 2 === 0).map((d, i) => [d, i + 1] as const);
    for (const [drink, daysAgo] of chosen) {
      const variant = drink && (catalog.variantsFor(drink.id).find((v) => v.packCount === 1) ?? catalog.variantsFor(drink.id)[0]);
      if (!drink || !variant) continue;
      const seenAt = new Date(now - daysAgo * 86400000).toISOString();
      await services.collection.log({ drinkId: drink.id, gtin: variant.gtin, seenAt });
    }
    router.navigate('/collection');
  };

  return (
    <Screen>
      <BackButton />
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingTop: space.xs, paddingBottom: space.xl }}>
        <ScreenHeader title="Profile" />
        {session ? (
          <>
            <View style={{ gap: space.xxs }}>
              <Text variant="title">{session.user.displayName}</Text>
              <Text variant="bodySmall" color="textMuted">
                Signed in with {session.user.hasApple ? 'Apple' : 'Google'}
              </Text>
            </View>
            <RuledTable
              rows={[
                { label: 'Collection', value: `${logged} / ${total} collected` },
                { label: 'Complete', value: formatPercent(logged, total) },
                { label: 'Brands', value: `${brandsStarted} started` },
                { label: 'Rated', value: `${rated} of ${logged}` },
              ]}
            />
            <ReminderToggle />
            {DEMO_LOGGING ? (
              <Button kind="outline" label="Load demo collection" onPress={() => void loadDemo()} />
            ) : null}
            {confirmSignOut ? (
              <View style={{ gap: space.xs }}>
                <Text variant="bodySmall" accessibilityLiveRegion="polite">
                  Some logs haven't been sent yet. They're kept on this phone and sent the next time you sign in with this account.
                </Text>
                <Button kind="outline" label="Sign out anyway" onPress={() => void services.auth.signOut().finally(() => setConfirmSignOut(false))} />
                <Button kind="plain" label="Stay signed in" onPress={() => setConfirmSignOut(false)} />
              </View>
            ) : (
              <Button
                kind="plain"
                label="Sign out"
                onPress={() => (services.collection.hasUnsent() ? setConfirmSignOut(true) : void services.auth.signOut())}
              />
            )}
          </>
        ) : (
          <>
            <View style={{ gap: space.xs }}>
              <Text variant="body">{ended === 'expired' ? "You've been signed out." : "You're browsing as a guest."}</Text>
              <Text variant="bodySmall" color="textMuted">
                {ended === 'expired'
                  ? 'Your collection and anything not yet sent are saved for this account. Sign in again to see them.'
                  : 'Sign in to log drinks, rate them and keep notes. The whole catalog stays open without an account.'}
              </Text>
            </View>
            <SignInButtons />
          </>
        )}
        {session && services.api ? <LinkRow label="Hidden from your feed" onPress={() => router.push('/hidden')} /> : null}
        <LinkRow label="About & credits" onPress={() => router.push('/about')} />
        <Text variant="caption" color="textMuted">
          Unofficial. Not affiliated with any brand.
        </Text>
      </ScrollView>
    </Screen>
  );
}
