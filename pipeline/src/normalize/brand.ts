import type { BrandRef } from '../types';
import { lookupBrand } from './brandAliases';
import { compactKey, fold, titleCase } from './text';

/** Trailing words that don't change which brand it is: "Hell Energy Drinks Inc." → "Hell". */
const SUFFIX =
  /\s(energy drinks?|energy|drinks?|beverages?|beverage company|corporation|corp|company|co|inc|llc|ltd|gmbh|usa|north america)$/i;

/** Brand with punctuation tidied and corporate/"energy" suffixes removed, case kept. */
export function stripBrandSuffixes(raw: string): string {
  let name = fold(raw)
    .replace(/[^\p{L}\p{N}&'\- ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  for (;;) {
    const stripped = name.replace(SUFFIX, '').replace(/[\s&'-]+$/, '');
    if (stripped === name || stripped.length === 0) return name;
    name = stripped;
  }
}

/** Lowercase letters and digits of the stripped brand: "Red-Bull GmbH" → "redbull". */
export function brandKey(raw: string): string {
  return compactKey(stripBrandSuffixes(raw));
}

/** The first brand OFF lists, from `brands` or else `brands_tags`. */
function firstBrand(brands: string | undefined, brandsTags: string[] | undefined): string | null {
  const fromBrands = brands?.split(',')[0]?.trim();
  if (fromBrands) return fromBrands;
  const tag = brandsTags?.[0];
  if (!tag) return null;
  return tag.replace(/^[a-z]{2}:/, '').replace(/-/g, ' ').trim() || null;
}

/** Resolves OFF brand fields to one canonical brand, or null when there is none. */
export function canonicalBrand(brands: string | undefined, brandsTags: string[] | undefined): BrandRef | null {
  const raw = firstBrand(brands, brandsTags);
  if (raw === null) return null;
  const stripped = stripBrandSuffixes(raw);
  const key = compactKey(stripped);
  if (key.length === 0) return null;
  return lookupBrand(key) ?? { key, name: titleCase(stripped) };
}
