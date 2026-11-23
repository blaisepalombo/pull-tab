/**
 * Splits a category into queries small enough for OFF's 1,000-result limit:
 * first by country, then (for a country still too big) by Nutri-Score grade,
 * which every product has exactly one of.
 */
import { fetchQuery, type FetchOptions, type QueryResult, type SearchQuery } from './client';

export const NUTRITION_GRADES = ['a', 'b', 'c', 'd', 'e', 'unknown', 'not-applicable'];

export interface PartitionLog {
  query: SearchQuery;
  count: number;
  fetched: number;
  truncated: boolean;
}

/** Fetches `query`, splitting it by Nutri-Score grade when it's over the limit. */
async function fetchWithSplit(query: SearchQuery, opts: FetchOptions, log: PartitionLog[]): Promise<unknown[]> {
  const whole: QueryResult = await fetchQuery(query, opts);
  if (!whole.truncated) {
    log.push({ query, count: whole.count, fetched: whole.products.length, truncated: false });
    return whole.products;
  }
  const out = [...whole.products];
  for (const grade of NUTRITION_GRADES) {
    const part = await fetchQuery({ ...query, nutrition_grades_tags: grade }, opts);
    log.push({ query: { ...query, nutrition_grades_tags: grade }, count: part.count, fetched: part.products.length, truncated: part.truncated });
    out.push(...part.products);
  }
  return out;
}

/** Products in `category` across the given OFF country tags, plus the unfiltered first 1,000. */
export async function fetchCategoryByCountry(
  category: string,
  countryTags: string[],
  opts: FetchOptions,
): Promise<{ products: unknown[]; log: PartitionLog[]; categoryCount: number }> {
  const log: PartitionLog[] = [];
  const unfiltered = await fetchQuery({ categories_tags: category }, opts);
  log.push({ query: { categories_tags: category }, count: unfiltered.count, fetched: unfiltered.products.length, truncated: unfiltered.truncated });
  const products = [...unfiltered.products];
  for (const country of countryTags) {
    products.push(...(await fetchWithSplit({ categories_tags: category, countries_tags: country }, opts, log)));
  }
  return { products, log, categoryCount: unfiltered.count };
}
