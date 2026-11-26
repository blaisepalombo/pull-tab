import type { Gtin14 } from '@app/shared/gtin';
import type { CollectionEntry, LogRequest, Me } from '@app/shared/types';
import { ApiClient } from '../api/ApiClient';
import { fakeFetch, type Call } from '../api/fakeFetch';
import { ApiAuthService, devIdTokenSource } from '../auth/ApiAuthService';
import { memoryTokenStore } from '../auth/TokenStore';
import { memoryStorage } from '../storage';
import { CollectionStore } from './CollectionStore';
import { CollectionSync } from './CollectionSync';

const BASE = 'http://10.0.0.5:8787';
const GTIN = '00200000000017' as Gtin14;
const me: Me = { id: 'u1', displayName: 'Dev', avatarUrl: null, region: 'US', shareLogs: false, createdAt: '', hasGoogle: true, hasApple: false };
const T1 = '2026-11-25T10:00:00.000Z';
const T2 = '2026-11-25T11:00:00.000Z';

function serverEntry(drinkId: string, firstLoggedAt = T1, extra: Partial<CollectionEntry> = {}): CollectionEntry {
  return { drinkId, firstLoggedAt, firstVariantGtin: GTIN, rating: null, notes: null, updatedAt: firstLoggedAt, ...extra };
}

/** A tiny in-memory stand-in for the API's collection: idempotent on clientLogId. */
function fakeServer(opts: { down?: () => boolean; refuse?: (body: LogRequest) => string | null } = {}) {
  const entries = new Map<string, CollectionEntry>();
  const seen = new Map<string, CollectionEntry>();
  const drinkFor = (barcode: string) => `drink-${barcode}`;
  const down = () => (opts.down?.() ? 'network-error' as const : null);
  return {
    entries,
    ...fakeFetch({
      'POST /auth/sign-in': () => ({ status: 200, body: { accessToken: 'a', expiresIn: 900, refreshToken: 'r', user: me, isNewUser: false } }),
      'POST /collection': (c: Call) => {
        const off = down();
        if (off) return off;
        const body = c.body as LogRequest;
        const refusal = opts.refuse?.(body);
        if (refusal) return { status: 404, body: { error: { code: refusal, message: 'no' } } };
        const prior = seen.get(body.clientLogId);
        if (prior) return { status: 200, body: { entry: prior, addedToCollection: false, sighting: {}, newBadges: [] } };
        const id = drinkFor(body.barcode);
        const entry = entries.get(id) ?? serverEntry(id, body.seenAt);
        entries.set(id, entry);
        seen.set(body.clientLogId, entry);
        return { status: 201, body: { entry, addedToCollection: true, sighting: {}, newBadges: [] } };
      },
      'PATCH /collection/:id': (c: Call) => {
        const off = down();
        if (off) return off;
        const id = c.path.split('/').pop()!;
        const e = entries.get(id);
        if (!e) return { status: 404, body: { error: { code: 'not_in_collection', message: 'no' } } };
        const next = { ...e, ...(c.body as object), updatedAt: T2 };
        entries.set(id, next);
        return { status: 200, body: next };
      },
      'GET /collection': () => down() ?? { status: 200, body: { items: [...entries.values()], nextCursor: null } },
    }),
  };
}

