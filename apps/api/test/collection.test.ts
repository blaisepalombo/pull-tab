import type { ApiError, LogResult, SignInResponse } from '@app/shared';
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { encodeCursor } from '../src/lib/cursor';
import { demoDrinks, demoVariants } from '../seed/demoCatalog';
import { call, expectError, rateLimit, resetDb, signIn } from './helpers/app';

let session: SignInResponse;
beforeEach(async () => {
  await resetDb();
  session = await signIn();
});

const variantOf = (drinkIndex: number) => demoVariants.find((v) => v.drinkId === demoDrinks[drinkIndex]!.id)!;
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

function log(body: Record<string, unknown>, token = session.accessToken) {
  return call<LogResult>('POST', '/collection', {
    token,
    body: { clientLogId: crypto.randomUUID(), seenAt: minutesAgo(1), ...body },
  });
}

describe('POST /collection', () => {
  it('adds a new drink to the collection and records a sighting', async () => {
    const v = variantOf(0);
    const seenAt = minutesAgo(10);
    const res = await log({ barcode: v.code, seenAt, geohash5: '9q8yy' });
    expect(res.status).toBe(201);
    expect(res.body.addedToCollection).toBe(true);
    expect(res.body.newBadges).toEqual([]);
    expect(res.body.entry).toMatchObject({ drinkId: v.drinkId, firstLoggedAt: seenAt, firstVariantGtin: v.gtin, rating: null, notes: null });
    expect(res.body.sighting).toMatchObject({ drinkId: v.drinkId, gtin: v.gtin, seenAt, geohash5: '9q8yy' });
  });

  it('logs the same drink again as a sighting only, from any of its barcodes', async () => {
    const [first, second] = demoVariants.filter((v) => v.drinkId === demoDrinks[0].id);
    await log({ barcode: first!.code });
    const res = await log({ barcode: `0${second!.code}` });
    expect(res.status).toBe(201);
    expect(res.body.addedToCollection).toBe(false);
    expect(res.body.entry.firstVariantGtin).toBe(first!.gtin);
    expect(res.body.sighting.gtin).toBe(second!.gtin);
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM sightings').first<{ n: number }>();
    expect(n?.n).toBe(2);
  });

  it('logging a multipack barcode logs the single-can drink', async () => {
    const pack = demoVariants.find((v) => v.packCount === 4)!;
    const res = await log({ barcode: pack.code });
    expect(res.body.entry.drinkId).toBe(pack.drinkId);
  });

  it('returns the original result for a repeated clientLogId', async () => {
    const v = variantOf(0);
    const body = { clientLogId: crypto.randomUUID(), barcode: v.code, seenAt: minutesAgo(5) };
    const first = await log(body);
    const again = await log(body);
    expect(first.status).toBe(201);
    expect(again.status).toBe(200);
    expect(again.body).toEqual(first.body);
    expect(again.body.addedToCollection).toBe(true);
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM sightings').first<{ n: number }>();
    expect(n?.n).toBe(1);
  });

  it('accepts a repeat that sends another reading of the same barcode', async () => {
    const v = variantOf(0);
    const clientLogId = crypto.randomUUID();
    await log({ clientLogId, barcode: v.code });
    expect((await log({ clientLogId, barcode: v.gtin })).status).toBe(200);
  });

  it('handles concurrent requests with the same clientLogId', async () => {
    const body = { clientLogId: crypto.randomUUID(), barcode: variantOf(0).code, seenAt: minutesAgo(1) };
    const results = await Promise.all([log(body), log(body), log(body)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 200, 201]);
    expect(new Set(results.map((r) => r.body.sighting.id)).size).toBe(1);
    expect(results.every((r) => r.body.addedToCollection)).toBe(true);
  });

  it('rejects a clientLogId reused for a different barcode', async () => {
    const clientLogId = crypto.randomUUID();
    await log({ clientLogId, barcode: variantOf(0).code });
    expectError(await log({ clientLogId, barcode: variantOf(3).code }), 409, 'client_log_id_conflict');
  });

  it('keeps clientLogIds per user', async () => {
    const other = await signIn('apple');
    const clientLogId = crypto.randomUUID();
    expect((await log({ clientLogId, barcode: variantOf(0).code })).status).toBe(201);
    expect((await log({ clientLogId, barcode: variantOf(0).code }, other.accessToken)).status).toBe(201);
  });

  it('moves the first-logged date back when an earlier offline log arrives late', async () => {
    const [a, b] = demoVariants.filter((v) => v.drinkId === demoDrinks[0].id);
    const later = await log({ barcode: a!.code, seenAt: minutesAgo(5) });
    const earlier = await log({ barcode: b!.code, seenAt: minutesAgo(60) });
    expect(earlier.status).toBe(201);
    expect(earlier.body.addedToCollection).toBe(false);
    expect(Date.parse(earlier.body.entry.firstLoggedAt)).toBeLessThan(Date.parse(later.body.entry.firstLoggedAt));
    expect(earlier.body.entry.firstVariantGtin).toBe(b!.gtin);
    // A later log never moves it forward.
    const latest = await log({ barcode: a!.code, seenAt: minutesAgo(1) });
    expect(latest.body.entry.firstLoggedAt).toBe(earlier.body.entry.firstLoggedAt);
  });

  it('normalizes seenAt with an offset to UTC', async () => {
    const res = await log({ barcode: variantOf(0).code, seenAt: '2026-11-01T10:00:00-05:00' });
    expect(res.body.sighting.seenAt).toBe('2026-11-01T15:00:00.000Z');
  });

  describe('ambiguous 8-digit barcodes', () => {
    const ambiguous = demoVariants.find((v) => v.code.length === 8)!;
    const upcEReading = '00042000000055';

    it('logs the only reading that is in the catalog', async () => {
      const res = await log({ barcode: ambiguous.code });
      expect(res.status).toBe(201);
      expect(res.body.sighting.gtin).toBe(ambiguous.gtin);
    });

    it('asks for the format when both readings are different drinks, and uses it when sent', async () => {
      await env.DB.prepare(
        `INSERT INTO variants (gtin, drink_id, size_ml, pack_count, updated_at) VALUES (?, ?, 250, 1, '2026-11-01T00:00:00.000Z')`,
      )
        .bind(upcEReading, demoDrinks[3].id)
        .run();
      expectError(await log({ barcode: ambiguous.code }), 409, 'ambiguous_barcode');
      const asUpcE = await log({ barcode: ambiguous.code, format: 'upc_e' });
      expect(asUpcE.status).toBe(201);
      expect(asUpcE.body.entry.drinkId).toBe(demoDrinks[3].id);
    });
  });

  it('returns 404 for a valid barcode that is not in the catalog', async () => {
    expectError(await log({ barcode: '4006381333931' }), 404, 'unknown_barcode');
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM sightings').first<{ n: number }>();
    expect(n?.n).toBe(0);
  });

  it('returns 400 for an invalid barcode', async () => {
    const res = await log({ barcode: '200000000019' });
    expectError(res, 400, 'invalid_barcode');
    expect((res.body as unknown as ApiError).error.details?.reason).toBe('bad_check_digit');
  });

  it.each([
    ['a non-uuid clientLogId', { clientLogId: 'abc' }],
    ['seenAt in the future', { seenAt: new Date(Date.now() + 60 * 60_000).toISOString() }],
    ['seenAt that is not a date', { seenAt: 'yesterday' }],
    ['seenAt before the project existed', { seenAt: '0001-01-01T00:00:00Z' }],
    ['a 6-character geohash', { geohash5: '9q8yyk' }],
    ['a geohash with invalid letters', { geohash5: 'aaaaa' }],
    ['precise coordinates', { lat: 37.7749, lng: -122.4194 }],
    ['an unknown format', { format: 'qr' }],
    ['an empty barcode', { barcode: '' }],
  ])('rejects %s', async (_name, override) => {
    const res = await log({ barcode: variantOf(0).code, ...override });
    if ('lat' in override) {
      // Unknown fields are dropped, never stored.
      expect(res.status).toBe(201);
      const row = await env.DB.prepare('SELECT * FROM sightings').first<Record<string, unknown>>();
      expect(Object.keys(row!)).not.toContain('lat');
      return;
    }
    expectError(res, 400, 'validation_failed');
  });

  it('is rate limited per user', async () => {
    rateLimit.allow = false;
    const res = await log({ barcode: variantOf(0).code });
    expectError(res, 429, 'rate_limited');
    expect(res.headers.get('Retry-After')).toBe('60');
  });

  it('does not count resent logs against the rate limit', async () => {
    const body = { clientLogId: crypto.randomUUID(), barcode: variantOf(0).code };
    expect((await log(body)).status).toBe(201);
    rateLimit.allow = false;
    expect((await log(body)).status).toBe(200);
    expect(rateLimit.calls).toBe(1);
  });

  it('requires sign-in', async () => {
    expectError(await log({ barcode: variantOf(0).code }, ''), 401, 'unauthorized');
  });
});

