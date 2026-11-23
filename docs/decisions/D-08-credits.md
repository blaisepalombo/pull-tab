# D-08: "First logged" and "photo credit" are separate
**Status:** Accepted, 2026-11-23 (wording updated for D-16)

**Decision:** `firstLoggedBy` is the first user to log the drink, and claiming it requires an approved photo. `photoCreditUserId` is the user whose photo the catalog currently shows. A better photo can replace an older one without removing anyone's first-logged credit.

**Why:** Barcode images are easy to find online, so a scan alone proves nothing. The two credits reward different things.

**Follows from this:** Logging is rate-limited, and suspicious patterns are flagged for review.
