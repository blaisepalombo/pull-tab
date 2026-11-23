# Project Brief

> v2: the original brief, updated with the review from 2026-11-23. Decision numbers (D-xx) refer to files in `docs/decisions/`.

## The idea
An energy drink tracker with a virtual collection built in. You find drinks in the real world, try them and log them. The full catalog of every brand and flavor is there from day one, and cans you haven't found yet show as outlines. You log a can by scanning its barcode, then rate it, take notes and look back at your history. Completing the collection is the hook. The tracking has to be genuinely useful too.

The app has its own visual identity (the Archive direction, D-14) and its own vocabulary (D-16). It borrows no style, art, naming or mechanics language from any game or franchise. Nothing is "caught."

## Positioning
- Similar apps exist but are tiny: stimhead (~5 ratings), BeastVault (Monster only, ~39 ratings) and FridgeCig (Diet Coke). Nobody owns the niche.
- Ways to stand out:
  1. **The best-looking collection in the category** (see `design-principles.md`).
  2. **A complete catalog at launch**, covering every brand in the user's region.
  3. **The hunt:** rare, regional and limited cans actually matter.
- It's also a portfolio piece: mobile app, REST API, camera scanning and a real data pipeline.

## v1 features (full scope, D-01)
1. **Catalog:** a grid of every drink in your region set, filterable by brand, line and rarity. Cans not yet found show as outlines with their catalog number. Completion % overall, per region set and per brand. Global count shown as a bonus stat (D-05).
2. **Scan to log:** scan with the camera → normalize to GTIN-14 → look it up → "added to your collection" moment (the card files in and the stamp lands). Works offline against the catalog stored on the phone, with logs queued until there's a connection (D-11). Unknown barcode → submit flow.
3. **Drink detail:** brand, flavor, line, sizes, caffeine (mg) and sugar (g) per variant, rarity, your rating and notes, sightings history (when, and optionally a coarse location), and image credit.
4. **Rarity tiers:** curated (common → uncommon → regional → limited → discontinued), plus a separate "X% of collectors have this" stat once enough users exist (D-09).
5. **Brand sets and badges:** finishing a brand's flavors, a product line or a regional set earns a badge. Badges are rules defined in code.
6. **Credits:** "first logged by" and "photo by" are separate credits (D-08). Claiming first-logged credit needs an approved photo.
7. **Profile and stats:** collection totals, top brands, top rated and completion. **No consumption totals** (D-12).
8. **Submissions + review queue:** unknown drinks and photo upgrades, plus an admin review screen. Approved data is also contributed back to Open Food Facts (D-07).
9. **Account:** Google + Apple sign-in, browse without an account, in-app account deletion (D-06).

**Later:** friends and leaderboards, a "spotted here" map (built from sightings), trading, and voting to replace bad photos.

## Data model (D-02, D-03, D-04)
- `brands`: `_id`, `name`, `slug`, `country`.
- `drinks` (one row per brand + flavor; sugar-free counts as its own flavor): `_id`, `catalogNumber` (assigned in order, never reused), `brandId`, `line`, `flavor`, `sugarFree`, `rarity`, `regions[]`, `status` (active/discontinued), `colors {primary, secondary, accent}` (used for card tint and the fallback illustration), `image {url, author, license, sourceUrl, source, quality}`, `firstLoggedBy` and `photoCredit` (each `{userId, displayName}`, copied in so credits survive account deletion), `source` (openfoodfacts/manual/user).
- `variants` (one row per barcode): `gtin` (14 digits, unique), `drinkId`, `sizeMl`, `packCount` (multipacks map to the single-can drink), `country`, `caffeineMg`, `sugarG`.
- `users`: `_id`, `googleSub?`, `appleSub?`, `displayName`, `avatar`, `region`, `createdAt`, `deletedAt?`.
- `collection` (unique on userId + drinkId): `firstLoggedAt`, `firstVariantGtin`, `rating`, `notes`, `updatedAt`.
- `sightings` (many per drink): `userId`, `drinkId`, `gtin`, `seenAt`, `geohash5?`.
- `submissions`: `type` (newDrink/photo/correction), `payload`, `status`, `reviewerId`, `createdAt`.
- `badges` (rule definitions live in code; this collection stores metadata) / `userBadges`.
- `refreshTokens`: hashed tokens, `userId`, `family`, `expiresAt`, `revokedAt`.

