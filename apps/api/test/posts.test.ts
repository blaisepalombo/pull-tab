/**
 * Posts are shared logs (D-39): posting, the feed, photos, reports and hides. Drinks here are
 * the invented demo catalog.
 */
import type { FeedEntry, Page, PostPhotoUpload, SignInResponse } from '@app/shared';
import { computeCheckDigit } from '@app/shared/gtin';
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { sweepUnattachedPhotos } from '../src/services/postPhotos';
import { demoDrinks, demoVariants } from '../seed/demoCatalog';
import { actionLimit, app, call, db, expectError, rateLimit, resetDb, signIn } from './helpers/app';
import { exif, includes, makeJpeg } from './helpers/jpeg';

let me: SignInResponse;
let other: SignInResponse;
beforeEach(async () => {
  await resetDb();
  me = await signIn('google', { displayName: 'Ines' });
  other = await signIn('apple', { displayName: 'Marco' });
});

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
const variantOf = (i: number) => demoVariants.find((v) => v.drinkId === demoDrinks[i]!.id)!;

function log(clientLogId: string, i = 0, token = me.accessToken) {
  return call('POST', '/collection', { token, body: { clientLogId, barcode: variantOf(i).code, seenAt: minutesAgo(5) } });
}

// `any` body: a FeedEntry on success, an ApiError otherwise.
function post(body: Record<string, unknown>, token = me.accessToken) {
  return call('POST', '/posts', { token, body });
}

/** POST /posts and a log made in the same request. */
function postNew(i = 0, extra: Record<string, unknown> = {}, token = me.accessToken) {
  return post({ clientLogId: crypto.randomUUID(), log: { barcode: variantOf(i).code, seenAt: minutesAgo(1) }, ...extra }, token);
}

const feed = (token?: string, query = '') => call<Page<FeedEntry>>('GET', `/feed${query}`, token ? { token } : {});

