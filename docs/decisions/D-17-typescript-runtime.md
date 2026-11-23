# D-17: Workspace packages ship TypeScript source
**Status:** Accepted, 2026-11-23 (narrowed by D-19: the API runs on Workers, not Node)

**Decision:**
- Workspace packages (`packages/*`) export their `.ts` source directly, with no build step and no `dist/`.
- The Expo app uses them through Metro, and the Workers (`apps/api`, `apps/admin`) through Wrangler's bundler. Both compile TypeScript themselves.
- Node programs (`pipeline/`) run with **tsx**. They are never run with bare `node`.
- `pipeline/` joins the npm workspaces when it's created, so it can import `@app/shared` and use the same `normalizeGtin` (D-03).

**Why:** Plain `node` can't load the shared source. Node strips the types, but its ESM loader needs file extensions on relative imports (the staff review reproduced `ERR_MODULE_NOT_FOUND`). Every other consumer uses a bundler, so tsx for the one Node program is simpler than changing every package's module settings.
