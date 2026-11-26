import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useCatalog, useCollection, useConnection, useServices, useSession, useSessionEnd, useSync } from '../data/services';
import { space } from '../theme';
import { Button } from './Button';
import { Text } from './Text';

/**
 * One quiet line about the connection (principle 9). Offline is a normal state: muted text,
 * no color, no alarm, and never a count of logs (D-12). It only appears when something is
 * different from "all sent, online".
 */
export function StatusLine() {
  const router = useRouter();
  const { mode, collection, sync: syncer } = useServices();
  const catalog = useCatalog();
  const connection = useConnection();
  const sync = useSync();
  const session = useSession();
  const ended = useSessionEnd();
  useCollection(); // re-render when the queue changes
  if (mode === 'seed') return null;

  if (!session && ended === 'expired') {
    return (
      <Line text="You've been signed out. Your collection and anything not yet sent are saved for this account. Sign in to see them.">
        <Button kind="plain" label="Sign in" onPress={() => router.push('/sign-in')} />
      </Line>
    );
  }

  if (sync.refused.length > 0) {
    const names = sync.refused.map((id) => catalog.drink(id)?.flavor).filter(Boolean);
    const what = names.length === 1 ? names[0] : names.length > 1 ? 'Some drinks' : 'A drink';
    return (
      <Line text={`${what} couldn't be logged and ${names.length > 1 ? 'were' : 'was'} removed from your collection.`}>
        <Button kind="plain" label="OK" onPress={() => syncer?.clearRefused()} />
      </Line>
    );
  }

  // With nothing downloaded yet, the empty-catalog screen explains instead (CatalogEmpty).
  if (catalog.drinks.length === 0) return null;

  const unsent = collection.hasUnsent();
  if (connection === 'offline') {
    return <Line text={unsent ? "Offline. Logs are saved on this phone and sent when you're back online." : 'Offline. Showing the catalog saved on this phone.'} />;
  }
  if (connection === 'serverDown') {
    return <Line text={unsent ? "Can't reach Pull Tab right now. Logs are saved and will be sent later." : "Can't reach Pull Tab right now. Showing what's saved on this phone."} />;
  }
  if (session && unsent && sync.state !== 'syncing') return <Line text="Some logs are waiting to send." />;
  return null;
}

function Line({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: space.xs }}>
      <Text variant="bodySmall" color="textMuted" style={{ flexShrink: 1 }}>
        {text}
      </Text>
      {children}
    </View>
  );
}
