/** Can size and pack count from OFF's free-text quantity and product name (D-02: multipacks map to the single can). */

const ML_PER_FL_OZ = 29.5735;
/** Common single-can and bottle sizes, used to sanity-check a total split by pack count. */
const STANDARD_SIZES_ML = [150, 200, 222, 236, 250, 330, 335, 350, 355, 375, 440, 443, 450, 470, 473, 500, 568, 591, 650, 710];

const UNIT = String.raw`(ml|millilitres?|milliliters?|cl|l|litres?|liters?|lt|fl\.?\s*oz|oz)`;
const NUMBER = String.raw`(\d+(?:[.,]\d+)?)`;

export interface Pack {
  sizeMl: number | null;
  packCount: number;
}

function toMl(value: string, unit: string): number {
  const n = Number(value.replace(',', '.'));
  const u = unit.toLowerCase().replace(/[.\s]/g, '');
  if (u === 'ml' || u.startsWith('milli')) return n;
  if (u === 'cl') return n * 10;
  if (u === 'floz' || u === 'oz') return n * ML_PER_FL_OZ;
  return n * 1000;
}

function nearStandard(ml: number): boolean {
  return STANDARD_SIZES_ML.some((s) => Math.abs(s - ml) <= s * 0.03);
}

/** "4 x 473 ml", "12x355ml" → per-can size and count. */
function parseMultiplied(text: string): Pack | null {
  const m = new RegExp(String.raw`(\d+)\s*[x×*]\s*${NUMBER}\s*${UNIT}\b`, 'i').exec(text);
  if (!m?.[1] || !m[2] || !m[3]) return null;
  return { packCount: Number(m[1]), sizeMl: toMl(m[2], m[3]) };
}

/** "12 pack", "4pk", "24 ct", "pack of 6", "6 cans". */
function parsePackCount(text: string): number | null {
  const m =
    /\b(\d+)\s*-?\s*(?:pack|pk|ct|count|cans|units)\b/i.exec(text) ?? /\bpack of (\d+)\b/i.exec(text) ?? /\bx\s?(\d+)\b/i.exec(text);
  const n = m?.[1] ? Number(m[1]) : null;
  return n !== null && n >= 2 && n <= 48 ? n : null;
}

function parseSingleSize(text: string): number | null {
  const m = new RegExp(String.raw`${NUMBER}\s*${UNIT}(?![a-z])`, 'i').exec(text);
  return m?.[1] && m[2] ? toMl(m[1], m[2]) : null;
}

function round(ml: number | null): number | null {
  return ml === null || !Number.isFinite(ml) || ml <= 0 ? null : Math.round(ml);
}

/**
 * Reads size and pack count. A size that is really a pack total (4 x 473 = 1892 ml)
 * is split only when the result lands near a standard can size.
 */
export function parsePack(
  quantity: string | undefined,
  productName: string | undefined,
  productQuantity?: number,
  productQuantityUnit?: string,
): Pack {
  const texts = [quantity ?? '', productName ?? ''];
  for (const text of texts) {
    const multiplied = parseMultiplied(text);
    if (multiplied && multiplied.packCount >= 1 && multiplied.packCount <= 48) {
      return { packCount: multiplied.packCount, sizeMl: round(multiplied.sizeMl) };
    }
  }

  const packCount = texts.map(parsePackCount).find((n) => n !== null) ?? 1;
  let size = texts.map(parseSingleSize).find((s) => s !== null) ?? null;
  if (size === null && productQuantity !== undefined && Number.isFinite(productQuantity)) {
    const unit = (productQuantityUnit ?? 'ml').toLowerCase();
    // Drinks are often entered in grams; for these products 1 g ≈ 1 ml.
    if (unit === 'g' || unit === 'ml') size = productQuantity;
    else if (unit === 'l') size = productQuantity * 1000;
    else if (unit === 'cl') size = productQuantity * 10;
  }

  if (size !== null && packCount > 1 && !nearStandard(size) && nearStandard(size / packCount)) {
    size = size / packCount;
  }
  return { packCount, sizeMl: round(size) };
}
