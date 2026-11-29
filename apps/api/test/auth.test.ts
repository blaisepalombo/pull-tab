import { SignJWT } from 'jose';
import { beforeEach, describe, expect, it } from 'vitest';
import { env } from 'cloudflare:workers';
import { call, expectError, resetDb, signIn } from './helpers/app';
import { AUDIENCE, ISSUER, signIdToken, strangerKey, unsignedIdToken } from './helpers/idTokens';

beforeEach(resetDb);

describe('POST /auth/sign-in', () => {
  it('creates the account on first sign-in and finds it again later', async () => {
    const first = await signIn('google', { subject: 'g-1', claims: { name: 'Ada', picture: 'https://example.com/a.png' } });
    expect(first.isNewUser).toBe(true);
    expect(first.user).toMatchObject({
      displayName: 'Ada',
      avatarUrl: 'https://example.com/a.png',
      region: 'US',
      hasGoogle: true,
      hasApple: false,
    });
    expect(first.expiresIn).toBe(900);
    expect(first.accessToken).toBeTruthy();
    expect(first.refreshToken).toBeTruthy();

    const second = await signIn('google', { subject: 'g-1' });
    expect(second.isNewUser).toBe(false);
    expect(second.user.id).toBe(first.user.id);
  });

  it('uses the name the app forwards for Apple, and a default without one', async () => {
    const named = await signIn('apple', { subject: 'a-1', displayName: '  Grace  ' });
    expect(named.user.displayName).toBe('Grace');
    expect(named.user.hasApple).toBe(true);
    const unnamed = await signIn('apple', { subject: 'a-2' });
    expect(unnamed.user.displayName).toBe('New user');
    expect(unnamed.user.avatarUrl).toBeNull();
  });

  it('ignores a non-https picture claim', async () => {
    const res = await signIn('google', { claims: { picture: 'javascript:alert(1)' } });
    expect(res.user.avatarUrl).toBeNull();
  });

  it('keeps the same subject on different providers as separate accounts', async () => {
    const g = await signIn('google', { subject: 'same' });
    const a = await signIn('apple', { subject: 'same' });
    expect(a.user.id).not.toBe(g.user.id);
  });

  it('creates only one account for concurrent first sign-ins', async () => {
    const results = await Promise.all([1, 2, 3].map(() => signIn('google', { subject: 'race' })));
    expect(new Set(results.map((r) => r.user.id)).size).toBe(1);
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>();
    expect(count?.n).toBe(1);
  });

  const rejected: [string, () => Promise<{ provider: 'google' | 'apple'; idToken: string }>][] = [
    ['wrong audience', async () => ({ provider: 'google', idToken: await signIdToken('google', { audience: 'someone-else' }) })],
    ['wrong issuer', async () => ({ provider: 'google', idToken: await signIdToken('google', { issuer: 'https://evil.example' }) })],
    ['expired', async () => ({ provider: 'google', idToken: await signIdToken('google', { expiresIn: -3600 }) })],
    ['signed by an unknown key', async () => ({ provider: 'google', idToken: await signIdToken('google', { key: strangerKey }) })],
    ['alg none', async () => ({ provider: 'google', idToken: unsignedIdToken('google') })],
    ['Google token sent as Apple', async () => ({ provider: 'apple', idToken: await signIdToken('google') })],
    ['Apple issuer with Google audience', async () => ({
      provider: 'apple',
      idToken: await signIdToken('apple', { audience: AUDIENCE.google }),
    })],
    ['garbage', async () => ({ provider: 'google', idToken: 'not-a-jwt' })],
    [
      'HS256 signed with the public audience',
      async () => ({
        provider: 'google',
        idToken: await new SignJWT({})
          .setProtectedHeader({ alg: 'HS256', kid: 'test-google-key' })
          .setSubject('x')
          .setIssuer(ISSUER.google)
          .setAudience(AUDIENCE.google)
          .setIssuedAt()
          .setExpirationTime('10m')
          .sign(new TextEncoder().encode(AUDIENCE.google.padEnd(32, 'x'))),
      }),
    ],
  ];

  it.each(rejected)('rejects a token: %s', async (_name, build) => {
    const res = await call('POST', '/auth/sign-in', { body: await build() });
    expectError(res, 401, 'invalid_id_token');
  });

  it('rejects every sign-in when no audience is configured', async () => {
    const { createApp } = await import('../src/app');
    const { testIdTokenKeys } = await import('./helpers/idTokens');
    const app = createApp({ idTokenKeys: testIdTokenKeys, logRateLimiter: async () => true, actionRateLimiter: async () => true, offProduct: async () => null });
    const res = await app.request(
      '/auth/sign-in',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'google', idToken: await signIdToken('google') }),
      },
      { ...env, GOOGLE_CLIENT_IDS: '' },
    );
    expect(res.status).toBe(401);
  });

  it('validates the body', async () => {
    expectError(await call('POST', '/auth/sign-in', { body: { provider: 'facebook', idToken: 'x' } }), 400, 'validation_failed');
    expectError(await call('POST', '/auth/sign-in', { body: { provider: 'google' } }), 400, 'validation_failed');
    expectError(
      await call('POST', '/auth/sign-in', { body: { provider: 'apple', idToken: 'x', displayName: 'n'.repeat(41) } }),
      400,
      'validation_failed',
    );
    expectError(await call('POST', '/auth/sign-in', { rawBody: '{not json' }), 400, 'validation_failed');
  });
});

