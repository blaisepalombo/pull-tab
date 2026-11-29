# Pull Tab: Project Brief

> v3, 2026-11-23. Decision numbers (D-xx) refer to files in `docs/decisions/`.

## The idea
**Pull Tab** is a simple, clean energy drink tracker. You find drinks in the real world, try them and log them. Logging a drink adds it to your **Collection**, and the goal is to collect every can. The full catalog of every brand and flavor is there from day one, and drinks you haven't found yet show as outlines. Rate drinks, keep notes, look back at your history, and see what other people are drinking.

It's a drink log first. Collecting is the goal, but nothing about it is a game: no characters, no cute names, no hype (D-16, D-18). It has its own visual identity, the Archive direction (D-14).

## Positioning
- Similar apps exist but are small: stimhead (~445 drinks), BeastVault (Monster only) and FridgeCig (Diet Coke). Nobody owns the niche.
- Ways to stand out:
  1. **The cleanest, best-looking collection in the category** (`design-principles.md`).
  2. **A complete US catalog at launch**, covering every brand (D-05).
  3. **Limited and discontinued drinks matter**, labelled only from facts in the data, never guessed (D-33).
- It's also a portfolio piece: a mobile app, an edge API, camera scanning and a real data pipeline.

## v1 features (full scope, D-01)
1. **Collection:** a grid of every drink in your region, filterable by brand and by logged or missing. Drinks not yet found show as outlines with their catalog number. Completion % overall and per brand; the global count is a bonus stat (D-05).
2. **Scan to log:** scan with the camera → normalize to GTIN-14 → look it up → "Added to your collection" (the card files in and the stamp lands). Works offline against the catalog stored on the phone, with logs queued until there's a connection (D-11). An unknown barcode opens the submit flow.
3. **Drink page:** brand, flavor, line, sizes, caffeine (mg) and sugar (g) per size, factual tags (Discontinued, Limited edition) when they apply, your rating and notes, your log history (optional coarse location), and image credit.
4. **Feed:** posts of what people are drinking: a log you choose to share, with an optional photo, note and rating (D-20, D-39).
5. **Factual tags:** "Discontinued" (from status) and "Limited edition" (only when the product data says so) (D-33). No guessed rarity tiers. Later, with enough users, a measured "X% of collectors have this".
6. **Brand sets and badges:** complete a brand, a product line or a region to earn a badge. Badges are rules defined in code.
7. **Credits:** "first logged by" and "photo by," with an approved photo needed for first-logged credit (D-08).
8. **Profile and stats:** collection totals, top brands, top rated, completion. **No consumption totals** (D-12).
9. **Submissions:** unknown drinks, photo upgrades and corrections, reviewed in the admin page (D-21). Approved data is contributed back to Open Food Facts (D-07).
10. **Account:** Google + Sign in with Apple, browsing without an account, in-app account deletion (D-06).

**Later:** friends and follows, leaderboards, a "spotted here" map built from sightings, trading, voting to replace bad photos, more regions.

## Platforms
**iOS launches first** on the App Store, with TestFlight for beta (D-32). Android follows from the same Expo codebase once there's a Google Play account. EAS builds run under the Expo account `blaise6`, and the app ID is `app.pulltab`.

## Tech stack (D-19)
| Part | Choice |
|---|---|
| Mobile app | Expo (React Native) + TypeScript, Expo Router, Reanimated, expo-camera, expo-haptics, expo-secure-store; EAS dev builds |
| API | Cloudflare Worker `pull-tab-api`: Hono + TypeScript, zod validation, OpenAPI docs from the same schemas |
| Database | Cloudflare D1 `pull-tab-db` (SQLite) with Drizzle ORM and migrations |
| Images | Cloudflare R2 `pull-tab-images` + CDN |
| Admin | Cloudflare Worker `pull-tab-admin`, behind Cloudflare Access (D-21) |
| Auth | Google + Apple ID tokens verified in the Worker → our own short-lived access JWT + rotating refresh token (D-06) |
| Catalog pipeline | Node + tsx scripts in `pipeline/` (Open Food Facts import, normalization, factual tags, images) |
| Shared | `packages/shared`: GTIN normalization, Archive tokens, API types |
| Tests | Vitest in the Workers runtime for the API; Jest for `packages/shared` |

Everything runs on the owner's existing Workers Paid plan and is kept separate from the BagSpec project in the same account.

