import { useState } from 'react';
import { View } from 'react-native';
import { syncNow, useCatalog, useConnection, useServices } from '../data/services';
import { space } from '../theme';
import { Button } from '../ui/Button';
import { Text } from '../ui/Text';

/**
 * The catalog isn't on this phone yet (first launch without a connection) or is still
 * downloading (principle 9). Once it has downloaded, it works offline (D-11).
 */
export function CatalogEmpty() {
  const services = useServices();
  const catalog = useCatalog();
  const connection = useConnection();
  const [retrying, setRetrying] = useState(false);

  const loading = !catalog.ready || retrying;
  const reason =
    connection === 'offline'
      ? "You're offline. The catalog downloads the first time you're connected, then works without a connection."
      : "Can't reach Pull Tab right now, so the catalog hasn't downloaded yet.";

  return (
    // Rendered inside the Collection grid, which already applies the gutter.
    <View style={{ paddingVertical: space.xl, gap: space.sm, alignItems: 'flex-start' }}>
      <Text variant="title">
        {loading ? 'Downloading the catalog…' : catalog.syncFailed ? 'The catalog isn’t on this phone yet' : 'No drinks in the catalog yet'}
      </Text>
      {loading ? null : (
        <>
          <Text variant="body" color="textMuted">
            {catalog.syncFailed ? reason : 'Drinks appear here once the catalog has been loaded on the server.'}
          </Text>
          <Button
            kind="outline"
            label="Try again"
            onPress={() => {
              setRetrying(true);
              void syncNow(services).finally(() => setRetrying(false));
            }}
          />
        </>
      )}
    </View>
  );
}
