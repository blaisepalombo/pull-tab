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
});
