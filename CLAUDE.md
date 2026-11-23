# CLAUDE.md

An energy drink tracker where you build a virtual collection of every can you've tried. Users scan a can's barcode to log it into their collection. The full catalog is visible from day one, with outlines for cans not yet found. Working title: TBD (see `docs/decisions/`).

**Vocabulary (D-16):** you *log* drinks into your *collection*. Never "catch," "caught" or anything that sounds like a creature-collecting game, in UI copy, code names or docs.

## Read before working
- `docs/BRIEF.md`: what we're building, the data model and the milestones. This is the source of truth for scope.
- `docs/decisions/`: settled decisions. **Don't reopen one without new information.** If you disagree, write a new decision file that supersedes the old one and flag it to the user. Don't quietly do something different.
- `docs/design-principles.md`: the visual and UX standard, including the banned list. Required reading before any UI work.
- `docs/workflow.md`: how features move from spec to merge, and which agent does what.

## Stack
- **App:** Expo (React Native) + TypeScript (strict), Expo Router, Reanimated, expo-camera, expo-haptics, expo-secure-store. Uses EAS dev builds (native sign-in won't run in Expo Go).
- **API:** Node + Express + MongoDB (native driver, no Mongoose), TypeScript. Swagger/OpenAPI docs. Jest + Supertest.
- **Auth:** Google + Sign in with Apple on the device → the server verifies the ID token → issues its own short-lived access JWT + rotating refresh token. No cookies, no sessions.
- **Images:** Cloudflare R2 + CDN.
- **Layout (planned):** a monorepo with `apps/mobile`, `apps/api`, `packages/shared` (types, GTIN utilities, design tokens) and `pipeline/` (catalog import and image processing).

## Rules
- **Design tokens are the only source of visual values.** Never hard-code a color, font size, radius, spacing value or animation duration in a component. If a value is missing, add it to the tokens and explain why in the PR.
- **Barcodes:** always normalize to a 14-digit GTIN with the shared utility at every boundary (import, scan, API input). Never compare raw scanner output.
- **Never reward drinking more.** No streaks, no daily counts and no caffeine or sugar totals over a time period. Rewards are for *new* drinks only.
- **No brand logos or names** in the app name, icon, store listing, marketing or demo data. Mockups and seed demo data use invented drinks.
- **Image provenance:** every image record stores `author`, `license`, `sourceUrl` and `source`. No images from brand or retailer websites, ever.
- **Location** is opt-in and coarse only (geohash, 5 characters max). Never store precise coordinates.
- API: validate all input, whitelist sort fields, regex-escape search, paginate every list endpoint, and enforce ownership on user data.
- Every API endpoint gets Supertest coverage. Every GTIN or catalog transform gets unit tests.
- Keep files small and focused. Prefer clear names over comments.

## The old BEVLOG repo
A school project that served as the starting point for this idea. Use it as a reference only. Rewrite, rename or drop anything from it freely. Compatibility with it never matters.

## Not wanted
Cookie sessions, free-text drinks (everything links to the shared catalog), Mongoose, UI kits or component libraries that bring their own look (no NativeBase, Paper, etc.), emoji used as icons.
