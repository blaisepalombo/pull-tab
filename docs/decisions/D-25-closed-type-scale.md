# D-25: The type scale is closed; mockup in-between sizes map to existing tokens
**Status:** Accepted, 2026-11-25

**Decision:** The app uses only the sizes in `fontSize` (10, 11, 12, 13, 15, 26, 34, 40). Sizes the Archive mockup uses between those steps map to the nearest existing `text` variant:

| Mockup | App |
|---|---|
| 14 (back link, notes) | `body` (15) |
| 14 (Scan button label) | `label` (12), uppercase |
| 11.5 (grid card flavor) | `caption` (11) |
| 28 ("New entry") and 30 (large stamp) | `displaySmall` (26) |

Long flavor names on the drink page drop from `display` to `displaySmall` when a single word wouldn't fit the name column, so words never break mid-word.

**Why:** A closed scale keeps hierarchy consistent (principle 3) and lets a test reject stray sizes. The differences are 1–4pt and don't change the look.

**Follows from this:** Adding a size is a token change in `packages/shared` with a reason in the PR.
