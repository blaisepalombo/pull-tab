# D-11: Catalog stored on the phone; log offline
**Status:** Accepted, 2026-11-23

**Decision:** The app ships a catalog snapshot (drinks + variants, a few hundred KB) and syncs changes using an `updatedSince` cursor. Scans are looked up locally first. Logs made offline are queued and sent when the phone reconnects; the server is the final authority on first-logged credit.

**Why:** Store interiors often have bad signal, and the "added to your collection" moment must feel instant. This also hides backend cold starts.
