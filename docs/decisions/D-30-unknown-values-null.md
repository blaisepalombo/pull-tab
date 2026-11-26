# D-30: Unknown nutrition and size values are null, never guessed
**Status:** Accepted, 2026-11-25 (owner, via the catalog-load task #4)

**Decision:** When a variant's size, caffeine or sugar isn't known, it is stored and sent as `null`. No value is ever filled in with 0, a typical can size or a brand average. `variants.size_ml` became nullable in migration `0002_variant_size_nullable.sql`, and `Variant.sizeMl` is `number | null` in `@app/shared`. The app shows a missing value as not listed.

**Why:** 300 of the first 696 US barcodes from Open Food Facts have no size, and most have no caffeine value. Skipping them would drop the catalog from 571 to 334 drinks and make those cans scan as unknown. A guessed value would show users made-up nutrition facts.

**Follows from this:** Per-can caffeine and sugar are null whenever the size is. Corrections from users (BRIEF feature 9) fill gaps with real values.
