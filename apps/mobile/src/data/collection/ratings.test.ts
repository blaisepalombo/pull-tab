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

  it('shows the average with one decimal and its scale, and never a count', () => {
    expect(formatAverage(4)).toBe('4.0 of 5');
    expect(formatAverage(4.3)).toBe('4.3 of 5');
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

describe('review fixes', () => {
  const entry = (averageRating: number | null) => ({ drinkId: 'd1', firstLoggedAt: T1, firstVariantGtin: GTIN, averageRating, lastLog: null, updatedAt: T2 });

  it('stops trusting the phone average when the server has ratings this phone lacks (a new phone)', async () => {
    const store = await signedIn();
    const { clientLogId } = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: T2 });
    await store.rate(clientLogId, { rating: 2, note: null }, T3);
    expect(averageRating(store.getSnapshot(), 'd1')).toBe(2);
    const [sent] = store.pendingRatings();
    // The server already had two 4s from another phone: its average with this 2 is 3.3.
    await store.ackRating('u1', sent!, { log: { clientLogId, drinkId: 'd1', seenAt: T2, rating: 2, note: null, ratedAt: T3 }, averageRating: 3.3 });
    expect(averageRating(store.getSnapshot(), 'd1')).toBe(3.3);
  });

  it('keeps working the average out here while phone and server agree', async () => {
    const store = await signedIn();
    const { clientLogId } = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: T2 });
    await store.rate(clientLogId, { rating: 4, note: null }, T3);
    const [sent] = store.pendingRatings();
    await store.ackRating('u1', sent!, { log: { clientLogId, drinkId: 'd1', seenAt: T2, rating: 4, note: null, ratedAt: T3 }, averageRating: 4 });
    expect(store.getSnapshot().ratingsKnown.has('d1')).toBe(true);
    await store.mergeServer('u1', [entry(4)]);
    expect(store.getSnapshot().ratingsKnown.has('d1')).toBe(true);
  });

  it('shows a newer clear the server kept instead of this phone rating', async () => {
    const store = await signedIn();
    const { clientLogId } = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: T1 });
    await store.rate(clientLogId, { rating: 5, note: 'x' }, T2);
    const [sent] = store.pendingRatings();
    await store.ackRating('u1', sent!, { log: null, averageRating: null });
    expect(store.getSnapshot().logs.get(clientLogId)).toMatchObject({ rating: null, note: null });
  });

  it('does not let a ratings fetch erase a rating sent while it was in flight', async () => {
    const store = await signedIn();
    const { clientLogId } = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: T1 });
    await store.rate(clientLogId, { rating: 5, note: null }, T2);
    const pendingAtStart = new Set(store.pendingRatings().map((p) => p.clientLogId));
    const [sent] = store.pendingRatings();
    await store.ackRating('u1', sent!, { log: { clientLogId, drinkId: 'd1', seenAt: T1, rating: 5, note: null, ratedAt: T2 }, averageRating: 5 });
    // The fetch was answered before the PUT landed, so it doesn't list the rating.
    await store.mergeRatings('u1', 'd1', [], true, pendingAtStart);
    expect(store.getSnapshot().logs.get(clientLogId)?.rating).toBe(5);
  });

  it('never lets an older server row overwrite a newer rating made here', async () => {
    const store = await signedIn();
    const { clientLogId } = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: T1 });
    await store.rate(clientLogId, { rating: 5, note: null }, T3);
    const [sent] = store.pendingRatings();
    await store.ackRating('u1', sent!, { log: { clientLogId, drinkId: 'd1', seenAt: T1, rating: 5, note: null, ratedAt: T3 }, averageRating: 5 });
    await store.mergeRatings('u1', 'd1', [{ clientLogId, drinkId: 'd1', seenAt: T1, rating: 1, note: null, ratedAt: T2 }], true);
    expect(store.getSnapshot().logs.get(clientLogId)?.rating).toBe(5);
  });

  it('forgets a refused log and its rating', async () => {
    const store = await signedIn();
    const { clientLogId } = await store.log({ drinkId: 'd1', gtin: GTIN, seenAt: T1 });
    await store.rate(clientLogId, { rating: 3, note: null }, T2);
    await store.dropLog('u1', clientLogId);
    expect(store.getSnapshot().logs.has(clientLogId)).toBe(false);
    expect(store.hasUnsent()).toBe(false);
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
