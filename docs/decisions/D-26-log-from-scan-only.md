# D-26: Logging happens from Scan only; search is the fallback for cans that won't scan
**Status:** Accepted, 2026-11-25. Updated the same day after the owner tested on a phone; it replaces the earlier "log from the drink page in dev builds" rule.

**Decision:**
- The drink page never logs. There is no "Log this drink" button on it.
- The Scan tab is the only place to log. Under the scanner sits a quiet text button, "Can't scan it? Search". It opens a search by brand, flavor or typed barcode digits (normalized like a scan, D-03). You pick a drink, then tap "Log". It goes through the same `logDrink` path the scanner uses, including the sign-in prompt for guests (D-06). It ships in every build.
- Until milestone 4 adds the camera, that search is how reviewers log a drink.
- Profile's "Load demo collection" stays dev-only (`__DEV__` or `EXPO_PUBLIC_DEMO_LOGGING=1`).

**Why:** Logging from a drink page makes it too easy to log a can you only looked at. Keeping it on Scan ties a log to having the can in hand, and search covers damaged or missing barcodes.

**Follows from this:** Milestone 4 puts the camera above the search link. Unknown barcodes still open the submit flow (BRIEF).

**Update, 2026-11-28 (D-36):** scanning and search now open the drink's page, and its **Drinking this** button logs it. The drink page is where logging happens. A scan or a search result logs nothing by itself, so the can-in-hand reason above still holds: you get there by scanning.

**Update, 2026-11-30 (D-42):** typed digits the phone doesn't have are looked up like a scan, and a barcode nobody has offers "Add this drink" in search. A name with no results offers "Not here? Add it", which asks for the barcode.
