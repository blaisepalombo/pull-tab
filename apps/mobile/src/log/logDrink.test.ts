import { StubAuthService } from '../data/auth/StubAuthService';
import { memoryTokenStore } from '../data/auth/TokenStore';
import { CatalogStore } from '../data/catalog/CatalogStore';
import { SeedCatalogSource } from '../data/catalog/SeedCatalogSource';
import { CollectionStore } from '../data/collection/CollectionStore';
import { demoDrinkId } from '../data/seed/demoCatalog';
import { startServices, type Services } from '../data/services';
import { Connection } from '../data/connection';
import { memoryStorage } from '../data/storage';
import { PendingDrinksStore } from '../data/catalog/PendingDrinksStore';
import { ReminderStore } from '../reminders/ReminderStore';
import { SizeAnswerStore } from '../scan/SizeAnswerStore';
import { logDrink, remindAbout } from './logDrink';

async function makeServices(): Promise<Services> {
  const storage = memoryStorage();
  const catalogSource = new SeedCatalogSource();
  const catalog = new CatalogStore(storage);
  await catalog.syncAll(catalogSource);
  let n = 0;
  return {
    mode: 'seed',
    catalog,
    catalogSource,
    collection: new CollectionStore(storage, () => `id-${++n}`),
    auth: new StubAuthService(memoryTokenStore(), ['apple', 'google']),
    sync: null,
    connection: new Connection(),
    api: null,
    sizes: new SizeAnswerStore(storage),
    reminders: new ReminderStore(storage, null),
    pending: new PendingDrinksStore(storage),
  };
}

const NOW = new Date('2026-11-23T12:00:00.000Z');

describe('logDrink', () => {
  it('asks a guest to sign in first (D-06)', async () => {
    const s = await makeServices();
    expect((await logDrink(s, demoDrinkId(412), NOW)).outcome).toBe('needsSignIn');
  });

  it('adds a new drink once, then reports it as already logged', async () => {
    const s = await makeServices();
    await s.auth.signIn('google');
    expect((await logDrink(s, demoDrinkId(412), NOW)).outcome).toBe('added');
    expect((await logDrink(s, demoDrinkId(412), NOW)).outcome).toBe('alreadyLogged');
    const entry = s.collection.getSnapshot().entries.get(demoDrinkId(412));
    expect(entry?.firstLoggedAt).toBe(NOW.toISOString());
  });

  it('logs a drink sold only in multipacks', async () => {
    const s = await makeServices();
    await s.auth.signIn('google');
    const view = s.catalog.getSnapshot();
    const id = demoDrinkId(88);
    const packOnly = { ...view, drink: (d: string) => view.drink(d), variantsFor: () => view.variantsFor(id).filter((v) => v.packCount > 1) };
    s.catalog.getSnapshot = () => packOnly as never;
    expect((await logDrink(s, id, NOW)).outcome).toBe('added');
    expect(s.collection.getSnapshot().entries.get(id)?.firstVariantGtin).toBe(packOnly.variantsFor()[0]?.gtin);
  });

  it('records the scanned barcode, so a multipack scan logs that pack (D-02)', async () => {
    const s = await makeServices();
    await s.auth.signIn('google');
    const id = demoDrinkId(88);
    const pack = s.catalog.getSnapshot().variantsFor(id).find((v) => v.packCount > 1)!;
    expect((await logDrink(s, id, NOW, pack.gtin)).outcome).toBe('added');
    expect(s.collection.getSnapshot().entries.get(id)?.firstVariantGtin).toBe(pack.gtin);
    expect(s.collection.outbox().at(-1)).toMatchObject({ barcode: pack.gtin, drinkId: id });
  });

  it('ignores a scanned barcode that belongs to another drink', async () => {
    const s = await makeServices();
    await s.auth.signIn('google');
    const other = s.catalog.getSnapshot().variantsFor(demoDrinkId(412))[0]!;
    expect((await logDrink(s, demoDrinkId(88), NOW, other.gtin)).outcome).toBe('added');
    expect(s.collection.getSnapshot().entries.get(demoDrinkId(88))?.firstVariantGtin).not.toBe(other.gtin);
  });

  it('turns reminders on with the first log by asking the phone directly, with no pre-prompt (D-36)', async () => {
    const s = await makeServices();
    const requestPermission = jest.fn(async () => true);
    const schedule = jest.fn(async () => 'n1');
    s.reminders = new ReminderStore(memoryStorage(), { requestPermission, schedule, cancel: async () => undefined });
    await s.reminders.load();
    await s.auth.signIn('google');
    const at = new Date(2026, 10, 27, 14, 0);
    const first = await logDrink(s, demoDrinkId(412), at);
    // Logging alone never asks: the question waits until after the confirmation.
    expect(requestPermission).not.toHaveBeenCalled();
    await remindAbout(s, demoDrinkId(412), first, at);
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(s.reminders.getSnapshot().enabled).toBe(true);
    expect(schedule).toHaveBeenCalledTimes(1);
    const later = new Date(2026, 10, 27, 15, 0);
    await remindAbout(s, demoDrinkId(533), await logDrink(s, demoDrinkId(533), later), later);
    expect(requestPermission).toHaveBeenCalledTimes(1);
  });

  it('rejects a drink that is not in the catalog', async () => {
    const s = await makeServices();
    await s.auth.signIn('apple');
    expect((await logDrink(s, 'nope', NOW)).outcome).toBe('unknownDrink');
  });
});

