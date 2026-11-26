# pipeline

Catalog pipeline (BRIEF → Catalog + image pipeline). Node scripts run with tsx (D-17).

```
npm run fetch -w pipeline           # OFF search API → data/raw (cached; ~10 s between requests)
npm run build-catalog -w pipeline   # cached US pages → data/out/catalog-us.json + docs/catalog-report.md (no network)
npm run load-catalog:local -w pipeline  # catalog-us.json → LOCAL D1 pull-tab-db (never remote)
npm run check-sync:local -w pipeline   # with `npm run dev -w @app/api` running: /catalog/sync returns every drink
npm test -w pipeline
```

**Loading (issue #4):**
- **Ids and numbers:** `catalog-numbers.json` (committed) holds every brand's and drink's id, and every drink's catalog number. Numbers are given out once, in brand, then flavor, order, and new drinks are appended. A drink that leaves the catalog is marked retired, and its number is never reused (D-02).
- **SQL:** the generated SQL upserts only rows whose pipeline-owned columns changed. Unchanged rows don't touch the D-22 change log, so a re-run is a no-op for `/catalog/sync`.
- **Factual tags (D-33):** the pipeline owns `status` (discontinued when every barcode is obsolete in OFF) and `limited_edition` (only "limited edition" / "limited release" in the name, or that OFF label), so a change reaches phones through `/catalog/sync`. There are no rarity tiers.
- **Columns the pipeline doesn't own:** images stay null until the quality check (D-10), and credits stay null (D-08).
- **Retired drinks:** if users logged a retired drink, it is kept as `discontinued`; otherwise it is deleted.
- **Can colors:** placeholders, one palette per brand, until color extraction runs.

- **Fetch** (D-28): `en:energy-drinks` from the Open Food Facts v2 search API, split by country (and by Nutri-Score grade where a country tops 1,000 results, OFF's anonymous paging limit). Generic `PullTab-pipeline/0.1` User-Agent. Cached pages are reused; `--refresh` refetches.
- **Normalize**: barcodes through `normalizeGtin` (ambiguous 8-digit codes go to `ambiguous-gtins.json`), brand cleanup and aliases (`src/normalize/brandAliases.ts`), flavor and sugar-free, can size and pack count, caffeine and sugar per 100 ml.
- **Group** (D-02): one drink per brand + flavor + sugar-free. Sizes and multipacks are variants.
- **Images** (D-07): only OFF front-image URLs with uploader, license and source URL. Nothing is downloaded.

`data/` is gitignored. Tests use the invented fixture in `test/fixtures/`.

Import `@app/shared` through its subpaths (`@app/shared/gtin`, `@app/shared/types`): under tsx the package's `export *` barrel doesn't expose named exports.
