# D-35: Ratings belong to each log; the drink shows your average
**Status:** Accepted, 2026-11-27 (owner, after testing scanning on the phone). Replaces the rating and notes rule in D-04 and adds to D-12.

**Decision:**
- **A rating belongs to one log.** Every log (sighting) can carry its own rating (1–5) and an optional note of up to 500 characters. A drink you've had five times can have five different ratings. `collection` no longer stores a rating or notes.
- **The drink shows your average.** The drink page shows "Your average 4.2" (one decimal). It never shows how many logs or ratings it's based on. "Top rated" in the Collection sorts by this average.
- **Your ratings list shows rated logs only.** Each row has the date, the rating and the note. Logs you didn't rate never appear, so the list can't be read as a count of how often you drink something. Tapping a row edits or clears that rating.
- **Rating is an explicit sheet.**
  - It has five squares that only select, an optional note, **Save** and **Cancel**.
  - Save stays disabled until something changes. Nothing is saved until Save; Cancel, or swiping the sheet down, discards.
  - It opens from:
    - "Rate it" on the Added screen
    - "Rate this one" under "Logged again" on Scan
    - "Rate your last log" on the drink page
- **Offline first.** Ratings are queued on the phone by the log's `clientLogId` and sent after the log itself reaches the server. The average is worked out on the phone too, so it changes the moment you press Save.
- **API:**
  - `PUT /collection/logs/{clientLogId}/rating` with `{ rating, note?, ratedAt }`
  - `DELETE /collection/logs/{clientLogId}/rating?ratedAt=`
  - `GET /collection/{drinkId}/ratings?cursor=`, which lists rated logs only
  - The newest `ratedAt` wins, so a change made offline that arrives late never overwrites a newer one. A 404 `log_not_found` means the server doesn't have the log. The app never sends a rating while its log is still queued. If the log was already sent and the server still answers 404, the log was refused, and the rating is dropped.
  - `CollectionEntry.averageRating` is computed on read. Rating a log bumps the entry's `updatedAt`, so sync brings the new average.
  - `CollectionEntry.lastLog` is your most recent log of the drink, rated or not. It lets any phone offer "Rate your last log", including a new one. It is one log, never a count.
  - `PATCH /collection/{drinkId}` is removed.
- **Migration 0006:** each drink's old collection rating and notes move onto that user's most recent log of the drink.

**Why:** The same drink is better cold, worse warm, or changed its recipe. One rating per drink lost that. An average reflects how you actually find it. The explicit Save stops a stray tap from changing a rating, which the old tap-to-set squares allowed.

**D-12 still holds:**
- The average is shown with no count, and no "rated 5 times".
- The list shows only logs you chose to rate.
- None of it reaches the feed or anyone else's screen. Like "Most logged", the number of logs behind an average is private to the calculation.
