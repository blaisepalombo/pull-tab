# pipeline

Catalog pipeline (BRIEF → Catalog + image pipeline). Node scripts run with tsx (D-17).

```
npm run fetch -w pipeline           # OFF search API → data/raw (cached; ~10 s between requests)
npm run build-catalog -w pipeline   # cached US pages → data/out/catalog-us.json + docs/catalog-report.md (no network)
npm test -w pipeline
```

- **Fetch** (D-28): `en:energy-drinks` from the Open Food Facts v2 search API, split by country (and by Nutri-Score grade where a country tops 1,000 results, OFF's anonymous paging limit). Generic `PullTab-pipeline/0.1` User-Agent. Cached pages are reused; `--refresh` refetches.
- **Normalize**: barcodes through `normalizeGtin` (ambiguous 8-digit codes go to `ambiguous-gtins.json`), brand cleanup and aliases (`src/normalize/brandAliases.ts`), flavor and sugar-free, can size and pack count, caffeine and sugar per 100 ml.
- **Group** (D-02): one drink per brand + flavor + sugar-free. Sizes and multipacks are variants.
- **Rarity** (D-09): first data pass only, always `verified: false`.
- **Images** (D-07): only OFF front-image URLs with uploader, license and source URL. Nothing is downloaded.

`data/` is gitignored. Tests use the invented fixture in `test/fixtures/`.

Import `@app/shared` through its subpaths (`@app/shared/gtin`, `@app/shared/types`): under tsx the package's `export *` barrel doesn't expose named exports.
