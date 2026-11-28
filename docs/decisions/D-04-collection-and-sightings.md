# D-04: `collection` and `sightings` are separate
**Status:** Accepted, 2026-11-23

**Decision:** `collection` has one row per user and drink (unique index on userId + drinkId) and holds the first-logged date. Ratings and notes moved to each log in D-35. `sightings` has many rows per drink and records each scan or log, with an optional coarse location.

**Why:** The original brief asked for a unique pair *and* multiple logs per drink, which can't both be true in one collection. Splitting them also supplies data for the later "spotted here" map.

**Follows from this:** A scan creates a sighting, and also a collection row if the drink isn't in the user's collection yet (the "added to your collection" moment). Stats aggregate over `collection`.
