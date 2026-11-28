/**
 * The missing-can flow (#14): live Open Food Facts lookup on a miss, quick-add as a pending drink
 * (D-37), merging duplicates, keeping pending drinks private, and approval. OFF is the stub in
 * helpers/app.ts: tests never call the real one. Products here are invented.
 */
import type { BarcodeLookupResponse, CatalogSyncResponse, DrinkDetailResponse, NewDrinkResponse, Page, PendingDrink, SignInResponse } from '@app/shared';
import { computeCheckDigit } from '@app/shared/gtin';
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { approveNewDrink } from '../src/services/approveNewDrink';
import { demoBrands, demoDrinks, demoVariants } from '../seed/demoCatalog';
import { call, expectError, off, rateLimit, resetDb, signIn } from './helpers/app';

let session: SignInResponse;
beforeEach(async () => {
  await resetDb();
  session = await signIn();
});

/** A valid UPC-A (12 digits) and its GTIN-14. */
function upc(body11: string) {
  const code = body11 + computeCheckDigit(body11);
  return { code, gtin: code.padStart(14, '0') };
}

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

function offProduct(code: string, overrides: Record<string, unknown> = {}) {
  return {
    code,
    product_name: 'Fizzwick Energy Cream Soda',
    brands: 'Fizzwick',
    categories_tags: ['en:beverages', 'en:energy-drinks'],
    countries_tags: ['en:united-states'],
    quantity: '16 fl oz',
    nutriments: { 'caffeine_100g': 0.032, sugars_100g: 11 },
    ...overrides,
  };
}

const lookup = (code: string, token?: string) => call<BarcodeLookupResponse>('GET', `/barcodes/${code}`, token ? { token } : {});

async function syncAll(token?: string): Promise<CatalogSyncResponse> {
  const res = await call<CatalogSyncResponse>('GET', '/catalog/sync?limit=500', token ? { token } : {});
  return res.body;
}

function quickAdd(body: Record<string, unknown>, token: string | null = session.accessToken) {
  return call<NewDrinkResponse>('POST', '/submissions/new-drink', {
    ...(token ? { token } : null),
    body: { clientLogId: crypto.randomUUID(), seenAt: minutesAgo(1), flavor: 'Cream Soda', sizeMl: 473, sugarFree: false, ...body },
  });
}

