/**
 * Verifies Google and Apple ID tokens (D-06): signature against the provider's keys, RS256 only,
 * issuer, audience (our client ids from config) and expiry.
 */
import type { AuthProvider } from '@app/shared';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { IdTokenKeys } from '../context';
import type { Env } from '../env';
import { ApiProblem } from '../lib/errors';

const ISSUERS: Record<AuthProvider, string[]> = {
  google: ['https://accounts.google.com', 'accounts.google.com'],
  apple: ['https://appleid.apple.com'],
};

export interface VerifiedIdentity {
  subject: string;
  name: string | null;
  picture: string | null;
}

export function remoteIdTokenKeys(): IdTokenKeys {
  return {
    google: createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs')),
    apple: createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys')),
  };
}

function audiences(env: Env, provider: AuthProvider): string[] {
  const raw = provider === 'google' ? env.GOOGLE_CLIENT_IDS : env.APPLE_AUDIENCES;
  return (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

const optionalString = (value: unknown): string | null =>
  typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;

const httpsUrl = (value: unknown): string | null => {
  const url = optionalString(value);
  return url !== null && url.startsWith('https://') && url.length <= 2048 ? url : null;
};

export async function verifyIdToken(
  provider: AuthProvider,
  idToken: string,
  keys: IdTokenKeys,
  env: Env,
): Promise<VerifiedIdentity> {
  const audience = audiences(env, provider);
  const invalid = new ApiProblem(401, 'invalid_id_token', 'The sign-in token could not be verified.');
  // No configured audience means sign-in for this provider is off. Fail closed.
  if (audience.length === 0) throw invalid;
  try {
    const { payload } = await jwtVerify(idToken, keys[provider], {
      algorithms: ['RS256'],
      issuer: ISSUERS[provider],
      audience,
      clockTolerance: 60,
      requiredClaims: ['sub', 'exp', 'iat'],
    });
    if (typeof payload.sub !== 'string' || payload.sub.length === 0) throw invalid;
    return {
      subject: payload.sub,
      name: optionalString(payload['name']),
      picture: provider === 'google' ? httpsUrl(payload['picture']) : null,
    };
  } catch {
    throw invalid;
  }
}
