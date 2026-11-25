# D-29: Three tabs, Feed first; Profile opens from an avatar
**Status:** Accepted, 2026-11-25. The owner asked for this after testing on a phone.

**Decision:**
- The tab bar has three tabs: **Feed** (left, the default screen on launch), **Scan** (center, the one filled button) and **Collection** (right).
- Profile is not a tab. Every tab's header has an avatar button at the top right that opens Profile. Guests see a line icon in its place.

**Why:** The feed is the daily reason to open the app (D-20), so it comes first. Three tabs put Scan in the true center under the thumb (principle 10). Profile is visited rarely, so it doesn't need a tab.

**Follows from this:** "Back to collection" and other links go to `/collection`; `/` is the Feed. Profile is a pushed screen with Back.
