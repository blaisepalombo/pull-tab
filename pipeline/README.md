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
- **Images** (D-07): the catalog records only OFF front-image URLs with uploader, license and source URL. The image steps below download and process them.

`data/` is gitignored. Tests use the invented fixture in `test/fixtures/`.

Import `@app/shared` through its subpaths (`@app/shared/gtin`, `@app/shared/types`): under tsx the package's `export *` barrel doesn't expose named exports.

**Images (issue #7, D-07, D-10, D-34):** the app shows illustrated cans only (D-34). This pipeline is infrastructure: its cutouts give each can its real colors (#28). Nothing is uploaded or loaded for display; `images:upload` stays unused behind its approval guard.
```
npm run images:fetch -w pipeline     # OFF front photos → data/images/original (1 request/s, cached)
npm run images:process -w pipeline   # background removal + gate + framing → data/images/processed, review.html, data/out/images-us.json
npm run images:approve -w pipeline   # after the owner reviews review.html: records this manifest's SHA-256
npm run images:upload -w pipeline    # dry run; -- --reviewed uploads, only if the manifest is the approved one
```
- **Background removal:** IS-Net (`isnet-general-use.onnx`, Apache-2.0, 179 MB) on `onnxruntime-node` (MIT). Put the model at `data/models/isnet-general-use.onnx` and check its MD5 against rembg's published `fc16ebd8b0c10d971d3513d564d01e29`.
- **Gate** (`src/images/gate.ts`): photo and can size, sharpness, cut off by the frame (real edge contact), upright can shape, tilt, outline fill, packaging (multipack barcode or a box-shaped cutout), a hand in frame (skin-colored protrusions past the can's sides, or an off-center rim) and a single product. Every rejection records its reasons, and the measurements are kept in the manifest.
- **Owner review** (`image-review.json`, committed): list drinks under `rejected` to veto them (`owner_rejected`), rerun `images:process`, then `images:approve`. Upload refuses any manifest other than the approved one.
- **Framing** (`src/images/framing.ts`): 600×900 transparent canvas; every can is 780 px tall, centered and standing on the same baseline. Slight leans (up to ~10°) are rotated upright first. Output is WebP.
- **Manifest:** keyed by drink, with author, license (CC BY-SA, a derivative), source URL, source, quality and the R2 key `drinks/<drinkId>-<sha256 prefix>.webp`. Upload goes only to `pull-tab-images`.

**Can colors (issue #28):** every illustrated can gets `primary` (body), `secondary` (the band behind the name; the app's `readableTextOn` keeps text readable on it) and `accent`.
```
npm run images:fetch -w pipeline     # once: cache the OFF front photos
npm run images:process -w pipeline   # optional: gate verdicts, so back labels and packs aren't sampled
npm run colors:sample -w pipeline    # photo colors → data/out/colors-us.json
npm run colors:preview -w pipeline   # before/after sheet → data/colors-preview.png
npm run load-catalog:local -w pipeline
```
- **Sources, first match wins:**
  1. colors sampled from the drink's own photo, using k-means in OKLab on the IS-Net can cutout, with glare ignored. Photos rejected only for how they were taken are still used; back labels, packs, tubs and owner vetoes are not;
  2. a flavor keyword palette (`src/colors/keywords.ts`);
  3. the brand palette.
- **Sugar-free:** a sugar-free drink without photo colors gets a light can.
- **Refresh:** a re-run only touches drinks whose colors changed, and those reach `/catalog/sync` through the change log.
