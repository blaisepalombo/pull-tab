import type { CollectionEntry, LogResult, Page, RatedLog, RateLogResult, SignInResponse } from '@app/shared';
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { demoDrinks, demoVariants } from '../seed/demoCatalog';
import { call, expectError, resetDb, signIn } from './helpers/app';

let session: SignInResponse;
beforeEach(async () => {
  await resetDb();
  session = await signIn();
});

const single = demoVariants.find((v) => v.drinkId === demoDrinks[0].id && v.packCount === 1)!;
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

async function logOnce(token = session.accessToken, seenAt = minutesAgo(30)) {
  const clientLogId = crypto.randomUUID();
  const res = await call<LogResult>('POST', '/collection', { token, body: { clientLogId, barcode: single.code, seenAt } });
  expect(res.status).toBe(201);
  return clientLogId;
}

function rate(clientLogId: string, body: Record<string, unknown>, token: string | null = session.accessToken) {
  return call<RateLogResult>('PUT', `/collection/logs/${clientLogId}/rating`, { ...(token ? { token } : null), body: { ratedAt: minutesAgo(1), ...body } });
}

function clear(clientLogId: string, ratedAt = minutesAgo(0), token = session.accessToken) {
  return call<RateLogResult>('DELETE', `/collection/logs/${clientLogId}/rating?ratedAt=${encodeURIComponent(ratedAt)}`, { token });
}

async function entry(): Promise<CollectionEntry> {
  const res = await call<Page<CollectionEntry>>('GET', '/collection', { token: session.accessToken });
  return res.body.items.find((e) => e.drinkId === single.drinkId)!;
}

function ratings(query = '') {
  return call<Page<RatedLog>>('GET', `/collection/${single.drinkId}/ratings${query}`, { token: session.accessToken });
}

describe('PUT /collection/logs/:clientLogId/rating', () => {
  it('rates one log, trims the note, and returns the new average', async () => {
    const id = await logOnce();
    const res = await rate(id, { rating: 4, note: '  Crisp.  ' });
    expect(res.status).toBe(200);
    expect(res.body.log).toMatchObject({ clientLogId: id, drinkId: single.drinkId, rating: 4, note: 'Crisp.' });
    expect(res.body.averageRating).toBe(4);
  });

  it('averages every rated log of the drink to one decimal, ignoring unrated ones', async () => {
    const [a, b, c] = [await logOnce(), await logOnce(), await logOnce()];
    await logOnce(); // never rated
    await rate(a, { rating: 5 });
    await rate(b, { rating: 4 });
    const res = await rate(c, { rating: 4 });
    expect(res.body.averageRating).toBe(4.3);
    expect((await entry()).averageRating).toBe(4.3);
  });

  it('keeps the newest ratedAt: an older change sent later is ignored', async () => {
    const id = await logOnce();
    await rate(id, { rating: 5, ratedAt: minutesAgo(1) });
    const stale = await rate(id, { rating: 2, ratedAt: minutesAgo(10) });
    expect(stale.status).toBe(200);
    expect(stale.body.log?.rating).toBe(5);
    expect(stale.body.averageRating).toBe(5);
  });

  it("puts the drink's most recent log, rated or not, on its entry (for \"Rate your last log\")", async () => {
    const older = await logOnce(session.accessToken, minutesAgo(60));
    await rate(older, { rating: 4 });
    const newer = await logOnce(session.accessToken, minutesAgo(10));
    expect((await entry()).lastLog).toMatchObject({ clientLogId: newer, rating: null, note: null, ratedAt: null });
    await rate(newer, { rating: 2, note: 'Warm' });
    expect((await entry()).lastLog).toMatchObject({ clientLogId: newer, rating: 2, note: 'Warm' });
  });

  it('moves the drink up a sync by updatedAt', async () => {
    const id = await logOnce();
    const before = (await entry()).updatedAt;
    await rate(id, { rating: 3 });
    expect((await entry()).updatedAt > before).toBe(true);
  });

  it("returns log_not_found for a log the server hasn't received, or another user's", async () => {
    expectError(await rate(crypto.randomUUID(), { rating: 3 }), 404, 'log_not_found');
    const other = await signIn('apple');
    const theirs = await logOnce(other.accessToken);
    expectError(await rate(theirs, { rating: 3 }), 404, 'log_not_found');
  });

  it.each([
    [{ rating: 0 }],
    [{ rating: 6 }],
    [{ rating: 2.5 }],
    [{ rating: null }],
    [{}],
    [{ rating: 3, note: 'x'.repeat(501) }],
    [{ rating: 3, ratedAt: 'yesterday' }],
    [{ rating: 3, ratedAt: new Date(Date.now() + 3_600_000).toISOString() }],
    [{ rating: 3, drinkId: 'x' }],
  ])('rejects %j', async (body) => {
    const id = await logOnce();
    expectError(await rate(id, body), 400, 'validation_failed');
  });

  it('rejects a non-uuid log id and requires sign-in', async () => {
    expectError(await rate('nope', { rating: 3 }), 400, 'validation_failed');
    expectError(await rate(crypto.randomUUID(), { rating: 3 }, null), 401, 'unauthorized');
  });
});

