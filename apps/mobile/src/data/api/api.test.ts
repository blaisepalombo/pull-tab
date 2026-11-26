import type { Me, TokenPair } from '@app/shared/types';
import { readConfig } from '../../config';
import { ApiAuthService, devIdTokenSource } from '../auth/ApiAuthService';
import { memoryTokenStore } from '../auth/TokenStore';
import { ApiCatalogSource } from '../catalog/ApiCatalogSource';
import { CatalogStore } from '../catalog/CatalogStore';
import { demoCatalog } from '../seed/demoCatalog';
import { memoryStorage } from '../storage';
import { ApiClient, ApiFailure, NetworkFailure, SessionExpired } from './ApiClient';
import { fakeFetch } from './fakeFetch';

const BASE = 'http://192.168.1.20:8787';
const me: Me = {
  id: 'u1',
  displayName: 'Dev user',
  avatarUrl: null,
  region: 'US',
  shareLogs: false,
  createdAt: '2026-11-25T00:00:00Z',
  hasGoogle: true,
  hasApple: false,
};
const pair = (n: number): TokenPair => ({ accessToken: `access-${n}`, expiresIn: 900, refreshToken: `refresh-${n}` });

describe('readConfig', () => {
  it('reads the API address and dev token, and runs on the seed without an address', () => {
    expect(readConfig({ EXPO_PUBLIC_API_URL: `${BASE}/`, EXPO_PUBLIC_DEV_ID_TOKEN: 'tok' })).toEqual({ apiBaseUrl: BASE, devIdToken: 'tok' });
    expect(readConfig({})).toEqual({ apiBaseUrl: null, devIdToken: null });
    expect(() => readConfig({ EXPO_PUBLIC_API_URL: 'not a url' })).toThrow();
  });
});

describe('ApiClient', () => {
  it('turns error bodies into ApiFailure and no answer into NetworkFailure, and reports reachability', async () => {
    const seen: boolean[] = [];
    const { fetch } = fakeFetch({
      'GET /bad': () => ({ status: 409, body: { error: { code: 'resync_required', message: 'rebuilt' } } }),
      'GET /down': () => 'network-error',
      'GET /broken': () => ({ status: 503 }),
    });
    const api = new ApiClient(BASE, fetch, (r) => seen.push(r));
    await expect(api.request('GET', '/bad')).rejects.toMatchObject({ status: 409, code: 'resync_required' });
    await expect(api.request('GET', '/down')).rejects.toBeInstanceOf(NetworkFailure);
    await expect(api.request('GET', '/broken')).rejects.toBeInstanceOf(NetworkFailure);
    expect(seen).toEqual([true, false, false]);
  });
});

function authSetup(routes: Parameters<typeof fakeFetch>[0], now = () => 1_000_000) {
  const { fetch, calls } = fakeFetch(routes);
  const api = new ApiClient(BASE, fetch);
  const store = memoryTokenStore();
  const auth = new ApiAuthService(api, store, devIdTokenSource('dev-id-token'), now);
  return { api, auth, store, calls };
}

