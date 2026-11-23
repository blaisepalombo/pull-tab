# D-20: A feed of what people are drinking
**Status:** Accepted, 2026-11-23. Part of v1 (D-01).

**Decision:** A **Feed** tab shows recent logs from other users: who logged it, the drink, when, and their rating or short note if they added one. It is a plain, reverse-chronological list with no algorithm.

**Rules:**
- **Opt-in.** Your logs appear in the feed only if you turn on "Share my logs." New accounts start with it off.
- **What's shown:** display name, avatar, drink, rating, note, time. Never a location, not even a coarse one.
- **No consumption counting** (D-12). Each log is a single entry. Nothing shows "3 cans today," no per-user totals, no streaks. Repeat logs of the same drink by the same person collapse into one entry per day.
- **Safety:** notes in the feed get a length limit and a profanity filter, and any entry can be reported. Reported entries go to the admin review queue (D-21). Users can hide another user from their own feed.
- Pagination uses a cursor, like every list endpoint.

**Why:** The owner wants a social reason to open the app every day. A plain list of what people are trying fits a drink log and doesn't turn into a contest.

**Follows from this:** a `shareLogs` setting on users, feed and report endpoints, and a reports queue in admin. Friends, follows and leaderboards stay in "Later."
