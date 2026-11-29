import type { JWTVerifyGetKey } from 'jose';
import type { Db } from './db/client';
import type { users } from './db/schema';
import type { Env } from './env';

export type UserRow = typeof users.$inferSelect;

/** Key sources for verifying provider ID tokens. Production fetches the providers' JWKS. */
export interface IdTokenKeys {
  google: JWTVerifyGetKey;
  apple: JWTVerifyGetKey;
}

/** Returns false when this user has logged too often recently. */
export type LogRateLimiter = (env: Env, userId: string) => Promise<boolean>;

/** Per-user limits for feed actions (D-39). False means "too many, try again in a minute". */
export type ActionKind = 'post' | 'photo' | 'report';
export type ActionRateLimiter = (env: Env, kind: ActionKind, userId: string) => Promise<boolean>;

/**
 * Everything the app gets from outside the request. Tests pass local keys here; there is no
 * flag or route that switches the production Worker into a test mode.
 */
export interface AppDeps {
  idTokenKeys: IdTokenKeys;
  logRateLimiter: LogRateLimiter;
  actionRateLimiter: ActionRateLimiter;
  /** One Open Food Facts product by barcode (#14), or null when OFF doesn't have it. Throws when OFF can't be reached. */
  offProduct: OffProductFetch;
}

/** Only the barcode is sent: never anything about the user (#14, privacy policy #36). */
export type OffProductFetch = (gtin: string) => Promise<unknown | null>;

export interface AppEnv {
  Bindings: Env;
  Variables: {
    db: Db;
    deps: AppDeps;
    user: UserRow;
    /** Set by `optionalUser`: the signed-in caller of a public route, or null for a guest. */
    viewerId: string | null;
  };
}
