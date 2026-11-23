# D-03: All barcodes normalized to GTIN-14
**Status:** Accepted, 2026-11-23

**Decision:** UPC-A, UPC-E (expanded), EAN-8 and EAN-13 are all converted to a zero-padded GTIN-14 with a valid check digit, using one shared utility in `packages/shared`. Normalization happens at import, at scan and on API input.

**Why:** iOS reports UPC-A as EAN-13 with a leading zero, and Open Food Facts mostly stores EAN-13. Without normalization, cans that are in the catalog come back as "unknown."

**Follows from this:** The utility gets thorough unit tests (every format, bad check digits, UPC-E expansion edge cases). Raw scanner output is never compared directly.
