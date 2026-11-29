# D-39: Posts are shared logs
**Status:** Accepted, 2026-11-28 (owner-approved model on #13). Updates D-20 (the feed) and supersedes D-36's "Feed posting will be an explicit Post there later" and the `shareLogs` opt-in.

**Decision:**
- **A post is a log you choose to share.** Every post points at exactly one log (sighting), and a log has at most one post.
  - Posting a drink that wasn't logged yet logs it in the same action.
  - Deleting a post never deletes the log or its rating.
- **Nothing is shared automatically.** `shareLogs` and "Share my logs" are gone. The feed shows only posts.
- **Two ways to post:**
  - **The Feed tab's Post button** opens "What are you drinking?": today's logs first (one tap each), then **Search for a drink** or **Scan a can**. The composer has an optional photo, an optional note and an optional rating, then **Post**.
  - **The Add toast** ("New to your collection" / "Saved") carries a quiet **Post** for about five seconds. Ignoring it does nothing.
  - **The drink page has no Post button.**
- **Rating and note.** The rating is the log's own (D-35): one rating per log wherever it shows. The composer can set or change it, but never clear it. The **note belongs to the post** and is public. A log's private note (D-35) is never published.
- **One post of a drink per person per rolling day.** A second post of the same drink within 24 hours is refused ("You posted this drink in the last day"), unless the first was deleted. Three posts of one can would read as a count (D-12). This replaces D-20's "repeat logs collapse into one entry per day", which would hide posts people chose to make.
- **The feed:**
  - It's a plain list, newest first, paged with a cursor.
  - **No counts anywhere** (D-12) and **never a location**, not even a coarse one.
  - Each entry shows who, the drink, when, the log's rating, the note and the photo. Without a photo, the illustrated can stands in (D-10).
  - Guests can read the feed. Posting needs an account (D-06).
  - Another user's pending drink (D-37) never appears. Yours appear to you.
- **Delete, report, hide.**
  - Your own posts show **Delete**.
  - Anyone else's post shows **Report**: the whole post, its note or its photo, to the review queue (D-21, #15). The report screen also offers **Hide &lt;name&gt; from my feed**.
  - Profile lists the people you've hidden, each with **Show again**.
- **Notes:** at most 200 characters (counted as people see them). The same check runs on the phone and on the server (`@app/shared` `checkNote`):
  - No links.
  - A short blocked-word list, matched as whole words after folding look-alike characters, so "class" and "assess" pass.
  - Reports catch what the list misses.
- **Photos:**
  - JPEG only. The phone re-encodes every photo, which drops Exif and location.
  - The server walks the JPEG's segments and keeps only what the picture needs (JFIF, an ICC profile, tables, frame and scans). It drops Exif, XMP, every other APPn segment, comments and anything after the end marker, then checks that no metadata signature is left.
  - Limits: 2 MB, 320 to 4096 pixels on a side, 12 MP.
  - Photos are stored in R2 **`pull-tab-images`**, which is private, and served through `GET /photos/:id` only while a post shows them, cached for an hour.
  - A photo is uploaded first and attached within an hour. Unattached photos are swept daily, and at most five can wait at once per person.
  - Every photo records its provenance (source `user`, author, license). A feed photo never becomes a drink's catalog image (D-08).
- **Limits per person:** 6 posts, 6 photo uploads and 10 reports or hides a minute. Posting also counts against the log limit when it creates the log.
- **Account deletion (D-23)** removes the person's posts, photos (from R2 first, then the rows), reports and hides.

**Why:** The owner wants posting to be a choice made in the moment, not a setting, and wants the feed to stay a plain list of what people are trying, never a tally of how much they drink.

**Open for the owner:**
- Guests can read the feed.
- The 24-hour same-drink rule.
- The 200-character note limit (private log notes stay at 500).
- The license wording for feed photos in the Terms.
- A deleted photo can still be served from a cache for up to an hour, which the privacy policy should say (#36).

**Follows from this:**
- The `reports` table now points at posts, with a target. #15's admin queue reads it, and #15's rejection of a pending drink must remove that drink's posts too.
- Feed photos aren't uploaded from the quick-add form yet: its front photo stays on the phone until review uploads exist (#14 follow-up).
