# D-22: Catalog sync uses a trigger-maintained change log
**Status:** Accepted, 2026-11-23 (milestone 1). Implements D-11.

**Decision:**
- `catalog_changes` holds one row per brand, drink and variant at its latest change, with a strictly increasing `seq` (SQLite `AUTOINCREMENT`). Deletes leave a tombstone row (`deleted = 1`).
- SQLite triggers on `brands`, `drinks`, `variants` and `drink_regions` maintain it (`apps/api/migrations/0001_catalog_triggers.sql`). Application code and the pipeline never write it. A change to a drink's regions counts as a change to the drink.
- `GET /catalog/sync` pages through the log in `seq` order. The cursor is an opaque, versioned encoding of the last `seq`. A first sync and an incremental sync are the same query.
- A cursor ahead of the newest `seq` (the database was rebuilt) returns 409 `resync_required`; the app drops its local catalog and syncs from the start.

**Why:** An `updated_at` cursor skips changes when two writes share a timestamp or a writer's clock is behind (the pipeline runs elsewhere), and soft-delete columns need `deleted_at IS NULL` on every query. Triggers can't be forgotten by any writer, and the log never grows past the number of catalog entities.

**Follows from this:** Drizzle doesn't know about the triggers; a test checks every catalog table has them. Drinks that users have collected can't be hard-deleted (`collection.drink_id` is `RESTRICT`); the pipeline marks them `discontinued` instead.
