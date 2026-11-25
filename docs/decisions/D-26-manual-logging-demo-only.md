# D-26: Logging from the drink page is demo-only until scanning lands
**Status:** Accepted, 2026-11-25

**Decision:** Milestone 3 has no camera, so the drink page shows a "Log this drink" button and Profile shows "Load demo collection" only in development builds (`__DEV__`) or when `EXPO_PUBLIC_DEMO_LOGGING=1`. Release builds show neither. Both go through the same `logDrink` path the scanner will use, including the sign-in prompt for guests (D-06).

**Why:** Reviewers need to see logged cards, the stamp and the "Added to your collection" moment before milestone 4. Whether manual logging becomes a product feature (for cans whose barcode won't scan) is an open owner decision, so it isn't shipped by default.

**Follows from this:** Milestone 4 revisits this once scanning exists.