async function upload(bytes: Uint8Array, token = me.accessToken, type = 'image/jpeg') {
  const res = await app.request('/posts/photos', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': type }, body: bytes }, env);
  const text = await res.text();
  return { status: res.status, body: text ? (JSON.parse(text) as PostPhotoUpload & { error?: { code: string } }) : null };
}

describe('POST /posts', () => {
  it('shares a log that exists, with a note and a rating that becomes the log’s own', async () => {
    const clientLogId = crypto.randomUUID();
    expect((await log(clientLogId)).status).toBe(201);
    const res = await post({ clientLogId, note: '  Tart,   not syrupy. ', rating: 4, ratedAt: minutesAgo(0) });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ drinkId: demoDrinks[0]!.id, note: 'Tart, not syrupy.', rating: 4, photo: null, isMine: true, user: { displayName: 'Ines' } });
    const ratings = await call('GET', `/collection/${demoDrinks[0]!.id}/ratings`, { token: me.accessToken });
    expect(ratings.body.items).toEqual([expect.objectContaining({ clientLogId, rating: 4 })]);
  });

  it('logs a drink in the same request when the server has no log yet, and the queued log replays', async () => {
    const clientLogId = crypto.randomUUID();
    const res = await post({ clientLogId, log: { barcode: variantOf(1).code, seenAt: minutesAgo(3) } });
    expect(res.status).toBe(201);
    const replay = await log(clientLogId, 1);
    expect(replay.status).toBe(200);
    const sightings = await env.DB.prepare('SELECT count(*) AS n FROM sightings WHERE client_log_id = ?').bind(clientLogId).first<{ n: number }>();
    expect(sightings!.n).toBe(1);
  });

  it('needs the log or what to log, a known barcode, and the same barcode on a resend', async () => {
    expectError(await post({ clientLogId: crypto.randomUUID() }), 404, 'log_not_found');
    expectError(await post({ clientLogId: crypto.randomUUID(), log: { barcode: '00000000000017', seenAt: minutesAgo(1) } }), 404, 'unknown_barcode');
    const clientLogId = crypto.randomUUID();
    await log(clientLogId, 0);
    expectError(await post({ clientLogId, log: { barcode: variantOf(2).code, seenAt: minutesAgo(1) } }), 409, 'client_log_id_conflict');
  });

  it('gives the same post for the same log, once only, even when sent twice at once', async () => {
    const clientLogId = crypto.randomUUID();
    await log(clientLogId);
    const [a, b] = await Promise.all([post({ clientLogId }), post({ clientLogId })]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(a.body.id).toBe(b.body.id);
    const again = await post({ clientLogId });
    expect(again.status).toBe(200);
    expect(again.body.id).toBe(a.body.id);
  });

  it('refuses a second post of the same drink within a day, and allows it once that post is deleted', async () => {
    const first = await postNew(0);
    const second = await postNew(0);
    expectError(second, 409, 'already_posted');
    expect(second.body.error.details.postId).toBe(first.body.id);
    expect((await postNew(1)).status).toBe(201);
    expect((await call('DELETE', `/posts/${first.body.id}`, { token: me.accessToken })).status).toBe(204);
    expect((await postNew(0)).status).toBe(201);
  });

  it('refuses a different note for a log that is already posted, rather than dropping it', async () => {
    const clientLogId = crypto.randomUUID();
    await log(clientLogId);
    const first = await post({ clientLogId, note: 'first' });
    const changed = await post({ clientLogId, note: 'second' });
    expectError(changed, 409, 'already_posted');
    expect(changed.body.error.details.postId).toBe(first.body.id);
    expect((await post({ clientLogId, note: 'first' })).status).toBe(200);
  });

  it('lets only one of two posts of the same drink sent at once land', async () => {
    const [a, b] = await Promise.all([postNew(0), postNew(0)]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    const n = await env.DB.prepare('SELECT count(*) AS n FROM posts').first<{ n: number }>();
    expect(n!.n).toBe(1);
  });

  it('leaves the log’s rating alone when the post is refused', async () => {
    const up = await upload(makeJpeg());
    await postNew(0, { photoId: up.body!.photoId });
    const clientLogId = crypto.randomUUID();
    await log(clientLogId, 1);
    expectError(await post({ clientLogId, rating: 2, ratedAt: minutesAgo(0), photoId: up.body!.photoId }), 409, 'photo_in_use');
    const row = await env.DB.prepare('SELECT rating FROM sightings WHERE client_log_id = ?').bind(clientLogId).first();
    expect(row).toEqual({ rating: null });
  });

  it('allows the same drink again after a day', async () => {
    const first = await postNew(0);
    await env.DB.prepare('UPDATE posts SET created_at = ? WHERE id = ?').bind(minutesAgo(25 * 60), first.body.id).run();
    expect((await postNew(0)).status).toBe(201);
  });

  it('keeps a newer rating over an older one sent with a post', async () => {
    const clientLogId = crypto.randomUUID();
    await log(clientLogId);
    await call('PUT', `/collection/logs/${clientLogId}/rating`, { token: me.accessToken, body: { rating: 5, ratedAt: minutesAgo(1) } });
    const res = await post({ clientLogId, rating: 2, ratedAt: minutesAgo(3) });
    expect(res.body.rating).toBe(5);
  });

  it('refuses a rating without its time, a blocked note, a link and an over-long note', async () => {
    expectError(await postNew(0, { rating: 4 }), 400, 'validation_failed');
    const blocked = await postNew(0, { note: 'tastes like sh1t' });
    expectError(blocked, 400, 'note_not_allowed');
    expect(blocked.body.error.details.note).toBe('blocked_word');
    expect((await postNew(0, { note: 'deals at www.example.com' })).body.error.details.note).toBe('link');
    expect((await postNew(0, { note: 'a'.repeat(201) })).body.error.details.note).toBe('too_long');
  });

  it('needs sign-in, and stops when the post limit is used up', async () => {
    expectError(await postNew(0, {}, ''), 401, 'unauthorized');
    actionLimit.refuse.add('post');
    expectError(await postNew(0), 429, 'rate_limited');
    rateLimit.allow = false;
    actionLimit.refuse.clear();
    expectError(await postNew(1), 429, 'rate_limited');
  });
});

describe('photos', () => {
  it('stores a photo without its metadata and shows it on the post', async () => {
    const up = await upload(makeJpeg({ before: [exif()] }));
    expect(up.status).toBe(201);
    expect(up.body).toMatchObject({ width: 1200, height: 900 });
    const row = await env.DB.prepare('SELECT r2_key, source, author, license, source_url FROM post_photos WHERE id = ?').bind(up.body!.photoId).first<Record<string, string | null>>();
    expect(row).toMatchObject({ source: 'user', author: 'Ines', source_url: null });
    expect(row!.license).toBeTruthy();
    const stored = await env.IMAGES.get(row!.r2_key!);
    const bytes = new Uint8Array(await stored!.arrayBuffer());
    expect(includes(bytes, 'Exif')).toBe(false);
    expect(includes(bytes, 'GPS')).toBe(false);

    // Not served until a post shows it.
    expect((await app.request(`/photos/${up.body!.photoId}`, {}, env)).status).toBe(404);
    const res = await postNew(0, { photoId: up.body!.photoId });
    expect(res.body.photo).toMatchObject({ width: 1200, height: 900 });
    expect(res.body.photo!.url).toMatch(new RegExp(`/photos/${up.body!.photoId}$`));
    const served = await app.request(`/photos/${up.body!.photoId}`, {}, env);
    expect(served.status).toBe(200);
    expect(served.headers.get('Content-Type')).toBe('image/jpeg');
  });

  it('refuses other types, bad JPEGs, wrong sizes and too-large files', async () => {
    expectError(await upload(new Uint8Array([1, 2, 3]), me.accessToken, 'image/png') as never, 415, 'unsupported_media_type');
    expect((await upload(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).body!.error!.code).toBe('invalid_photo');
    expect((await upload(makeJpeg({ width: 100, height: 100 }))).body!.error!.code).toBe('invalid_photo');
    expect((await upload(makeJpeg({ width: 5000, height: 1000 }))).body!.error!.code).toBe('invalid_photo');
    const huge = new Uint8Array(2 * 1024 * 1024 + 1);
    expect((await upload(huge)).status).toBe(413);
    expect((await upload(makeJpeg(), '')).status).toBe(401);
    actionLimit.refuse.add('photo');
    expect((await upload(makeJpeg())).body!.error!.code).toBe('rate_limited');
  });

  it('attaches only your own fresh photo, to one post', async () => {
    const mine = await upload(makeJpeg());
    expectError(await postNew(0, { photoId: mine.body!.photoId }, other.accessToken), 404, 'photo_not_found');
    expect((await postNew(0, { photoId: mine.body!.photoId })).status).toBe(201);
    expectError(await postNew(1, { photoId: mine.body!.photoId }), 409, 'photo_in_use');
    const stale = await upload(makeJpeg());
    await env.DB.prepare('UPDATE post_photos SET created_at = ? WHERE id = ?').bind(minutesAgo(61), stale.body!.photoId).run();
    expectError(await postNew(2, { photoId: stale.body!.photoId }), 404, 'photo_not_found');
  });

  it('caps photos waiting to be posted, and the sweep removes old unattached ones', async () => {
    for (let i = 0; i < 5; i++) expect((await upload(makeJpeg())).status).toBe(201);
    expect((await upload(makeJpeg())).body!.error!.code).toBe('rate_limited');
    const kept = await upload(makeJpeg(), other.accessToken);
    await postNew(0, { photoId: kept.body!.photoId }, other.accessToken);
    await env.DB.prepare('UPDATE post_photos SET created_at = ?').bind(minutesAgo(90)).run();
    expect(await sweepUnattachedPhotos(db, env.IMAGES)).toBe(5);
    const left = await env.DB.prepare('SELECT id FROM post_photos').all();
    expect(left.results).toEqual([{ id: kept.body!.photoId }]);
  });
});

describe('GET /feed', () => {
  it('lists posts newest first for anyone, with exactly the shown fields: no counts, no location', async () => {
    const a = await postNew(0, { note: 'first' });
    const b = await postNew(1, {}, other.accessToken);
    const res = await feed();
    expect(res.status).toBe(200);
    expect(res.body.items.map((e) => e.id)).toEqual([b.body.id, a.body.id]);
    expect(Object.keys(res.body).sort()).toEqual(['items', 'nextCursor']);
    expect(Object.keys(res.body.items[0]!).sort()).toEqual(['drinkId', 'id', 'isMine', 'note', 'photo', 'postedAt', 'rating', 'user']);
    expect(JSON.stringify(res.body)).not.toMatch(/geohash|count|total/i);
    expect(res.body.items.every((e) => !e.isMine)).toBe(true);
    expect((await feed(me.accessToken)).body.items.find((e) => e.id === a.body.id)!.isMine).toBe(true);
  });

  it('pages with a cursor, with no gaps or repeats when posts share a time', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) ids.push((await postNew(i)).body.id);
    await env.DB.prepare('UPDATE posts SET created_at = ?').bind(minutesAgo(2)).run();
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page: Awaited<ReturnType<typeof feed>> = await feed(undefined, `?limit=2${cursor ? `&cursor=${cursor}` : ''}`);
      seen.push(...page.body.items.map((e) => e.id));
      cursor = page.body.nextCursor;
    } while (cursor);
    expect(seen.sort()).toEqual(ids.sort());
    expectError(await feed(undefined, '?cursor=nope'), 400, 'validation_failed');
  });

  it("never shows another user's pending drink, and shows yours to you", async () => {
    const quick = await call('POST', '/submissions/new-drink', {
      token: me.accessToken,
      body: { clientLogId: crypto.randomUUID(), barcode: '81000000307' + computeCheckDigit('81000000307'), seenAt: minutesAgo(1), brandName: 'Fizzwick', flavor: 'Cream Soda', sizeMl: null, sugarFree: false },
    });
    expect(quick.status).toBe(201);
    const pendingPost = await post({ clientLogId: (await env.DB.prepare('SELECT client_log_id AS c FROM sightings WHERE drink_id = ?').bind(quick.body.drink.id).first<{ c: string }>())!.c });
    expect(pendingPost.status).toBe(201);
    expect((await feed(other.accessToken)).body.items).toEqual([]);
    expect((await feed()).body.items).toEqual([]);
    expect((await feed(me.accessToken)).body.items.map((e) => e.id)).toEqual([pendingPost.body.id]);
  });

  it('leaves out people you hid, and brings them back when you show them again', async () => {
    await postNew(0, {}, other.accessToken);
    expect((await call('POST', `/me/hides/${other.user.id}`, { token: me.accessToken })).status).toBe(204);
    expect((await call('POST', `/me/hides/${other.user.id}`, { token: me.accessToken })).status).toBe(204);
    expect((await feed(me.accessToken)).body.items).toEqual([]);
    expect((await feed(other.accessToken)).body.items).toHaveLength(1);
    const hidden = await call('GET', '/me/hides', { token: me.accessToken });
    expect(hidden.body.items).toEqual([expect.objectContaining({ user: expect.objectContaining({ id: other.user.id, displayName: 'Marco' }) })]);
    expect((await call('DELETE', `/me/hides/${other.user.id}`, { token: me.accessToken })).status).toBe(204);
    expect((await feed(me.accessToken)).body.items).toHaveLength(1);
  });

  it('refuses hiding yourself or someone who does not exist, and needs sign-in', async () => {
    expectError(await call('POST', `/me/hides/${me.user.id}`, { token: me.accessToken }), 400, 'validation_failed');
    expectError(await call('POST', `/me/hides/${crypto.randomUUID()}`, { token: me.accessToken }), 404, 'not_found');
    expectError(await call('GET', '/me/hides'), 401, 'unauthorized');
    expectError(await call('POST', `/me/hides/${other.user.id}`), 401, 'unauthorized');
    expectError(await call('DELETE', `/me/hides/${other.user.id}`), 401, 'unauthorized');
    expectError(await call('DELETE', `/posts/${crypto.randomUUID()}`), 401, 'unauthorized');
    expectError(await call('POST', `/posts/${crypto.randomUUID()}/report`, { body: { reason: 'spam' } }), 401, 'unauthorized');
  });

  it('pages the hidden list with a cursor', async () => {
    const third = await signIn('google', { subject: 'third-user', displayName: 'Dee' });
    await call('POST', `/me/hides/${other.user.id}`, { token: me.accessToken });
    await call('POST', `/me/hides/${third.user.id}`, { token: me.accessToken });
    const first = await call('GET', '/me/hides?limit=1', { token: me.accessToken });
    expect(first.body.items).toHaveLength(1);
    const second = await call('GET', `/me/hides?limit=1&cursor=${first.body.nextCursor}`, { token: me.accessToken });
    expect(second.body.items).toHaveLength(1);
    expect(second.body.items[0].user.id).not.toBe(first.body.items[0].user.id);
    expect(second.body.nextCursor).toBeNull();
  });
});

