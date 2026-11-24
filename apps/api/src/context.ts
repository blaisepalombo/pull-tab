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

/**
 * Everything the app gets from outside the request. Tests pass local keys here; there is no
 * flag or route that switches the production Worker into a test mode.
 */
export interface AppDeps {
  idTokenKeys: IdTokenKeys;
  logRateLimiter: LogRateLimiter;
}

export interface AppEnv {
  Bindings: Env;
  Variables: {
    db: Db;
    deps: AppDeps;
    user: UserRow;
  };
}
