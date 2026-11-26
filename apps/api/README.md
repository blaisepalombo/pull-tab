# Pull Tab API (`pull-tab-api`)

A Cloudflare Worker: Hono + zod (`@hono/zod-openapi`), D1 via Drizzle. See `docs/decisions/D-19`, `D-22`, `D-23` and `D-24`.

## Run locally
```sh
cp apps/api/.dev.vars.example apps/api/.dev.vars   # then set a long random JWT_SECRET
npm run seed:local -w @app/api                       # applies migrations to the LOCAL D1 and loads invented demo drinks
npm run dev -w @app/api                              # wrangler dev, http://localhost:8787
```
- To use the real US catalog instead of the demo drinks: `npm run build-catalog -w pipeline && npm run load-catalog:local -w pipeline`. It replaces the demo catalog in the local D1 (and local logs of demo drinks); `npm run seed:local -w @app/api` puts the demo back. Tests always use the demo catalog. With `npm run dev` running, `npm run check-sync:local -w pipeline` checks that `/catalog/sync` returns every drink.
- API docs: `/docs` (Swagger UI) and `/openapi.json`.

### For the app on a phone (local dev only)
```sh
npm run seed:local -w @app/api       # once, or to reset the demo data
npm run dev:phone:setup -w @app/api  # dev sign-in key + token, and apps/mobile/.env.local with this computer's Wi-Fi address
npm run dev:phone -w @app/api        # wrangler dev on 0.0.0.0:8787 using src/dev.ts
```
`src/dev.ts` is a **local-only entry**: until the Google/Apple OAuth clients exist (#10), it verifies ID tokens against a dev key pair (in the gitignored `.dev-keys.json` / `.dev.vars`) instead of the providers' published keys, and it allows CORS for Expo web. `wrangler.jsonc` still deploys `src/index.ts`, which has no such path (D-24). Rerun `dev:phone:setup` when the dev token expires (30 days) or your Wi-Fi address changes. On Windows, allow Node/workerd through the firewall for private networks when asked.
- Sign-in stays off until `GOOGLE_CLIENT_IDS` / `APPLE_AUDIENCES` are set in `wrangler.jsonc` (an empty list rejects every token).
- `npm test -w @app/api` runs Vitest inside the Workers runtime against a local D1 with all migrations applied. No network access is needed: tests sign their own ID tokens with local keys (D-24).

## Schema changes
Edit `src/db/schema.ts`, then `npm run db:generate -w @app/api` to write a migration into `migrations/`. Catalog change-tracking triggers are in the hand-written `migrations/0001_catalog_triggers.sql`; a new catalog table needs triggers there too (D-22).

## Endpoints
| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/auth/sign-in` | | Google or Apple ID token → `SignInResponse` |
| POST | `/auth/refresh` | | Rotates the refresh token; reuse revokes the session |
| POST | `/auth/sign-out` | | Always 204 |
| GET / PATCH / DELETE | `/me` | Bearer | `DELETE` deletes the account (D-23) |
| GET | `/catalog/sync` | | `since` cursor, `limit` ≤ 1000, `hasMore` |
| GET | `/drinks/{id}` | | Drink + brand + variants |
| GET | `/barcodes/{code}` | | `?format=`; both readings of an ambiguous 8-digit code |
| POST | `/collection` | Bearer | Log a drink; idempotent on `clientLogId`; rate-limited |
| PATCH | `/collection/{drinkId}` | Bearer | Rating and notes |
| GET | `/collection` | Bearer | Cursor-paged; `sort` ∈ `firstLoggedAt`, `updatedAt` |

Every error is an `ApiError` body; codes are listed in `ApiErrorCode` (`@app/shared`).

## Before the first deploy (owner)
Nothing here has been created in Cloudflare yet. All names must start with `pull-tab-`; never touch `bagspec-*`.
1. Create the database: `npx wrangler d1 create pull-tab-db`, then put the returned id in `wrangler.jsonc` (`database_id`, currently a placeholder that makes a deploy fail).
2. Apply migrations: `npx wrangler d1 migrations apply pull-tab-db --remote`.
3. Set the secret: `npx wrangler secret put JWT_SECRET` (a long random string).
4. Google: create OAuth client ids (iOS, Android, and web if used) in a Google Cloud project; list them comma-separated in `GOOGLE_CLIENT_IDS`.
5. Apple: enable Sign in with Apple for the app's bundle id; put the bundle id (and any Services ID) in `APPLE_AUDIENCES`.
6. The rate limiting binding (`LOG_RATE_LIMITER`) uses `namespace_id` `4201`. Namespace ids are shared across the whole account, so confirm in the dashboard that no other Worker uses 4201 before deploying; change it here if one does.
