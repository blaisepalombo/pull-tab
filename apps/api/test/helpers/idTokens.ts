/**
 * Test-auth mode (D-06, D-24). Fake Google and Apple signing keys exist only here: tests build
 * the app with these local key sets and sign their own ID tokens. The production entry
 * (src/index.ts) always uses the providers' published keys, and nothing in src/ imports this.
 */
import type { AuthProvider } from '@app/shared';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWK, type CryptoKey } from 'jose';
import type { IdTokenKeys } from '../../src/context';
import { env } from 'cloudflare:workers';

interface TestKey {
  kid: string;
  privateKey: CryptoKey;
  jwk: JWK;
}

async function makeKey(kid: string): Promise<TestKey> {
  const { privateKey, publicKey } = await generateKeyPair('RS256', { extractable: true });
  const jwk = { ...(await exportJWK(publicKey)), kid, alg: 'RS256', use: 'sig' };
  return { kid, privateKey, jwk };
}

const keys: Record<AuthProvider, TestKey> = {
  google: await makeKey('test-google-key'),
  apple: await makeKey('test-apple-key'),
};

/** A key pair that no provider key set contains. */
export const strangerKey = await makeKey('test-google-key');

export const testIdTokenKeys: IdTokenKeys = {
  google: createLocalJWKSet({ keys: [keys.google.jwk] }),
  apple: createLocalJWKSet({ keys: [keys.apple.jwk] }),
};

export const ISSUER: Record<AuthProvider, string> = {
  google: 'https://accounts.google.com',
  apple: 'https://appleid.apple.com',
};

export const AUDIENCE: Record<AuthProvider, string> = {
  google: env.GOOGLE_CLIENT_IDS.split(',')[0]!,
  apple: env.APPLE_AUDIENCES.split(',')[0]!,
};

export interface IdTokenOptions {
  subject?: string;
  issuer?: string;
  audience?: string;
  /** Seconds from now; negative for an expired token. */
  expiresIn?: number;
  claims?: Record<string, unknown>;
  /** Sign with this key instead of the provider's. */
  key?: TestKey;
}

export async function signIdToken(provider: AuthProvider, options: IdTokenOptions = {}): Promise<string> {
  const key = options.key ?? keys[provider];
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT(options.claims ?? {})
    .setProtectedHeader({ alg: 'RS256', kid: key.kid })
    .setSubject(options.subject ?? `sub-${crypto.randomUUID()}`)
    .setIssuer(options.issuer ?? ISSUER[provider])
    .setAudience(options.audience ?? AUDIENCE[provider])
    .setIssuedAt(now - 10)
    .setExpirationTime(now + (options.expiresIn ?? 600))
    .sign(key.privateKey);
}

/** Builds an unsigned token (`alg: none`) to check that it's rejected. */
export function unsignedIdToken(provider: AuthProvider): string {
  const enc = (v: object) => btoa(JSON.stringify(v)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const now = Math.floor(Date.now() / 1000);
  return `${enc({ alg: 'none', typ: 'JWT' })}.${enc({
    sub: 'sub-none',
    iss: ISSUER[provider],
    aud: AUDIENCE[provider],
    iat: now,
    exp: now + 600,
  })}.`;
}
