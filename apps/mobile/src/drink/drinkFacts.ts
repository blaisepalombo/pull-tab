import type { Drink, RegionCode, Variant } from '@app/shared/types';
import { RARITY_LETTER } from '@app/shared/types';
import { joinValues } from '../format/format';
import { formatSizes } from '../format/size';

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

/**
 * The ruled-table values on the drink page (principle 8: precise, with units). Sizes show
 * in fl oz for the US and ml elsewhere (D-31); an unknown size is labelled, never guessed (D-30).
 */
export function drinkFacts(drink: Drink, variants: Variant[], region: RegionCode = 'US'): DrinkFacts {
  const singles = variants.filter((v) => v.packCount === 1);
  const packs = [...new Set(variants.filter((v) => v.packCount > 1).map((v) => v.packCount))];
  // `sizeMl` becomes `number | null` with the catalog import (D-30); read it that way already.
  const sizes = singles.length ? formatSizes(singles.map((v) => v.sizeMl as number | null), region) : '';
  const rarity = drink.rarity.charAt(0).toUpperCase() + drink.rarity.slice(1);
  return {
    caffeine: amounts(singles, (v) => v.caffeineMg, 'mg'),
    sugar: amounts(singles, (v) => v.sugarG, 'g'),
    sizes: [sizes, ...packs.map((n) => `${n}-pack`)].filter(Boolean).join(' · ') || 'Not on file',
    barcodes: `${variants.length} on file`,
    rarity: `${rarity} · ${RARITY_LETTER[drink.rarity]}`,
  };
}
