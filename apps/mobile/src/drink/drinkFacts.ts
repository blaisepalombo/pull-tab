import type { Drink, RegionCode, Variant } from '@app/shared/types';
import { joinValues } from '../format/format';
import { formatSizes } from '../format/size';

export interface DrinkFacts {
  caffeine: string;
  sugar: string;
  sizes: string;
  barcodes: string;
}

function amounts(variants: Variant[], pick: (v: Variant) => number | null, unit: string): string {
  const values = variants.map(pick).filter((v): v is number => v !== null);
  return values.length ? joinValues(values, unit) : 'Not on file';
}

/** A sugar-free drink with no amount on file says so, rather than "Not on file". */
function sugarFact(drink: Drink, singles: Variant[]): string {
  // No amount on file: the sugar-free flag is what we know. A known 0 g still shows as data.
  if (drink.sugarFree && singles.every((v) => v.sugarG === null)) return 'Sugar-free';
  return amounts(singles, (v) => v.sugarG, 'g');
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
  return {
    caffeine: amounts(singles, (v) => v.caffeineMg, 'mg'),
    sugar: sugarFact(drink, singles),
    sizes: [sizes, ...packs.map((n) => `${n}-pack`)].filter(Boolean).join(' · ') || 'Not on file',
    barcodes: `${variants.length} on file`,
  };
}
