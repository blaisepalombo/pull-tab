import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { call, expectError } from './helpers/app';

describe('API surface', () => {
  it('serves the OpenAPI document with every endpoint', async () => {
    const res = await call('GET', '/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.1.0');
    expect(Object.keys(res.body.paths).sort()).toEqual(
      ['/auth/refresh', '/auth/sign-in', '/auth/sign-out', '/barcodes/{code}', '/catalog/sync', '/collection', '/collection/{drinkId}/ratings', '/collection/logs/{clientLogId}/rating', '/drinks/{id}', '/me', '/me/pending-drinks', '/submissions/new-drink', '/suggestions/size', '/feed', '/posts', '/posts/{postId}', '/posts/{postId}/report', '/posts/photos', '/photos/{photoId}', '/me/hides', '/me/hides/{userId}'].sort(),
    );
    expect(res.body.components.securitySchemes.bearerAuth).toMatchObject({ type: 'http', scheme: 'bearer' });
    expect(res.body.paths['/collection'].post.security).toEqual([{ bearerAuth: [] }]);
  });

  it('serves the docs UI', async () => {
    const { app } = await import('./helpers/app');
    const res = await app.request('/docs', {}, env);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('/openapi.json');
  });

  it('returns an ApiError for unknown routes', async () => {
    expectError(await call('GET', '/nope'), 404, 'not_found');
  });

  it('rejects oversized bodies', async () => {
    const res = await call('POST', '/auth/sign-in', { rawBody: JSON.stringify({ provider: 'google', idToken: 'x'.repeat(70_000) }) });
    expectError(res, 413, 'payload_too_large');
  });
});

describe('catalog change tracking', () => {
  it('has insert, update and delete triggers for every catalog table', async () => {
    const { results } = await env.DB.prepare(`SELECT name FROM sqlite_master WHERE type = 'trigger'`).all<{ name: string }>();
    const names = results.map((r) => r.name);
    for (const table of ['brands', 'drinks', 'variants', 'drink_regions']) {
      for (const event of ['insert', 'update', 'delete']) {
        expect(names).toContain(`${table}_change_${event}`);
      }
    }
  });
});
