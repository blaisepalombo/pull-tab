/**
 * LOCAL DEVELOPMENT ENTRY ONLY. Never deployed: `wrangler.jsonc` points `main` at src/index.ts,
 * and only `npm run dev:phone` starts this file.
 *
 * Until the Google and Apple OAuth clients exist (#10), the phone can't get a real ID token. This
 * entry verifies ID tokens against a local dev key pair instead of the providers' JWKS, the same
 * way the tests do (D-24). The public key comes from `.dev.vars` (`DEV_ID_TOKEN_JWKS`), written by
 * `scripts/devPhone.ts`, which also signs the dev ID token the app uses. The production entry has
 * no flag, variable or route that does this.
 *
 * It also allows CORS so the Expo web build on another port can call it.
 */
import { createLocalJWKSet, type JSONWebKeySet } from 'jose';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { createApp } from './app';
import type { AppDeps, AppEnv } from './context';
import type { Env } from './env';
import { liveOffProduct } from './services/off';

interface DevEnv extends Env {
  DEV_ID_TOKEN_JWKS?: string;
}

let app: Hono<AppEnv> | undefined;

function build(env: DevEnv) {
  if (!env.DEV_ID_TOKEN_JWKS) {
    throw new Error('DEV_ID_TOKEN_JWKS is missing from .dev.vars. Run `npm run dev:phone:setup -w @app/api` first.');
  }
  const jwks = createLocalJWKSet(JSON.parse(env.DEV_ID_TOKEN_JWKS) as JSONWebKeySet);
  const deps: AppDeps = {
    idTokenKeys: { google: jwks, apple: jwks },
    // No rate limit locally: the binding still works, but resends during testing shouldn't trip it.
    logRateLimiter: async () => true,
    actionRateLimiter: async () => true,
    // The real Open Food Facts, so scanning an unknown can on the phone imports it (#14).
    offProduct: liveOffProduct,
  };
  const wrapped = new Hono<AppEnv>();
  wrapped.use('*', cors({ origin: (origin) => origin, allowHeaders: ['Authorization', 'Content-Type'], allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] }));
  wrapped.route('/', createApp(deps));
  return wrapped;
}

export default {
  fetch(request: Request, env: DevEnv, ctx: ExecutionContext) {
    app ??= build(env);
    return app.fetch(request, env, ctx);
  },
};
