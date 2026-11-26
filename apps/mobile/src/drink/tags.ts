import type { Drink } from '@app/shared/types';

/**
 * The only labels a drink carries (D-33): facts from the data, never guesses. "Discontinued"
 * comes from its status; "Limited edition" only when the product data says so outright.
 * Empty for most drinks, and then nothing is shown.
 */
export function drinkTags(drink: Pick<Drink, 'status' | 'limitedEdition'>): string[] {
  const tags: string[] = [];
  if (drink.status === 'discontinued') tags.push('Discontinued');
  // Older stored catalogs may lack the field; only an explicit true counts.
  if (drink.limitedEdition === true) tags.push('Limited edition');
  return tags;
}
