import type { Gtin14 } from '@app/shared/gtin';
import type { CollectionEntry, LogRequest, Me, RatedLog, RateLogRequest } from '@app/shared/types';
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
  return { drinkId, firstLoggedAt, firstVariantGtin: GTIN, averageRating: null, lastLog: null, updatedAt: firstLoggedAt, ...extra };
}

/** A tiny in-memory stand-in for the API's collection: idempotent on clientLogId. */
function fakeServer(opts: { down?: () => boolean; refuse?: (body: LogRequest) => string | null } = {}) {
  const entries = new Map<string, CollectionEntry>();
  const seen = new Map<string, CollectionEntry>();
  const logs = new Map<string, { drinkId: string; seenAt: string }>();
  const ratings = new Map<string, RatedLog>();
  const average = (drinkId: string) => {
    const r = [...ratings.values()].filter((l) => l.drinkId === drinkId).map((l) => l.rating);
    return r.length ? Math.round((r.reduce((a, b) => a + b, 0) / r.length) * 10) / 10 : null;
  };
  const logIdOf = (c: Call) => c.path.split('/')[3]!;
  const drinkFor = (barcode: string) => `drink-${barcode}`;
  const down = () => (opts.down?.() ? 'network-error' as const : null);
  return {
    entries,
    ratings,
    logs,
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
        logs.set(body.clientLogId, { drinkId: id, seenAt: body.seenAt });
        return { status: 201, body: { entry, addedToCollection: true, sighting: {}, newBadges: [] } };
      },
      'PUT /collection/logs/:id/rating': (c: Call) => {
        const off = down();
        if (off) return off;
        const log = logs.get(logIdOf(c));
        if (!log) return { status: 404, body: { error: { code: 'log_not_found', message: 'no' } } };
        const body = c.body as RateLogRequest;
        const prior = ratings.get(logIdOf(c));
        if (!prior || prior.ratedAt <= body.ratedAt) {
          ratings.set(logIdOf(c), { clientLogId: logIdOf(c), ...log, rating: body.rating, note: body.note ?? null, ratedAt: body.ratedAt });
        }
        return { status: 200, body: { log: ratings.get(logIdOf(c)) ?? null, averageRating: average(log.drinkId) } };
      },
      'DELETE /collection/logs/:id/rating': (c: Call) => {
        const log = logs.get(logIdOf(c));
        if (!log) return { status: 404, body: { error: { code: 'log_not_found', message: 'no' } } };
        ratings.delete(logIdOf(c));
        return { status: 200, body: { log: null, averageRating: average(log.drinkId) } };
      },
      'DELETE /collection/logs/:id': (c: Call) => {
        const off = down();
        if (off) return off;
        const id = logIdOf(c);
        const log = logs.get(id);
        if (!log) return { status: 204 };
        logs.delete(id);
        ratings.delete(id);
        seen.delete(id);
        const left = [...logs.values()].filter((l) => l.drinkId === log.drinkId).sort((a, b) => a.seenAt.localeCompare(b.seenAt));
        if (left.length === 0) entries.delete(log.drinkId);
        else entries.set(log.drinkId, serverEntry(log.drinkId, left[0]!.seenAt));
        return { status: 204 };
      },
      'GET /collection/:id/ratings': (c: Call) => {
        const drinkId = c.path.split('/')[2]!;
        return { status: 200, body: { items: [...ratings.values()].filter((l) => l.drinkId === drinkId), nextCursor: null } };
      },
      'GET /collection': () =>
        down() ?? { status: 200, body: { items: [...entries.values()].map((e) => ({ ...e, averageRating: average(e.drinkId) ?? e.averageRating })), nextCursor: null } },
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

  it('sends a rating after its log, keeps it queued while offline, and takes the server average', async () => {
    let offline = false;
    const server = fakeServer({ down: () => offline });
    const { store, sync } = await setup(server);
    const { clientLogId } = await store.log({ drinkId, gtin: GTIN, seenAt: T1 });
    offline = true;
    await store.rate(clientLogId, { rating: 4, note: 'Good cold.' }, T2);
    await sync.run();
    expect(store.pendingRatings()).toHaveLength(1);

    offline = false;
    await sync.run();
    expect(store.pendingRatings()).toHaveLength(0);
    expect(server.ratings.get(clientLogId)).toMatchObject({ rating: 4, note: 'Good cold.' });
    const putIndex = server.calls.findIndex((c) => c.method === 'PUT');
    const postIndex = server.calls.findIndex((c) => c.method === 'POST' && c.path === '/collection');
    expect(postIndex).toBeLessThan(putIndex);
    expect(store.getSnapshot().entries.get(drinkId)?.averageRating).toBe(4);
  });

  it('clears a rating on the server', async () => {
    const server = fakeServer();
    const { store, sync } = await setup(server);
    const { clientLogId } = await store.log({ drinkId, gtin: GTIN, seenAt: T1 });
    await store.rate(clientLogId, { rating: 4, note: null }, T2);
    await sync.run();
    await store.rate(clientLogId, { rating: null, note: null }, '2026-11-25T12:00:00.000Z');
    await sync.run();
    expect(server.ratings.has(clientLogId)).toBe(false);
    expect(server.calls.find((c) => c.method === 'DELETE')?.query.get('ratedAt')).toBe('2026-11-25T12:00:00.000Z');
  });

  it("drops a rating whose log the server refused, since it can never land", async () => {
    const server = fakeServer({ refuse: () => 'unknown_barcode' });
    const { store, sync } = await setup(server);
    const { clientLogId } = await store.log({ drinkId, gtin: GTIN, seenAt: T1 });
    await store.rate(clientLogId, { rating: 3, note: null }, T2);
    await sync.run();
    expect(store.pendingRatings()).toEqual([]);
    expect(store.hasUnsent()).toBe(false);
  });

  it('fetches ratings of a drink made on other phones, then works out the average here', async () => {
    const server = fakeServer();
    const { store, sync } = await setup(server);
    server.entries.set('drink-other', serverEntry('drink-other', T1, { averageRating: 3 }));
    server.ratings.set('far-away', { clientLogId: 'far-away', drinkId: 'drink-other', seenAt: T1, rating: 3, note: 'Elsewhere', ratedAt: T1 });
    await sync.run();
    expect(store.getSnapshot().ratingsKnown.has('drink-other')).toBe(false);
    await sync.fetchRatings('drink-other');
    const snap = store.getSnapshot();
    expect(snap.logs.get('far-away')).toMatchObject({ rating: 3, note: 'Elsewhere' });
    expect(snap.ratingsKnown.has('drink-other')).toBe(true);
  });

  it('pulls the server list, keeping unsent first logs', async () => {
    const server = fakeServer();
    server.entries.set('drink-other', serverEntry('drink-other', T1, { averageRating: 2 }));
    const { store, sync } = await setup(server);
    await sync.run();
    expect(store.getSnapshot().entries.get('drink-other')?.averageRating).toBe(2);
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

  describe('Undo (D-41)', () => {
    const deletes = (server: ReturnType<typeof fakeServer>) => server.calls.filter((c) => c.method === 'DELETE' && /^\/collection\/logs\/[^/]+$/.test(c.path));

    it('never sends an undone log that was still queued, and the removal is a harmless 204', async () => {
      const server = fakeServer();
      const { store, sync } = await setup(server);
      const { clientLogId } = await store.log({ drinkId, gtin: GTIN, seenAt: T1 });
      await store.undo(clientLogId);
      await sync.run();
      expect(server.calls.filter((c) => c.method === 'POST' && c.path === '/collection')).toHaveLength(0);
      expect(deletes(server)).toHaveLength(1);
      expect(store.deletions()).toEqual([]);
      expect(store.getSnapshot().entries.has(drinkId)).toBe(false);
    });

    it('removes a sent log on the server, and the pull agrees', async () => {
      const server = fakeServer();
      const { store, sync } = await setup(server);
      const { clientLogId } = await store.log({ drinkId, gtin: GTIN, seenAt: T1 });
      await sync.run();
      expect(server.entries.has(drinkId)).toBe(true);
      await store.undo(clientLogId);
      await sync.run();
      expect(server.entries.has(drinkId)).toBe(false);
      expect(store.getSnapshot().entries.has(drinkId)).toBe(false);
      expect(store.hasUnsent()).toBe(false);
    });

    it('keeps an offline Undo queued, and the pull cannot bring the drink back meanwhile', async () => {
      const server = fakeServer();
      const { store, sync } = await setup(server);
      const { clientLogId } = await store.log({ drinkId, gtin: GTIN, seenAt: T1 });
      await sync.run();
      await store.undo(clientLogId);
      // The server still has it, as if the DELETE hadn't arrived yet.
      await store.mergeServer('u1', [...server.entries.values()]);
      expect(store.getSnapshot().entries.has(drinkId)).toBe(false);
      expect(store.queuedRemovals()).toEqual(new Set([drinkId]));
      await sync.run();
      expect(server.entries.has(drinkId)).toBe(false);
      expect(store.queuedRemovals().size).toBe(0);
    });

    it('retries an Undo after a failed send', async () => {
      let offline = false;
      const server = fakeServer({ down: () => offline });
      const { store, sync, timers } = await setup(server);
      const { clientLogId } = await store.log({ drinkId, gtin: GTIN, seenAt: T1 });
      await sync.run();
      offline = true;
      await store.undo(clientLogId);
      await sync.run();
      expect(store.deletions()).toHaveLength(1);
      expect(sync.getSnapshot().state).toBe('waiting');
      expect(timers.set).toHaveBeenCalled();
      offline = false;
      await sync.run();
      expect(store.deletions()).toHaveLength(0);
      expect(server.entries.has(drinkId)).toBe(false);
    });

    it('an Undo made while its log was being sent still removes it', async () => {
      const server = fakeServer();
      const { store, sync } = await setup(server);
      const { clientLogId } = await store.log({ drinkId, gtin: GTIN, seenAt: T1 });
      // Undo lands between the POST going out and its answer.
      const ack = store.ackLog.bind(store);
      jest.spyOn(store, 'ackLog').mockImplementationOnce(async (...args) => {
        await store.undo(clientLogId);
        return ack(...args);
      });
      await sync.run();
      expect(store.getSnapshot().entries.has(drinkId)).toBe(false);
      expect(server.entries.has(drinkId)).toBe(false);
      expect(deletes(server)).toHaveLength(1);
    });

    it('drops the queued rating of an undone log', async () => {
      const server = fakeServer();
      const { store, sync } = await setup(server);
      const { clientLogId } = await store.log({ drinkId, gtin: GTIN, seenAt: T1 });
      await store.rate(clientLogId, { rating: 4, note: null }, T2);
      await store.undo(clientLogId);
      await sync.run();
      expect(server.calls.filter((c) => c.path.endsWith('/rating'))).toHaveLength(0);
      expect(store.pendingRatings()).toEqual([]);
    });
  });
});
