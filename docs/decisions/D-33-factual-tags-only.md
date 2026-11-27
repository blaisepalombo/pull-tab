# D-33: No guessed rarity; only factual tags
**Status:** Accepted, 2026-11-26 (owner). Supersedes D-09.

**Decision:**
- There are no rarity tiers. Common, uncommon, regional, limited and discontinued were heuristics: Open Food Facts scan counts, country counts and wording. The cross-checks D-09 planned never ran, so showing tiers meant showing guesses (compare D-30: unknown is null, never guessed).
- A drink carries only labels that are facts in the data:
  - **Discontinued**, from `status`: every barcode is marked obsolete in Open Food Facts, or the drink left the catalog after people logged it.
  - **Limited edition**, from `limitedEdition`: only when the product data says so outright. That means "limited edition" or "limited release" in the name, or that exact Open Food Facts label. "Edition" alone, "limited" alone, seasonal labels and "winter edition" don't count.
- The app shows these as quiet text tags on the drink page, only when they're true. Cards have no letter, and the Collection has no Rare filter and no rarity sort.
- **Later**, once there are enough collectors, a real "X% of collectors have this" figure can be shown. It's measured, not guessed. Not now.

**Why:** a tier that might be wrong is worse than no tier. It misleads collectors, and it can't be defended when a brand or a user asks where it came from.

**Follows from this:**
- `Drink.rarity`, `RARITIES` and `RARITY_LETTER` are gone from `@app/shared`, replaced by `Drink.limitedEdition`.
- API migration `0004_factual_tags` drops `drinks.rarity` and the `rarity_reviews` table, and adds `drinks.limited_edition` (default false). It uses plain ALTERs, so the D-22 triggers are untouched.
- The pipeline owns both tags, so a tag change reaches phones through `/catalog/sync`.
- The app stores its catalog under a new key (v2), so phones download drinks again in the new shape.
- Badges for rarity (BRIEF feature 6) wait for the measured figure.
