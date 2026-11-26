# CLAUDE.md

**Pull Tab** is a simple, clean energy drink tracker. You scan a drink's barcode to log it, and it's added to your **Collection**. The goal is to collect every can. The full catalog is visible from day one, with outlines for drinks not yet found. It also has an opt-in feed of what people are drinking.

**Tone (D-16, D-18):** a plain drink log, not a game. You *log* drinks into your *Collection*. Never "catch"/"caught," never cute feature names ("your wall," "vault," "stash"), never hype copy. Screens are named for what they are: Collection, Scan, Feed, Profile.

## Read before working
- `docs/BRIEF.md`: what we're building, the stack, the data model and the milestones. This is the source of truth for scope.
- `docs/decisions/`: settled decisions. **Don't reopen one without new information.** If you disagree, write a new decision file that supersedes the old one and flag it to the user. Don't quietly do something different.
- `docs/design-principles.md`: the visual and UX standard, including the banned list. Required reading before any UI work.
- `docs/workflow.md`: how features move from spec to merge, and which agent does what.

## Stack (D-19)
- **App (`apps/mobile`):** Expo (React Native) + TypeScript (strict), Expo Router, Reanimated, expo-camera, expo-haptics, expo-secure-store. EAS dev builds (native sign-in won't run in Expo Go). iOS first, Android later (D-32). Expo account: `blaise6`. App ID: `app.pulltab`.
- **API (`apps/api`):** a Cloudflare Worker using Hono + TypeScript and zod, with OpenAPI docs generated from the zod schemas. Tests use Vitest with `@cloudflare/vitest-pool-workers`.
- **Database:** Cloudflare D1 (SQLite) with Drizzle ORM. Schema changes only through migrations.
- **Images:** Cloudflare R2 + CDN.
- **Admin (`apps/admin`):** a separate Worker behind Cloudflare Access (D-21).
- **Auth:** Google + Sign in with Apple on the device → the Worker verifies the ID token → it issues our own short-lived access JWT + rotating refresh token. No cookies, no sessions.
- **Pipeline (`pipeline/`):** Node scripts run with tsx (D-17).
- **Shared (`packages/shared`):** GTIN utilities, Archive design tokens, API types. Ships TS source.

## Cloudflare account: never touch BagSpec
The same Cloudflare account runs the owner's other project, **BagSpec** (`bagspec-ebay` Worker, `bagspec-production` D1). Every Pull Tab resource uses the `pull-tab-` prefix (`pull-tab-api`, `pull-tab-admin`, `pull-tab-db`, `pull-tab-images`). Never read from, bind to, route to, deploy over or delete any `bagspec-*` resource. Before any `wrangler` command that creates, deploys or deletes something, check that the target name starts with `pull-tab-`.

## Rules
- **Design tokens are the only source of visual values.** Never hard-code a color, font size, radius, spacing value or animation duration in a component. If a value is missing, add it to the tokens and explain why in the PR.
- **Barcodes:** always normalize with `normalizeGtin` or `gtinCandidates` from `@app/shared` at every boundary (import, scan, API input). Never compare raw scanner output.
- **Never reward drinking more.** No streaks, no daily counts and no caffeine or sugar totals over a time period, including in the feed. Rewards are for *new* drinks only.
- **No brand logos or names** in the app name, icon, store listing, marketing or demo data. Mockups and seed demo data use invented drinks.
- **Image provenance:** every image record stores `author`, `license`, `sourceUrl` and `source`. No images from brand or retailer websites, ever.
- **Location** is opt-in and coarse only (geohash, 5 characters max). Never store precise coordinates, and never show location in the feed.
- **API:** validate all input with zod, whitelist sort fields, use parameterized queries only (Drizzle), paginate every list endpoint with a cursor, and enforce ownership on user data.
- **Tests:** every API endpoint gets coverage, including failure paths. Every GTIN or catalog transform gets unit tests.
- Keep files small and focused. Prefer clear names over comments.

## The old BEVLOG repo
A school project that was the starting point for this idea. Use it as a reference only. Rewrite, rename or drop anything from it freely. Compatibility with it never matters.

## Not wanted
Cookie sessions, free-text drinks (everything links to the shared catalog), Express/MongoDB (replaced by D-19), UI kits or component libraries that bring their own look (no NativeBase, Paper, etc.), emoji used as icons.
