# D-36: Quick log from the drink page
**Status:** Accepted, 2026-11-28 (owner, after testing PR #39 on the phone). Updates D-26 (where logging happens), D-35 (where rating is offered, reminders on by default) and D-14 (the signature moment). The toast is replaced by a confirmation panel with Undo (D-41, 2026-11-30).

**Decision:**
- **Scan and search open the drink's page.** A successful scan goes straight to that drink's page and logs nothing by itself. Tapping a search result opens the page directly; there's no separate "Log" step.
- **"Drinking this" logs it.** The drink page has a primary button, a plus icon and "Drinking this", in a bar at the bottom, in thumb reach. The wording says when to tap it: when you're having one (owner, after testing). This doc calls that tap "an Add".
  - It logs at once through the offline queue with a `clientLogId`, as every log does.
  - It works for a drink already in your collection: that's another log.
  - A guest is asked to sign in first (D-06) and comes back to the page.
- **A toast, not a moment.** The full-screen "New entry" screen and its large LOGGED stamp are gone. An Add shows a toast for about two seconds over the drink page, with a light haptic. It never blocks:
  - "New to your collection · Brand Flavor" the first time
  - "Saved · Brand Flavor" after that

  The toast draws inside the drink page, not at the app's root, so it shows whatever opened the page. A page opened from the search modal sits above the root on iOS, where a root-level toast was hidden.

  Screen readers announce it. With reduced motion it appears and goes without fading.
- **Less "logged" wording.**
  - The drink page shows one quiet line in the `logged` green with a check icon: "In your collection since 28 Nov 2026". The Logged box and mark are gone.
  - The Collection filter reads "Collected", not "Logged".
  - The private sorts keep their D-12 names ("Recently logged", "Most logged").
- **Brand progress is one line**, "Monster · 1 of 63", where the brand name sits on the drink page. The row of squares is gone. It counts drinks in your collection, not logs (D-12).
- **Rating is a quiet extra.** "Rate" is a small outlined button with a pencil icon (44pt), so it reads as a control.
  - "Rate now" is gone from the log flow.
  - The drink page has a small "Your ratings" section: **Rate** for your latest log while it's unrated, then your rated logs. "Your average" stays in the facts table.
  - The rating sheet keeps its explicit Save.
- **Reminders are on by default.** The first Add asks iOS for notification permission directly, with no pre-prompt of our own. If allowed, rating reminders are on; Profile's switch turns them off. The 1-hour delay, quiet hours and daily cap stay as in D-35.

**Why:** The owner found the full-screen moment and the stamp heavy for something done many times, and the rating prompts pushy when the can usually isn't open yet. Opening the page first also shows what was scanned before anything is logged, so a wrong scan costs nothing.

**Follows from this:**
- The drink page is where logging and rating happen. Feed posting (#13) will be an explicit "Post" there later.
- The can's brand mark is no longer covered: in PR #39 the Added screen's mark sat over the right edge of the can's band, which hid letters ("MONSTE").
