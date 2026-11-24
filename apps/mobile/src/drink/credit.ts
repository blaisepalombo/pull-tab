import type { Drink } from '@app/shared/types';

/** The image and data credit line under a drink (D-07, D-08). */
export function creditLine(drink: Drink): string {
  const image = drink.image
    ? `Photo by ${drink.photoCredit?.displayName ?? drink.image.author} (${drink.image.license})`
    : 'Illustration by Pull Tab';
  const data =
    drink.source === 'openfoodfacts'
      ? 'Nutrition data from Open Food Facts contributors (ODbL)'
      : drink.source === 'user'
        ? 'Data from Pull Tab users'
        : 'Data from the Pull Tab catalog';
  return `${image} · ${data}`;
}
