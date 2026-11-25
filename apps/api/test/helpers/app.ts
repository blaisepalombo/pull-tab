import type { AuthProvider, SignInResponse } from '@app/shared';
import { env } from 'cloudflare:workers';
import { createApp } from '../../src/app';
import { getDb } from '../../src/db/client';
import { demoCatalogSql } from '../../seed/demoCatalog';
import { signIdToken, testIdTokenKeys } from './idTokens';

/** Flip to false to make the log rate limiter refuse. */
export const rateLimit = { allow: true, calls: 0 };

export const app = createApp({
  idTokenKeys: testIdTokenKeys,
  logRateLimiter: async () => {
    rateLimit.calls++;
    return rateLimit.allow;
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
  'user_hides',
  'user_badges',
  'badges',
  'submissions',
  'sightings',
  'collection',
  'refresh_tokens',
  'auth_identities',
  'rarity_reviews',
  'variants',
  'drink_regions',
  'drinks',
  'users',
  'brands',
  'catalog_changes',
];

/** Empties every table and loads the demo catalog. */
export async function resetDb(): Promise<void> {
  await env.DB.batch(TABLES_IN_DELETE_ORDER.map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
  await env.DB.batch(demoCatalogSql().map((s) => env.DB.prepare(s)));
  rateLimit.allow = true;
  rateLimit.calls = 0;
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
