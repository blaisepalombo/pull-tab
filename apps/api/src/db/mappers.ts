/** D1 rows → the shared API types. */
import type { Brand, CollectionEntry, Credit, Drink, Gtin14, LastLog, Me, Sighting, Variant } from '@app/shared';
import type { brands, collection, drinks, sightings, users, variants } from './schema';

type BrandRow = typeof brands.$inferSelect;
type DrinkRow = typeof drinks.$inferSelect;
type VariantRow = typeof variants.$inferSelect;
type UserRow = typeof users.$inferSelect;
type CollectionRow = typeof collection.$inferSelect;
type SightingRow = typeof sightings.$inferSelect;

export function toBrand(row: BrandRow): Brand {
  return { id: row.id, name: row.name, slug: row.slug, country: row.country, updatedAt: row.updatedAt };
}

function credit(userId: string | null, name: string | null): Credit | null {
  return name === null ? null : { userId, displayName: name };
}

export function toDrink(row: DrinkRow, regions: string[]): Drink {
  const image =
    row.imageUrl !== null &&
    row.imageSource !== null &&
    row.imageAuthor !== null &&
    row.imageLicense !== null &&
    row.imageQuality !== null
      ? {
          url: row.imageUrl,
          source: row.imageSource,
          author: row.imageAuthor,
          license: row.imageLicense,
          sourceUrl: row.imageSourceUrl,
          quality: row.imageQuality,
        }
      : null;
  return {
    id: row.id,
    catalogNumber: row.catalogNumber,
    brandId: row.brandId,
    line: row.line,
    flavor: row.flavor,
    sugarFree: row.sugarFree,
    limitedEdition: row.limitedEdition,
    regions: [...regions].sort(),
    status: row.status,
    colors: { primary: row.colorPrimary, secondary: row.colorSecondary, accent: row.colorAccent },
    image,
    firstLoggedBy: credit(row.firstLoggedByUserId, row.firstLoggedByName),
    photoCredit: credit(row.photoCreditUserId, row.photoCreditName),
    source: row.source,
    updatedAt: row.updatedAt,
  };
}

export function toVariant(row: VariantRow): Variant {
  return {
    gtin: row.gtin as Gtin14,
    drinkId: row.drinkId,
    sizeMl: row.sizeMl,
    packCount: row.packCount,
    country: row.country,
    caffeineMg: row.caffeineMg,
    sugarG: row.sugarG,
    updatedAt: row.updatedAt,
  };
}

export function toMe(row: UserRow, providers: readonly string[]): Me {
  return {
    id: row.id,
    displayName: row.displayName,
    avatarUrl: row.avatarUrl,
    region: row.region,
    shareLogs: row.shareLogs,
    createdAt: row.createdAt,
    hasGoogle: providers.includes('google'),
    hasApple: providers.includes('apple'),
  };
}

/**
 * `averageRating` and `lastLog` (JSON from SQLite's json_object) come from the user's logs of the
 * drink (D-35), computed on read.
 */
export function toCollectionEntry(row: CollectionRow, averageRating: number | null, lastLogJson: string | null): CollectionEntry {
  return {
    drinkId: row.drinkId,
    firstLoggedAt: row.firstLoggedAt,
    firstVariantGtin: row.firstVariantGtin as Gtin14,
    averageRating,
    lastLog: lastLogJson ? (JSON.parse(lastLogJson) as LastLog) : null,
    updatedAt: row.updatedAt,
  };
}

export function toSighting(row: SightingRow): Sighting {
  return {
    id: row.id,
    drinkId: row.drinkId,
    gtin: row.gtin as Gtin14,
    seenAt: row.seenAt,
    geohash5: row.geohash5,
    rating: row.rating,
    note: row.note,
  };
}

/** Groups region rows by drink id. */
export function regionsByDrink(rows: { drinkId: string; region: string }[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const { drinkId, region } of rows) {
    const list = map.get(drinkId);
    if (list) list.push(region);
    else map.set(drinkId, [region]);
  }
  return map;
}
