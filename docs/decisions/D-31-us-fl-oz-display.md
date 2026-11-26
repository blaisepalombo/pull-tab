# D-31: US shows fl oz; storage is ml
**Status:** Accepted, 2026-11-25 (owner request).

**Decision:**
- Sizes are stored and sent in millilitres (`sizeMl`) everywhere: the database, the API and the app's stored catalog.
- The app shows sizes in **US fluid ounces** for the US region and in ml for every other region. This is display only.
- The conversion is 1 fl oz = 29.5735 ml, rounded to one decimal without a trailing ".0". A value within 0.2 oz of a common US can size (8.4, 12, 15.5, 16, 19.2, 24) shows as that size, so 355 ml reads "12 fl oz" and 250 ml reads "8.4 fl oz".
- Several sizes share one unit: "12 · 16 fl oz".
- An unknown size reads "Size not listed" and is never guessed (D-30).

**Why:** US shoppers read cans in ounces. Keeping ml as the stored unit means one exact value from the source data, with the rounding done only for display.

**Follows from this:** one helper, `apps/mobile/src/format/size.ts`, does every conversion and format. Add a region to `FL_OZ_REGIONS` there if another market reads ounces.
