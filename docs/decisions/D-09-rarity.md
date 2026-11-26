# D-09: Rarity is assigned from data, cross-checked, and then informed by users
**Status:** Superseded by D-33 (2026-11-26): no guessed tiers; only factual tags. Kept for history.

~~Accepted, 2026-11-23 (updated: the owner delegated rarity, no hand approval of each drink)~~

**Decision:** Tiers are common, uncommon, regional, limited and discontinued.

**At launch, rarity is computed from data:**
- How many regions and countries the drink is sold in
- How many barcodes or sizes it has
- Its discontinued status
- Words like "limited," "seasonal" or "edition" in the product data
- Open Food Facts scan and edit counts as a rough popularity signal

**Then it's checked two more times:**
1. A second, independent pass (a separate agent run with different instructions) reviews every non-common tier and every drink near a tier boundary, using the product data and public information about the release.
2. Where the two passes disagree, a third pass decides, and its reasoning is logged.

Only tiers that all passes agree on are applied automatically. The rest are listed in admin (D-21) for a quick look.

**After launch:** once a drink has enough collectors (at least 200 users in its region), the share of collectors who have it becomes a signal too, and tiers are recalculated on a schedule. Any tier change is logged, and rarity never drops in a way that undoes a badge someone already earned.

**Why:** The owner asked for accuracy without hand-curating 500+ drinks. Three independent passes catch most errors, and real ownership data is the best signal once it exists.