describe('DELETE /posts/:id', () => {
  it('deletes your post and its photo, and keeps the log and its rating', async () => {
    const up = await upload(makeJpeg());
    const clientLogId = crypto.randomUUID();
    await log(clientLogId);
    const p = await post({ clientLogId, rating: 3, ratedAt: minutesAgo(0), photoId: up.body!.photoId });
    expectError(await call('DELETE', `/posts/${p.body.id}`, { token: other.accessToken }), 404, 'not_found');
    expect((await call('DELETE', `/posts/${p.body.id}`, { token: me.accessToken })).status).toBe(204);
    expectError(await call('DELETE', `/posts/${p.body.id}`, { token: me.accessToken }), 404, 'not_found');
    const sighting = await env.DB.prepare('SELECT rating FROM sightings WHERE client_log_id = ?').bind(clientLogId).first();
    expect(sighting).toEqual({ rating: 3 });
    expect((await feed()).body.items).toEqual([]);
    // The photo goes now, or at the next sweep at the latest.
    await sweepUnattachedPhotos(db, env.IMAGES, Date.now() + 2 * 60 * 60 * 1000);
    expect(await env.DB.prepare('SELECT id FROM post_photos').first()).toBeNull();
  });
});

describe('POST /posts/:id/report', () => {
  it('stores a report of the entry, the note or the photo, once each', async () => {
    const up = await upload(makeJpeg(), other.accessToken);
    const p = await postNew(0, { note: 'odd', photoId: up.body!.photoId }, other.accessToken);
    for (const target of ['entry', 'note', 'photo', 'photo']) {
      expect((await call('POST', `/posts/${p.body.id}/report`, { token: me.accessToken, body: { reason: 'offensive', target } })).status).toBe(204);
    }
    const rows = await env.DB.prepare('SELECT target, reason, status FROM reports ORDER BY target').all();
    expect(rows.results).toEqual([
      { target: 'entry', reason: 'offensive', status: 'open' },
      { target: 'note', reason: 'offensive', status: 'open' },
      { target: 'photo', reason: 'offensive', status: 'open' },
    ]);
  });

  it('refuses a target the post lacks, your own post, a hidden or missing post, and too many reports', async () => {
    const p = await postNew(0, {}, other.accessToken);
    const report = (body: Record<string, unknown>, id = p.body.id, token = me.accessToken) => call('POST', `/posts/${id}/report`, { token, body });
    expectError(await report({ reason: 'spam', target: 'photo' }), 400, 'validation_failed');
    expectError(await report({ reason: 'spam', target: 'note' }), 400, 'validation_failed');
    expectError(await report({ reason: 'spam' }, p.body.id, other.accessToken), 400, 'validation_failed');
    expectError(await report({ reason: 'spam' }, crypto.randomUUID()), 404, 'not_found');
    expectError(await report({ reason: 'rude' }), 400, 'validation_failed');
    await call('POST', `/me/hides/${other.user.id}`, { token: me.accessToken });
    expectError(await report({ reason: 'spam' }), 404, 'not_found');
    await call('DELETE', `/me/hides/${other.user.id}`, { token: me.accessToken });
    actionLimit.refuse.add('report');
    expectError(await report({ reason: 'spam' }), 429, 'rate_limited');
  });

  it("removes a post's reports with the post", async () => {
    const p = await postNew(0, {}, other.accessToken);
    await call('POST', `/posts/${p.body.id}/report`, { token: me.accessToken, body: { reason: 'spam' } });
    await call('DELETE', `/posts/${p.body.id}`, { token: other.accessToken });
    expect(await env.DB.prepare('SELECT id FROM reports').first()).toBeNull();
  });
});