describe('averages and last logs are per drink', () => {
  it('keeps each drink to its own logs', async () => {
    const other = demoVariants.find((v) => v.drinkId === demoDrinks[1].id && v.packCount === 1)!;
    const mine = await logOnce(session.accessToken, minutesAgo(40));
    const theirsId = crypto.randomUUID();
    await call('POST', '/collection', { token: session.accessToken, body: { clientLogId: theirsId, barcode: other.code, seenAt: minutesAgo(5) } });
    await rate(mine, { rating: 5 });
    await rate(theirsId, { rating: 1 });
    const res = await call<Page<CollectionEntry>>('GET', '/collection', { token: session.accessToken });
    const byDrink = new Map(res.body.items.map((e) => [e.drinkId, e]));
    expect(byDrink.get(single.drinkId)).toMatchObject({ averageRating: 5, lastLog: { clientLogId: mine } });
    expect(byDrink.get(other.drinkId)).toMatchObject({ averageRating: 1, lastLog: { clientLogId: theirsId } });
  });

  it("never mixes in another user's ratings of the same drink", async () => {
    const otherUser = await signIn('apple');
    const theirs = await logOnce(otherUser.accessToken);
    await rate(theirs, { rating: 1 }, otherUser.accessToken);
    const mine = await logOnce();
    const res = await rate(mine, { rating: 5 });
    expect(res.body.averageRating).toBe(5);
    expect((await entry()).lastLog?.clientLogId).toBe(mine);
  });
});

describe('DELETE /collection/logs/:clientLogId/rating', () => {
  it('clears the rating and note, and the average follows', async () => {
    const [a, b] = [await logOnce(), await logOnce()];
    await rate(a, { rating: 5, note: 'Good' });
    await rate(b, { rating: 3 });
    const res = await clear(a);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ log: null, averageRating: 3 });
    const row = await env.DB.prepare('SELECT rating, note FROM sightings WHERE client_log_id = ?').bind(a).first();
    expect(row).toEqual({ rating: null, note: null });
  });

  it('ignores a clear older than the rating it would remove', async () => {
    const id = await logOnce();
    await rate(id, { rating: 4, ratedAt: minutesAgo(1) });
    const res = await clear(id, minutesAgo(5));
    expect(res.body.log?.rating).toBe(4);
  });

  it('needs ratedAt, the user and an existing log', async () => {
    const id = await logOnce();
    expectError(await call('DELETE', `/collection/logs/${id}/rating`, { token: session.accessToken }), 400, 'validation_failed');
    expectError(await call('DELETE', `/collection/logs/${id}/rating?ratedAt=${encodeURIComponent(minutesAgo(0))}`, {}), 401, 'unauthorized');
    expectError(await clear(crypto.randomUUID()), 404, 'log_not_found');
  });
});

describe('GET /collection/:drinkId/ratings', () => {
  it('lists rated logs only, newest first, with no count (D-12)', async () => {
    const older = await logOnce(session.accessToken, minutesAgo(60));
    const newer = await logOnce(session.accessToken, minutesAgo(30));
    await logOnce(); // unrated: never listed
    await rate(older, { rating: 2 });
    await rate(newer, { rating: 5, note: 'Better cold' });
    const res = await ratings();
    expect(res.status).toBe(200);
    expect(res.body.items.map((l) => [l.clientLogId, l.rating, l.note])).toEqual([
      [newer, 5, 'Better cold'],
      [older, 2, null],
    ]);
    expect(Object.keys(res.body)).toEqual(['items', 'nextCursor']);
  });

  it('pages with a cursor without skipping or repeating', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) ids.push(await logOnce(session.accessToken, minutesAgo(50 - i)));
    for (const id of ids) await rate(id, { rating: 3 });
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const res: { body: Page<RatedLog> } = await ratings(`?limit=2${cursor ? `&cursor=${cursor}` : ''}`);
      seen.push(...res.body.items.map((l) => l.clientLogId));
      cursor = res.body.nextCursor;
    } while (cursor);
    expect(seen).toEqual([...ids].reverse());
  });

  it("never lists another user's ratings", async () => {
    const other = await signIn('apple');
    const theirs = await logOnce(other.accessToken);
    await rate(theirs, { rating: 5 }, other.accessToken);
    expect((await ratings()).body.items).toEqual([]);
  });

  it('rejects a bad cursor, a bad limit and a non-uuid drink id', async () => {
    const t = session.accessToken;
    expectError(await ratings('?cursor=nope'), 400, 'validation_failed');
    expectError(await ratings('?limit=101'), 400, 'validation_failed');
    expectError(await call('GET', '/collection/nope/ratings', { token: t }), 400, 'validation_failed');
    expectError(await call('GET', `/collection/${single.drinkId}/ratings`, {}), 401, 'unauthorized');
  });
});
