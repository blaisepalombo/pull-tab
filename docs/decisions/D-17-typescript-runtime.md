# D-17: Workspace packages ship TypeScript source; Node apps run through tsx and a bundler
**Status:** Accepted, 2026-11-23

**Decision:**
- Workspace packages (`packages/*`) export their `.ts` source directly, with no build step and no `dist/`.
- The Expo app consumes them through Metro, which compiles TypeScript itself.
- Node programs (`apps/api`, `pipeline/`) run with **tsx** in development and tests. Production builds bundle with **esbuild** into one JS file, and that file runs with plain `node`.
- Jest uses ts-jest, as `packages/shared` does.
- `pipeline/` joins the npm workspaces when it's created, so it can import `@app/shared` (the import must use the same `normalizeGtin`, D-03).

**Why:** Plain `node` can't load the shared source: Node strips the types, but the ESM loader needs file extensions on relative imports (the staff review reproduced the `ERR_MODULE_NOT_FOUND`). The other option, ESM with `.ts` extensions on every import plus `allowImportingTsExtensions`, would make every package carry Node-specific module settings that Metro and Jest don't need. tsx and a bundle give one rule for all Node code and keep the shared code bundler-agnostic.

**Follows from this:** Never run workspace TypeScript with bare `node`. The API's `start` script runs the bundle, and its `dev` and `test` scripts use tsx or ts-jest.
