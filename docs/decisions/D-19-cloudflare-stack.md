# D-19: Backend runs entirely on Cloudflare: Workers, D1 and R2
**Status:** Accepted, 2026-11-23. Replaces the Express + MongoDB + Render plan in the original brief.

**Decision:**
- **API:** a Cloudflare Worker written with **Hono** + TypeScript. Request validation uses **zod**, and the OpenAPI/Swagger docs are generated from the same schemas (`@hono/zod-openapi`).
- **Database:** **D1** (SQLite) using **Drizzle ORM** for typed queries, with migrations applied by `wrangler d1 migrations`.
- **Images:** **R2**, served through the CDN.
- **Admin:** a small private web page (D-21), served by its own Worker and protected by Cloudflare Access.
- **Tests:** Vitest with `@cloudflare/vitest-pool-workers`, so tests run in the real Workers runtime against a local D1. (Supertest doesn't run on Workers. Hono's `app.request()` does the same job.)
- **Plan:** the owner's existing Workers Paid plan ($5/month). D1 (10 GB per database, generous included reads and writes) and R2 fit inside it at this app's scale.

**Isolation from BagSpec:** the account already runs the BagSpec project (`bagspec-ebay` Worker, `bagspec-production` D1). Pull Tab uses its own resources with a `pull-tab-` prefix: `pull-tab-api`, `pull-tab-admin`, `pull-tab-db`, `pull-tab-images`. It has its own `wrangler.jsonc` files and never binds, routes to or modifies any `bagspec-*` resource. The two apps share only the account's included usage, which is far more than both need.

**Why:**
- Workers are always on with no cold starts, the D1 queries run close to the Worker, and the owner already pays for the plan.
- MongoDB from a Worker opens a new connection on every request, adding about 300 ms, or needs a Durable Object workaround.
- The data model is relational anyway: unique user-and-drink pairs, joins for stats and the feed.

**Follows from this:**
- BRIEF's data model becomes SQL tables. `Id` stays a string (a UUID) in the shared types.
- D-17 now applies only to Node programs (`pipeline/`). The API is bundled by Wrangler.
- R2 must be enabled in the Cloudflare dashboard before milestone 2's image work.
