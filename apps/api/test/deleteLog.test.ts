/**
 * DELETE /collection/logs/:clientLogId (D-41): Undo of one log. Idempotent, scoped to the user,
 * recomputes the collection entry, and removes a pending drink (D-37) nobody holds any more.
 */
import type { CatalogSyncResponse, CollectionEntry, NewDrinkResponse, Page, PendingDrink, RatedLog, SignInResponse } from '@app/shared';
import { computeCheckDigit } from '@app/shared/gtin';
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { demoDrinks, demoVariants } from '../seed/demoCatalog';
import { call, expectError, resetDb, signIn } from './helpers/app';

let session: SignInResponse;
beforeEach(async () => {
  await resetDb();
  session = await signIn();
});

const drinkId: string = demoDrinks[0].id;
const [can12, can16] = demoVariants.filter((v) => v.drinkId === drinkId && v.packCount === 1);
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

async function log(opts: { seenAt?: string; code?: string; token?: string } = {}) {
  const clientLogId = crypto.randomUUID();
  const res = await call('POST', '/collection', {
    token: opts.token ?? session.accessToken,
    body: { clientLogId, barcode: opts.code ?? can12!.code, seenAt: opts.seenAt ?? minutesAgo(30) },
  });
  expect(res.status).toBe(201);
  return clientLogId;
}

const undo = (clientLogId: string, token: string | null = session.accessToken) =>
  call('DELETE', `/collection/logs/${clientLogId}`, token ? { token } : {});

async function entryOf(token = session.accessToken, id = drinkId): Promise<CollectionEntry | undefined> {
  const res = await call<Page<CollectionEntry>>('GET', '/collection', { token });
  return res.body.items.find((e) => e.drinkId === id);
}

describe('DELETE /collection/logs/:clientLogId', () => {
  it('removes your only log of a drink, and the drink leaves your collection', async () => {
    const id = await log();
    const res = await undo(id);
    expect(res.status).toBe(204);
    expect(res.body).toBeNull();
    expect(await entryOf()).toBeUndefined();
    const ratings = await call<Page<RatedLog>>('GET', `/collection/${drinkId}/ratings`, { token: session.accessToken });
    expect(ratings.body.items).toEqual([]);
  });

  it('moves firstLoggedAt and the first barcode to the earliest log left', async () => {
    const earlyAt = minutesAgo(90);
    const laterAt = minutesAgo(30);
    const early = await log({ seenAt: earlyAt, code: can12!.code });
    await log({ seenAt: laterAt, code: can16!.code });
    const before = await entryOf();
    expect(before?.firstLoggedAt).toBe(earlyAt);
    expect(before?.firstVariantGtin).toBe(can12!.code.padStart(14, '0'));
    expect((await undo(early)).status).toBe(204);
    const after = await entryOf();
    expect(after?.firstLoggedAt).toBe(laterAt);
    expect(after?.firstVariantGtin).toBe(can16!.code.padStart(14, '0'));
    expect(after!.updatedAt >= before!.updatedAt).toBe(true);
  });

  it('moves lastLog to the log before it', async () => {
    const older = await log({ seenAt: minutesAgo(90) });
    const latest = await log({ seenAt: minutesAgo(10) });
    expect((await entryOf())?.lastLog?.clientLogId).toBe(latest);
    await undo(latest);
    expect((await entryOf())?.lastLog?.clientLogId).toBe(older);
  });

  it('recomputes the average without the removed rating, down to none', async () => {
    const a = await log();
    const b = await log();
    const rate = (id: string, rating: number) =>
      call('PUT', `/collection/logs/${id}/rating`, { token: session.accessToken, body: { rating, ratedAt: minutesAgo(1) } });
    await rate(a, 5);
    await rate(b, 2);
    expect((await entryOf())?.averageRating).toBe(3.5);
    await undo(b);
    expect((await entryOf())?.averageRating).toBe(5);
    await log();
    await undo(a);
    expect((await entryOf())?.averageRating).toBeNull();
  });

  it('is idempotent: a second Undo and an unknown log both answer 204', async () => {
    const id = await log();
    await log();
    expect((await undo(id)).status).toBe(204);
    expect((await undo(id)).status).toBe(204);
    expect((await undo(crypto.randomUUID())).status).toBe(204);
    expect(await entryOf()).toBeDefined();
  });

  it("never touches another user's log, and answers the same as for no log at all", async () => {
    const other = await signIn('apple');
    const theirs = await log({ token: other.accessToken });
    const res = await undo(theirs);
    expect(res.status).toBe(204);
    expect(await entryOf(other.accessToken)).toBeDefined();
    const row = await env.DB.prepare('SELECT 1 AS n FROM sightings WHERE client_log_id = ?').bind(theirs).first();
    expect(row).toEqual({ n: 1 });
  });

  it('needs a signed-in user that still exists', async () => {
    const id = await log();
    expectError(await undo(id, null), 401, 'unauthorized');
    expect((await call('DELETE', '/me', { token: session.accessToken })).status).toBe(204);
    expect((await undo(id)).status).toBe(401);
  });

  it('refuses a clientLogId that is not a uuid', async () => {
    expectError(await undo('not-a-uuid'), 400, 'validation_failed');
  });

  it('leaves a removed log unratable, and the same clientLogId can be logged again', async () => {
    const id = await log();
    await undo(id);
    const rated = await call('PUT', `/collection/logs/${id}/rating`, { token: session.accessToken, body: { rating: 4, ratedAt: minutesAgo(0) } });
    expectError(rated, 404, 'log_not_found');
    const again = await call('POST', '/collection', { token: session.accessToken, body: { clientLogId: id, barcode: can12!.code, seenAt: minutesAgo(5) } });
    expect(again.status).toBe(201);
  });

  it('is in the OpenAPI document', async () => {
    const doc = await call('GET', '/openapi.json');
    expect(doc.body.paths['/collection/logs/{clientLogId}']?.delete).toBeDefined();
  });
});

