# D-02: A drink is brand + flavor; barcodes are variants
**Status:** Accepted, 2026-11-23

**Decision:** A `drink` is brand + flavor (sugar-free counts as its own flavor). Every barcode is a `variant` with its own size, pack count, country and nutrition. Multipack barcodes map to the single-can drink.

**Why:** Completion %, the launch target and scanning all depend on what counts as one collectible. Sizes have different barcodes and different caffeine amounts, so nutrition belongs on the variant. A 12oz and a 16oz can of the same flavor are the same collectible.

**Follows from this:** `sizeOz` moves off `drinks` and onto `variants.sizeMl`. Logging any variant logs the drink. Detail pages list variants.
