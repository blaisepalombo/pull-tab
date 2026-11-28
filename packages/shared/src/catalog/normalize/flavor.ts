/** Flavor and sugar-free from OFF product data (D-02: a drink is brand + flavor, sugar-free is its own drink). */
import { FOREIGN_GENERIC } from './cleanup';
import { escapeRegExp, fold, titleCase } from './text';

const SUGAR_FREE_NAME =
  /\b(sugar[\s-]?free|zero[\s-]?sugar|0\s?(g\s)?sugar|no[\s-]sugar|zero|diet|sans sucres?|sin azucar|zuckerfrei|senza zucchero|zero calories?)\b/i;
const SUGAR_FREE_LABELS = new Set(['en:no-sugar', 'en:sugar-free', 'en:without-sugar', 'en:sugarfree']);
const SUGAR_FREE_CATEGORY = /(sugar-free|without-sugar|no-sugar|zero-sugar)/;
/** g sugar per 100 ml at or below which a drink counts as sugar-free (EU and US "zero sugar" thresholds are ~0.5 g). */
const SUGAR_FREE_MAX_G = 0.5;
/** g per 100 ml above which a "sugar-free" name contradicts the nutrition data. */
const SUGAR_CONFLICT_MIN_G = 2;

export interface SugarFreeResult {
  sugarFree: boolean;
  conflict: boolean;
  /** False when neither the name, labels nor nutrition say anything about sugar. */
  known: boolean;
}

export function detectSugarFree(
  name: string,
  labelsTags: string[] = [],
  categoriesTags: string[] = [],
  sugarGPer100Ml: number | null = null,
): SugarFreeResult {
  const named = SUGAR_FREE_NAME.test(fold(name));
  const labelled = labelsTags.some((t) => SUGAR_FREE_LABELS.has(t)) || categoriesTags.some((t) => SUGAR_FREE_CATEGORY.test(t));
  const claimed = named || labelled;
  if (sugarGPer100Ml === null) return { sugarFree: claimed, conflict: false, known: claimed };
  const lowSugar = sugarGPer100Ml <= SUGAR_FREE_MAX_G;
  if (claimed && sugarGPer100Ml > SUGAR_CONFLICT_MIN_G) return { sugarFree: true, conflict: true, known: true };
  return { sugarFree: claimed || lowSugar, conflict: false, known: true };
}

const SIZE_OR_PACK =
  /\b\d+\s*[x×*]\s*\d+(?:[.,]\d+)?\s*(?:ml|cl|l|fl\.?\s*oz|oz)\b|\b\d+(?:[.,]\d+)?\s*(?:ml|cl|l|lt|litres?|liters?|fl\.?\s*oz|oz)(?![a-z])|\b\d+\s*-?\s*(?:pack|pk|ct|count|cans)\b|\bpack of \d+\b|\bx\s?\d+\b/gi;

const FILLER =
  /\b(energy drinks?|energy beverages?|boissons? energisantes?|bebidas? energeticas?|energiedrinks?|energy|drinks?|boissons?|beverages?|canette|cans?|carbonated|sparkling|flavou?red|flavou?rs?|with|and|&)\b/gi;

const SUGAR_FREE_TOKENS =
  /\b(sugar[\s-]?free|zero[\s-]?sugar|0\s?(g\s)?sugar|no[\s-]sugar|zero|diet|sans sucres?|sin azucar|zuckerfrei|senza zucchero|zero calories?)\b/gi;

/** Removes brand words, sizes, pack text and filler from a product name. Empty means the original flavor. */
function stripName(name: string, brandNames: string[]): string {
  let text = ` ${fold(name).replace(/[^\p{L}\p{N}&'.,x× ]+/gu, ' ')} `;
  text = text.replace(SIZE_OR_PACK, ' ');
  const phrases = [...new Set(brandNames.map((b) => fold(b).trim()).filter((b) => b.length > 0))].sort((a, b) => b.length - a.length);
  for (const phrase of phrases) {
    text = text.replace(new RegExp(`(^|\\s)${escapeRegExp(phrase)}(?=\\s|$)`, 'gi'), ' ');
  }
  text = text.replace(SUGAR_FREE_TOKENS, ' ').replace(FILLER, ' ').replace(FOREIGN_GENERIC, ' ');
  return text
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Display flavor: "Monster Energy Zero Ultra 500ml" with brand Monster → "Ultra". */
export function deriveFlavor(name: string, brandNames: string[]): string {
  const stripped = stripName(name, brandNames);
  return stripped.length === 0 ? 'Original' : titleCase(stripped);
}

/**
 * Grouping key for a flavor: lowercase words, sorted so "Mango Loco" and
 * "Loco Mango" land together.
 */
export function flavorKey(flavor: string): string {
  const words = fold(flavor)
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(' ')
    .filter((w) => w.length > 0 && !KEY_STOPWORDS.has(w));
  return [...new Set(words)].sort().join('-');
}

/** Words that don't distinguish flavors: "The Pink Edition" and "Pink Edition" are one drink. */
const KEY_STOPWORDS = new Set(['the', 'edition', 'a', 'of']);

/**
 * A limited edition only when the product says so outright (D-33): "limited edition" or
 * "limited release" in the name, or that exact OFF label. "Edition" alone names permanent
 * lines (a color series, a "Vibe" series), and "seasonal" or "winter edition" is a guess.
 */
// Not preceded by a letter or hyphen, so "Non-Limited Edition" doesn't count.
const LIMITED_EDITION = /(?<![\p{L}-])limited[\s-]+(edition|release)s?\b/iu;
const LIMITED_EDITION_TAG = /(^|:)limited-(edition|release)s?$/;

export function isLimitedEdition(name: string, labelsTags: string[] = []): boolean {
  return LIMITED_EDITION.test(fold(name)) || labelsTags.some((t) => LIMITED_EDITION_TAG.test(t));
}
