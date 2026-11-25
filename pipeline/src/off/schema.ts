/**
 * The slice of an Open Food Facts product the pipeline reads. OFF data is
 * user-entered and loosely typed, so every field is optional and parsing is lenient.
 */
import { z } from 'zod';

const num = z.union([z.number(), z.string()]).transform((v) => (typeof v === 'number' ? v : Number(v)));

const imageSizes = z.record(z.string(), z.object({ w: z.number(), h: z.number() }).partial()).optional();

/** An uploaded image (`images["1"]`) or a selected image (`images["front_en"]`). */
export const OffImage = z
  .object({
    uploader: z.string().optional(),
    uploaded_t: num.optional(),
    imgid: z.union([z.string(), z.number()]).transform(String).optional(),
    rev: z.union([z.string(), z.number()]).transform(String).optional(),
    sizes: imageSizes,
  })
  .passthrough();
export type OffImage = z.infer<typeof OffImage>;

export const OffProduct = z
  .object({
    code: z.string(),
    product_name: z.string().optional(),
    product_name_en: z.string().optional(),
    brands: z.string().optional(),
    brands_tags: z.array(z.string()).optional(),
    categories_tags: z.array(z.string()).optional(),
    labels_tags: z.array(z.string()).optional(),
    countries_tags: z.array(z.string()).optional(),
    quantity: z.string().optional(),
    product_quantity: num.optional(),
    product_quantity_unit: z.string().optional(),
    serving_size: z.string().optional(),
    nutriments: z.record(z.string(), z.unknown()).optional(),
    images: z.record(z.string(), OffImage).optional(),
    lang: z.string().optional(),
    unique_scans_n: num.optional(),
    last_modified_t: num.optional(),
    obsolete: z.union([z.string(), z.boolean(), z.number()]).optional(),
  })
  .passthrough();
export type OffProduct = z.infer<typeof OffProduct>;

export const OffSearchPage = z.object({
  count: num,
  page: num,
  page_size: num,
  products: z.array(z.unknown()),
});
export type OffSearchPage = z.infer<typeof OffSearchPage>;

/** Fields requested from the search API. Keep in sync with `OffProduct`. */
export const OFF_FIELDS = [
  'code',
  'product_name',
  'product_name_en',
  'brands',
  'brands_tags',
  'categories_tags',
  'labels_tags',
  'countries_tags',
  'quantity',
  'product_quantity',
  'product_quantity_unit',
  'serving_size',
  'nutriments',
  'images',
  'lang',
  'unique_scans_n',
  'last_modified_t',
  'obsolete',
] as const;
