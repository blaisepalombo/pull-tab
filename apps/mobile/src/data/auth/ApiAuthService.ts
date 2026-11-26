import type { AuthProvider, Me, SignInResponse, TokenPair } from '@app/shared/types';
import { ApiFailure, NetworkFailure, SessionExpired, type ApiClient, type TokenSource } from '../api/ApiClient';
import { Emitter } from '../storage';
import type { AuthService, Session, SessionEnd } from './AuthService';
import type { TokenStore } from './TokenStore';

/** Where the provider ID token comes from. Native Google/Apple sign-in replaces the dev source (#10). */
export interface IdTokenSource {
  providers(): AuthProvider[];
  idToken(provider: AuthProvider): Promise<string>;
}

/** Local dev: the token written by `npm run dev:phone:setup -w @app/api`, accepted only by the dev API. */
export function devIdTokenSource(token: string | null): IdTokenSource {
  return {
    providers: () => (token ? ['google'] : []),
    idToken: async () => {
      if (!token) throw new Error('No dev sign-in token. Run `npm run dev:phone:setup -w @app/api`.');
      return token;
    },
  };
}

interface Stored extends Session {
  /** Epoch ms when the access token stops working. */
  accessExpiresAt: number;
}

/** Refresh a little early so a request doesn't race the expiry. */
const EXPIRY_MARGIN_MS = 30_000;

/**
 * Sign-in against the API (D-06, D-24): exchanges the provider ID token at /auth/sign-in, keeps
 * the token pair in secure-store, refreshes on expiry or a 401 (one refresh at a time, since a
 * reused refresh token revokes the whole session), and loads /me.
 */
export class ApiAuthService extends Emitter implements AuthService, TokenSource {
  private stored: Stored | null = null;
  private ended: SessionEnd = null;
  private refreshing: Promise<string> | null = null;

  constructor(
    private readonly api: ApiClient,
    private readonly store: TokenStore,
    private readonly ids: IdTokenSource,
    private readonly now: () => number = () => Date.now(),
  ) {
    super();
    api.useTokens(this);
  }

  getSnapshot = (): Session | null => this.stored;
  getEndedReason = (): SessionEnd => this.ended;

  providers(): AuthProvider[] {
    return this.ids.providers();
  }

  async restore(): Promise<void> {
    const raw = await this.store.get();
    if (!raw) return;
    const saved = parseStored(raw);
    if (!saved) {
      await this.store.clear();
      return;
    }
    this.set(saved);
    // Freshen the profile in the background; offline keeps the saved one.
    void this.loadMe().catch(() => undefined);
  }

  async signIn(provider: AuthProvider): Promise<Session> {
    const idToken = await this.ids.idToken(provider);
    const res = await this.api.request<SignInResponse>('POST', '/auth/sign-in', { body: { provider, idToken } });
    this.ended = null;
    await this.save({ user: res.user, tokens: pick(res), accessExpiresAt: this.expiresAt(res) });
    return this.stored!;
  }

  async signOut(): Promise<void> {
    const refreshToken = this.stored?.tokens.refreshToken;
    this.ended = null;
    await this.clear();
    // Best effort: revoking server-side shouldn't block signing out on the phone.
    if (refreshToken) void this.api.request('POST', '/auth/sign-out', { body: { refreshToken } }).catch(() => undefined);
  }

  async accessToken(): Promise<string | null> {
    if (!this.stored) return null;
    if (this.now() < this.stored.accessExpiresAt - EXPIRY_MARGIN_MS) return this.stored.tokens.accessToken;
    return this.refresh();
  }

  refresh(): Promise<string> {
    this.refreshing ??= this.doRefresh().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private async doRefresh(): Promise<string> {
    const current = this.stored;
    if (!current) throw new SessionExpired('Not signed in.');
    let pair: TokenPair;
    try {
      pair = await this.api.request<TokenPair>('POST', '/auth/refresh', { body: { refreshToken: current.tokens.refreshToken } });
    } catch (e) {
      if (e instanceof NetworkFailure) throw e;
      if (e instanceof ApiFailure && e.status === 429) throw new NetworkFailure('Rate limited');
      // Rejected (expired, revoked or reused): the session is over, unless the user already
      // signed out or someone else signed in meanwhile. Saved logs stay queued.
      if (this.stored === current) {
        this.ended = 'expired';
        await this.clear();
      }
      throw new SessionExpired('The session ended.');
    }
    // Signed out or switched users while the request was out: don't bring this session back.
    if (this.stored !== current) throw new SessionExpired('The session changed.');
    // Save before use: the old refresh token is now spent.
    await this.save({ ...current, tokens: pick(pair), accessExpiresAt: this.expiresAt(pair) });
    return pair.accessToken;
  }

  private async loadMe(): Promise<void> {
    const me = await this.api.request<Me>('GET', '/me', { auth: true });
    // Only update the session it was fetched for.
    if (this.stored?.user.id === me.id) await this.save({ ...this.stored, user: me });
  }

  private expiresAt(pair: TokenPair): number {
    return this.now() + pair.expiresIn * 1000;
  }

  private async save(next: Stored): Promise<void> {
    await this.store.set(JSON.stringify(next));
    this.set(next);
  }

  private async clear(): Promise<void> {
    await this.store.clear();
    this.set(null);
  }

  private set(next: Stored | null): void {
    this.stored = next;
    this.emit();
  }
}

function pick(p: TokenPair): TokenPair {
  return { accessToken: p.accessToken, expiresIn: p.expiresIn, refreshToken: p.refreshToken };
}

function parseStored(raw: string): Stored | null {
  try {
    const s = JSON.parse(raw) as Partial<Stored> | null;
    if (!s || typeof s.user?.id !== 'string' || typeof s.tokens?.refreshToken !== 'string' || typeof s.accessExpiresAt !== 'number') return null;
    return s as Stored;
  } catch {
    return null;
  }
}
