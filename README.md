# Pull Tab

A simple, clean energy drink tracker. Scan a drink to log it, rate it and add it to your collection, and work toward collecting every can in the US catalog. An opt-in feed shows what other people are drinking. iOS and Android.

> Unofficial. Not affiliated with any brand.

## Status
Milestone 0 (foundation) is done, including the shared package. The API, catalog import and Expo app are next. See [docs/BRIEF.md](docs/BRIEF.md) for the milestones.

## Stack
Expo (React Native) app · Cloudflare Workers API (Hono) · D1 database (Drizzle) · R2 images · TypeScript throughout.

## Repo layout
| Path | What |
|---|---|
| `packages/shared` | Barcode normalization (GTIN-14), Archive design tokens and the API types |
| `apps/api` | Cloudflare Worker API *(next)* |
| `apps/mobile` | Expo app *(next)* |
| `apps/admin` | Private admin page *(later)* |
| `pipeline/` | Open Food Facts import, normalization, factual tags and image processing |
| `docs/` | Brief, decisions, design principles, workflow |
| `design/canvas` | Source for the visual direction mockups |

## Run it
Requires Node 22+.
```sh
npm install
npm test
npm run typecheck
```

## How decisions are made
Every lasting decision is a short file in [docs/decisions](docs/decisions/README.md). The visual standard is [docs/design-principles.md](docs/design-principles.md), and the feature workflow with its reviewer agents is [docs/workflow.md](docs/workflow.md).

## Data credits
Drink data comes from [Open Food Facts](https://world.openfoodfacts.org) (ODbL), and images from it are CC BY-SA.
