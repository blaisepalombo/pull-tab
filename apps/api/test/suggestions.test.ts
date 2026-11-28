import type { SignInResponse, SizeSuggestionResponse } from '@app/shared';
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { demoDrinks, demoVariants } from '../seed/demoCatalog';
import { call, expectError, resetDb, signIn } from './helpers/app';

let session: SignInResponse;
beforeEach(async () => {
  await resetDb();
  session = await signIn();
});

const single = demoVariants.find((v) => v.packCount === 1)!;

function suggest(body: Record<string, unknown>, token: string | null = session.accessToken) {
  return call<SizeSuggestionResponse>('POST', '/suggestions/size', { ...(token ? { token } : null), body });
}

async function rows() {
  const r = await env.DB.prepare(`SELECT type, status, user_id, payload FROM submissions ORDER BY created_at`).all<{
    type: string;
    status: string;
    user_id: string;
    payload: string;
  }>();
  return r.results;
}

describe('POST /suggestions/size', () => {
  it('records a pending correction for the barcode', async () => {
    const res = await suggest({ barcode: single.code, sizeMl: 355 });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ gtin: single.gtin, sizeMl: 355, status: 'pending' });
    const [row] = await rows();
    expect(row).toMatchObject({ type: 'correction', status: 'pending', user_id: session.user.id });
    expect(JSON.parse(row!.payload)).toEqual({ drinkId: single.drinkId, gtin: single.gtin, fields: { sizeMl: '355' }, comment: null });
  });

  it('does not change the catalog: the size stays unknown until review', async () => {
    await suggest({ barcode: single.code, sizeMl: 473 });
    const v = await env.DB.prepare('SELECT size_ml FROM variants WHERE gtin = ?').bind(single.gtin).first<{ size_ml: number | null }>();
    expect(v?.size_ml).toBe(single.sizeMl);
  });

  it('keeps one suggestion per user and barcode, and a resend returns the first answer', async () => {
    await suggest({ barcode: single.code, sizeMl: 355 });
    const again = await suggest({ barcode: `00${single.code}`, sizeMl: 473 });
    expect(again.status).toBe(200);
    expect(again.body.sizeMl).toBe(355);
    expect(await rows()).toHaveLength(1);
  });

  it('records each user separately', async () => {
    const other = await signIn('google', { subject: 'second-user' });
    await suggest({ barcode: single.code, sizeMl: 355 });
    const res = await suggest({ barcode: single.code, sizeMl: 355 }, other.accessToken);
    expect(res.status).toBe(201);
    expect(await rows()).toHaveLength(2);
  });

  it('records a multipack barcode against that pack', async () => {
    const pack = demoVariants.find((v) => v.packCount > 1)!;
    const res = await suggest({ barcode: pack.code, sizeMl: 355 });
    expect(res.body.gtin).toBe(pack.gtin);
  });

  it('needs a signed-in user', async () => {
    expectError(await suggest({ barcode: single.code, sizeMl: 355 }, null), 401, 'unauthorized');
  });

  it('refuses a barcode that is not in the catalog', async () => {
    expectError(await suggest({ barcode: '036000291452', sizeMl: 355 }), 404, 'unknown_barcode');
    expect(await rows()).toHaveLength(0);
  });

  it('refuses an invalid barcode', async () => {
    expectError(await suggest({ barcode: '12345', sizeMl: 355 }), 400, 'invalid_barcode');
  });

  it.each([0, -12, 12.5, 5000, '355', null])('refuses size %j', async (sizeMl) => {
    expectError(await suggest({ barcode: single.code, sizeMl }), 400, 'validation_failed');
  });

  it('refuses a missing size', async () => {
    expectError(await suggest({ barcode: single.code }), 400, 'validation_failed');
  });

  it('refuses unknown fields', async () => {
    expectError(await suggest({ barcode: single.code, sizeMl: 355, status: 'approved' }), 400, 'validation_failed');
    expect(await rows()).toHaveLength(0);
  });

  it('asks for the format when an 8-digit code names two drinks', async () => {
    const ambiguous = demoVariants.find((v) => v.code.length === 8)!;
    // Its UPC-E reading, as another drink (same setup as collection.test.ts).
    await env.DB.prepare(
      `INSERT INTO variants (gtin, drink_id, size_ml, pack_count, updated_at) VALUES ('00042000000055', ?, NULL, 1, '2026-11-01T00:00:00.000Z')`,
    )
      .bind(demoDrinks[3].id)
      .run();
    expectError(await suggest({ barcode: ambiguous.code, sizeMl: 355 }), 409, 'ambiguous_barcode');
    expect(await rows()).toHaveLength(0);
    expect((await suggest({ barcode: ambiguous.code, format: 'upc_e', sizeMl: 355 })).status).toBe(201);
  });

  it('keeps one row when the same answer is sent twice at once', async () => {
    const [a, b] = await Promise.all([suggest({ barcode: single.code, sizeMl: 355 }), suggest({ barcode: single.code, sizeMl: 355 })]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(await rows()).toHaveLength(1);
  });
});
