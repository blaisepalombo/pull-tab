import type { Gtin14 } from '@app/shared/gtin';
import { memoryStorage } from '../storage';
import { CollectionError, CollectionStore, NOTES_MAX_LENGTH } from './CollectionStore';
import { averageRating, lastLog, ratedLogs } from './ratings';

const GTIN = '00200001004120' as Gtin14;
const AT = '2026-11-20T10:00:00.000Z';
const LATER = '2026-11-21T10:00:00.000Z';

function makeStore(storage = memoryStorage()) {
  let n = 0;
  return new CollectionStore(storage, () => `log-${++n}`);
}

describe('CollectionStore', () => {
  it('refuses to log for a guest (D-06)', async () => {
    const store = makeStore();
    await expect(store.log({ drinkId: 'd1', gtin: GTIN, seenAt: AT })).rejects.toBeInstanceOf(CollectionError);
  });

  it('adds a drink the first time only, and queues every log for the API', async () => {
    const store = makeStore();
    await store.setUser('u1');
    const first = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: AT });
    const second = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: LATER });
    expect(first.addedToCollection).toBe(true);
    expect(second.addedToCollection).toBe(false);
    expect(second.entry.firstLoggedAt).toBe(AT);
    expect(store.getSnapshot().entries.size).toBe(1);
    const ids = store.outbox().map((o) => o.clientLogId);
    expect(ids).toEqual(['log-1', 'log-2']);
  });

  it('rates one log at a time, validating the rating and note (D-35)', async () => {
    const store = makeStore();
    await store.setUser('u1');
    const { clientLogId } = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: AT });
    for (const rating of [0, 6, 2.5]) {
      await expect(store.rate(clientLogId, { rating, note: null }, LATER)).rejects.toBeInstanceOf(CollectionError);
    }
    await expect(store.rate(clientLogId, { rating: 3, note: 'x'.repeat(NOTES_MAX_LENGTH + 1) }, LATER)).rejects.toBeInstanceOf(CollectionError);
    await expect(store.rate('missing', { rating: 3, note: null }, LATER)).rejects.toBeInstanceOf(CollectionError);

    const rated = await store.rate(clientLogId, { rating: 4, note: '  Tart.  ' }, LATER);
    expect(rated).toMatchObject({ rating: 4, note: 'Tart.', ratedAt: LATER });
    expect(store.pendingRatings()).toEqual([{ clientLogId, drinkId: 'd1', rating: 4, note: 'Tart.', ratedAt: LATER }]);
    const cleared = await store.rate(clientLogId, { rating: null, note: 'kept?' }, LATER);
    expect(cleared).toMatchObject({ rating: null, note: null });
    expect(store.pendingRatings()).toHaveLength(1);
  });

  it('works out the average of rated logs here, and never lists unrated ones (D-12)', async () => {
    const store = makeStore();
    await store.setUser('u1');
    const a = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: AT });
    const b = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: LATER });
    const c = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: LATER });
    await store.rate(a.clientLogId, { rating: 5, note: null }, LATER);
    await store.rate(b.clientLogId, { rating: 4, note: null }, LATER);
    await store.rate(c.clientLogId, { rating: 4, note: null }, LATER);
    const another = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: LATER });
    const snap = store.getSnapshot();
    expect(averageRating(snap, 'd1')).toBe(4.3);
    expect(ratedLogs(snap, 'd1').map((l) => l.clientLogId)).not.toContain(another.clientLogId);
    expect(lastLog(snap, 'd1')?.seenAt).toBe(LATER);
  });

  it('keeps logs, ratings and unsent ratings across restarts', async () => {
    const storage = memoryStorage();
    const first = makeStore(storage);
    await first.setUser('u1');
    const { clientLogId } = await first.log({ drinkId: 'd1', gtin: GTIN, seenAt: AT });
    await first.rate(clientLogId, { rating: 2, note: 'Flat' }, LATER);
    const again = makeStore(storage);
    await again.setUser('u1');
    expect(again.getSnapshot().logs.get(clientLogId)).toMatchObject({ rating: 2, note: 'Flat' });
    expect(again.pendingRatings()).toHaveLength(1);
    expect(averageRating(again.getSnapshot(), 'd1')).toBe(2);
  });

  it('reads a save from before D-35: old entry ratings are ignored, the average comes from the next sync', async () => {
    const storage = memoryStorage({
      'collection:v1:u1': JSON.stringify({
        entries: [{ drinkId: 'd1', firstLoggedAt: AT, firstVariantGtin: GTIN, rating: 4, notes: 'Old', updatedAt: AT }],
        outbox: [],
        pendingUpdates: [{ drinkId: 'd1', patch: { rating: 5 } }],
      }),
    });
    const store = makeStore(storage);
    await store.setUser('u1');
    expect(store.getSnapshot().entries.get('d1')?.averageRating).toBeNull();
    expect(store.hasUnsent()).toBe(false);
  });

  it('keeps collections per user and clears on sign-out', async () => {
    const storage = memoryStorage();
    const store = makeStore(storage);
    await store.setUser('u1');
    await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: AT });
    await store.setUser('u2');
    expect(store.getSnapshot().entries.size).toBe(0);
    await store.setUser(null);
    expect(store.getSnapshot()).toMatchObject({ userId: null });
    expect(store.getSnapshot().entries.size).toBe(0);

    const restarted = makeStore(storage);
    await restarted.setUser('u1');
    expect(restarted.getSnapshot().entries.get('d1')?.firstLoggedAt).toBe(AT);
    expect(restarted.outbox()).toHaveLength(1);
  });

  it('keeps a private per-drink log history for sorting (D-12 exception)', async () => {
    const storage = memoryStorage();
    const store = makeStore(storage);
    await store.setUser('u1');
    await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: LATER });
    await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: AT });
    expect(store.getSnapshot().history.get('d1')).toEqual({ count: 2, lastLoggedAt: LATER });

    const restarted = makeStore(storage);
    await restarted.setUser('u1');
    expect(restarted.getSnapshot().history.get('d1')).toEqual({ count: 2, lastLoggedAt: LATER });
  });

  it('builds history for a collection saved before history existed', async () => {
    const entry = { drinkId: 'd1', firstLoggedAt: AT, firstVariantGtin: GTIN, rating: null, notes: null, updatedAt: AT };
    const store = makeStore(memoryStorage({ 'collection:v1:u1': JSON.stringify({ entries: [entry], outbox: [] }) }));
    await store.setUser('u1');
    expect(store.getSnapshot().history.get('d1')).toEqual({ count: 1, lastLoggedAt: AT });
  });

  it.each([[[{ drinkId: 'd1', count: 'x', lastLoggedAt: AT }]], [[{ drinkId: 'd1', count: 1, lastLoggedAt: 5 }]], ['nope']])(
    'rebuilds a bad saved history from the entries and keeps the rest: %j',
    async (history) => {
      const entry = { drinkId: 'd1', firstLoggedAt: AT, firstVariantGtin: GTIN, rating: null, notes: null, updatedAt: AT };
      const outbox = [{ clientLogId: 'x', barcode: GTIN, format: 'gtin14', seenAt: AT }];
      const store = makeStore(memoryStorage({ 'collection:v1:u1': JSON.stringify({ entries: [entry], outbox, history }) }));
      await store.setUser('u1');
      expect(store.getSnapshot().history.get('d1')).toEqual({ count: 1, lastLoggedAt: AT });
      expect(store.outbox()).toHaveLength(1);
    },
  );

  it('keeps history when rating or notes change', async () => {
    const store = makeStore();
    await store.setUser('u1');
    await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: AT });
    await store.rate(store.getSnapshot().logs.keys().next().value!, { rating: 4, note: null }, LATER);
    expect(store.getSnapshot().history.get('d1')).toEqual({ count: 1, lastLoggedAt: AT });
  });

  it('keeps the latest user when two switches overlap', async () => {
    const storage = memoryStorage();
    const seeded = makeStore(storage);
    await seeded.setUser('u1');
    await seeded.log({ drinkId: 'd1', gtin: GTIN, seenAt: AT });

    const store = makeStore(storage);
    const slow = store.setUser('u1');
    const fast = store.setUser(null);
    await Promise.all([slow, fast]);
    expect(store.getSnapshot().userId).toBeNull();
    expect(store.getSnapshot().entries.size).toBe(0);
  });

  it('refuses to log while a different user is still loading', async () => {
    const store = makeStore();
    await store.setUser('u1');
    const switching = store.setUser('u2');
    await expect(store.log({ drinkId: 'd1', gtin: GTIN, seenAt: AT })).rejects.toBeInstanceOf(CollectionError);
    await switching;
    await expect(store.log({ drinkId: 'd1', gtin: GTIN, seenAt: AT })).resolves.toMatchObject({ addedToCollection: true });
  });

  it.each(['null', '{}', '{"entries":[1],"outbox":[]}', '{"entries":"x","outbox":[]}'])(
    'drops saved data with the wrong shape: %s',
    async (raw) => {
      const storage = memoryStorage({ 'collection:v1:u1': raw });
      const store = makeStore(storage);
      await store.setUser('u1');
      expect(store.getSnapshot().entries.size).toBe(0);
      expect(await storage.get('collection:v1:u1')).toBeNull();
    },
  );

  it('recovers from a corrupt saved collection', async () => {
    const storage = memoryStorage({ 'collection:v1:u1': 'nope' });
    const store = makeStore(storage);
    await store.setUser('u1');
    expect(store.getSnapshot().entries.size).toBe(0);
  });

  describe('undo (D-41)', () => {
    const EARLIER = '2026-11-19T10:00:00.000Z';

    it('removes the only log: the drink, its history and its log go, and the deletion is queued', async () => {
      const store = makeStore();
      await store.setUser('u1');
      const { clientLogId } = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: AT });
      expect(await store.undo(clientLogId)).toEqual({ drinkId: 'd1', removedEntry: true });
      const snap = store.getSnapshot();
      expect(snap.entries.has('d1')).toBe(false);
      expect(snap.history.has('d1')).toBe(false);
      expect(snap.logs.size).toBe(0);
      expect(snap.ratingsKnown.has('d1')).toBe(false);
      expect(store.outbox()).toEqual([]);
      expect(store.deletions()).toEqual([{ clientLogId, drinkId: 'd1' }]);
      expect(store.hasUnsent()).toBe(true);
    });

    it('keeps the drink with another log, moving its dates, last log and average to what is left', async () => {
      const store = makeStore();
      await store.setUser('u1');
      const first = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: EARLIER });
      const second = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: AT });
      const third = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: LATER });
      await store.rate(first.clientLogId, { rating: 2, note: null }, LATER);
      await store.rate(third.clientLogId, { rating: 5, note: null }, LATER);
      await store.undo(first.clientLogId);
      let snap = store.getSnapshot();
      expect(snap.entries.get('d1')?.firstLoggedAt).toBe(AT);
      expect(snap.history.get('d1')).toEqual({ count: 2, lastLoggedAt: LATER });
      expect(averageRating(snap, 'd1')).toBe(5);
      expect(store.pendingRatings().map((p) => p.clientLogId)).toEqual([third.clientLogId]);
      await store.undo(third.clientLogId);
      snap = store.getSnapshot();
      expect(snap.entries.get('d1')?.lastLog?.clientLogId).toBe(second.clientLogId);
      expect(lastLog(snap, 'd1')?.clientLogId).toBe(second.clientLogId);
      expect(snap.history.get('d1')).toEqual({ count: 1, lastLoggedAt: AT });
      expect(averageRating(snap, 'd1')).toBeNull();
    });

    it('does nothing for a log that is already gone, and needs a signed-in user', async () => {
      const store = makeStore();
      await expect(store.undo('log-1')).rejects.toBeInstanceOf(CollectionError);
      await store.setUser('u1');
      const { clientLogId } = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: AT });
      await store.undo(clientLogId);
      expect(await store.undo(clientLogId)).toBeNull();
      expect(store.deletions()).toHaveLength(1);
    });

    it('keeps an unsent deletion across a restart, and still loads saves from before deletions existed', async () => {
      const storage = memoryStorage();
      const store = makeStore(storage);
      await store.setUser('u1');
      const { clientLogId } = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: AT });
      await store.undo(clientLogId);
      const again = makeStore(storage);
      await again.setUser('u1');
      expect(again.deletions()).toEqual([{ clientLogId, drinkId: 'd1' }]);

      const old = memoryStorage();
      await old.set('collection:v1:u1', JSON.stringify({ entries: [{ drinkId: 'd2', firstLoggedAt: AT }], outbox: [] }));
      const older = makeStore(old);
      await older.setUser('u1');
      expect(older.deletions()).toEqual([]);
      expect(older.getSnapshot().entries.has('d2')).toBe(true);
    });

    it('ignores the server entry of a log undone while it was being sent', async () => {
      const store = makeStore();
      await store.setUser('u1');
      const { clientLogId, entry } = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: AT });
      await store.undo(clientLogId);
      await store.ackLog('u1', clientLogId, entry);
      expect(store.getSnapshot().entries.has('d1')).toBe(false);
    });

    it('lets the server decide again once the deletion is sent', async () => {
      const store = makeStore();
      await store.setUser('u1');
      const { clientLogId, entry } = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: AT });
      await store.undo(clientLogId);
      await store.mergeServer('u1', [entry]);
      expect(store.getSnapshot().entries.has('d1')).toBe(false);
      await store.ackDeletion('u1', clientLogId);
      // Logged again on another phone: the server's list is the authority once more.
      await store.mergeServer('u1', [entry]);
      expect(store.getSnapshot().entries.has('d1')).toBe(true);
    });

    it('keeps a quick-add through a pull that started before it landed, so Undo still finds it', async () => {
      const store = makeStore();
      await store.setUser('u1');
      const entry = { drinkId: 'p1', firstLoggedAt: AT, firstVariantGtin: GTIN, averageRating: null, lastLog: null, updatedAt: AT };
      await store.recordServerLog('u1', entry, 'q1', AT);
      await store.mergeServer('u1', []);
      expect(store.getSnapshot().entries.has('p1')).toBe(true);
      expect(await store.undo('q1')).toEqual({ drinkId: 'p1', removedEntry: true });
      await store.ackDeletion('u1', 'q1');
      // Once a pull has listed it, the server is the authority again.
      await store.recordServerLog('u1', entry, 'q2', LATER);
      await store.mergeServer('u1', [entry]);
      await store.mergeServer('u1', []);
      expect(store.getSnapshot().entries.has('p1')).toBe(false);
    });

    it('keeps the drink while logs of it are left, even when the private count lags', async () => {
      const storage = memoryStorage();
      const logs = [
        { clientLogId: 'a', drinkId: 'd1', seenAt: AT, rating: null, note: null, ratedAt: null },
        { clientLogId: 'b', drinkId: 'd1', seenAt: LATER, rating: null, note: null, ratedAt: null },
      ];
      await storage.set('collection:v1:u1', JSON.stringify({ entries: [{ drinkId: 'd1', firstLoggedAt: AT }], outbox: [], logs }));
      const store = makeStore(storage);
      await store.setUser('u1');
      expect(await store.undo('b')).toEqual({ drinkId: 'd1', removedEntry: false });
      expect(store.getSnapshot().entries.has('d1')).toBe(true);
    });

    it("ignores a rating answer for a log undone while it was in flight", async () => {
      const store = makeStore();
      await store.setUser('u1');
      const first = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: AT });
      const second = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: LATER });
      await store.rate(second.clientLogId, { rating: 1, note: null }, LATER);
      const sent = store.pendingRatings()[0]!;
      await store.undo(second.clientLogId);
      await store.ackRating('u1', sent, { log: null, averageRating: 1 });
      expect(store.getSnapshot().entries.get('d1')?.averageRating).toBeNull();
      expect(averageRating(store.getSnapshot(), 'd1')).toBeNull();
      expect(store.getSnapshot().logs.has(first.clientLogId)).toBe(true);
    });

    it('drops the history and logs of a drink removed on another phone', async () => {
      const store = makeStore();
      await store.setUser('u1');
      const { clientLogId, entry } = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: AT });
      await store.ackLog('u1', clientLogId, entry);
      await store.mergeServer('u1', []);
      const snap = store.getSnapshot();
      expect(snap.entries.has('d1')).toBe(false);
      expect(snap.history.has('d1')).toBe(false);
      expect(snap.logs.size).toBe(0);
    });
  });
});

