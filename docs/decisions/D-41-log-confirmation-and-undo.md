# D-41: A confirmation panel with Undo replaces the toast
**Status:** Accepted, 2026-11-30 (owner approved the direction after testing on the phone). Updates D-36 (the toast) and D-35 (what cancels a reminder).

**Decision:**
- **One panel, in the bar.** After "Drinking this", the drink page's bottom bar shows a confirmation in place of the button:
  - a check in `logged` green
  - "New to your collection", "Saved", or "Someone added this one already" for a pending drink you joined (D-37). The drink's name is already on the page, so the line leaves it out. Screen readers hear it with the name.
  - **Undo**, a plain text button on the right. At large text sizes it wraps under the line.

  The panel is in the bar's normal layout, not floating, so nothing overlaps it at any font scale. Because the button isn't there while it shows, a second tap can't log again.
- **The size question sits inside it.** When the size isn't known, "What size was it?" and its chips sit under the line in the same panel. The panel stays until the size is answered or skipped, then stays for `visibleMs` more. The thanks reads: "Thanks. We'll add the size once it's confirmed."
- **Timing.** Without a size question, the panel shows for `logConfirmation.visibleMs` (2s, as the toast did), then "Drinking this" returns. With a screen reader on, it's `screenReaderVisibleMs` (8s), so Undo can be reached (WCAG 2.2.1). It fades in over `quick`; with reduced motion it just appears. The light haptic stays.
- **The sign-in return and quick-add show the same panel.** The confirmation lives in a small in-memory store, not in the page, so a log made by sign-in (D-06) or by quick-add (D-37) shows its panel on the drink page it lands on. Sign-in now also asks the size there.
- **Undo removes that one log, and only while the panel shows.** Leaving the page, or the panel timing out, ends it. Nothing is saved, so a restart ends it too. To remove an older log later is a separate feature, not this one.
- **Offline first (D-11).** Undo applies on the phone at once:
  - A log still queued leaves the outbox.
  - A deletion is queued either way, because a send may already be in flight. It is sent after the queued logs and before ratings, and it survives restarts.
  - Any unsent rating of that log is dropped. Its rating reminder is cancelled, because the reminder rule already cancels a reminder whose log is gone (D-35).
  - If it was the drink's last log, the drink leaves the collection. Otherwise the first-logged date, the last log and the average move to the logs left, and the next pull corrects them.
  - While a deletion is unsent, a pull can't bring the drink back.
- **API: `DELETE /collection/logs/{clientLogId}`.** It answers 204 whether the log was removed, was already removed, never arrived or belongs to someone else, so nothing about other users' logs leaks, and resending is safe. A bad id is a 400 and a missing token a 401. In one transaction, the server:
  - deletes the sighting
  - removes the collection row with the drink's last log, or moves `first_logged_at` and `first_variant_gtin` to the earliest log left and bumps `updated_at`

  The average and `lastLog` are computed on read (D-35), so they follow on their own. Collection sync is a full list, so a removed entry needs no tombstone.
- **Pending drinks (D-37).** Undoing the last log of a pending drink removes it from your collection.
  - If nobody else holds it, the server removes it the way account deletion does (`pendingCleanup`): its barcodes, its `newDrink` submission, a brand only it used, and its change rows, with no tombstone.
  - If someone joined it, it stays for them. The first submitter stays the submitter, and a joiner's `alsoReported` answers stay in the submission.
  - On the phone, the pending drink is dropped and the page goes back, since there's nothing left to show.

**Why:** On the phone, the fixed-offset toast covered the size question that grows the bar. The button looked the same after a tap, so it wasn't clear the log had landed, and a second tap logged again. A mis-tap couldn't be taken back at all. One panel in the bar fixes all three, and Undo keeps logging a single tap without a confirm step.

**Rejected:**
- *Keep the toast and move it above the size question.* It still collides at large text sizes, it doesn't stop a double log, and a floating two-second Undo is hard to hit.
- *Undo only online.* An Undo made in a store with bad signal would fail silently (D-11).
- *Soft-deleted sightings or a deleted-logs table.* Every query would need a filter (the reasoning of D-22 and D-23), and the full-list pull already handles removal.

**D-12 still holds:** the panel shows no counts, and Undo shows none either.

**Follows from this:** the feed's Post (D-39, still on its own branch) offered a Post action on the toast. When that branch is rebased, Post becomes a second plain action in this panel, beside Undo, and the toast's store goes away there too.
