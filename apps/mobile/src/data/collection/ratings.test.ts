import type { Gtin14 } from '@app/shared/gtin';
import { memoryStorage } from '../storage';
import { CollectionStore } from './CollectionStore';
import { averageRating, formatAverage, lastLog as lastLogOf, meanRating, ratedLogs } from './ratings';

const GTIN = '00200001004120' as Gtin14;
const T1 = '2026-11-20T10:00:00.000Z';
const T2 = '2026-11-21T10:00:00.000Z';
const T3 = '2026-11-22T10:00:00.000Z';

async function signedIn() {
  let n = 0;
  const store = new CollectionStore(memoryStorage(), () => `log-${++n}`);
  await store.setUser('u1');
  return store;
}

describe('rating helpers (D-35)', () => {
  it('rounds the mean to one decimal like the server', () => {
    expect(meanRating([])).toBeNull();
    expect(meanRating([5, 4, 4])).toBe(4.3);
    expect(meanRating([3, 4])).toBe(3.5);
  });

  it('shows a whole average without a decimal, and never a count', () => {
    expect(formatAverage(4)).toBe('4');
    expect(formatAverage(4.3)).toBe('4.3');
  });

  it("uses the server's average for a drink whose ratings aren't all on the phone", async () => {
    const store = await signedIn();
    await store.mergeServer('u1', [{ drinkId: 'd9', firstLoggedAt: T1, firstVariantGtin: GTIN, averageRating: 3.7, lastLog: null, updatedAt: T1 }]);
    expect(averageRating(store.getSnapshot(), 'd9')).toBe(3.7);
  });
});

describe('the last log from the server', () => {
  it('lets a new phone rate a drink logged elsewhere', async () => {
    const store = await signedIn();
    const lastLog = { clientLogId: 'from-other-phone', seenAt: T2, rating: null, note: null, ratedAt: null };
    await store.mergeServer('u1', [{ drinkId: 'd1', firstLoggedAt: T1, firstVariantGtin: GTIN, averageRating: null, lastLog, updatedAt: T2 }]);
    expect(lastLogOf(store.getSnapshot(), 'd1')?.clientLogId).toBe('from-other-phone');
  });

  it('never overwrites an unsent rating of that log', async () => {
    const store = await signedIn();
    const lastLog = { clientLogId: 'x', seenAt: T2, rating: null, note: null, ratedAt: null };
    const entry = { drinkId: 'd1', firstLoggedAt: T1, firstVariantGtin: GTIN, averageRating: null, lastLog, updatedAt: T2 };
    await store.mergeServer('u1', [entry]);
    await store.rate('x', { rating: 4, note: null }, T3);
    await store.mergeServer('u1', [entry]);
    expect(store.getSnapshot().logs.get('x')?.rating).toBe(4);
  });
});

describe('CollectionStore.mergeRatings', () => {
  it('adds ratings from other phones, keeps an unsent local change, and then averages here', async () => {
    const store = await signedIn();
    await store.mergeServer('u1', [{ drinkId: 'd1', firstLoggedAt: T1, firstVariantGtin: GTIN, averageRating: 2, lastLog: null, updatedAt: T1 }]);
    const { clientLogId } = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: T2 });
    await store.rate(clientLogId, { rating: 5, note: null }, T3);
    await store.mergeRatings(
      'u1',
      'd1',
      [
        { clientLogId: 'elsewhere', drinkId: 'd1', seenAt: T1, rating: 2, note: null, ratedAt: T1 },
        { clientLogId, drinkId: 'd1', seenAt: T2, rating: 1, note: 'old', ratedAt: T1 },
      ],
      true,
    );
    const snap = store.getSnapshot();
    expect(snap.logs.get(clientLogId)?.rating).toBe(5);
    expect(ratedLogs(snap, 'd1').map((l) => l.clientLogId)).toEqual([clientLogId, 'elsewhere']);
    expect(averageRating(snap, 'd1')).toBe(3.5);
  });

  it('clears a sent rating the complete server list no longer has (cleared on another phone)', async () => {
    const store = await signedIn();
    await store.mergeRatings('u1', 'd1', [{ clientLogId: 'x', drinkId: 'd1', seenAt: T1, rating: 4, note: 'n', ratedAt: T1 }], true);
    await store.mergeRatings('u1', 'd1', [], true);
    expect(store.getSnapshot().logs.get('x')).toMatchObject({ rating: null, note: null });
  });

  it('leaves the average to the server when the list was cut short', async () => {
    const store = await signedIn();
    await store.mergeServer('u1', [{ drinkId: 'd1', firstLoggedAt: T1, firstVariantGtin: GTIN, averageRating: 4.6, lastLog: null, updatedAt: T1 }]);
    await store.mergeRatings('u1', 'd1', [{ clientLogId: 'x', drinkId: 'd1', seenAt: T1, rating: 2, note: null, ratedAt: T1 }], false);
    expect(averageRating(store.getSnapshot(), 'd1')).toBe(4.6);
  });

  it('ignores a merge meant for another user', async () => {
    const store = await signedIn();
    await store.mergeRatings('someone-else', 'd1', [{ clientLogId: 'x', drinkId: 'd1', seenAt: T1, rating: 2, note: null, ratedAt: T1 }], true);
    expect(store.getSnapshot().logs.size).toBe(0);
  });
});