describe('PATCH /collection/:drinkId', () => {
  it('sets and clears the rating and notes', async () => {
    const v = variantOf(0);
    await log({ barcode: v.code });
    const rated = await call('PATCH', `/collection/${v.drinkId}`, {
      token: session.accessToken,
      body: { rating: 4, notes: '  Crisp.  ' },
    });
    expect(rated.status).toBe(200);
    expect(rated.body).toMatchObject({ drinkId: v.drinkId, rating: 4, notes: 'Crisp.' });
    const cleared = await call('PATCH', `/collection/${v.drinkId}`, { token: session.accessToken, body: { rating: null, notes: '   ' } });
    expect(cleared.body).toMatchObject({ rating: null, notes: null });
    const onlyNotes = await call('PATCH', `/collection/${v.drinkId}`, { token: session.accessToken, body: { notes: 'Again' } });
    expect(onlyNotes.body).toMatchObject({ rating: null, notes: 'Again' });
  });

  it("returns 404 for a drink not in the user's collection, including another user's", async () => {
    const v = variantOf(0);
    const other = await signIn('apple');
    await log({ barcode: v.code }, other.accessToken);
    expectError(await call('PATCH', `/collection/${v.drinkId}`, { token: session.accessToken, body: { rating: 3 } }), 404, 'not_in_collection');
    expectError(
      await call('PATCH', `/collection/${crypto.randomUUID()}`, { token: session.accessToken, body: { rating: 3 } }),
      404,
      'not_in_collection',
    );
  });

  it.each([[{ rating: 0 }], [{ rating: 6 }], [{ rating: 2.5 }], [{ notes: 'x'.repeat(501) }], [{}], [{ rating: 3, drinkId: 'x' }]])(
    'rejects %j',
    async (body) => {
      const v = variantOf(0);
      await log({ barcode: v.code });
      expectError(await call('PATCH', `/collection/${v.drinkId}`, { token: session.accessToken, body }), 400, 'validation_failed');
    },
  );

  it('rejects a non-uuid drink id and requires sign-in', async () => {
    expectError(await call('PATCH', '/collection/nope', { token: session.accessToken, body: { rating: 3 } }), 400, 'validation_failed');
    expectError(await call('PATCH', `/collection/${demoDrinks[0].id}`, { body: { rating: 3 } }), 401, 'unauthorized');
  });
});

