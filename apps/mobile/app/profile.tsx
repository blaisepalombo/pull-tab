import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SignInButtons } from '../src/auth/SignInButtons';
import { completion } from '../src/collection/filters';
import { useCatalog, useCollection, useServices, useSession } from '../src/data/services';
import { demoDrinkId } from '../src/data/seed/demoCatalog';
import { formatPercent } from '../src/format/format';
import { DEMO_LOGGING } from '../src/log/logDrink';
import { space } from '../src/theme';
import { Button } from '../src/ui/Button';
import { RuledTable } from '../src/ui/RuledTable';
import { Screen } from '../src/ui/Screen';
import { BackButton } from '../src/ui/BackButton';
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
  const catalog = useCatalog();
  const { entries } = useCollection();

  const drinks = catalog.drinksInRegion(REGION);
  const { logged, total } = completion(drinks, entries);
  const rated = [...entries.values()].filter((e) => e.rating !== null).length;
  const brandsStarted = new Set(drinks.filter((d) => entries.has(d.id)).map((d) => d.brandId)).size;

  const loadDemo = async () => {
    const now = Date.now();
    for (const [no, daysAgo] of DEMO_COLLECTION) {
      const id = demoDrinkId(no);
      const variant = catalog.variantsFor(id)[0];
      if (!variant) continue;
      const seenAt = new Date(now - daysAgo * 86400000).toISOString();
      await services.collection.log({ drinkId: id, gtin: variant.gtin, seenAt });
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
            {DEMO_LOGGING ? (
              <Button kind="outline" label="Load demo collection" onPress={() => void loadDemo()} />
            ) : null}
            <Button kind="plain" label="Sign out" onPress={() => void services.auth.signOut()} />
          </>
        ) : (
          <>
            <View style={{ gap: space.xs }}>
              <Text variant="body">You're browsing as a guest.</Text>
              <Text variant="bodySmall" color="textMuted">
                Sign in to log drinks, rate them and keep notes. The whole catalog stays open without an account.
              </Text>
            </View>
            <SignInButtons />
          </>
        )}
        {__DEV__ ? <Button kind="plain" label="Type specimens" onPress={() => router.push('/type-specimens')} /> : null}
        <Text variant="caption" color="textMuted">
          Unofficial. Not affiliated with any brand.
        </Text>
      </ScrollView>
    </Screen>
  );
}
