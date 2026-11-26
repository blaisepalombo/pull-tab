import { useState } from 'react';
import { View } from 'react-native';
import type { AuthProvider } from '@app/shared/types';
import type { Session } from '../data/auth/AuthService';
import { ApiFailure, NetworkFailure } from '../data/api/ApiClient';
import { useConnection, useServices } from '../data/services';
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
  const connection = useConnection();
  const [busy, setBusy] = useState<AuthProvider | null>(null);
  const [error, setError] = useState<string | null>(null);

  const signIn = async (provider: AuthProvider) => {
    if (busy) return;
    setBusy(provider);
    setError(null);
    try {
      const session = await auth.signIn(provider);
      onSignedIn?.(session);
    } catch (e) {
      setError(signInError(e, connection === 'offline'));
    } finally {
      setBusy(null);
    }
  };

  const providers = auth.providers();
  if (providers.length === 0) {
    return (
      <Text variant="bodySmall" color="textMuted">
        Sign-in isn't set up in this build yet. The catalog still works without an account.
      </Text>
    );
  }

  return (
    <View style={{ gap: space.xs }}>
      {providers.map((p) => (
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

function signInError(e: unknown, offline: boolean): string {
  if (e instanceof NetworkFailure) {
    return offline ? "You're offline. Connect and try again." : "Pull Tab isn't responding. Try again in a few minutes.";
  }
  if (e instanceof ApiFailure && e.code === 'invalid_id_token') return 'That sign-in was refused. Try again, or use the other option.';
  if (e instanceof ApiFailure && e.code === 'rate_limited') return 'Too many tries. Wait a minute and try again.';
  return "Couldn't sign in. Try again.";
}
