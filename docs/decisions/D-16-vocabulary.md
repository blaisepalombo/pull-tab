# D-16: Collecting vocabulary, no "catching"
**Status:** Accepted, 2026-11-23

**Decision:** You find a drink in the real world, drink it and **log** it. Logging adds it to your **collection**. The app never says catch, caught, capture, trainer, "gotta" or anything else that sounds like a creature-collecting game.

| Use | Never |
|---|---|
| log a can / logged | catch / caught |
| in your collection | captured, owned |
| not yet found | uncaught, wild, locked |
| first logged by | first caught by, discoverer |
| catalogue / catalogued, entry, No. 0412 | dex, index |
| added to your collection (the reveal moment) | new catch, gotcha |

In code: `firstLoggedBy`, `firstLoggedAt`, `POST /collection` (log a drink), `logged` and `missing` as states.

**Why:** It's a virtual collection of real drinks you've tried. "Catching" makes no sense for a drink and makes the app sound like a franchise copy. The Archive direction (D-14) already speaks this way: catalogue entries, filing and stamps.

**Follows from this:** The design critic and UX skeptic flag any banned word in UI copy. The milestone 4 flow is "scan to log."
