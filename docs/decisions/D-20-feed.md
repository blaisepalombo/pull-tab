# D-20: A feed of what people are drinking
**Status:** Accepted, 2026-11-23. Part of v1 (D-01). **Updated by D-39 (2026-11-28):** the feed shows posts, logs people choose to share, not every log of people who opted in. `shareLogs` is gone, and the once-a-day collapse is replaced by one post of a drink per person per day.

**Decision:** A **Feed** tab shows recent logs from other users: who logged it, the drink, when, and their rating or short note if they added one. It is a plain, reverse-chronological list with no algorithm.

**Rules:**
- **Opt-in.** Your logs appear in the feed only if you turn on "Share my logs." New accounts start with it off.
- **What's shown:** display name, avatar, drink, rating, note, an optional photo, and time. Never a location, not even a coarse one.
- **Photos (updated 2026-11-25):** a log can carry one optional photo of the drink, and photos are expected to be a big part of the feed. The app strips EXIF metadata (including GPS location) by re-encoding the image on the phone before upload, and the server re-checks that none is left. Photos are stored in R2 (`pull-tab-images`) once the feed API exists; until then the app uses local example photos. A photo can be reported on its own, separately from the note or the whole entry. An entry without a photo must look complete: the drink's illustrated can stands in (D-10). User photos in the feed are the user's own; they do not become the drink's catalog image unless submitted and approved (D-08).
- **No consumption counting** (D-12). Each log is a single entry. Nothing shows "3 cans today," no per-user totals, no streaks. Repeat logs of the same drink by the same person collapse into one entry per day.
- **Safety:** notes in the feed get a length limit and a profanity filter, and any entry, note or photo can be reported. Reported entries go to the admin review queue (D-21). Users can hide another user from their own feed.
- Pagination uses a cursor, like every list endpoint.

**Why:** The owner wants a social reason to open the app every day. A plain list of what people are trying fits a drink log and doesn't turn into a contest.

**Follows from this:** a `shareLogs` setting on users, feed and report endpoints (`FeedEntry.photo`, `ReportRequest.target`), photo upload to R2 with EXIF stripping, and a reports queue in admin. Friends, follows and leaderboards stay in "Later."