describe('startServices', () => {
  it('restores the session, loads that user, and follows sign-out', async () => {
    const storage = memoryStorage();
    const tokens = memoryTokenStore();
    await new StubAuthService(tokens, ['google']).signIn('google');
    const s: Services = {
      mode: 'seed',
      catalog: new CatalogStore(storage),
      catalogSource: new SeedCatalogSource(),
      collection: new CollectionStore(storage, () => 'id'),
      auth: new StubAuthService(tokens, ['google']),
      sync: null,
      connection: new Connection(),
      api: null,
      sizes: new SizeAnswerStore(storage),
      reminders: new ReminderStore(storage, null),
      pending: new PendingDrinksStore(storage),
    };
    const { stop, synced } = await startServices(s);
    await synced;
    expect(s.catalog.getSnapshot().ready).toBe(true);
    expect(s.collection.getSnapshot().userId).toBe('demo-user-google');
    await s.auth.signOut();
    await Promise.resolve();
    expect(s.collection.getSnapshot().userId).toBeNull();
    stop();
  });
});

describe('Undo and its reminder (D-41)', () => {
  it('cancels the rating reminder of an undone log', async () => {
    const s = await makeServices();
    const cancel = jest.fn(async () => undefined);
    s.reminders = new ReminderStore(memoryStorage(), {
      requestPermission: async () => true,
      schedule: async () => 'n1',
      cancel,
    });
    await s.reminders.load();
    await s.reminders.enable();
    const { stop, synced } = await startServices(s);
    await synced;
    await s.auth.signIn('apple');
    const logged = await logDrink(s, demoDrinkId(412), new Date());
    await remindAbout(s, demoDrinkId(412), logged, new Date());
    expect(cancel).not.toHaveBeenCalled();
    await s.collection.undo(logged.clientLogId!);
    await new Promise((r) => setTimeout(r, 0));
    expect(cancel).toHaveBeenCalledWith('n1');
    stop();
  });
});

describe('StubAuthService', () => {
  it.each(['null', '{}', '{"user":{}}'])('drops a saved session with the wrong shape: %s', async (raw) => {
    const tokens = memoryTokenStore();
    await tokens.set(raw);
    const auth = new StubAuthService(tokens, ['google']);
    await auth.restore();
    expect(auth.getSnapshot()).toBeNull();
    expect(await tokens.get()).toBeNull();
  });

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