## Data model (D-02, D-04, D-19)
SQL tables in D1. Ids are UUID strings, and times are ISO 8601.
- `brands`: id, name, slug, country, updated_at
- `drinks`: id, catalog_number (unique, never reused), brand_id, line, flavor, sugar_free, limited_edition, status, colors (primary/secondary/accent), image (url, source, author, license, source_url, quality), first_logged_by (user_id + display_name), photo_credit (user_id + display_name), source, updated_at
- `drink_regions`: drink_id, region
- `variants`: gtin (14 digits, primary key), drink_id, size_ml, pack_count, country, caffeine_mg, sugar_g, updated_at
- `users`: id, display_name, avatar_url, region, created_at (deletion is a hard delete, D-23)
- `auth_identities`: provider (google/apple), subject, user_id. Unique on (provider, subject).
- `refresh_tokens`: token_hash, user_id, family_id, expires_at, revoked_at
- `collection`: (user_id, drink_id) primary key, first_logged_at, first_variant_gtin, rating, notes, updated_at
- `sightings`: id, user_id, drink_id, gtin, seen_at, geohash5, client_log_id (unique per user, for safe retries)
- `submissions`: id, type, payload (JSON), status, user_id, reviewer_id, review_note, created_at, reviewed_at
- `badges` / `user_badges`
- `posts`: id, user_id, sighting_id (unique: one post per log), drink_id, note, photo_id, created_at (D-39)
- `post_photos`: id, user_id, r2_key, width, height, bytes, source, author, license, source_url, created_at
- `reports`: post_id, target (entry/note/photo), reason, status. `user_hides`
- `catalog_changes`: the change log behind catalog sync, kept by triggers (D-22)

## Catalog + image pipeline
Goal: the full US catalog at launch, for about $0.
1. **Test import first** (D-13): count drinks, brands and barcodes, the share with caffeine data, and the share with usable images.
2. **Import** energy drinks from Open Food Facts dumps: barcodes, names, brands, caffeine, sugar, images and image authors.
3. **Normalize:** GTIN-14 (8-digit codes are flagged when ambiguous, D-03), group barcodes into drinks, clean up brand names, mark multipacks, extract can colors.
4. **Factual tags:** discontinued from Open Food Facts' obsolete flag, limited edition only from an explicit "limited edition" / "limited release" (D-33).
5. **Images:** quality gate → background removal (`rembg`) → crop and center to the card template. Provenance and the CC BY-SA license are kept (D-07).
6. **Illustrated can as the default**, with photos as an upgrade (D-10). For now illustrated only (D-34): photos are used to sample each can's colors, not shown.
7. **Load into D1**, and publish the normalized catalog under ODbL (D-07).

Target: beat 530 drinks / 48 brands in the US set.

## Legal guardrails (not legal advice)
- No brand logos or names in the app name, icon, screenshots, keywords or our branding (App Store 5.2.1). Store screenshots use invented demo cans.
- "Unofficial. Not affiliated with any brand." disclaimer.
- Images: only the owner's photos, approved user photos, credited Open Food Facts images or our own illustrations.
- Open Food Facts: ODbL for data (attribute, share the derived database) and CC BY-SA for images (per-image credit; derivatives keep BY-SA). An attribution screen in the app.
- Rated 17+. Rewards are for collecting new drinks, never for drinking more. England bans energy drink sales to under-16s from April 2027.
- Privacy policy and terms of service (the ToS grants rights to contribute submissions back to Open Food Facts). Location is coarse, opt-in and never shown in the feed.
- Sign in with Apple alongside Google (4.8). In-app account deletion (5.1.1(v)).
- A formal trademark search for "Pull Tab" before store submission (D-18).

## About the old BEVLOG repo
`github.com/blaisepalombo/BEVLOG` was a school project and the seed of this idea. It is a reference only. The move to Cloudflare (D-19) replaces its Express + MongoDB stack. Ideas still worth carrying over: ownership checks, input validation, regex-safe search, the pagination and sort whitelist, the stats aggregation (now SQL), and the test-auth mode.

## Milestones
0. **Foundation:** docs, decisions, agents, design direction, shared package. ✅
1. **API skeleton:** Worker + Hono, D1 schema and migrations, Google/Apple auth with refresh rotation, account deletion, OpenAPI docs, tests
2. **Catalog:** test import → full import + normalization + factual tags + image pipeline → seeded D1
3. **App shell:** Expo app with sign-in and guest mode, Collection grid, drink page, offline catalog sync
4. **Scanning:** scan to log, the stamp moment, sightings
5. **Badges, completion stats, profile**
6. **Feed + submissions + admin page**
7. **Polish:** privacy policy, attribution screen, store assets → TestFlight → App Store (Android later, D-32)

Milestones 1, 2 and 3 can run in parallel.

## Accounts the owner needs to set up
- Apple Developer ($99/yr): has it. Google Play Console ($25): later, for Android (D-32)
- Google Cloud project for the Google sign-in OAuth clients (free)
- Enable R2 in the Cloudflare dashboard (free tier; covered by the existing plan)
- Expo account for EAS builds (free tier)
