/**
 * Flavor words → a can palette (#28), for drinks without a usable photo. Checked in order, so
 * specific phrases ("blue raspberry", "black cherry") win over the single words inside them.
 * `primary` is the can body, `secondary` the band behind the name, `accent` a highlight.
 */
import type { CanColors } from './sample';

export interface KeywordPalette {
  words: RegExp;
  palette: CanColors;
}

export const KEYWORD_PALETTES: KeywordPalette[] = [
  { words: /\bblue (raspberry|razz)\b|\bblue razz?\b/i, palette: { primary: '#1F5FBF', secondary: '#0E2F66', accent: '#7FC8F8' } },
  { words: /\bblack cherry\b/i, palette: { primary: '#5A0F1E', secondary: '#1A0A0E', accent: '#C2183B' } },
  { words: /\bwatermelon\b/i, palette: { primary: '#F2557A', secondary: '#2E8B3E', accent: '#1B1B1B' } },
  { words: /\b(cherry|cranberry|strawberry|raspberry|red berry|fruit punch|punch)\b/i, palette: { primary: '#B3122E', secondary: '#5C0A18', accent: '#F4A3B4' } },
  { words: /\b(lime|green apple|apple|kiwi|mint)\b/i, palette: { primary: '#6CBF2A', secondary: '#2D5A12', accent: '#E8F7A0' } },
  { words: /\b(grape|blackberry|berry|acai|violet|purple)\b/i, palette: { primary: '#5B2A86', secondary: '#2B0F45', accent: '#C9A6E8' } },
  { words: /\b(orange|mango|peach|apricot|tangerine|passion ?fruit|guava|papaya|sunrise)\b/i, palette: { primary: '#F28A1E', secondary: '#8A3B0A', accent: '#FFD27A' } },
  { words: /\b(lemon|lemonade|pineapple|banana|citrus|yellow|gold)\b/i, palette: { primary: '#F5D531', secondary: '#7A5E00', accent: '#FFF3B0' } },
  { words: /\b(tropical|coconut|pina colada|colada|island|paradise)\b/i, palette: { primary: '#17A3A0', secondary: '#0B4F4E', accent: '#F7A03C' } },
  { words: /\b(cola|coffee|mocha|espresso|java|latte|caramel|vanilla|root beer)\b/i, palette: { primary: '#5B3A22', secondary: '#24150B', accent: '#D9A86C' } },
  { words: /\b(pink|rose|cotton candy|dragon ?fruit|lychee)\b/i, palette: { primary: '#F06BA8', secondary: '#7A1F4B', accent: '#FFD0E5' } },
  { words: /\b(ice|frost|arctic|glacier|blue)\b/i, palette: { primary: '#8FD0F0', secondary: '#1F4F7A', accent: '#FFFFFF' } },
];

/** The first matching palette for a flavor; null for "Original", "Classic" or no match (the brand palette is used). */
export function keywordPalette(flavor: string): CanColors | null {
  if (/^\s*(original|classic)\s*$/i.test(flavor)) return null;
  return KEYWORD_PALETTES.find((k) => k.words.test(flavor))?.palette ?? null;
}
