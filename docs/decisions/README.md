# Decision log

One file per decision. Each file records the decision, the reason and what follows from it. Settled decisions are not reopened without new information. To change one, add a new file marked `Supersedes D-xx` and update the old file's status.

| # | Decision | Status |
|---|---|---|
| D-01 | Full v1 scope, no cuts | Accepted |
| D-02 | A drink is brand + flavor; barcodes are variants | Accepted |
| D-03 | All barcodes normalized to GTIN-14 | Accepted |
| D-04 | `collection` (unique) and `sightings` (many) are separate | Accepted |
| D-05 | Completion is scoped to region sets | Accepted |
| D-06 | Google + Apple sign-in, own JWTs, guest browsing, account deletion | Accepted |
| D-07 | Open Food Facts licensing: per-image credit, share the catalog back | Accepted |
| D-08 | "First logged" and "photo credit" are separate credits | Accepted |
| D-09 | Rarity from data, triple-checked, then informed by users | Superseded by D-33 |
| D-10 | Illustrated card is the default; photos are an upgrade | Updated by D-34 |
| D-11 | Catalog stored on the phone; log offline | Accepted |
| D-12 | No consumption stats | Accepted |
| D-13 | Run a catalog test import before building the pipeline | Accepted |
| D-14 | Visual direction: Archive | Accepted |
| D-15 | Multi-agent workflow with role-based reviewers | Accepted |
| D-16 | Collecting vocabulary: you log drinks, never "catch" them | Accepted |
| D-17 | Packages ship TS source; Node scripts use tsx | Accepted |
| D-18 | Name: Pull Tab. Plain, simple language everywhere | Accepted |
| D-19 | Backend on Cloudflare: Workers + Hono, D1 + Drizzle, R2 (isolated from BagSpec) | Accepted |
| D-20 | Opt-in feed of what people are drinking | Accepted |
| D-21 | Admin is a small private web page | Accepted |
| D-22 | Catalog sync uses a trigger-maintained change log | Accepted |
| D-23 | Account deletion is a hard delete (drops `users.deleted_at`) | Accepted |
| D-24 | Token formats, lifetimes and test auth by injected keys | Accepted |
| D-25 | The type scale is closed; mockup in-between sizes map to existing tokens | Accepted |
| D-26 | Logging happens from Scan only; search is the fallback for cans that won't scan | Accepted (updated 2026-11-25, D-37) |
| D-27 | Dark mode is true black with neutral greys | Accepted |
| D-28 | The test import reads the Open Food Facts search API, not a dump | Accepted |
| D-29 | Three tabs, Feed first; Profile opens from an avatar | Accepted |
| D-30 | Unknown nutrition and size values are null, never guessed | Accepted |
| D-31 | US shows fl oz; storage is ml | Accepted |
| D-32 | iOS launches first; Android waits for a Play account | Accepted |
| D-33 | No guessed rarity; only factual tags | Accepted |
| D-34 | Illustrated cans only for now; photos give colors, not images | Accepted |
| D-35 | Ratings belong to each log; the drink shows your average | Accepted |
| D-36 | Quick log from the drink page | Accepted (toast replaced by D-41) |
| D-37 | A barcode we don't have is looked up live, or added as a pending drink | Accepted |
| D-38 | Drinks the API creates take catalog numbers from 10001 up | Interim |
| D-40 | A floating, icon-only tab bar; Phosphor is the one icon family | Accepted |
| D-41 | A confirmation panel with Undo replaces the toast after "Drinking this" | Accepted |
| D-42 | Search can add a drink, through its typed barcode | Proposed |
| D-43 | A public web demo, framed as a phone on computers | Proposed |
