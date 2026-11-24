# D-23: Account deletion is a hard delete
**Status:** Accepted, 2026-11-23 (milestone 1). Refines D-06; drops `users.deleted_at` from BRIEF's data model.

**Decision:** `DELETE /me` deletes the `users` row, and foreign keys cascade to identities, refresh tokens, collection, sightings, badges, hides and reports. In the same transaction:
- Drink credits the user held become `{ userId: null, displayName: "Deleted user" }` (D-08), and `image_author` on a user-sourced photo becomes "Deleted user". The drinks' `updated_at` changes, so catalog sync (D-22) delivers the new credit.
- Pending submissions are deleted. Reviewed ones are kept with `user_id = NULL` and the photo author replaced by "Deleted user".

Signing in again later with the same Google or Apple account creates a new, empty account.

**Why:** App Store 5.1.1(v) asks for real deletion, and a soft-delete flag would need `deleted_at IS NULL` in every query and still keep personal data. Credits are copied onto drinks precisely so they survive deletion.

**Open question for the owner:** anonymizing the author of an approved user photo is the privacy-friendly default, but CC BY-SA asks for attribution. If the terms of service let us keep the display name as the attribution, change the deletion to keep `image_author`.
