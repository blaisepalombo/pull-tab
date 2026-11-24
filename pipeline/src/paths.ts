import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const PIPELINE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = join(PIPELINE_DIR, 'data');
export const RAW_DIR = join(DATA_DIR, 'raw');
export const OUT_DIR = join(DATA_DIR, 'out');
export const REPORT_PATH = join(PIPELINE_DIR, '..', 'docs', 'catalog-report.md');

/** The OFF category the catalog comes from. */
export const CATEGORY = 'en:energy-drinks';
/**
 * Close variants of the category, checked for products OFF didn't also file under
 * `en:energy-drinks`. Most are empty today; each costs one request.
 */
export const VARIANT_CATEGORIES = [
  'en:energy-drink-with-sugar',
  'en:energy-drink-without-sugar-and-with-artificial-sweeteners',
  'en:energy-drink',
  'en:energy-shots',
  'en:sugar-free-energy-drinks',
];