## Catalog + image pipeline
Goal: every brand in the catalog at launch, for about $0.
1. **Import** energy drinks from Open Food Facts dumps: barcodes, names, brands, caffeine, sugar, images and image authors.
2. **Normalize:** convert every barcode to GTIN-14, group variants into drinks, clean up brand names, set multipack `packCount`, and pull out can colors.
3. **Image processing:** quality gate → background removal (`rembg`) → crop, center and size to the card template. Processed images keep CC BY-SA and per-image credit (D-07).
4. **Fill gaps** with my own photos.
5. **Illustrated card as the default** (D-10): the can shape in the drink's colors with its name. Real photos are an upgrade once they pass the quality check, so nothing ever looks broken.
6. **User upgrades:** approved user photos replace weaker ones.
7. **Publish** the normalized catalog under ODbL (D-07).

Target: beat ~530 drinks / 48 brands at launch, counted per region set. **First task of milestone 2:** a test import that measures real counts and data quality before building more (D-13).

## Legal guardrails (not legal advice)
- No brand logos or names in the app name, icon, screenshots, keywords or our branding (App Store 5.2.1). Store screenshots use invented demo cans.
- "Unofficial. Not affiliated with any brand." disclaimer.
- Images: only my photos, approved user photos, Open Food Facts images (credited per image) or our own illustrations.
- Open Food Facts: the data is ODbL (attribute; share the derived database) and the images are CC BY-SA (attribute each image; derivatives keep BY-SA). Add an attribution screen plus per-image credit on the detail page.
- Rated 17+. Rewards are about collecting new drinks, never about drinking more. England bans energy drink sales to under-16s from April 2027.
- Privacy policy and terms of service (the ToS grants rights to contribute submissions back to OFF). Location is coarse and opt-in only.
- Sign in with Apple is required alongside Google on iOS (4.8). In-app account deletion is required (5.1.1(v)).

## Reusing the old BEVLOG repo
Repo: `github.com/blaisepalombo/BEVLOG`. That was a school project and is only a starting point. Nothing about it is a constraint: port an idea when it helps and change or drop anything that doesn't fit this app. Never preserve its structure, naming or behavior just because it already existed. Useful parts to start from:
- Express structure (routes / controllers / middleware / utils)
- Ownership middleware, input validation, regex-escaped search
- Pagination + sort whitelist (`drinkQueryBuilder.js`)
- Stats aggregation (`drinkStats.js`), adapted to `collection`
- Test-auth mode (`tests/helpers`)

Don't carry over: cookie sessions, free-text drink entries, the static HTML frontend.

## Milestones
0. **Foundation:** docs, decisions, agents, design direction picked (Archive) → tokens
1. Backend skeleton: data model, Google/Apple token auth, refresh rotation, account deletion, Swagger, tests
2. Catalog: test import → full import + normalization + image pipeline → seeded catalog
3. Expo app: sign-in + guest mode, catalog grid, drink detail, offline catalog sync
4. Scanning + log flow + stamp animation + sightings
5. Badges, rarity, completion stats, profile
6. Submissions + review queue + contributing back to OFF
7. Polish, privacy policy, attribution screen, store assets → TestFlight / internal testing

Milestones 1, 2 and the app shell (3) can run in parallel once `packages/shared` (types, GTIN utilities, tokens) exists.

## Still open
- App name
- Hosting (Render paid vs. Fly.io vs. Railway; the free tier's cold starts are a poor fit, but D-11 softens them)
- iOS first or both at once (Expo makes both cheap; App Review is the bottleneck)
