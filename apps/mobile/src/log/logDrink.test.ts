import { StubAuthService } from '../data/auth/StubAuthService';
import { memoryTokenStore } from '../data/auth/TokenStore';
import { CatalogStore } from '../data/catalog/CatalogStore';
import { SeedCatalogSource } from '../data/catalog/SeedCatalogSource';
import { CollectionStore } from '../data/collection/CollectionStore';
import { demoDrinkId } from '../data/seed/demoCatalog';
import type { Services } from '../data/services';
import { memoryStorage } from '../data/storage';
import { logDrink } from './logDrink';

async function makeServices(): Promise<Services> {
  const storage = memoryStorage();
  const catalogSource = new SeedCatalogSource();
  const catalog = new CatalogStore(storage);
  await catalog.syncAll(catalogSource);
  let n = 0;
  return {
    catalog,
    catalogSource,
    collection: new CollectionStore(storage, () => `id-${++n}`),
    auth: new StubAuthService(memoryTokenStore(), ['apple', 'google']),
  };
}

const NOW = new Date('2026-11-23T12:00:00.000Z');

describe('logDrink', () => {
  it('asks a guest to sign in first (D-06)', async () => {
    const s = await makeServices();
    expect(await logDrink(s, demoDrinkId(412), NOW)).toBe('needsSignIn');
  });

  it('adds a new drink once, then reports it as already logged', async () => {
    const s = await makeServices();
    await s.auth.signIn('google');
    expect(await logDrink(s, demoDrinkId(412), NOW)).toBe('added');
    expect(await logDrink(s, demoDrinkId(412), NOW)).toBe('alreadyLogged');
    const entry = s.collection.getSnapshot().entries.get(demoDrinkId(412));
    expect(entry?.firstLoggedAt).toBe(NOW.toISOString());
  });

  it('rejects a drink that is not in the catalog', async () => {
    const s = await makeServices();
    await s.auth.signIn('apple');
    expect(await logDrink(s, 'nope', NOW)).toBe('unknownDrink');
  });
});

describe('StubAuthService', () => {
  it('signs in, restores the session, and signs out', async () => {
    const tokens = memoryTokenStore();
    const auth = new StubAuthService(tokens, ['google']);
    const session = await auth.signIn('google');
    expect(session.user.shareLogs).toBe(false);

    const restarted = new StubAuthService(tokens, ['google']);
    await restarted.restore();
    expect(restarted.getSnapshot()?.user.id).toBe(session.user.id);

    await restarted.signOut();
    expect(restarted.getSnapshot()).toBeNull();
    expect(await tokens.get()).toBeNull();
  });

  it('refuses a provider this device does not offer', async () => {
    const auth = new StubAuthService(memoryTokenStore(), ['google']);
    await expect(auth.signIn('apple')).rejects.toThrow();
  });
});
