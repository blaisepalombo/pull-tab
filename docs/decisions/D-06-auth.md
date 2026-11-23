# D-06: Google + Apple sign-in, own JWTs, guest browsing, account deletion
**Status:** Accepted, 2026-11-23

**Decision:**
- Native Google and Sign in with Apple. The server verifies the provider's ID token and then issues a short-lived access JWT (~15 min) plus a rotating refresh token (stored hashed, with reuse detection that revokes the whole token family).
- Tokens are stored in expo-secure-store.
- The catalog can be browsed without signing in. Sign-in is requested the first time you log a drink.
- In-app account deletion: user data is deleted, and public credits show "deleted user."

**Why:** App Store guideline 4.8 (an Apple option is needed when offering Google) and 5.1.1(v) (account deletion). App Review also rejects apps that require login before showing anything.

**Follows from this:** EAS dev builds from milestone 3. A test-auth mode for the API tests (the idea comes from BEVLOG). ID-token verification runs in the Worker using the providers' published keys (JWKS).
