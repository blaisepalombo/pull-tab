# can-archive (working title)

An energy drink tracker with a virtual collection built in. Find a drink, try it, scan its barcode to log it, and fill in a catalogue of every can in your region. Rate drinks, keep notes and see your history along the way.

> Unofficial. Not affiliated with any brand.

## Status
Milestone 0 (foundation) is done. The shared package is built and tested. The API, catalog import and Expo app are next. See the milestones in [docs/BRIEF.md](docs/BRIEF.md).

## Repo layout
| Path | What |
|---|---|
| `packages/shared` | Barcode normalization (GTIN-14), Archive design tokens and the API types shared by every part |
| `apps/api` | Express + MongoDB API *(next)* |
| `apps/mobile` | Expo (React Native) app *(next)* |
| `pipeline/` | Open Food Facts import and image processing *(next)* |
| `docs/` | Brief, decisions, design principles, workflow |
| `design/canvas` | Source for the visual direction mockups |

## Run it
Requires Node 22+.
```sh
npm install
npm test          # all workspace tests
npm run typecheck
```

## How decisions are made
Every lasting decision is a short file in [docs/decisions](docs/decisions/README.md). The visual standard is [docs/design-principles.md](docs/design-principles.md), and the feature workflow with its reviewer agents is [docs/workflow.md](docs/workflow.md).

## Data credits
Drink data comes from [Open Food Facts](https://world.openfoodfacts.org) (ODbL), and images from it are CC BY-SA.
