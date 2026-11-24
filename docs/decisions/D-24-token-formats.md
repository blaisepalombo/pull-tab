# D-24: Token formats, lifetimes and test auth
**Status:** Accepted, 2026-11-23 (milestone 1). Details for D-06.

**Decision:**
- **Access token:** an HS256 JWT signed with the `JWT_SECRET` Worker secret (at least 32 characters). Claims `sub` (user id), `iss: pull-tab-api`, `aud: pull-tab-app`, `iat`, `exp`. Lifetime 15 minutes. Every authenticated request also checks the user still exists.
- **Refresh token:** 32 random bytes, base64url, opaque. Only its SHA-256 is stored. Lifetime 60 days from issue; each refresh issues a new one in the same family and revokes the old one with a single conditional `UPDATE`, so of two concurrent refreshes exactly one wins. Presenting a revoked token revokes the whole family (`refresh_token_reused`). Sign-out revokes the family. Each sign-in starts a new family, so other devices are unaffected.
- **ID tokens:** verified with jose against the providers' JWKS: RS256 only, issuer, audience from the `GOOGLE_CLIENT_IDS` / `APPLE_AUDIENCES` vars (empty means that provider is off), expiry, 60 s clock tolerance.
- **Test auth:** the app is built with `createApp(deps)`. Tests pass local signing keys (`apps/api/test/helpers/idTokens.ts`) and sign their own ID tokens, which still go through the real issuer, audience and expiry checks. There is no flag, variable or route that turns test auth on; the production entry (`src/index.ts`) always uses the providers' published keys.

**Why:** Hand-written JWT code gets algorithm and key checks wrong easily; jose runs on Workers. An env flag for test auth is one wrong variable away from an auth bypass in production.

**Follows from this:** the app must make refresh single-flight (one refresh at a time), or reuse detection signs the user out. A sign-in nonce for Apple is not checked yet.
