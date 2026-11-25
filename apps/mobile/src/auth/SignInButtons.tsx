import { useState } from 'react';
import { View } from 'react-native';
import type { AuthProvider } from '@app/shared/types';
import type { Session } from '../data/auth/AuthService';
import { useServices } from '../data/services';
import { space } from '../theme';
import { Button } from '../ui/Button';
import { Text } from '../ui/Text';

const LABEL: Record<AuthProvider, string> = {
  apple: 'Continue with Apple',
  google: 'Continue with Google',
};

/** The provider buttons (D-06), wired to the auth service. */
export function SignInButtons({ onSignedIn }: { onSignedIn?: (session: Session) => void }) {
  const { auth } = useServices();
  const [busy, setBusy] = useState<AuthProvider | null>(null);
  const [error, setError] = useState<string | null>(null);

  const signIn = async (provider: AuthProvider) => {
    if (busy) return;
    setBusy(provider);
    setError(null);
    try {
      const session = await auth.signIn(provider);
      onSignedIn?.(session);
    } catch {
      setError("Couldn't sign in. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ gap: space.xs }}>
      {auth.providers().map((p) => (
        <Button key={p} kind="outline" label={busy === p ? 'Signing in…' : LABEL[p]} disabled={busy !== null} onPress={() => void signIn(p)} />
      ))}
      {error ? (
        <Text variant="bodySmall" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
