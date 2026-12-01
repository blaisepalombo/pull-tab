# D-37: A barcode we don't have is looked up live, or added as a pending drink
**Status:** Accepted, 2026-11-28 (#14). Updates D-26 (the unknown-barcode path) and D-08 (when credit is set).

**Decision:**
- **Live lookup first.** When `GET /barcodes/:code` misses the catalog, the API asks Open Food Facts' product API for that barcode, server-side (User-Agent `PullTab/0.1`, 4-second timeout).
  - An energy drink is normalized with the pipeline's own code (`@app/shared/catalog`). It's added as an active catalog drink with `source: openfoodfacts`, a new catalog number (D-38) and fallback colors, through the D-22 change log, so every phone gets it at the next sync. No image is stored (D-34).
  - "Energy drink" needs a positive sign: OFF's energy-drink category, "energy" in the name, or at least 15 mg caffeine per 100 ml. The pipeline's exclusions (sports drinks, powders, packs and so on) still apply.
  - Anything else is not found. A miss is cached for 7 days (`off_misses`). An OFF outage or timeout isn't cached and just reads as not found.
  - **Privacy:** only the barcode is sent, from our server. The phone never talks to OFF, and nothing about the user goes with it. Noted for the privacy policy (#36).
- **Quick-add when OFF has nothing.** "Not in the catalog" offers **Add this drink**: brand (an existing one or a new name), flavor, size in fl oz, sugar-free, and an optional front photo.
  - Caffeine (mg) and sugar (g) per can, read off the can, are optional. Blank stays null, never guessed (D-30). Plausible ranges are 0–500 mg and 0–100 g. They go onto the pending drink's barcode and into the submission.
  - Sugar-free and a sugar amount never disagree. Sugar above 0 turns sugar-free off, turning sugar-free on clears the amount, and the API refuses the two together.
  - Anywhere in the app, a sugar-free drink with no sugar amount reads "Sugar-free" in its Sugar row, not "Not on file".
  - "Not sure" of the size is no size chosen, and tapping the chosen size again clears it. There's no separate "Not sure" chip: the design review found a filled "Not sure" chip, selected by default, competing with the submit button.
  - Submitting logs the drink at once and shows the usual toast. Joining someone else's pending drink says so: "Someone added this one already · Brand Flavor".
  - A guest signs in first, and the add then finishes on its own.
  - The scanned barcode format goes with it, so an 8-digit code can be added.
  - The drink is a **pending drink**: `drinks.status = 'pending'`, with its brand and variant. A `newDrink` submission goes to review (#15).
  - The front photo is re-encoded on the phone, with no EXIF and no location. It stays on the phone until photo upload exists. It isn't sent anywhere yet.
  - It needs a connection: a new drink can't be made up on the phone alone. Offline, the form says so and keeps what you typed.
- **Pending drinks are visible only to the people who logged them.** Catalog sync, `/barcodes`, `/drinks/:id` and `POST /collection` skip a pending drink for anyone without a collection row for it. The phone keeps your pending drinks per user (`GET /me/pending-drinks`) and lays them over the catalog.
  - They show in Collection and on their page with a quiet "Pending review" line. The card says "Pending" in place of the number, and the page shows no number.
  - They don't count toward completion or brand progress until they're approved.
- **One barcode, one pending drink.** A second person adding the same barcode joins the first person's pending drink (their answers go into the submission as `alsoReported`). The first submitter stays the submitter.
- **Removing a pending drink leaves no trace in sync.** When nobody has it any more (the last holder deleted their account, or later a rejection), its change rows go with it, so no tombstone tells other phones about it.
- **A live import can make a brand public.** If OFF's brand matches one only pending drinks use, the brand is published under OFF's name with the new drink.
- **Approval keeps the drink's id** (and its catalog number), so every log of it stays put. It flips the drink to active, and it reaches everyone through the change log. `npm run approve:local -w @app/api` does this locally until the admin page (#15) exists.

**D-08 credit, an open question:** D-08 credits the first person to log a drink *with an approved photo*. A quick-add has no uploaded photo yet, so approval sets no credit. The submitter is recorded on the submission, and the credit can be set when their photo is approved. Owner to confirm, or supersede D-08 to credit the first submitter.

**Why:** The owner scanned a can the catalog didn't have and hit a dead end. Most such cans are already in OFF, and a live lookup gets them for everyone at once. The rest still get logged right away, and nobody else sees unreviewed data.

**Update, 2026-11-30 (D-42):** "Add this drink" is also offered from search, after typed digits are looked up and not found. A typed 8-digit code valid both ways is added as UPC-E.
