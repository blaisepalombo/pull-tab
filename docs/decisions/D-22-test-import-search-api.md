# D-22: The test import reads the Open Food Facts search API, not a dump
**Status:** Accepted, 2026-11-23 (narrows D-13 for the test import only; the owner's milestone-2 task asked for the search API)

**Decision:**
- The D-13 test import (`pipeline/`, `npm run fetch` then `npm run build-catalog`) reads the OFF v2 search API for `en:energy-drinks`: one request at a time, at most one every 10 s, with backoff on errors and a generic `PullTab-pipeline/0.1` User-Agent with no contact details. Every page is cached under `pipeline/data/raw/` (gitignored) and reused.
- OFF serves anonymous clients only the first 1,000 results of any search. The fetcher therefore splits the category by country, and splits any country still over 1,000 by Nutri-Score grade. A manifest records each query's count so the report states coverage.
- The full import (BRIEF step 2) may still move to the dump. That download is several GB and needs the owner's OK first.

**Why:** About 5,600 products and a US set under 1,000 don't justify a multi-GB download. The search API gives the same fields for the products we need, and caching keeps reruns at zero requests.

**Trade-offs:** Products with no country tag outside the first 1,000 results can be missed; the report shows the gap between OFF's category count and what was fetched. The search-a-licious service (`search.openfoodfacts.org`) pages deeper but returned far fewer energy drinks (3,294 vs 5,573; 308 vs 867 in the US), so it isn't used.
