# D-38: Drinks the API creates take catalog numbers from 10001 up (interim)
**Status:** Accepted as an interim rule, 2026-11-28 (#14). A follow-up must replace it before the next full catalog load.

**Decision:**
- **Two ranges.** The pipeline numbers drinks 1–10000 and refuses to go past that. The API (live Open Food Facts imports and quick-adds, D-37) takes numbers from a counter, `catalog_meta.next_catalog_number`, starting at 10001. Numbers are never reused, and one taken by a failed insert is skipped like a retired one.
- **The pipeline leaves API drinks alone.** `replaceOtherCatalog` now deletes only `source = 'manual'` drinks. It no longer deletes every drink outside the current OFF import, which would have taken drinks the API created and their logs with them.

**Why:** Until now only the pipeline created drinks. With two writers, the numbers mustn't collide, and a pipeline load mustn't delete what users added.

**Follow-up (before the next catalog load):** the architect recommended that the pipeline read back the drinks the API created and adopt them. A live import whose barcode later appears in an OFF load should stay the same drink (same id, same number), not become a duplicate. Until then a catalog reload needs a manual check for API-created drinks (`catalog_number > 10000`).
