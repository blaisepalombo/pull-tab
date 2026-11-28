/**
 * Catalog normalization shared by the pipeline (bulk import) and the API (live lookup of one
 * barcode, #14): one Open Food Facts product → brand, flavor, size, pack, sugar-free, D-30 nulls,
 * the #40 cleanup, image provenance (D-07) and fallback can colors.
 */
export * from './types';
export * from './product';
export * from './images';
export * from './colors';
export { keywordPalette, KEYWORD_PALETTES, type KeywordPalette } from './keywords';
export { canonicalBrand } from './normalize/brand';
export { flavorKey } from './normalize/flavor';
export { perCan } from './normalize/nutrition';
export { slugify } from './normalize/text';
export { looksLikeEnergyDrink } from './normalize/kind';