describe('account deletion with posts (D-23)', () => {
  it('removes their posts, photos (from R2 too), reports and hides, and their posts leave the feed', async () => {
    const up = await upload(makeJpeg());
    const key = (await env.DB.prepare('SELECT r2_key FROM post_photos WHERE id = ?').bind(up.body!.photoId).first<{ r2_key: string }>())!.r2_key;
    const mine = await postNew(0, { photoId: up.body!.photoId });
    const theirs = await postNew(1, {}, other.accessToken);
    await call('POST', `/posts/${theirs.body.id}/report`, { token: me.accessToken, body: { reason: 'spam' } });
    await call('POST', `/posts/${mine.body.id}/report`, { token: other.accessToken, body: { reason: 'spam' } });
    await call('POST', `/me/hides/${other.user.id}`, { token: me.accessToken });
    await call('POST', `/me/hides/${me.user.id}`, { token: other.accessToken });
    expect((await call('DELETE', '/me', { token: me.accessToken })).status).toBe(204);
    expect(await env.IMAGES.get(key)).toBeNull();
    for (const table of ['post_photos', 'reports', 'user_hides']) {
      expect(await env.DB.prepare(`SELECT count(*) AS n FROM ${table}`).first()).toEqual({ n: 0 });
    }
    expect((await feed()).body.items.map((e) => e.id)).toEqual([theirs.body.id]);
  });
});
