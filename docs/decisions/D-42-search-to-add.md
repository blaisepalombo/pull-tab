# D-42: Search can add a drink, through its typed barcode
**Status:** Proposed, 2026-11-30 (search to add). Updates D-26 (what search does with typed digits) and D-37 (where "Add this drink" is offered). Refines D-03 for typed 8-digit codes.

**Decision:**
- **Typed digits are looked up like a scan.** When the digits typed into search aren't a drink on the phone, search runs the scan's own lookup (`resolveScan` and `GET /barcodes/:code`, with its live Open Food Facts import, D-37).
  - It runs when you tap Search or **Look it up**, or once a whole, check-digit-valid code of 12 to 14 digits has been left alone for `searchTiming.typedLookupPauseMs` (600 ms). It never runs on each keystroke.
  - An 8-digit code never looks itself up, since it may be the first 8 digits of a 12-digit code. **Look it up** appears under the field for whole digits that are waiting, because the iOS number pad has no Search key.
  - "Check the digits" shows on Search, or after the pause from 13 digits up. Twelve digits may be the start of an EAN-13.
  - It shows "Looking it up…" while it runs. A found drink opens its page with the barcode, as a scan does (D-36).
  - No sign-in is needed to look up, as with a scan. Signing in comes at the add (D-06).
- **A barcode nobody has offers "Add this drink" right there in search**, with the digits as typed. It opens the same quick-add form as a scan (D-37), so the rules there apply: one barcode is one pending drink, and someone else's pending drink is joined.
- **A name with no results offers "Not here? Add it".** It asks for the barcode digits ("The digits are printed under the barcode.") and then follows the same lookup-then-add path. **No barcode, no add.** There are still no free-text drinks (CLAUDE.md).
- **Offline or server down:** search says so plainly, keeps the digits, and offers Try again. It offers no add, since adding needs a connection (D-37). Neither does the offline demo build, which has no server.
- **A typed 8-digit code valid as both EAN-8 and UPC-E is read as UPC-E** for the lookup and the add. A scan knows the format; typing doesn't, and the server's live import and quick-add each need one reading. US cans carry UPC-E, and EAN-8 is rare on US shelves. The phone's own instant search still tries both readings, so an EAN-8 drink already in the catalog is found.
  - Known edge: an EAN-8 drink added to the catalog after the phone's last sync isn't found by the server lookup, which then checks only the UPC-E reading, so it could be added again as a pending drink. Review (#15) catches the duplicate. It's rare on US cans, so it isn't worth a second lookup.
- "Not in the catalog" after a scan keeps its three actions. Its "Search instead" passes the code along, so "Not here? Add it" already has it. The typed path never goes there: it shows "not found" inline and keeps what was typed, including across switching between name and barcode.

**Why:** The owner wanted someone who can't scan, then can't find the drink by searching, to still be able to add it. Typed digits used to stop at "No drink has this barcode yet." with no next step, and never reached the live lookup that would often have found the drink.

**Rejected:**
- Sending a typed miss to "Not in the catalog": it loses what was typed, and its "Scan another" and "Search instead" make no sense from search.
- Asking "EAN-8 or UPC-E?": nobody holding a can can answer that.
- Changing the API to accept an ambiguous code: the phone has to pick a reading for its own add anyway.
