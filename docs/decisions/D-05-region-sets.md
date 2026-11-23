# D-05: Completion is scoped to region sets
**Status:** Accepted, 2026-11-23

**Decision:** Each drink lists the regions where it is sold. A user's main completion % uses their region set. Global completion and drinks from other regions are bonus stats. Discontinued drinks don't count toward completion but count as bonus entries.

**Why:** Thousands of global drinks would leave a new user at a discouraging 0.3%. Regional sets keep the goal reachable and make imported cans a real "hunt."

**Follows from this:** `users.region`, `drinks.regions[]`. **The US launches first** (decided 2026-11-23). Other regions are added once their catalogs are imported and checked.
