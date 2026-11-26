# D-21: Admin is a small private web page
**Status:** Accepted, 2026-11-23

**Decision:** Reviewing submissions, approving photos, checking factual tags (D-33) and handling feed reports happen on a private web page, not inside the phone app. It is a separate Worker (`pull-tab-admin`) protected by Cloudflare Access, so only the owner's account can open it. It uses the same Archive tokens so it looks like part of the product.

**Why:** Bulk photo review works better on a laptop. Keeping admin code out of the app means none of it ships to every user's phone.
