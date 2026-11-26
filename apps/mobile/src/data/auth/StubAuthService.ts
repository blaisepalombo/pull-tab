import type { AuthProvider, Me } from '@app/shared/types';
import { Emitter } from '../storage';
import type { AuthService, Session } from './AuthService';
import type { TokenStore } from './TokenStore';

/**
 * Stand-in until the API's sign-in lands (milestone 1). It signs in an invented
 * demo user per provider without contacting Google or Apple, so each provider keeps
 * its own demo collection.
 */
export class StubAuthService extends Emitter implements AuthService {
  private session: Session | null = null;

  constructor(
    private readonly store: TokenStore,
    private readonly available: AuthProvider[],
    private readonly now: () => Date = () => new Date(),
  ) {
    super();
  }

  getSnapshot = (): Session | null => this.session;

  providers(): AuthProvider[] {
    return this.available;
  }

  /** The stub never expires. */
  getEndedReason = (): null => null;

  async restore(): Promise<void> {
    const raw = await this.store.get();
    if (!raw) return;
    try {
      const session = JSON.parse(raw) as Partial<Session> | null;
      if (!session || typeof session.user?.id !== 'string' || !session.tokens) throw new Error('Saved session has the wrong shape');
      this.set(session as Session);
    } catch {
      await this.store.clear();
    }
  }

  async signIn(provider: AuthProvider): Promise<Session> {
    if (!this.available.includes(provider)) throw new Error(`Sign-in with ${provider} is not available here.`);
    const user: Me = {
      id: `demo-user-${provider}`,
      displayName: 'Demo user',
      avatarUrl: null,
      region: 'US',
      shareLogs: false,
      createdAt: this.now().toISOString(),
      hasGoogle: provider === 'google',
      hasApple: provider === 'apple',
    };
    const session: Session = {
      user,
      tokens: { accessToken: 'stub-access', expiresIn: 900, refreshToken: 'stub-refresh' },
    };
    await this.store.set(JSON.stringify(session));
    this.set(session);
    return session;
  }

  async signOut(): Promise<void> {
    await this.store.clear();
    this.set(null);
  }

  private set(session: Session | null): void {
    this.session = session;
    this.emit();
  }
}