describe('live Open Food Facts lookup on a miss', () => {
  it('imports an energy drink as a new catalog drink with an API catalog number (D-38), and sync carries it', async () => {
    const { code, gtin } = upc('81000000001');
    off.products.set(gtin, offProduct(code));
    const res = await lookup(code);
    expect(res.status).toBe(200);
    expect(res.body.matches).toHaveLength(1);
    const { drink, variant } = res.body.matches[0]!;
    expect(drink).toMatchObject({ flavor: 'Cream Soda', status: 'active', source: 'openfoodfacts', catalogNumber: 10001, sugarFree: false });
    expect(variant).toMatchObject({ gtin, sizeMl: 473, packCount: 1, caffeineMg: 151 });
    const synced = await syncAll();
    expect(synced.drinks.map((d) => d.id)).toContain(drink.id);
    expect(synced.brands.map((b) => b.name)).toContain('Fizzwick');
    // Found in the catalog now: OFF isn't asked again.
    await lookup(code);
    expect(off.calls).toEqual([gtin]);
  });

  it('adds a new size of a drink the catalog has as another barcode on that drink (D-02)', async () => {
    const { code, gtin } = upc('81000000002');
    off.products.set(gtin, offProduct(code, { product_name: 'Halden Glacier Citrus', brands: 'Halden', quantity: '24 fl oz' }));
    const res = await lookup(code);
    expect(res.body.matches[0]?.drink.id).toBe(demoDrinks[0].id);
    expect(res.body.matches[0]?.variant.sizeMl).toBe(710);
  });

  it('returns not-found for a product that is not an energy drink, and remembers it', async () => {
    const { code, gtin } = upc('81000000003');
    off.products.set(gtin, offProduct(code, { product_name: 'Orange Juice', brands: 'Grovey', categories_tags: ['en:beverages', 'en:juices-and-nectars'], nutriments: {} }));
    expect((await lookup(code)).body.matches).toEqual([]);
    expect((await lookup(code)).body.matches).toEqual([]);
    expect(off.calls).toEqual([gtin]);
    const miss = await env.DB.prepare('SELECT reason FROM off_misses WHERE gtin = ?').bind(gtin).first();
    expect(miss).toEqual({ reason: 'not_energy_drink' });
  });

  it('caches a barcode Open Food Facts does not have', async () => {
    const { code, gtin } = upc('81000000004');
    expect((await lookup(code)).body.matches).toEqual([]);
    expect((await lookup(code)).body.matches).toEqual([]);
    expect(off.calls).toEqual([gtin]);
  });

  it('does not cache an Open Food Facts outage, so the next scan tries again', async () => {
    const { code, gtin } = upc('81000000005');
    off.fail = true;
    expect((await lookup(code)).body.matches).toEqual([]);
    off.fail = false;
    off.products.set(gtin, offProduct(code));
    expect((await lookup(code)).body.matches).toHaveLength(1);
  });

  it("publishes a brand only pending drinks used, under OFF's name, when a live import joins it", async () => {
    const pending = await quickAdd({ barcode: upc('81000000020').code, brandName: 'fizzwick' });
    const before = await syncAll();
    expect(before.brands.map((b) => b.name)).not.toContain('Fizzwick');
    const { code, gtin } = upc('81000000021');
    off.products.set(gtin, offProduct(code));
    const imported = (await lookup(code)).body.matches[0]!;
    const after = await call<CatalogSyncResponse>('GET', `/catalog/sync?since=${before.cursor}`);
    expect(imported.drink.brandId).toBe(pending.body.brand.id);
    expect(after.body.drinks.map((d) => d.id)).toEqual([imported.drink.id]);
    expect(after.body.brands).toEqual([expect.objectContaining({ id: imported.drink.brandId, name: 'Fizzwick' })]);
  });

  it('answers two lookups of the same new barcode at once with the one imported drink', async () => {
    const { code, gtin } = upc('81000000022');
    off.products.set(gtin, offProduct(code));
    const [a, b] = await Promise.all([lookup(code), lookup(code)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(a.body.matches[0]?.drink.id).toBe(b.body.matches[0]?.drink.id);
  });

  it('sends Open Food Facts only the barcode', async () => {
    const { code, gtin } = upc('81000000006');
    await lookup(code, session.accessToken);
    expect(off.calls).toEqual([gtin]);
  });
});

describe('POST /submissions/new-drink (quick-add)', () => {
  it('logs a pending drink in the collection and opens a newDrink submission', async () => {
    const { code, gtin } = upc('82000000001');
    const res = await quickAdd({ barcode: code, brandName: 'Fizzwick' });
    expect(res.status).toBe(201);
    expect(res.body.merged).toBe(false);
    expect(res.body.drink).toMatchObject({ status: 'pending', source: 'user', flavor: 'Cream Soda', catalogNumber: 10001 });
    expect(res.body.variant).toMatchObject({ gtin, sizeMl: 473, caffeineMg: null, sugarG: null });
    expect(res.body.log.addedToCollection).toBe(true);
    const sub = await env.DB.prepare("SELECT user_id, status, payload FROM submissions WHERE type = 'newDrink'").first<{ user_id: string; status: string; payload: string }>();
    expect(sub).toMatchObject({ user_id: session.user.id, status: 'pending' });
    expect(JSON.parse(sub!.payload)).toMatchObject({ gtin, brandName: 'Fizzwick', flavor: 'Cream Soda', sizeMl: 473, sugarFree: false, photo: null });
  });

  it('keeps a pending drink private: hidden from sync, guests and other users, shown to its submitter', async () => {
    const { code } = upc('82000000002');
    const { body } = await quickAdd({ barcode: code, brandName: 'Fizzwick' });
    const other = await signIn('apple');
    expect((await syncAll()).drinks.map((d) => d.id)).not.toContain(body.drink.id);
    expect((await syncAll()).brands.map((b) => b.id)).not.toContain(body.brand.id);
    expect((await lookup(code)).body.matches).toEqual([]);
    expect((await lookup(code, other.accessToken)).body.matches).toEqual([]);
    expectError(await call('GET', `/drinks/${body.drink.id}`), 404, 'not_found');
    expectError(await call('GET', `/drinks/${body.drink.id}`, { token: other.accessToken }), 404, 'not_found');
    expect((await lookup(code, session.accessToken)).body.matches[0]?.drink.id).toBe(body.drink.id);
    expect((await call<DrinkDetailResponse>('GET', `/drinks/${body.drink.id}`, { token: session.accessToken })).status).toBe(200);
    const pending = await call<Page<PendingDrink>>('GET', '/me/pending-drinks', { token: session.accessToken });
    expect(pending.body.items.map((p) => p.drink.id)).toEqual([body.drink.id]);
    expect((await call<Page<PendingDrink>>('GET', '/me/pending-drinks', { token: other.accessToken })).body.items).toEqual([]);
    // Its submitter can log it again; nobody else can log its barcode.
    expect((await call('POST', '/collection', { token: session.accessToken, body: { clientLogId: crypto.randomUUID(), barcode: code, seenAt: minutesAgo(0) } })).status).toBe(201);
    expectError(await call('POST', '/collection', { token: other.accessToken, body: { clientLogId: crypto.randomUUID(), barcode: code, seenAt: minutesAgo(0) } }), 404, 'unknown_barcode');
  });

  it('merges the same barcode from another user into one drink and one submission', async () => {
    const { code } = upc('82000000003');
    const first = await quickAdd({ barcode: code, brandName: 'Fizzwick' });
    const other = await signIn('apple');
    const second = await quickAdd({ barcode: code, brandName: 'Fizz Wick', flavor: 'Creme Soda', sizeMl: null }, other.accessToken);
    expect(second.status).toBe(201);
    expect(second.body.merged).toBe(true);
    expect(second.body.drink.id).toBe(first.body.drink.id);
    const subs = await env.DB.prepare("SELECT user_id, payload FROM submissions WHERE type = 'newDrink'").all<{ user_id: string; payload: string }>();
    expect(subs.results).toHaveLength(1);
    // The first submitter keeps it (D-08); the second's report has no user id.
    expect(subs.results[0]!.user_id).toBe(session.user.id);
    expect(JSON.parse(subs.results[0]!.payload).alsoReported).toEqual([expect.objectContaining({ brandName: 'Fizz Wick', flavor: 'Creme Soda', sizeMl: null })]);
    expect((await lookup(code, other.accessToken)).body.matches[0]?.drink.id).toBe(first.body.drink.id);
  });

  it('returns the first result for a retried clientLogId', async () => {
    const { code } = upc('82000000004');
    const clientLogId = crypto.randomUUID();
    const first = await quickAdd({ clientLogId, barcode: code, brandName: 'Fizzwick' });
    const again = await quickAdd({ clientLogId, barcode: code, brandName: 'Fizzwick' });
    expect(again.status).toBe(200);
    expect(again.body.drink.id).toBe(first.body.drink.id);
    const n = await env.DB.prepare("SELECT count(*) AS n FROM drinks WHERE status = 'pending'").first<{ n: number }>();
    expect(n?.n).toBe(1);
  });

  it('uses the catalog brand for a typed name that normalizes to it, or the picked brand id', async () => {
    const typed = await quickAdd({ barcode: upc('82000000005').code, brandName: 'HALDEN' });
    expect(typed.body.brand.id).toBe(demoBrands[0].id);
    const picked = await quickAdd({ barcode: upc('82000000006').code, brandId: demoBrands[1].id });
    expect(picked.body.brand.id).toBe(demoBrands[1].id);
  });

  it('refuses a barcode that is already in the catalog', async () => {
    expectError(await quickAdd({ barcode: demoVariants[0]!.code, brandName: 'Halden' }), 409, 'barcode_in_catalog');
  });

  it.each([
    [{ brandName: 'A', brandId: demoBrands[0].id }],
    [{}],
    [{ brandName: 'A', flavor: '' }],
    [{ brandName: 'A', sizeMl: 0 }],
    [{ brandName: 'A', note: 'x' }],
  ])('rejects %j', async (extra) => {
    expectError(await quickAdd({ barcode: upc('82000000007').code, ...extra }), 400, 'validation_failed');
  });

  it('needs a signed-in user and a valid barcode', async () => {
    expectError(await quickAdd({ barcode: upc('82000000008').code, brandName: 'A' }, null), 401, 'unauthorized');
    expectError(await quickAdd({ barcode: '123', brandName: 'A' }), 400, 'invalid_barcode');
  });

  it('stores caffeine and sugar as given on the variant and in the submission, and blank as null', async () => {
    const { body } = await quickAdd({ barcode: upc('82000000040').code, brandName: 'Fizzwick', caffeineMg: 160, sugarG: 54.5 });
    expect(body.variant).toMatchObject({ caffeineMg: 160, sugarG: 54.5 });
    const sub = await env.DB.prepare('SELECT payload FROM submissions WHERE drink_id = ?').bind(body.drink.id).first<{ payload: string }>();
    expect(JSON.parse(sub!.payload)).toMatchObject({ caffeineMg: 160, sugarG: 54.5 });
    const blank = await quickAdd({ barcode: upc('82000000041').code, brandName: 'Fizzwick', flavor: 'Lime' });
    expect(blank.body.variant).toMatchObject({ caffeineMg: null, sugarG: null });
  });

  it('refuses implausible amounts, and sugar on a sugar-free drink', async () => {
    expectError(await quickAdd({ barcode: upc('82000000042').code, brandName: 'Fizzwick', caffeineMg: 501 }), 400, 'validation_failed');
    expectError(await quickAdd({ barcode: upc('82000000042').code, brandName: 'Fizzwick', sugarG: -1 }), 400, 'validation_failed');
    expectError(await quickAdd({ barcode: upc('82000000042').code, brandName: 'Fizzwick', sugarG: 101 }), 400, 'validation_failed');
    expectError(await quickAdd({ barcode: upc('82000000042').code, brandName: 'Fizzwick', sugarFree: true, sugarG: 12 }), 400, 'validation_failed');
    expect((await quickAdd({ barcode: upc('82000000042').code, brandName: 'Fizzwick', sugarFree: true, sugarG: 0 })).status).toBe(201);
  });

  it('refuses an unknown brand id, an ambiguous 8-digit barcode, and too many adds', async () => {
    expectError(await quickAdd({ barcode: upc('82000000030').code, brandId: crypto.randomUUID() }), 404, 'not_found');
    expectError(await quickAdd({ barcode: '12345670', brandName: 'Fizzwick' }), 409, 'ambiguous_barcode');
    rateLimit.allow = false;
    expectError(await quickAdd({ barcode: upc('82000000031').code, brandName: 'Fizzwick' }), 429, 'rate_limited');
  });

  it("refuses a clientLogId that belongs to an ordinary log", async () => {
    const clientLogId = crypto.randomUUID();
    const logged = await call('POST', '/collection', { token: session.accessToken, body: { clientLogId, seenAt: minutesAgo(2), barcode: demoVariants[0]!.code } });
    expect(logged.status).toBe(201);
    expectError(await quickAdd({ clientLogId, barcode: upc('82000000032').code, brandName: 'Fizzwick' }), 409, 'client_log_id_conflict');
  });

  it('makes one new brand when two people add it at once on different barcodes', async () => {
    const other = await signIn('apple');
    const [a, b] = await Promise.all([
      quickAdd({ barcode: upc('82000000033').code, brandName: 'Quillfire' }),
      quickAdd({ barcode: upc('82000000034').code, brandName: 'Quillfire' }, other.accessToken),
    ]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body.brand.id).toBe(b.body.brand.id);
  });

  it('lists pending drinks only for a signed-in user, a page at a time', async () => {
    expectError(await call('GET', '/me/pending-drinks'), 401, 'unauthorized');
    await quickAdd({ barcode: upc('82000000035').code, brandName: 'Fizzwick' });
    await quickAdd({ barcode: upc('82000000036').code, brandName: 'Fizzwick', flavor: 'Root Beer' });
    const first = await call<Page<PendingDrink>>('GET', '/me/pending-drinks?limit=1', { token: session.accessToken });
    expect(first.body.items).toHaveLength(1);
    expect(first.body.nextCursor).toBeTruthy();
    const second = await call<Page<PendingDrink>>('GET', `/me/pending-drinks?limit=1&cursor=${first.body.nextCursor}`, { token: session.accessToken });
    expect(second.body.items).toHaveLength(1);
    expect(second.body.items[0]!.drink.id).not.toBe(first.body.items[0]!.drink.id);
  });

  it('gives API catalog numbers from the counter, never reused', async () => {
    const a = await quickAdd({ barcode: upc('82000000009').code, brandName: 'Fizzwick' });
    const b = await quickAdd({ barcode: upc('82000000010').code, brandName: 'Fizzwick', flavor: 'Root Beer' });
    expect([a.body.drink.catalogNumber, b.body.drink.catalogNumber]).toEqual([10001, 10002]);
  });

  it('skips the Open Food Facts lookup for a barcode that is pending review', async () => {
    const { code } = upc('82000000011');
    await quickAdd({ barcode: code, brandName: 'Fizzwick' });
    const other = await signIn('apple');
    await lookup(code, other.accessToken);
    expect(off.calls).toEqual([]);
  });
});

describe('approving a pending drink (D-37)', () => {
  it('makes it a catalog drink with the same id and number, delivered by sync in order', async () => {
    const { code } = upc('83000000001');
    const { body } = await quickAdd({ barcode: code, brandName: 'Fizzwick' });
    const before = await syncAll();
    await approveNewDrink(env.DB, body.drink.id, 'test-reviewer', new Date().toISOString());
    const after = await call<CatalogSyncResponse>('GET', `/catalog/sync?since=${before.cursor}`);
    expect(after.body.brands.map((b) => b.id)).toEqual([body.brand.id]);
    expect(after.body.drinks.map((d) => [d.id, d.catalogNumber, d.status])).toEqual([[body.drink.id, body.drink.catalogNumber, 'active']]);
    expect(after.body.variants.map((v) => v.gtin)).toEqual([body.variant.gtin]);
    expect((await lookup(code)).body.matches[0]?.drink.id).toBe(body.drink.id);
    expect((await call<Page<PendingDrink>>('GET', '/me/pending-drinks', { token: session.accessToken })).body.items).toEqual([]);
    const sub = await env.DB.prepare("SELECT status, reviewer_id FROM submissions WHERE drink_id = ?").bind(body.drink.id).first();
    expect(sub).toEqual({ status: 'approved', reviewer_id: 'test-reviewer' });
  });
});

describe('account deletion with pending drinks (D-23)', () => {
  it('removes a pending drink nobody else has, and keeps a shared one for the others', async () => {
    const solo = await quickAdd({ barcode: upc('84000000001').code, brandName: 'Lonebrand' });
    const shared = await quickAdd({ barcode: upc('84000000002').code, brandName: 'Fizzwick' });
    const other = await signIn('apple');
    await quickAdd({ barcode: upc('84000000002').code, brandName: 'Fizzwick' }, other.accessToken);
    expect((await call('DELETE', '/me', { token: session.accessToken })).status).toBe(204);
    const drink = (id: string) => env.DB.prepare('SELECT id FROM drinks WHERE id = ?').bind(id).first();
    expect(await drink(solo.body.drink.id)).toBeNull();
    expect(await env.DB.prepare('SELECT id FROM brands WHERE id = ?').bind(solo.body.brand.id).first()).toBeNull();
    expect(await drink(shared.body.drink.id)).not.toBeNull();
    const sub = await env.DB.prepare('SELECT user_id FROM submissions WHERE drink_id = ?').bind(shared.body.drink.id).first();
    expect(sub).toEqual({ user_id: null });
  });

  it("leaves no tombstones for a removed pending drink, and never touches someone else's", async () => {
    const before = await syncAll();
    const solo = await quickAdd({ barcode: upc('84000000003').code, brandName: 'Lonebrand' });
    // Another user's quick-add between creating its drink and logging it: no collection row yet.
    const other = await signIn('apple');
    const inFlight = await quickAdd({ barcode: upc('84000000004').code, brandName: 'Otherbrand' }, other.accessToken);
    await env.DB.prepare('DELETE FROM collection WHERE drink_id = ?').bind(inFlight.body.drink.id).run();
    expect((await call('DELETE', '/me', { token: session.accessToken })).status).toBe(204);
    const after = await call<CatalogSyncResponse>('GET', `/catalog/sync?since=${before.cursor}`);
    expect(after.body.removed.drinkIds).not.toContain(solo.body.drink.id);
    expect(after.body.removed.gtins).not.toContain(solo.body.variant.gtin);
    expect(after.body.removed.brandIds).not.toContain(solo.body.brand.id);
    expect(await env.DB.prepare('SELECT id FROM drinks WHERE id = ?').bind(inFlight.body.drink.id).first()).not.toBeNull();
  });
});
