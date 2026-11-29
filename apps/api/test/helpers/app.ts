import type { AuthProvider, SignInResponse } from '@app/shared';
import { env } from 'cloudflare:workers';
import { createApp } from '../../src/app';
import { getDb } from '../../src/db/client';
import { demoCatalogSql } from '../../seed/demoCatalog';
import { signIdToken, testIdTokenKeys } from './idTokens';

/** Flip to false to make the log rate limiter refuse. */
export const rateLimit = { allow: true, calls: 0 };
/** The feed-action limiters (D-39): list kinds in `refuse` to make them refuse. */
export const actionLimit: { refuse: Set<string>; calls: string[] } = { refuse: new Set(), calls: [] };

/**
 * The Open Food Facts stand-in (#14): products by GTIN-14, or `fail` to act as if OFF can't be
 * reached. Tests never call the real OFF. `calls` lists every barcode asked for.
 */
export const off: { products: Map<string, unknown>; fail: boolean; calls: string[] } = { products: new Map(), fail: false, calls: [] };

export const app = createApp({
  idTokenKeys: testIdTokenKeys,
  logRateLimiter: async () => {
    rateLimit.calls++;
    return rateLimit.allow;
  },
  actionRateLimiter: async (_env, kind) => {
    actionLimit.calls.push(kind);
    return !actionLimit.refuse.has(kind);
  },
  offProduct: async (gtin) => {
    off.calls.push(gtin);
    if (off.fail) throw new Error('Open Food Facts is unreachable');
    return off.products.get(gtin) ?? null;
  },
});

export const db = getDb(env.DB);

export interface CallResult<T = any> {
  status: number;
  body: T;
  headers: Headers;
}

export async function call<T = any>(
  method: string,
  path: string,
  options: { body?: unknown; token?: string; rawBody?: string } = {},
): Promise<CallResult<T>> {
  const headers: Record<string, string> = {};
  if (options.token) headers['Authorization'] = `Bearer ${options.token}`;
  let body: string | undefined;
  if (options.rawBody !== undefined || options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = options.rawBody ?? JSON.stringify(options.body);
  }
  const res = await app.request(path, body === undefined ? { method, headers } : { method, headers, body }, env);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
}

const TABLES_IN_DELETE_ORDER = [
  'reports',
  'posts',
  'post_photos',
  'user_hides',
  'user_badges',
  'badges',
  'submissions',
  'sightings',
  'collection',
  'refresh_tokens',
  'auth_identities',
  'variants',
  'drink_regions',
  'drinks',
  'users',
  'brands',
  'catalog_changes',
  'off_misses',
];

/** Empties every table and loads the demo catalog. */
export async function resetDb(): Promise<void> {
  await env.DB.batch(TABLES_IN_DELETE_ORDER.map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
  await env.DB.batch(demoCatalogSql().map((s) => env.DB.prepare(s)));
  await env.DB.prepare('UPDATE catalog_meta SET next_catalog_number = 10001').run();
  rateLimit.allow = true;
  rateLimit.calls = 0;
  actionLimit.refuse.clear();
  actionLimit.calls.length = 0;
  off.products.clear();
  off.fail = false;
  off.calls.length = 0;
}

export async function signIn(
  provider: AuthProvider = 'google',
  options: { subject?: string; displayName?: string; claims?: Record<string, unknown> } = {},
): Promise<SignInResponse> {
  const idToken = await signIdToken(provider, {
    ...(options.subject ? { subject: options.subject } : {}),
    ...(options.claims ? { claims: options.claims } : {}),
  });
  const res = await call<SignInResponse>('POST', '/auth/sign-in', {
    body: { provider, idToken, ...(options.displayName ? { displayName: options.displayName } : {}) },
  });
  if (res.status !== 200) throw new Error(`sign-in failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

export function expectError(res: CallResult, status: number, code: string): void {
  if (res.status !== status || res.body?.error?.code !== code) {
    throw new Error(`expected ${status} ${code}, got ${res.status} ${JSON.stringify(res.body)}`);
  }
}