describe('ApiAuthService', () => {
  it('signs in with the dev ID token and keeps the session in the token store', async () => {
    const { auth, store, calls } = authSetup({ 'POST /auth/sign-in': () => ({ status: 200, body: { ...pair(1), user: me, isNewUser: true } }) });
    const session = await auth.signIn('google');
    expect(calls[0]?.body).toEqual({ provider: 'google', idToken: 'dev-id-token' });
    expect(session.user.id).toBe('u1');
    expect(JSON.parse((await store.get())!).tokens.refreshToken).toBe('refresh-1');
  });

  it('refreshes once on a 401 and retries with the new token', async () => {
    let refreshes = 0;
    const { api, auth, calls } = authSetup({
      'POST /auth/sign-in': () => ({ status: 200, body: { ...pair(1), user: me, isNewUser: false } }),
      'POST /auth/refresh': () => ({ status: 200, body: pair(++refreshes + 1) }),
      'GET /me': (c) => (c.auth === 'access-2' ? { status: 200, body: me } : { status: 401, body: { error: { code: 'unauthorized', message: 'x' } } }),
    });
    await auth.signIn('google');
    await expect(api.request('GET', '/me', { auth: true })).resolves.toMatchObject({ id: 'u1' });
    expect(refreshes).toBe(1);
    expect(calls.find((c) => c.path === '/auth/refresh')?.body).toEqual({ refreshToken: 'refresh-1' });
  });

  it('makes concurrent refreshes share one request (D-24 reuse detection)', async () => {
    let refreshes = 0;
    let clock = 1_000_000;
    const { auth } = authSetup(
      {
        'POST /auth/sign-in': () => ({ status: 200, body: { ...pair(1), user: me, isNewUser: false } }),
        'POST /auth/refresh': () => ({ status: 200, body: pair(++refreshes + 1) }),
      },
      () => clock,
    );
    await auth.signIn('google');
    clock += 901_000; // the access token has expired
    const tokens = await Promise.all([auth.accessToken(), auth.accessToken(), auth.refresh()]);
    expect(refreshes).toBe(1);
    expect(new Set(tokens)).toEqual(new Set(['access-2']));
  });

  it('ends the session when the refresh token is refused, and says why', async () => {
    const { api, auth, store } = authSetup({
      'POST /auth/sign-in': () => ({ status: 200, body: { ...pair(1), user: me, isNewUser: false } }),
      'POST /auth/refresh': () => ({ status: 401, body: { error: { code: 'refresh_token_reused', message: 'x' } } }),
      'GET /me': () => ({ status: 401, body: { error: { code: 'unauthorized', message: 'x' } } }),
    });
    await auth.signIn('google');
    await expect(api.request('GET', '/me', { auth: true })).rejects.toBeInstanceOf(SessionExpired);
    expect(auth.getSnapshot()).toBeNull();
    expect(auth.getEndedReason()).toBe('expired');
    expect(await store.get()).toBeNull();
  });

  it('keeps the session when a refresh fails only because the server is unreachable', async () => {
    let clock = 1_000_000;
    const { auth } = authSetup(
      {
        'POST /auth/sign-in': () => ({ status: 200, body: { ...pair(1), user: me, isNewUser: false } }),
        'POST /auth/refresh': () => 'network-error',
      },
      () => clock,
    );
    await auth.signIn('google');
    clock += 901_000;
    await expect(auth.accessToken()).rejects.toBeInstanceOf(NetworkFailure);
    expect(auth.getSnapshot()?.user.id).toBe('u1');
    expect(auth.getEndedReason()).toBeNull();
  });

  it('does not bring a session back when the user signs out during a refresh', async () => {
    let clock = 1_000_000;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const { fetch } = fakeFetch({
      'POST /auth/sign-in': () => ({ status: 200, body: { ...pair(1), user: me, isNewUser: false } }),
      'POST /auth/refresh': () => ({ status: 200, body: pair(2) }),
      'POST /auth/sign-out': () => ({ status: 204 }),
    });
    const slowFetch: typeof fetch = async (input, init) => {
      if (input.includes('/auth/refresh')) await gate;
      return fetch(input, init);
    };
    const auth = new ApiAuthService(new ApiClient(BASE, slowFetch), memoryTokenStore(), devIdTokenSource('dev'), () => clock);
    await auth.signIn('google');
    clock += 901_000;
    const refreshing = auth.accessToken();
    await auth.signOut();
    release();
    await expect(refreshing).rejects.toBeInstanceOf(SessionExpired);
    expect(auth.getSnapshot()).toBeNull();
    expect(auth.getEndedReason()).toBeNull();
  });

  it('ignores a /me answer for a user who is no longer signed in', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const other: Me = { ...me, id: 'u2', displayName: 'Other' };
    const { fetch } = fakeFetch({
      'GET /me': () => ({ status: 200, body: me }),
      'POST /auth/sign-in': () => ({ status: 200, body: { ...pair(9), user: other, isNewUser: false } }),
    });
    const slowFetch: typeof fetch = async (input, init) => {
      if (input.endsWith('/me')) await gate;
      return fetch(input, init);
    };
    const store = memoryTokenStore();
    await store.set(JSON.stringify({ user: me, tokens: pair(1), accessExpiresAt: Date.now() + 600_000 }));
    const auth = new ApiAuthService(new ApiClient(BASE, slowFetch), store, devIdTokenSource('dev'));
    await auth.restore(); // starts /me for u1 in the background
    await auth.signIn('google'); // u2 signs in meanwhile
    release();
    await new Promise((r) => setTimeout(r, 0));
    expect(auth.getSnapshot()?.user.id).toBe('u2');
  });

  it('restores a saved session and drops a saved stub session', async () => {
    const store = memoryTokenStore();
    await store.set(JSON.stringify({ user: me, tokens: pair(1) })); // stub shape: no expiry
    const { fetch } = fakeFetch({});
    const auth = new ApiAuthService(new ApiClient(BASE, fetch), store, devIdTokenSource(null));
    await auth.restore();
    expect(auth.getSnapshot()).toBeNull();
    expect(auth.providers()).toEqual([]);
    await expect(auth.signIn('google')).rejects.toThrow(/dev sign-in token/);
  });

  it('signs out on the phone even when the server is unreachable', async () => {
    const { auth } = authSetup({
      'POST /auth/sign-in': () => ({ status: 200, body: { ...pair(1), user: me, isNewUser: false } }),
      'POST /auth/sign-out': () => 'network-error',
    });
    await auth.signIn('google');
    await auth.signOut();
    expect(auth.getSnapshot()).toBeNull();
    expect(auth.getEndedReason()).toBeNull();
  });
});

