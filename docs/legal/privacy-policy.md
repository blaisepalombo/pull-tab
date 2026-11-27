# Pull Tab Privacy Policy

> **Draft for the owner to approve.** This is not legal advice. Fill in every `[PLACEHOLDER]` and see `README.md` in this folder before publishing.

**Effective date:** [EFFECTIVE DATE]

Pull Tab is an app for logging the energy drinks you try and building a collection of them. This policy explains what information Pull Tab collects, why, where it is kept, and how you can delete it. "We" and "us" means [OWNER LEGAL NAME], the developer of Pull Tab.

Short version:

- You can browse the whole catalog without an account. We only collect information once you sign in.
- We don't sell your information, we don't show ads, and we don't track you across other apps or websites.
- Your logs only appear in the Feed if you turn on **Share my logs**. It is off by default.
- Location is off unless you turn it on, it is only ever a rough area, and it is never shown to other people.
- You can delete your account from inside the app at any time. Deletion is immediate and permanent.

## 1. Information we collect

### When you sign in

Pull Tab uses Sign in with Apple or Google sign-in. We don't use passwords.

- **Account identifier.** Apple or Google gives us a unique ID for your account with them. We store it, along with which provider you used, so we can recognize you the next time you sign in.
- **Display name.** We use the name Apple or Google shares with us, or the name you choose. You can change it in the app. If neither is available, your account is called "New user."
- **Profile picture (Google only).** If your Google account has a profile picture, we store the web address of that picture so it can appear next to your name. Apple doesn't provide one.
- **Email address.** Apple and Google may include your email address (or, with Apple, a private relay address) in the sign-in information they send. **We don't store it.** We don't send you email unless you write to us first.
- **Sign-in sessions.** To keep you signed in, the app stores sign-in tokens in your phone's secure storage (the iOS Keychain). Our servers keep only a scrambled (hashed) copy of each token, so they can't be reused if our database is ever exposed. Sessions expire after 60 days without use. If you sign out while you're online, the session also ends on our servers straight away.

### When you use the app

- **Your collection:** which drinks you have logged, when you first logged each one, the barcode of the first can you logged, and any rating (1 to 5) and notes you add. Notes can be up to 500 characters.
- **Your logs:** each time you log a drink, we record the drink, the barcode, and the date and time.
- **Approximate location (optional).** If you turn location on, the app turns your phone's position into a rough area (a 5-character "geohash," a grid square roughly 5 km, or about 3 miles, across) on your phone, and only that rough area is sent to us with the log. We never receive or store your precise location. Location is off by default and can be turned off at any time in the app or in iOS Settings.
- **Region:** the country catalog you use (for example, US).
- **Feed settings and photos.** Whether **Share my logs** is on, and any photo you attach to a log. Before a photo leaves your phone, the app removes its hidden metadata (EXIF data, which can include where and when it was taken and the phone model), and our server checks again that none is left.
- **Submissions:** new drinks, photos, corrections and size suggestions you send us, and the outcome of our review.
- **Badges** you earn for completing parts of the catalog.
- **Reports and hides:** reports you make about Feed posts (with the reason and any comment you add), and the people you choose to hide from your Feed.

### Stored only on your phone

The app keeps a copy of the drink catalog, your collection and any logs that haven't been sent yet on your phone, so it works offline. This stays on your phone after you sign out, so it is there when you sign in again with the same account. Deleting your account or the app removes it.

### What we don't collect

- No advertising identifiers, no ad networks and no third-party analytics or tracking tools.
- No contacts, no photo library access beyond the photo you pick, and no precise location.
- No caffeine or sugar totals about you, and no daily counts of what you drink.

### Information handled by our hosting provider

Pull Tab runs on Cloudflare. Like any internet service, Cloudflare receives your IP address and basic request details (such as the time and the type of device) when the app talks to our servers. Cloudflare uses this to deliver the service, protect it from abuse and keep it running. We don't save your IP address in our database. See Cloudflare's privacy policy at https://www.cloudflare.com/privacypolicy/.

## 2. Why we use it

- To run your account and keep you signed in.
- To show your collection, ratings, notes and logs to you on any phone you sign in on.
- To show your logs in the Feed, **only if you turn on Share my logs**.
- To credit you on drink pages (for example, "First logged by" or "Photo by") when your submission is approved.
- To review submissions and keep the catalog accurate.
- To keep the service safe: limiting how fast logs can be sent, reviewing reported posts and preventing abuse.
- To meet legal obligations.

We don't use your information for advertising, and we don't make automated decisions about you that have legal or similarly significant effects.

## 3. The Feed and what other people can see

