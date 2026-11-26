# D-32: iOS launches first; Android waits for a Play account
**Status:** Accepted, 2026-11-26. Supersedes "iOS and Android together" in BRIEF → Platforms.

**Decision:**
- Pull Tab ships to the **App Store first**. TestFlight is the beta channel.
- **Android launches later**, once the owner opens a Google Play Console account ($25). Until then there are no Android store builds and no Android sign-in client.
- The app stays cross-platform. Code, layouts and tests keep working on Android, and reviewers keep checking Android text clipping (it caught real bugs already). An Android build can go out through Firebase App Distribution for testing if needed, which the owner already uses for other apps.
- Expo/EAS builds run under the owner's Expo account, **`blaise6`**.
- App identifier: **`app.pulltab`** on both platforms. It's neutral and contains no personal name.

**Why:** It costs less up front and puts all the store-review effort into one platform. The owner already has the Apple Developer account. Nothing is thrown away, because Android ships from the same codebase.

**Follows from this:** Google sign-in needs only the Web and iOS OAuth clients for now. The Android client and SHA-1 come with the Play account. Milestone 7 targets TestFlight → App Store.
