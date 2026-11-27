# Legal pages: what to do before launch

This folder holds drafts of Pull Tab's **privacy policy** (`privacy-policy.md`) and **terms of service** (`terms.md`) for issue #17. They were written from the code and decisions as of 2026-11-27. **They are not legal advice.** Read them as a starting point you approve, not a finished legal review.

## 1. Fill in the placeholders

Search both files for `[`:

| Placeholder | Where | What to put |
|---|---|---|
| `[OWNER CONTACT EMAIL]` | both | A support address for privacy and terms questions. Use a dedicated one (for example `privacy@` on the app's domain) rather than a personal inbox. |
| `[OWNER LEGAL NAME]` | both | Your name or your company's name, as it appears on the App Store seller listing. |
| `[MAILING ADDRESS, if required]` | privacy | Needed if you register a company or serve EU/UK users at scale; otherwise remove the line. |
| `[EFFECTIVE DATE]` | both | The date the pages go live. |
| `[BACKUP RETENTION, e.g. 30 days]` | privacy | How long deleted data can stay in D1 Time Travel backups. Check the current D1 limit for the Workers Paid plan (30 days at the time of writing). |
| `[STATE]`, `[COUNTY]` | terms | Your home state and county for governing law. |
| `[PRIVACY POLICY URL]` | terms | The public privacy URL from step 3. |
| `[OWNER DECISION, see D-23]` | terms §7 | Pick one: anonymize photo credits on account deletion (current code), or keep the display name as the CC BY-SA attribution. If you keep it, change `deleteAccount` to leave `image_author` alone and update privacy §6 and §7 to match. |

## 2. Close the gaps between the drafts and the code

The drafts describe Pull Tab as it will be at launch. Some of what they promise isn't built yet. Each item below must be true before the pages go live, or the wording must change.

**Must build (the drafts promise these):**

1. **Sign in with Apple token revocation on account deletion.** `DELETE /me` (`apps/api/src/services/deleteAccount.ts`) deletes the data but doesn't call Apple. Apple requires apps to revoke the user's tokens through `https://appleid.apple.com/auth/revoke` when the account is deleted. That needs the authorization code from sign-in (exchanged for a refresh token and stored), a client secret signed with the Sign in with Apple key, and the call during deletion. Privacy §7 says we do this.
2. **The delete button in the app.** The API endpoint exists, but Profile has no "Delete account" action yet. App Store guideline 5.1.1(v) and both drafts say it's in Profile. Deleting should also clear the phone's local collection, unsent logs and tokens.
3. **Feed, photo upload, submissions, reports, hides, badges and location** (milestones 4 to 6). The drafts describe them as D-20, D-04 and the brief define them: Feed opt-in and off by default, EXIF removed on the phone and checked again on the server, location as a 5-character geohash computed on the phone and never shown in the Feed. Re-read privacy §1, §3, §6 and §7 against the finished code.
4. **Photos deleted with the account.** Feed photos and pending submission photos will live in R2 (`pull-tab-images`), but `deleteAccount` only runs D1 statements. `DELETE /me` must also delete the user's R2 objects. Privacy §7 says everything is deleted "from our servers."
5. **Display name editing in Profile.** `PATCH /me` accepts `displayName`, but the app has no control for it yet. Privacy §1 and §8 say you can change it in the app.
6. **Google avatars in the Feed.** Avatars are Google-hosted URLs, so every Feed viewer's phone fetches them from Google. Privacy §4 says so. If you'd rather not, copy avatars into R2 at sign-in and drop that sentence.

**Check, and change the wording if they differ:**

7. **Rejected submissions are kept** (anonymized) by `deleteAccount`, including any free-text comment. Privacy §6 says so. If you'd rather delete them, change `deleteAccount` and write a decision that refines D-23.
8. **Email is not stored.** True today: `verifyIdToken` reads only `sub`, `name` and Google's `picture`. If email is ever stored, update privacy §1 and the App Store answers below.
9. **No analytics, crash reporting or ad SDKs.** True today (`apps/mobile/package.json`). Adding Sentry or similar means updating privacy §1 and the "Diagnostics" row below.
10. **IP addresses are not stored by us.** True today: there's no Workers Logs/observability block in `apps/api/wrangler.jsonc`, and the rate limiter is keyed by user id. If you turn on Workers Logs, mention that request logs (which include IP addresses) are kept for Cloudflare's log retention period.
11. **Size suggestions.** The privacy policy and terms list them as a submission type. The `submissions.type` enum has `newDrink`, `photo` and `correction`. Either keep size suggestions as a kind of correction or drop the phrase.

## 3. Get a lawyer review (optional, recommended)

A one-off review by a lawyer who knows US consumer apps is worth it before the store launch, especially for: the limitation of liability, the governing-law clause, whether you need GDPR/UK GDPR wording beyond privacy §8 if you'll have European users, and the age requirement wording.

## 4. Host both pages at public URLs

Both App Store Connect and the Google OAuth consent screen need a public HTTPS URL that loads without signing in.

Simple option: a static **Cloudflare Pages** project named with the project prefix, for example `pull-tab-legal`, serving two HTML pages rendered from these Markdown files (`/privacy` and `/terms`). It costs nothing on the current plan. If you have a domain for the app, attach it (for example `pulltab.app/privacy`) so the URLs don't change later. Per `CLAUDE.md`, confirm the project name starts with `pull-tab-` before deploying anything, and never touch the `bagspec-*` resources.

Nothing has been created or deployed for this. Once the pages are live:

- Put the URLs in `apps/mobile/src/legal/links.ts` (`LEGAL_LINKS.privacyPolicy` and `LEGAL_LINKS.terms`). Until then the **About & credits** screen says the pages aren't published yet.
- Put the privacy URL in `[PRIVACY POLICY URL]` in `terms.md`.

## 5. Add the URLs to Google and Apple

- **Google Cloud console → Google Auth Platform → Branding (OAuth consent screen):** set the *Privacy policy link* and *Terms of service link*, and the app home page if you have one. Google checks that the domain is verified.
- **App Store Connect → the app → App Privacy:** set the *Privacy Policy URL*. Also add it in the app's information for every localization. Terms of service are optional for Apple. If you don't link your own, Apple's standard EULA applies; linking `terms.md` as a custom EULA (App Information → License Agreement) is also fine.

## 6. App Store privacy "nutrition label": draft answers

App Store Connect → App Privacy → Data Collection. "Collected" means sent off the phone and kept longer than needed to handle the request.

**Do you or your third-party partners collect data from this app?** Yes.

**Is any data used to track users?** No. No data is linked with third-party data for advertising, and nothing is shared with data brokers. No App Tracking Transparency prompt is needed.

| Apple data type | Collected? | Linked to the user? | Used for tracking? | Purposes | Notes |
|---|---|---|---|---|---|
| Contact Info → **Name** | Yes | Yes | No | App Functionality | The display name, from Apple/Google or chosen by the user. Shown in the Feed and in credits. |
| Contact Info → Email Address | No | | | | Present in the ID token, never stored. |
| Location → **Coarse Location** | Yes (optional) | Yes | No | App Functionality | A 5-character geohash on logs, only if the user turns location on. Never shown to others. |
| Location → Precise Location | No | | | | The geohash is computed on the phone. |
| User Content → **Photos or Videos** | Yes | Yes | No | App Functionality | Optional Feed photos and photo submissions. |
| User Content → **Other User Content** | Yes | Yes | No | App Functionality | Logs, ratings, notes, submissions and reports. Also the Google profile-picture URL. |
| Identifiers → **User ID** | Yes | Yes | No | App Functionality | Our account id and the Apple/Google account identifier. |
| Identifiers → Device ID | No | | | | |
| Usage Data (product interaction, advertising data) | No | | | | No analytics. Logs are user content, not analytics. |
| Diagnostics (crash data, performance data) | No | | | | Change this if a crash reporter is added. |
| Health & Fitness, Financial Info, Contacts, Browsing/Search History, Purchases, Sensitive Info | No | | | | |

Re-check this table when the Feed, photo upload and location ship, and whenever a new SDK is added.

## 7. Related store items

- **Age rating:** answer the questionnaire so the result is 17+ (BRIEF legal guardrails). Terms §2 and privacy §9 say 17 and older.
- **Unofficial disclaimer:** "Unofficial. Not affiliated with any brand." appears on Profile and on About & credits, and is in terms §1. Put it in the store description too.
- **Open Food Facts attribution:** the About & credits screen credits Open Food Facts with the ODbL and CC BY-SA licenses (D-07). The published ODbL catalog dataset (D-07) is a separate launch item.
- **Trademark search** for "Pull Tab" before submission (D-18).
