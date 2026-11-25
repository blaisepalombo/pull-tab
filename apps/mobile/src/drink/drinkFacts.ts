import type { Drink, Variant } from '@app/shared/types';
import { RARITY_LETTER } from '@app/shared/types';
import { joinValues } from '../format/format';

export interface DrinkFacts {
  caffeine: string;
  sugar: string;
  sizes: string;
  barcodes: string;
  rarity: string;
}

function amounts(variants: Variant[], pick: (v: Variant) => number | null, unit: string): string {
  const values = variants.map(pick).filter((v): v is number => v !== null);
  return values.length ? joinValues(values, unit) : 'Not on file';
}

/** The ruled-table values on the drink page (principle 8: precise, with units). */
export function drinkFacts(drink: Drink, variants: Variant[]): DrinkFacts {
  const singles = variants.filter((v) => v.packCount === 1);
  const packs = [...new Set(variants.filter((v) => v.packCount > 1).map((v) => v.packCount))];
  const sizes = joinValues(singles.map((v) => v.sizeMl), 'ml');
  const rarity = drink.rarity.charAt(0).toUpperCase() + drink.rarity.slice(1);
  return {
    caffeine: amounts(singles, (v) => v.caffeineMg, 'mg'),
    sugar: amounts(singles, (v) => v.sugarG, 'g'),
    sizes: [sizes, ...packs.map((n) => `${n}-pack`)].filter(Boolean).join(' · ') || 'Not on file',
    barcodes: `${variants.length} on file`,
    rarity: `${rarity} · ${RARITY_LETTER[drink.rarity]}`,
  };
}
