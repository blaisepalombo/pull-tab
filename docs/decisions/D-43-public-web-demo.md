# D-43: A public web demo, framed as a phone on computers
**Status:** Proposed, 2026-12-02. Doesn't change D-32 (iOS first): the demo is for showing the app, not a web version of Pull Tab.

**Decision:**
- **The demo is the app's offline demo build on the web**, hosted as `pull-tab-web`, a Cloudflare Worker that only serves static files (pull-tab-web.blaisewj.workers.dev, `apps/mobile/wrangler.jsonc`). It has no API address, so it runs on the bundled invented drinks, the stub sign-in and a collection saved in the browser. Nothing is sent anywhere and no account is made.
- **On a computer, the app runs in a phone-sized frame** (`size.webPreview.phone`, 390 by 844) beside a QR code that opens it on a phone, with a line saying it's a demo. The frame is a plain ruled border, not a drawn device (D-14).
  - A page frames the app when it's the top window, the pointer is a mouse or trackpad, and the window is at least `size.webPreview.minWindowWidth` wide. The frame loads the same page, where the app runs as usual.
  - Phones and narrow windows get the app itself, full screen.
- **In the demo build, the app says it's a demo where a visitor would otherwise be misled:** the sign-in screen says signing in makes a demo user and nothing goes to Google or Apple, and the Scan tab says real cans won't match the invented drinks. The stub sign-in is kept in browser storage, so a reload keeps the demo collection (it holds no real token; the real `ApiAuthService` still keeps tokens in memory only on the web).
- **The demo may only be framed by itself** (`public/_headers`: `frame-ancestors 'self'`).
- **Built and deployed by hand:** `npm run deploy:web-demo` from `apps/mobile` (it builds with no API address, writes the QR code, then runs `wrangler deploy`). No API, database or secret is involved.

**Why:** The owner's portfolio needs a live Pull Tab people can open. The API isn't deployed, and Google and Apple sign-in aren't set up for the web, so a server-backed demo would only let visitors browse. The offline build lets them do the real flow: find a drink, sign in, log it, rate it. Pull Tab is phone-only, so on a computer it should look like a phone, not a stretched page.

**Rejected:**
- Deploying the API and database for the demo: more to run and secure, and visitors still couldn't sign in on the web.
- A TestFlight link: few people install a beta app to look at a portfolio.
- A wrapper page outside the app: deep links like `/drink/…` would need their own routing, and it couldn't share the app's tokens and fonts.