The Feed is opt-in. New accounts start with **Share my logs** off. When it is on, other Pull Tab users can see, for each log you share: your display name, your profile picture, the drink, the time, and your rating, note and photo if you added them.

The Feed **never shows your location**, not even the rough area.

When you turn **Share my logs** off, your logs stop appearing in the Feed.

Separately, if a drink page credits you ("First logged by" or "Photo by"), your display name appears there for everyone who views that drink, whether or not you share your logs.

## 4. Who we share it with

We don't sell or rent your information. We share it only:

- **With service providers** that run Pull Tab for us: Cloudflare (servers, database and image storage). They may only use it to provide their service to us.
- **With Apple and Google, for sign-in.** When you sign in, Apple or Google confirms who you are under their own privacy policies. Google profile pictures are loaded from Google's servers, so when the app shows one, Google receives the viewer's IP address.
- **With Open Food Facts, for approved submissions.** Open Food Facts is a free, open database of food products. When we approve a drink, correction or photo you submitted, we may contribute it to Open Food Facts, where it becomes public under their open licenses (see our Terms). We contribute the product information and the photo, not your account details.
- **When the law requires it**, or to protect the safety, rights or property of our users, the public or us.
- **If Pull Tab changes hands**, as part of that transfer, under this policy.

## 5. Where your information is stored

Your information is stored with Cloudflare, in its D1 database and R2 storage services. Cloudflare operates data centers around the world, so your information may be processed outside your country. Information is encrypted while it travels between the app and our servers.

## 6. How long we keep it

- **Your account and everything attached to it** (collection, ratings, notes, logs, rough locations, Feed photos, badges, reports you made, hides and sessions) is kept until you delete your account.
- **Sessions** expire after 60 days without use.
- **Submissions** waiting for review are deleted with your account. Submissions we already reviewed are kept without any link to you: approved ones because they are part of the catalog, and rejected ones as a record of our review. Your name is removed from any photo credit in them.
- **Credits** on drink pages are kept, but your name is replaced with "Deleted user."
- **Backups.** Our database provider keeps a rolling history for disaster recovery, so deleted information can remain in backups for up to [BACKUP RETENTION, e.g. 30 days] before it is gone for good.

## 7. Deleting your account

You can delete your account in the app, under **Profile**. Deletion happens straight away and can't be undone:

- Your account, collection, ratings, notes, logs, rough locations, Feed posts and photos, badges, reports, hides and sessions are permanently deleted from our servers. This is a full deletion, not a deactivation.
- If you used Sign in with Apple, we also tell Apple to revoke Pull Tab's access to your Apple ID. You can also remove Pull Tab yourself in iOS Settings under your name, then **Sign-In & Security**, then **Sign in with Apple**.
- If you used Google, you can remove Pull Tab's access at https://myaccount.google.com/connections.
- Credits and reviewed submissions are kept without your name, as described above.

If you sign in again later with the same Apple or Google account, you start with a new, empty account.

## 8. Your choices and rights

- **See and change your information:** your collection, ratings, notes, display name, Feed sharing and location setting are all in the app.
- **Delete it:** delete your account in the app at any time.
- **Ask us:** you can write to us to get a copy of your information, correct it, or ask any question about it.

Depending on where you live (for example, in the European Union, the United Kingdom or California), you may have further rights, such as the right to object to or restrict how we use your information, to receive it in a portable format, or to complain to your local data protection authority. We will respond to any request within the time the law requires. We will not treat you differently for using these rights.

Where the law asks for a legal basis: we use your information to provide the service you asked for (contract), to keep it safe and working (legitimate interests), with your consent for location and Feed sharing (which you can withdraw at any time by turning them off), and to meet legal obligations.

## 9. Age requirement

Pull Tab is for people aged **17 and older**, and it is rated 17+ on the App Store. It is not meant for children, and we don't knowingly collect information from anyone under 17. If you believe a child has given us information, contact us and we will delete it.

## 10. Security

We take reasonable steps to protect your information: encrypted connections, sign-in tokens kept in your phone's secure storage, only hashed tokens on our servers, short-lived access tokens, and access to our admin tools limited to the people who review submissions. No system is perfectly secure, so we can't promise that information will never be exposed.

## 11. Changes to this policy

If we change this policy, we will update the effective date at the top. If a change is significant, such as collecting a new kind of information or using it in a new way, we will tell you in the app before it takes effect, and ask for your consent where the law requires it.

## 12. Contact

Questions or requests about your privacy: **[OWNER CONTACT EMAIL]**

[OWNER LEGAL NAME]
[MAILING ADDRESS, if required]
