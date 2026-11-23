/** Removes accents, trademark symbols and odd whitespace. Keeps case. */
export function fold(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[®™©]/g, ' ')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** Lowercase letters and digits only: "Red-Bull®" → "redbull". */
export function compactKey(input: string): string {
  return fold(input).toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Lowercase words joined by hyphens: "Mango Loco!" → "mango-loco". */
export function slugify(input: string): string {
  return fold(input)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const SMALL_WORDS = new Set(['and', 'of', 'the', 'with', 'de', 'la']);

/** Title-cases a lower- or upper-case string. Leaves mixed case alone. */
export function titleCase(input: string): string {
  const isMixed = input !== input.toLowerCase() && input !== input.toUpperCase();
  if (isMixed) return input;
  return input
    .toLowerCase()
    .split(' ')
    .map((word, i) => (i > 0 && SMALL_WORDS.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ');
}

export function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Edit distance, for spotting near-duplicate flavor names. */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur.push(Math.min((prev[j] ?? 0) + 1, (cur[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost));
    }
    prev = cur;
  }
  return prev[b.length] ?? 0;
}
