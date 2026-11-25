/**
 * OFF's energy-drink category also holds mis-filed products: sports drinks, flavored
 * waters, protein shakes, snack bars. These are set aside so they don't inflate the
 * catalog. Anything with real caffeine stays unless it is a solid food.
 */

/** Never a drink you log, caffeine or not. */
const SOLID_CATEGORIES = new Set([
  'en:snacks',
  'en:bars',
  'en:energy-bars',
  'en:confectioneries',
  'en:chewing-gum',
  'en:dairies',
  'en:yogurts',
]);

/** Categories that signal a non-energy drink when there is also no caffeine. */
const NON_ENERGY_CATEGORIES = new Set([
  'en:waters',
  'en:flavored-waters',
  'en:juices-and-nectars',
  'en:fruit-juices',
  'en:sports-drinks',
  'en:isotonic-drinks',
  'en:protein-shakes',
  'en:dietary-supplements',
  'en:teas',
]);

/** Brand keys (see `brandKey`) of sports, hydration and protein drinks often filed as energy drinks. */
const NON_ENERGY_BRANDS = new Set([
  'gatorade',
  'powerade',
  'electrolit',
  'bodyarmor',
  'oikos',
  'vitalproteins',
  'glaceau',
  'vitaminwater',
  'clif',
  'liquidiv',
  'pedialyte',
  'propel',
  'fairlife',
  'premierprotein',
  'bodyarmornutrition',
  'nuun',
  'chargel',
  'suerox',
  'electrolyte',
  'pureaqua',
  'peakh2o',
  'dole',
  'kraftfoods',
  'raos',
  'mammachia',
  'noni',
  'rebbl',
  'urbanremedy',
  'appletonfarms',
  'oldworldqualityfoods',
  'nutrament',
  'unwell',
]);

/**
 * Names of products that aren't one drink: assortments, powders and mixes, shakes and foods.
 * A variety pack holds several drinks that each have their own barcode.
 */
const NOT_A_SINGLE_DRINK =
  /\b(variety pack|assortment|powder|sticks?|drink mix|energy mix|mix sticks?|tablets?|gummies|gum|shakes?|pre-?workout|amino acids?|salami|snack|bar)\b/i;

export function isNotEnergyDrink(
  categoriesTags: string[] = [],
  brandKey: string,
  caffeineMgPer100Ml: number | null,
  name = '',
): boolean {
  if (NOT_A_SINGLE_DRINK.test(name)) return true;
  if (categoriesTags.some((c) => SOLID_CATEGORIES.has(c))) return true;
  const caffeinated = caffeineMgPer100Ml !== null && caffeineMgPer100Ml > 0;
  if (caffeinated) return false;
  return NON_ENERGY_BRANDS.has(brandKey) || categoriesTags.some((c) => NON_ENERGY_CATEGORIES.has(c));
}
