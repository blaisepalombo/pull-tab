/**
 * Caffeine and sugar per 100 ml from OFF `nutriments`. OFF stores both in grams per
 * 100 g; for drinks 100 g ≈ 100 ml. Values outside a plausible range are usually
 * unit mistakes (mg typed as g) and are dropped rather than guessed.
 */

/** Strong energy shots reach ~0.6 g caffeine per 100 ml; anything higher is a data error. */
const MAX_CAFFEINE_G_PER_100 = 0.6;
/**
 * Only physically impossible sugar values are dropped here. Values above what a drink holds are often
 * a per-can amount in the per-100 field; `fixSugar` (cleanup.ts) recovers or nulls those.
 */
const MAX_SUGAR_G_PER_100 = 100;

function readNumber(nutriments: Record<string, unknown> | undefined, key: string): number | null {
  const value = nutriments?.[key];
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export interface Nutrition {
  caffeineMgPer100Ml: number | null;
  sugarGPer100Ml: number | null;
  caffeineImplausible: boolean;
}

export function readNutrition(nutriments: Record<string, unknown> | undefined): Nutrition {
  const caffeine = readNumber(nutriments, 'caffeine_100g');
  const sugar = readNumber(nutriments, 'sugars_100g');
  const caffeineOk = caffeine !== null && caffeine <= MAX_CAFFEINE_G_PER_100;
  return {
    caffeineMgPer100Ml: caffeineOk ? Math.round(caffeine * 1000 * 10) / 10 : null,
    sugarGPer100Ml: sugar !== null && sugar <= MAX_SUGAR_G_PER_100 ? sugar : null,
    caffeineImplausible: caffeine !== null && !caffeineOk,
  };
}

/** Per-can amount from a per-100 ml value. */
export function perCan(per100: number | null, sizeMl: number | null, decimals = 0): number | null {
  if (per100 === null || sizeMl === null) return null;
  const factor = 10 ** decimals;
  return Math.round(((per100 * sizeMl) / 100) * factor) / factor;
}