describe('ApiCatalogSource + CatalogStore', () => {
  const empty = { brandIds: [], drinkIds: [], gtins: [] };
  const page = (drinks: typeof demoCatalog.drinks, cursor: string, hasMore: boolean) => ({
    brands: demoCatalog.brands,
    drinks,
    variants: demoCatalog.variants.filter((v) => drinks.some((d) => d.id === v.drinkId)),
    removed: empty,
    cursor,
    hasMore,
  });

  it('pages with the cursor, then asks only for changes', async () => {
    const { fetch, calls } = fakeFetch({
      'GET /catalog/sync': (c) => {
        const since = c.query.get('since');
        if (!since) return { status: 200, body: page(demoCatalog.drinks.slice(0, 10), 'c1', true) };
        if (since === 'c1') return { status: 200, body: page(demoCatalog.drinks.slice(10), 'c2', false) };
        return { status: 200, body: { ...page([], 'c2', false), brands: [] } };
      },
    });
    const source = new ApiCatalogSource(new ApiClient(BASE, fetch));
    const storage = memoryStorage();
    const store = new CatalogStore(storage, source.key);
    await store.syncAll(source);
    expect(store.getSnapshot().drinks).toHaveLength(demoCatalog.drinks.length);

    const restarted = new CatalogStore(storage, source.key);
    await restarted.load();
    expect(restarted.getSnapshot().ready).toBe(true);
    await restarted.syncAll(source);
    expect(calls.map((c) => c.query.get('since'))).toEqual([null, 'c1', 'c2']);
  });

  it('drops the stored catalog and starts over on 409 resync_required', async () => {
    let rebuilt = false;
    const { fetch } = fakeFetch({
      'GET /catalog/sync': (c) => {
        if (c.query.get('since') === 'stale') {
          rebuilt = true;
          return { status: 409, body: { error: { code: 'resync_required', message: 'rebuilt' } } };
        }
        return { status: 200, body: page(demoCatalog.drinks.slice(0, 3), 'fresh', false) };
      },
    });
    const source = new ApiCatalogSource(new ApiClient(BASE, fetch));
    const storage = memoryStorage({
      [`catalog:v1:${source.key}`]: JSON.stringify({ brands: [], drinks: demoCatalog.drinks, variants: [], cursor: 'stale' }),
    });
    const store = new CatalogStore(storage, source.key);
    await store.load();
    await store.syncAll(source);
    expect(rebuilt).toBe(true);
    expect(store.getSnapshot().drinks).toHaveLength(3);
  });

  it('keeps the stored catalog and marks the sync failed when offline (D-11)', async () => {
    const { fetch } = fakeFetch({ 'GET /catalog/sync': () => 'network-error' });
    const source = new ApiCatalogSource(new ApiClient(BASE, fetch));
    const storage = memoryStorage({
      [`catalog:v1:${source.key}`]: JSON.stringify({ brands: demoCatalog.brands, drinks: demoCatalog.drinks, variants: [], cursor: 'c2' }),
    });
    const store = new CatalogStore(storage, source.key);
    await store.load();
    await expect(store.syncAll(source)).rejects.toBeInstanceOf(NetworkFailure);
    expect(store.getSnapshot()).toMatchObject({ ready: true, syncFailed: true });
    expect(store.getSnapshot().drinks).toHaveLength(demoCatalog.drinks.length);
  });

  it('never mixes the seed catalog with an API catalog in storage', () => {
    expect(new ApiCatalogSource(new ApiClient(BASE)).key).not.toBe('seed');
  });
});

describe('ApiFailure', () => {
  it('keeps the server error code', () => {
    expect(new ApiFailure(404, 'unknown_barcode', 'x').code).toBe('unknown_barcode');
  });
});
