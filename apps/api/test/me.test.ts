import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { demoDrinks, demoVariants } from '../seed/demoCatalog';
import { call, expectError, resetDb, signIn } from './helpers/app';

beforeEach(resetDb);

const count = async (sql: string, ...params: unknown[]) =>
  (await env.DB.prepare(sql).bind(...params).first<{ n: number }>())?.n;

describe('GET /me', () => {
  it('returns the signed-in user', async () => {
    const s = await signIn('google', { claims: { name: 'Ada' } });
    const res = await call('GET', '/me', { token: s.accessToken });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(s.user);
  });

  it('requires sign-in', async () => {
    expectError(await call('GET', '/me'), 401, 'unauthorized');
  });
});

describe('PATCH /me', () => {
  it('updates display name, region and feed sharing', async () => {
    const s = await signIn();
    expect(s.user.shareLogs).toBe(false);
    const res = await call('PATCH', '/me', { token: s.accessToken, body: { displayName: '  Lin  ', shareLogs: true, region: 'US' } });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ displayName: 'Lin', shareLogs: true, region: 'US' });
    expect((await call('GET', '/me', { token: s.accessToken })).body.displayName).toBe('Lin');
  });

  it('rejects invalid changes', async () => {
    const s = await signIn();
    const bad = [{}, { displayName: '' }, { displayName: '   ' }, { displayName: 'x'.repeat(41) }, { region: 'XX' }, { shareLogs: 'yes' }, { id: 'other' }];
    for (const body of bad) {
      expectError(await call('PATCH', '/me', { token: s.accessToken, body }), 400, 'validation_failed');
    }
  });

  it('requires sign-in', async () => {
    expectError(await call('PATCH', '/me', { body: { shareLogs: true } }), 401, 'unauthorized');
  });
});

describe('DELETE /me', () => {
  it('deletes the account and its data, anonymizes credits, and ends every session', async () => {
    const s = await signIn('google', { subject: 'leaver', displayName: 'Leaver' });
    const other = await signIn('apple', { subject: 'stayer' });
    const userId = s.user.id;
    const drink = demoDrinks[0];

    // Log a drink, rate it, and give the user credits on two drinks.
    const log = await call('POST', '/collection', {
      token: s.accessToken,
      body: { clientLogId: crypto.randomUUID(), barcode: demoVariants[0]!.code, seenAt: new Date().toISOString() },
    });
    expect(log.status).toBe(201);
    await call('POST', '/collection', {
      token: other.accessToken,
      body: { clientLogId: crypto.randomUUID(), barcode: demoVariants[0]!.code, seenAt: new Date().toISOString() },
    });
    await env.DB.batch([
      env.DB.prepare(`UPDATE drinks SET first_logged_by_user_id = ?, first_logged_by_name = 'Leaver' WHERE id = ?`).bind(userId, drink.id),
      env.DB.prepare(
        `UPDATE drinks SET photo_credit_user_id = ?, photo_credit_name = 'Leaver', image_url = 'https://img.example/p.webp',
           image_source = 'user', image_author = 'Leaver', image_license = 'CC-BY-SA-4.0', image_quality = 0.9 WHERE id = ?`,
      ).bind(userId, demoDrinks[1].id),
      env.DB.prepare(
        `INSERT INTO submissions (id, type, payload, status, user_id, created_at) VALUES
          (?, 'photo', '{"drinkId":"d","photo":{"author":"Leaver","url":"u"}}', 'pending', ?, '2026-11-01T00:00:00.000Z'),
          (?, 'photo', '{"drinkId":"d","photo":{"author":"Leaver","url":"u"}}', 'approved', ?, '2026-11-01T00:00:00.000Z')`,
      ).bind(crypto.randomUUID(), userId, crypto.randomUUID(), userId),
    ]);
    const { cursor } = (await call('GET', '/catalog/sync?limit=1000')).body;

    const res = await call('DELETE', '/me', { token: s.accessToken });
    expect(res.status).toBe(204);

    // Gone: user, identities, tokens, collection, sightings, pending submissions.
    expect(await count('SELECT COUNT(*) AS n FROM users WHERE id = ?', userId)).toBe(0);
    expect(await count('SELECT COUNT(*) AS n FROM auth_identities WHERE user_id = ?', userId)).toBe(0);
    expect(await count('SELECT COUNT(*) AS n FROM refresh_tokens WHERE user_id = ?', userId)).toBe(0);
    expect(await count('SELECT COUNT(*) AS n FROM collection WHERE user_id = ?', userId)).toBe(0);
    expect(await count('SELECT COUNT(*) AS n FROM sightings WHERE user_id = ?', userId)).toBe(0);
    expect(await count(`SELECT COUNT(*) AS n FROM submissions WHERE status = 'pending'`)).toBe(0);
    // A reviewed submission is kept without the user or their name.
    const kept = await env.DB.prepare('SELECT user_id, payload FROM submissions').first<{ user_id: string | null; payload: string }>();
    expect(kept?.user_id).toBeNull();
    expect(JSON.parse(kept!.payload).photo.author).toBe('Deleted user');

    // Credits read "Deleted user", and catalog sync delivers the change.
    const firstLogged = (await call('GET', `/drinks/${drink.id}`)).body.drink;
    expect(firstLogged.firstLoggedBy).toEqual({ userId: null, displayName: 'Deleted user' });
    const photo = (await call('GET', `/drinks/${demoDrinks[1].id}`)).body.drink;
    expect(photo.photoCredit).toEqual({ userId: null, displayName: 'Deleted user' });
    expect(photo.image.author).toBe('Deleted user');
    const sync = await call('GET', `/catalog/sync?since=${cursor}`);
    expect(sync.body.drinks.map((d: { id: string }) => d.id).sort()).toEqual([drink.id, demoDrinks[1].id].sort());

    // Every session is dead.
    expectError(await call('GET', '/me', { token: s.accessToken }), 401, 'unauthorized');
    expectError(await call('POST', '/auth/refresh', { body: { refreshToken: s.refreshToken } }), 401, 'invalid_refresh_token');

    // Other users are untouched.
    expect((await call('GET', '/collection', { token: other.accessToken })).body.items).toHaveLength(1);

    // Signing in again starts a new, empty account.
    const again = await signIn('google', { subject: 'leaver' });
    expect(again.isNewUser).toBe(true);
    expect(again.user.id).not.toBe(userId);
  });

  it('requires sign-in', async () => {
    expectError(await call('DELETE', '/me'), 401, 'unauthorized');
  });
});
