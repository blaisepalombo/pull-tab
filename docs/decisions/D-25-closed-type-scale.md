# D-25: The type scale is closed; mockup in-between sizes map to existing tokens
**Status:** Accepted, 2026-11-25

**Decision:** The app uses only the sizes in `fontSize` (10, 11, 12, 13, 15, 26, 34, 40). Sizes the Archive mockup uses between those steps map to the nearest existing `text` variant:

| Mockup | App |
|---|---|
| 14 (back link, notes) | `body` (15) |
| 14 (Scan button label) | `buttonLabel` (15, uppercase), like every button (2026-11-28) |
| 11.5 (grid card flavor) | `caption` (11) |
| 28 ("New entry") and 30 (large stamp) | `displaySmall` (26) |

Long flavor names on the drink page drop from `display` to `displaySmall` when a single word wouldn't fit the name column, so words never break mid-word.

**Why:** A closed scale keeps hierarchy consistent (principle 3) and lets a test reject stray sizes. The differences are 1–4pt and don't change the look.

**Follows from this:** Adding a size is a token change in `packages/shared` with a reason in the PR.

**Addendum, 2026-11-25 (line heights):** after on-device testing, UI and mono variants must have a line height of at least 1.33× their size (`minLineHeightRatio`), because DM Mono and the candidate UI faces are about 1.30× tall and Android clips anything shorter. The uppercase display variants keep their tight line heights; caps leave room above the letters. `Text` turns off Android's extra font padding, caps system text scaling (`maxFontScale`: 1.2 for display, 1.6 for everything else), and variants are never nested inside each other, since a mixed line takes the smallest line height and clips.

**Addendum, 2026-11-25 (fonts kept):** the owner compared IBM Plex Sans + Plex Mono, Geist + Geist Mono and Instrument Sans + JetBrains Mono against the current faces on a phone and kept **Archivo + DM Mono**. The candidate fonts and the temporary Type specimens screen were removed.

**Addendum, 2026-11-25 (large text in the Collection grid):** the tiny card labels (`catalogNumber`, `brandTag`) follow system text size only up to 1.3× (`maxFontScale.label`). Above `largeTextScale` (1.2×) the grid drops from 3 to 2 columns, cards grow by exactly the height their text needs, and every card line stays on one line with an ellipsis. The filter bar scrolls sideways and the sort control wraps under the counter instead of running off the screen.