describe('POST /auth/refresh', () => {
  it('rotates: the new token works, the access token works', async () => {
    const session = await signIn();
    const res = await call('POST', '/auth/refresh', { body: { refreshToken: session.refreshToken } });
    expect(res.status).toBe(200);
    expect(res.body.refreshToken).not.toBe(session.refreshToken);
    expect(res.body.expiresIn).toBe(900);
    expect((await call('GET', '/me', { token: res.body.accessToken })).status).toBe(200);
    const again = await call('POST', '/auth/refresh', { body: { refreshToken: res.body.refreshToken } });
    expect(again.status).toBe(200);
  });

  it('revokes the whole family when a used token is presented again', async () => {
    const session = await signIn();
    const rotated = await call('POST', '/auth/refresh', { body: { refreshToken: session.refreshToken } });
    expect(rotated.status).toBe(200);

    expectError(await call('POST', '/auth/refresh', { body: { refreshToken: session.refreshToken } }), 401, 'refresh_token_reused');
    // The token issued by the legitimate rotation is now dead too.
    expectError(await call('POST', '/auth/refresh', { body: { refreshToken: rotated.body.refreshToken } }), 401, 'refresh_token_reused');
  });

  it('does not touch other sessions of the same user', async () => {
    const a = await signIn('google', { subject: 'multi' });
    const b = await signIn('google', { subject: 'multi' });
    await call('POST', '/auth/refresh', { body: { refreshToken: a.refreshToken } });
    await call('POST', '/auth/refresh', { body: { refreshToken: a.refreshToken } }); // reuse → kills family A
    expect((await call('POST', '/auth/refresh', { body: { refreshToken: b.refreshToken } })).status).toBe(200);
  });

  it('lets exactly one of two concurrent refreshes win', async () => {
    const session = await signIn();
    const results = await Promise.all([1, 2].map(() => call('POST', '/auth/refresh', { body: { refreshToken: session.refreshToken } })));
    expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
  });

  it('rejects unknown and expired tokens', async () => {
    expectError(await call('POST', '/auth/refresh', { body: { refreshToken: 'x'.repeat(43) } }), 401, 'invalid_refresh_token');
    const session = await signIn();
    await env.DB.prepare(`UPDATE refresh_tokens SET expires_at = '2000-01-01T00:00:00.000Z'`).run();
    expectError(await call('POST', '/auth/refresh', { body: { refreshToken: session.refreshToken } }), 401, 'invalid_refresh_token');
  });

  it('validates the body', async () => {
    expectError(await call('POST', '/auth/refresh', { body: {} }), 400, 'validation_failed');
    expectError(await call('POST', '/auth/refresh', { body: { refreshToken: 'short' } }), 400, 'validation_failed');
  });

  it('stores only a hash of the token', async () => {
    const session = await signIn();
    const row = await env.DB.prepare('SELECT token_hash FROM refresh_tokens').first<{ token_hash: string }>();
    expect(row?.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row?.token_hash).not.toBe(session.refreshToken);
  });
});

describe('POST /auth/sign-out', () => {
  it('ends the session: the refresh token and its rotations stop working', async () => {
    const session = await signIn();
    const rotated = await call('POST', '/auth/refresh', { body: { refreshToken: session.refreshToken } });
    const res = await call('POST', '/auth/sign-out', { body: { refreshToken: rotated.body.refreshToken } });
    expect(res.status).toBe(204);
    expect((await call('POST', '/auth/refresh', { body: { refreshToken: rotated.body.refreshToken } })).status).toBe(401);
  });

  it('returns 204 for an unknown token', async () => {
    expect((await call('POST', '/auth/sign-out', { body: { refreshToken: 'y'.repeat(43) } })).status).toBe(204);
  });

  it('validates the body', async () => {
    expectError(await call('POST', '/auth/sign-out', { body: {} }), 400, 'validation_failed');
  });
});

describe('access tokens', () => {
  const secret = new TextEncoder().encode(env.JWT_SECRET);
  const mint = (opts: { sub?: string; exp?: string | number; key?: Uint8Array; aud?: string }) =>
    new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(opts.sub ?? 'nobody')
      .setIssuer('pull-tab-api')
      .setAudience(opts.aud ?? 'pull-tab-app')
      .setIssuedAt()
      .setExpirationTime(opts.exp ?? '5m')
      .sign(opts.key ?? secret);

  it('rejects a missing, malformed, expired, foreign or tampered token', async () => {
    const session = await signIn();
    const sub = session.user.id;
    expectError(await call('GET', '/me'), 401, 'unauthorized');
    expectError(await call('GET', '/me', { token: 'nope' }), 401, 'unauthorized');
    expectError(await call('GET', '/me', { token: await mint({ sub, exp: Math.floor(Date.now() / 1000) - 60 }) }), 401, 'unauthorized');
    expectError(
      await call('GET', '/me', { token: await mint({ sub, key: new TextEncoder().encode('another-secret-that-is-32-chars-long!') }) }),
      401,
      'unauthorized',
    );
    expectError(await call('GET', '/me', { token: await mint({ sub, aud: 'other' }) }), 401, 'unauthorized');
    const [h, , s] = session.accessToken.split('.');
    const forged = btoa(JSON.stringify({ sub: 'someone-else', exp: 9999999999 })).replace(/=+$/, '');
    expectError(await call('GET', '/me', { token: `${h}.${forged}.${s}` }), 401, 'unauthorized');
    // A refresh token is not an access token.
    expectError(await call('GET', '/me', { token: session.refreshToken }), 401, 'unauthorized');
  });

  it('rejects a valid token for a user that no longer exists', async () => {
    expectError(await call('GET', '/me', { token: await mint({ sub: crypto.randomUUID() }) }), 401, 'unauthorized');
  });
});