async function setup(server: ReturnType<typeof fakeServer>, storage = memoryStorage()) {
  const api = new ApiClient(BASE, server.fetch);
  const auth = new ApiAuthService(api, memoryTokenStore(), devIdTokenSource('dev'));
  let n = 0;
  const store = new CollectionStore(storage, () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`);
  await auth.signIn('google');
  await store.setUser('u1');
  const timers = { set: jest.fn(() => 0 as unknown as ReturnType<typeof setTimeout>), clear: jest.fn() };
  const sync = new CollectionSync(api, store, auth, timers as never);
  return { store, sync, timers, storage };
}

const drinkId = `drink-${GTIN}`;

describe('CollectionSync', () => {
  it('sends a queued log, empties the queue and takes the server entry', async () => {
    const server = fakeServer();
    const { store, sync } = await setup(server);
    await store.log({ drinkId, gtin: GTIN, seenAt: T1 });
    await sync.run();
    expect(store.outbox()).toHaveLength(0);
    expect(server.entries.get(drinkId)?.firstLoggedAt).toBe(T1);
    expect(sync.getSnapshot().state).toBe('synced');
  });

  it('keeps logs queued while offline, retries later, and a resend is safe', async () => {
    let offline = true;
    const server = fakeServer({ down: () => offline });
    const { store, sync, timers } = await setup(server);
    await store.log({ drinkId, gtin: GTIN, seenAt: T1 });
    await store.log({ drinkId, gtin: GTIN, seenAt: T2 });
    await sync.run();
    expect(store.outbox()).toHaveLength(2);
    expect(sync.getSnapshot().state).toBe('waiting');
    expect(timers.set).toHaveBeenCalledTimes(1);

    offline = false;
    await sync.run();
    expect(store.outbox()).toHaveLength(0);
    const posts = server.calls.filter((c) => c.method === 'POST' && c.path === '/collection');
    // Resending the same clientLogId again would return the original result, not a second log.
    const again = await new ApiClient(BASE, server.fetch).request<{ addedToCollection: boolean }>('POST', '/collection', {
      body: posts[posts.length - 1]!.body,
    });
    expect(again.addedToCollection).toBe(false);
  });

  it('survives an app restart with logs still queued', async () => {
    const storage = memoryStorage();
    const offline = fakeServer({ down: () => true });
    const first = await setup(offline, storage);
    await first.store.log({ drinkId, gtin: GTIN, seenAt: T1 });
    await first.sync.run();

    const online = fakeServer();
    const second = await setup(online, storage);
    expect(second.store.outbox()).toHaveLength(1);
    await second.sync.run();
    expect(second.store.outbox()).toHaveLength(0);
    expect(second.store.getSnapshot().entries.has(drinkId)).toBe(true);
  });

  it('drops a log the server refuses for good and counts it once', async () => {
    const server = fakeServer({ refuse: () => 'unknown_barcode' });
    const { store, sync } = await setup(server);
    await store.log({ drinkId, gtin: GTIN, seenAt: T1 });
    await sync.run();
    expect(store.outbox()).toHaveLength(0);
    expect(sync.getSnapshot().refused).toEqual([drinkId]);
    sync.clearRefused();
    expect(sync.getSnapshot().refused).toEqual([]);
  });

  it('sends edits after the first log, and keeps an edit made while offline', async () => {
    let offline = false;
    const server = fakeServer({ down: () => offline });
    const { store, sync } = await setup(server);
    await store.log({ drinkId, gtin: GTIN, seenAt: T1 });
    offline = true;
    await store.update(drinkId, { rating: 4, notes: 'Good cold.' }, T2);
    await sync.run();
    expect(store.pending()).toHaveLength(1);

    offline = false;
    await sync.run();
    expect(store.pending()).toHaveLength(0);
    expect(server.entries.get(drinkId)).toMatchObject({ rating: 4, notes: 'Good cold.' });
    const patchIndex = server.calls.findIndex((c) => c.method === 'PATCH');
    const postIndex = server.calls.findIndex((c) => c.method === 'POST' && c.path === '/collection');
    expect(postIndex).toBeLessThan(patchIndex);
  });

  it('pulls the server list, keeping unsent first logs and unsent edits on top', async () => {
    const server = fakeServer();
    server.entries.set('drink-other', serverEntry('drink-other', T1, { rating: 2 }));
    const { store, sync } = await setup(server);
    await sync.run();
    expect(store.getSnapshot().entries.get('drink-other')?.rating).toBe(2);

    await store.mergeServer('u1', [serverEntry('drink-other', T1, { rating: 2 })]);
    await store.update('drink-other', { rating: 5 }, T2);
    await store.mergeServer('u1', [serverEntry('drink-other', T1, { rating: 2 })]);
    expect(store.getSnapshot().entries.get('drink-other')?.rating).toBe(5);
  });

  it('stops sending when the user changes partway through, so no log lands in another account', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const server = fakeServer();
    const slow: typeof server.fetch = async (input, init) => {
      if (init.method === 'POST' && input.endsWith('/collection')) await gate;
      return server.fetch(input, init);
    };
    const api = new ApiClient(BASE, slow);
    const auth = new ApiAuthService(api, memoryTokenStore(), devIdTokenSource('dev'));
    let n = 0;
    const store = new CollectionStore(memoryStorage(), () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`);
    await auth.signIn('google');
    await store.setUser('u1');
    await store.log({ drinkId, gtin: GTIN, seenAt: T1 });
    await store.log({ drinkId: 'drink-2', gtin: '00200000000024' as Gtin14, seenAt: T2 });
    const sync = new CollectionSync(api, store, auth, { set: jest.fn(), clear: jest.fn() } as never);
    const running = sync.run();
    await new Promise((r) => setTimeout(r, 0));
    await auth.signOut();
    release();
    await running;
    const posts = server.calls.filter((c) => c.method === 'POST' && c.path === '/collection');
    expect(posts).toHaveLength(1);
  });

  it('ignores results for a user who has since signed out', async () => {
    const server = fakeServer();
    const { store } = await setup(server);
    await store.log({ drinkId, gtin: GTIN, seenAt: T1 });
    const queued = store.outbox()[0]!;
    await store.setUser(null);
    await store.ackLog('u1', queued.clientLogId, serverEntry(drinkId));
    expect(store.getSnapshot().entries.size).toBe(0);
  });
});