describe('Undo of a pending drink (D-37)', () => {
  const upc = (body11: string) => body11 + computeCheckDigit(body11);
  const quickAdd = async (code: string, token = session.accessToken) => {
    const clientLogId = crypto.randomUUID();
    const res = await call<NewDrinkResponse>('POST', '/submissions/new-drink', {
      token,
      body: { clientLogId, barcode: code, seenAt: minutesAgo(1), brandName: 'Lonebrand', flavor: 'Pear Fizz', sizeMl: 473, sugarFree: false },
    });
    return { ...res, clientLogId };
  };
  const exists = async (table: string, column: string, value: string) =>
    (await env.DB.prepare(`SELECT 1 AS n FROM ${table} WHERE ${column} = ?`).bind(value).first()) !== null;

  it('removes your own pending drink with its submission, barcode and brand, leaving no tombstone', async () => {
    const code = upc('84100000001');
    const before = await call<CatalogSyncResponse>('GET', '/catalog/sync?limit=500');
    const added = await quickAdd(code);
    expect(added.status).toBe(201);
    const { drink, brand, variant } = added.body;
    expect((await undo(added.clientLogId)).status).toBe(204);
    expect(await exists('drinks', 'id', drink.id)).toBe(false);
    expect(await exists('variants', 'gtin', variant.gtin)).toBe(false);
    expect(await exists('submissions', 'drink_id', drink.id)).toBe(false);
    expect(await exists('brands', 'id', brand.id)).toBe(false);
    expect((await call<Page<PendingDrink>>('GET', '/me/pending-drinks', { token: session.accessToken })).body.items).toEqual([]);
    const after = await call<CatalogSyncResponse>('GET', `/catalog/sync?since=${before.body.cursor}`);
    expect(after.body.removed.drinkIds).not.toContain(drink.id);
    expect(after.body.removed.gtins).not.toContain(variant.gtin);
  });

  it('keeps a pending drink someone else still holds, until the last holder undoes', async () => {
    const code = upc('84100000002');
    const mine = await quickAdd(code);
    const other = await signIn('apple');
    const theirs = await quickAdd(code, other.accessToken);
    expect(theirs.body.merged).toBe(true);
    await undo(mine.clientLogId);
    expect(await exists('drinks', 'id', mine.body.drink.id)).toBe(true);
    expect(await exists('submissions', 'drink_id', mine.body.drink.id)).toBe(true);
    await undo(theirs.clientLogId, other.accessToken);
    expect(await exists('drinks', 'id', mine.body.drink.id)).toBe(false);
  });

  it('keeps it while you have another log of it', async () => {
    const added = await quickAdd(upc('84100000003'));
    const second = await log({ code: upc('84100000003') });
    await undo(second);
    expect(await exists('drinks', 'id', added.body.drink.id)).toBe(true);
    expect(await entryOf(session.accessToken, added.body.drink.id)).toBeDefined();
  });

  it('never removes an active catalog drink', async () => {
    const id = await log();
    await undo(id);
    expect(await exists('drinks', 'id', drinkId)).toBe(true);
  });

  it('finishes removing your pending drink on a retry, when the first request failed after the log went', async () => {
    const added = await quickAdd(upc('84100000004'));
    // As if the first request died between its two batches: log and collection row gone, drink left.
    await env.DB.prepare('DELETE FROM sightings WHERE client_log_id = ?').bind(added.clientLogId).run();
    await env.DB.prepare('DELETE FROM collection WHERE drink_id = ?').bind(added.body.drink.id).run();
    expect((await undo(added.clientLogId)).status).toBe(204);
    expect(await exists('drinks', 'id', added.body.drink.id)).toBe(false);
    expect(await exists('submissions', 'drink_id', added.body.drink.id)).toBe(false);
  });

  it('a retry never removes a pending drink you or someone else still holds', async () => {
    const mine = await quickAdd(upc('84100000005'));
    expect((await undo(crypto.randomUUID())).status).toBe(204);
    expect(await exists('drinks', 'id', mine.body.drink.id)).toBe(true);
  });
});