describe('GET /collection', () => {
  async function logAll() {
    // Six drinks with distinct first-logged times; two share a timestamp to test tie-breaking.
    const times = [50, 40, 30, 30, 20, 10];
    for (const [i, m] of times.entries()) {
      await log({ barcode: variantOf(i).code, seenAt: new Date(Date.UTC(2026, 10, 1, 0, 60 - m)).toISOString() });
    }
  }

  async function pageAll(query: string) {
    const items: { drinkId: string; firstLoggedAt: string }[] = [];
    let cursor: string | null = null;
    do {
      const res: { status: number; body: { items: typeof items; nextCursor: string | null } } = await call(
        'GET',
        `/collection?${query}${cursor ? `&cursor=${cursor}` : ''}`,
        { token: session.accessToken },
      );
      expect(res.status).toBe(200);
      items.push(...res.body.items);
      cursor = res.body.nextCursor;
    } while (cursor);
    return items;
  }

  it('pages newest first by default without skipping or repeating ties', async () => {
    await logAll();
    const items = await pageAll('limit=2');
    expect(items).toHaveLength(6);
    expect(new Set(items.map((i) => i.drinkId)).size).toBe(6);
    const times = items.map((i) => i.firstLoggedAt);
    expect([...times].sort().reverse()).toEqual(times);
  });

  it('sorts ascending and by updatedAt', async () => {
    await logAll();
    const asc = await pageAll('limit=4&order=asc');
    expect(asc.map((i) => i.firstLoggedAt)).toEqual([...asc.map((i) => i.firstLoggedAt)].sort());
    await call('PATCH', `/collection/${demoDrinks[0].id}`, { token: session.accessToken, body: { rating: 5 } });
    const byUpdated = await pageAll('sort=updatedAt&limit=5');
    expect(byUpdated[0]!.drinkId).toBe(demoDrinks[0].id);
  });

  it("only shows the signed-in user's entries", async () => {
    const other = await signIn('apple');
    await log({ barcode: variantOf(0).code }, other.accessToken);
    const res = await call('GET', '/collection', { token: session.accessToken });
    expect(res.body).toEqual({ items: [], nextCursor: null });
  });

  it('rejects a sort outside the whitelist, a bad limit and a cursor for another sort', async () => {
    await logAll();
    const t = session.accessToken;
    expectError(await call('GET', '/collection?sort=rating', { token: t }), 400, 'validation_failed');
    expectError(await call('GET', '/collection?sort=user_id', { token: t }), 400, 'validation_failed');
    expectError(await call('GET', '/collection?order=sideways', { token: t }), 400, 'validation_failed');
    expectError(await call('GET', '/collection?limit=101', { token: t }), 400, 'validation_failed');
    expectError(await call('GET', '/collection?cursor=nope', { token: t }), 400, 'validation_failed');
    const page = await call('GET', '/collection?limit=1', { token: t });
    expectError(await call('GET', `/collection?sort=updatedAt&cursor=${page.body.nextCursor}`, { token: t }), 400, 'validation_failed');
    const injected = encodeCursor({ sort: 'firstLoggedAt', order: 'desc', value: "' OR 1=1 --", drinkId: 'x' });
    expect((await call('GET', `/collection?cursor=${injected}`, { token: t })).body.items).toEqual([]);
  });

  it('requires sign-in', async () => {
    expectError(await call('GET', '/collection'), 401, 'unauthorized');
  });
});
