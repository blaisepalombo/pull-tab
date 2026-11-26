import type { AuthProvider, Me, TokenPair } from '@app/shared/types';

export interface Session {
  user: Me;
  tokens: TokenPair;
}

/** Why the last session ended without the user signing out. Shown once, then cleared. */
export type SessionEnd = 'expired' | null;

/**
 * Sign-in (D-06). Guests browse without a session; sign-in is asked for the first
 * time they log a drink. The real implementation gets a Google or Apple ID token on
 * the device and exchanges it at `POST /auth/sign-in`.
 */
export interface AuthService {
  getSnapshot(): Session | null;
  subscribe(fn: () => void): () => void;
  /** Restores a saved session on launch. */
  restore(): Promise<void>;
  signIn(provider: AuthProvider): Promise<Session>;
  signOut(): Promise<void>;
  /** Which providers this device can offer (Apple only on iOS, both on web for review). */
  providers(): AuthProvider[];
  /** Set when the server ended the session (refresh rejected), until the user signs in again. */
  getEndedReason(): SessionEnd;
}
