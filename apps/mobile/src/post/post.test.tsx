/**
 * Posting (D-39): today's logs as choices, sending a post for an existing or a new log, the
 * toast's quiet Post action, and Delete versus Report on feed rows.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { CreatePostRequest, FeedEntry } from '@app/shared';
import { ApiFailure, NetworkFailure, type ApiClient } from '../data/api/ApiClient';
import { StubAuthService } from '../data/auth/StubAuthService';
import { memoryTokenStore } from '../data/auth/TokenStore';
import { CatalogStore } from '../data/catalog/CatalogStore';
import { PendingDrinksStore } from '../data/catalog/PendingDrinksStore';
import { SeedCatalogSource } from '../data/catalog/SeedCatalogSource';
import { CollectionStore } from '../data/collection/CollectionStore';
import { Connection } from '../data/connection';
import { demoCatalog, demoDrinkId } from '../data/seed/demoCatalog';
import type { Services } from '../data/services';
import { memoryStorage } from '../data/storage';
import { demoFeed } from '../feed/demoFeed';
import { FeedEntryRow } from '../feed/FeedEntryRow';
import { confirmAdded } from '../log/addDrink';
import { ReminderStore } from '../reminders/ReminderStore';
import { SizeAnswerStore } from '../scan/SizeAnswerStore';
import { ThemeProvider } from '../theme';
import { toasts } from '../ui/toastStore';
import { postIntent } from './postIntent';
import { noteProblem, submitPost } from './submitPost';
import { todaysLogs } from './todaysLogs';

jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), selectionAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));

const DRINK = demoDrinkId(412);
const OTHER = demoDrinkId(88);

function entry(over: Partial<FeedEntry> = {}): FeedEntry {
  return { id: 'post-1', user: { id: 'u2', displayName: 'Marco', avatarUrl: null }, drinkId: DRINK, postedAt: new Date().toISOString(), rating: 4, note: null, photo: null, isMine: false, ...over };
}

async function makeServices(request: jest.Mock | null): Promise<Services> {
  const storage = memoryStorage();
  const catalogSource = new SeedCatalogSource();
  const catalog = new CatalogStore(storage);
  await catalog.syncAll(catalogSource);
  let n = 0;
  const s: Services = {
    mode: request ? 'api' : 'seed',
    catalog,
    catalogSource,
    collection: new CollectionStore(storage, () => `00000000-0000-4000-8000-00000000000${++n}`),
    auth: new StubAuthService(memoryTokenStore(), ['google']),
    sync: null,
    connection: new Connection(),
    api: request ? ({ request } as unknown as ApiClient) : null,
    sizes: new SizeAnswerStore(storage),
    reminders: new ReminderStore(storage, null),
    pending: new PendingDrinksStore(storage),
  };
  await s.auth.signIn('google');
  await s.collection.setUser(s.auth.getSnapshot()!.user.id);
  return s;
}

const bodyOf = (request: jest.Mock): CreatePostRequest => (request.mock.calls.at(-1) as unknown as [string, string, { body: CreatePostRequest }])[2].body;

afterEach(() => act(() => toasts.hide()));

describe('todaysLogs', () => {
  it("lists today's logs newest first, one per drink, and leaves out earlier days", async () => {
    const s = await makeServices(null);
    // Noon local time, so "today" never straddles midnight in the test.
    const now = new Date(2026, 10, 28, 12, 0, 0);
    const at = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
    await s.collection.log({ drinkId: DRINK, gtin: demoCatalog.variants.find((v) => v.drinkId === DRINK)!.gtin, seenAt: at(60) });
    const later = await s.collection.log({ drinkId: DRINK, gtin: demoCatalog.variants.find((v) => v.drinkId === DRINK)!.gtin, seenAt: at(5) });
    const other = await s.collection.log({ drinkId: OTHER, gtin: demoCatalog.variants.find((v) => v.drinkId === OTHER)!.gtin, seenAt: at(30) });
    await s.collection.log({ drinkId: OTHER, gtin: demoCatalog.variants.find((v) => v.drinkId === OTHER)!.gtin, seenAt: at(60 * 30) });
    const today = todaysLogs(s.collection.getSnapshot(), now);
    expect(today.map((l) => l.clientLogId)).toEqual([later.clientLogId, other.clientLogId]);
  });
});

describe('submitPost', () => {
  it('logs a picked drink first, then posts it with what the server needs to make the log', async () => {
    const request = jest.fn(async () => entry({ isMine: true }));
    const s = await makeServices(request);
    const result = await submitPost(s, { clientLogId: null, drinkId: DRINK, photoUri: null, note: '  Good cold. ', rating: 4 }, new Date());
    expect(result.kind).toBe('posted');
    const logId = (result as { clientLogId: string }).clientLogId;
    expect(s.collection.getSnapshot().logs.get(logId)).toMatchObject({ drinkId: DRINK, rating: 4 });
    const body = bodyOf(request);
    expect(body).toMatchObject({ clientLogId: logId, note: 'Good cold.', rating: 4 });
    expect(body.log?.barcode).toMatch(/^\d{14}$/);
    expect(body.ratedAt).toBeTruthy();
  });

  it('sends no log details for a log the server already has, and no rating when none is chosen', async () => {
    const request = jest.fn(async () => entry({ isMine: true }));
    const s = await makeServices(request);
    const { clientLogId } = await s.collection.log({ drinkId: DRINK, gtin: demoCatalog.variants.find((v) => v.drinkId === DRINK)!.gtin, seenAt: new Date().toISOString() });
    await s.collection.ackLog(s.auth.getSnapshot()!.user.id, clientLogId, s.collection.getSnapshot().entries.get(DRINK)!);
    await submitPost(s, { clientLogId, drinkId: DRINK, photoUri: null, note: '', rating: null }, new Date());
    expect(bodyOf(request)).toEqual({ clientLogId });
  });

  it('keeps a log it made when the post fails, so a retry posts the same log', async () => {
    const request = jest.fn(async () => Promise.reject(new NetworkFailure('down')));
    const s = await makeServices(request);
    const first = (await submitPost(s, { clientLogId: null, drinkId: DRINK, photoUri: null, note: '', rating: null }, new Date())) as { kind: string; clientLogId: string | null };
    expect(first.kind).toBe('offline');
    expect(first.clientLogId).toBeTruthy();
    expect(s.collection.getSnapshot().logs.size).toBe(1);
    await submitPost(s, { clientLogId: first.clientLogId, drinkId: DRINK, photoUri: null, note: '', rating: null }, new Date());
    expect(s.collection.getSnapshot().logs.size).toBe(1);
  });

  it('uploads a photo once, even when the post has to be retried', async () => {
    global.fetch = jest.fn(async () => ({ blob: async () => 'jpeg-bytes' })) as unknown as typeof fetch;
    let attempt = 0;
    const request = jest.fn(async (_method: string, path: string) => {
      if (path === '/posts/photos') return { photoId: 'photo-1', width: 1200, height: 900 };
      if (++attempt === 1) throw new NetworkFailure('down');
      return entry({ isMine: true });
    });
    const s = await makeServices(request);
    const draft = { clientLogId: null, drinkId: DRINK, photoUri: 'file:///photo-a.jpg', note: '', rating: null };
    const first = (await submitPost(s, draft, new Date())) as { kind: string; clientLogId: string | null };
    expect(first.kind).toBe('offline');
    expect((await submitPost(s, { ...draft, clientLogId: first.clientLogId }, new Date())).kind).toBe('posted');
    expect(request.mock.calls.filter((c) => c[1] === '/posts/photos')).toHaveLength(1);
    expect(bodyOf(request).photoId).toBe('photo-1');
  });

  it('says when this drink was posted today, and checks the note before sending', async () => {
    const request = jest.fn(async () => Promise.reject(new ApiFailure(409, 'already_posted', 'posted')));
    const s = await makeServices(request);
    expect((await submitPost(s, { clientLogId: null, drinkId: DRINK, photoUri: null, note: '', rating: null }, new Date())).kind).toBe('alreadyPosted');
    request.mockClear();
    const bad = await submitPost(s, { clientLogId: null, drinkId: DRINK, photoUri: null, note: 'see www.example.com', rating: null }, new Date());
    expect(bad).toMatchObject({ kind: 'note', problem: 'link' });
    expect(request).not.toHaveBeenCalled();
    expect(noteProblem('a'.repeat(201))).toBe('too_long');
    expect(noteProblem('   ')).toBeNull();
  });
});

describe('the toast after an Add', () => {
  it('offers a quiet Post for that log, and nothing in the offline build', async () => {
    const s = await makeServices(jest.fn());
    const onPost = jest.fn();
    confirmAdded(s, DRINK, { outcome: 'added', clientLogId: 'log-9' }, onPost);
    const toast = toasts.getSnapshot()!;
    expect(toast.text).toMatch(/^New to your collection · /);
    expect(toast.action?.label).toBe('Post');
    toast.action!.onPress();
    expect(onPost).toHaveBeenCalledWith('log-9');

    const offline = await makeServices(null);
    confirmAdded(offline, DRINK, { outcome: 'alreadyLogged', clientLogId: 'log-10' }, onPost);
    expect(toasts.getSnapshot()!.action).toBeUndefined();
  });
});

describe('scan to post', () => {
  it('is used once, then scans open drink pages again', () => {
    postIntent.start();
    expect(postIntent.take()).toBe(true);
    expect(postIntent.take()).toBe(false);
    postIntent.start();
    postIntent.clear();
    expect(postIntent.active).toBe(false);
  });
});

describe('FeedEntryRow actions', () => {
  const drink = demoCatalog.drinks.find((d) => d.id === DRINK)!;
  const brand = demoCatalog.brands.find((b) => b.id === drink.brandId);

  it.each([
    ['your own post', true, 'Delete'],
    ["someone else's post", false, 'Report'],
  ])('offers the right action on %s', async (_label, isMine, action) => {
    const onReport = jest.fn();
    const onDelete = jest.fn();
    await render(
      <ThemeProvider override="paper">
        <FeedEntryRow entry={entry({ isMine })} drink={drink} brand={brand} now={new Date()} onOpenDrink={jest.fn()} onReport={onReport} onDelete={onDelete} />
      </ThemeProvider>,
    );
    expect(screen.getByText(action)).toBeTruthy();
    await fireEvent.press(screen.getByText(action));
    expect(isMine ? onDelete : onReport).toHaveBeenCalled();
    expect(isMine ? onReport : onDelete).not.toHaveBeenCalled();
  });

  it('never shows a location or a count', () => {
    for (const e of demoFeed(new Date(), demoCatalog.drinks)) expect(JSON.stringify(e)).not.toMatch(/geohash|count|total/i);
  });
});
