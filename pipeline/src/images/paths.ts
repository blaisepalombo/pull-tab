import { join } from 'node:path';
import { DATA_DIR, OUT_DIR } from '../paths';

/** Everything image-related lives under the gitignored data folder. */
export const IMAGES_DIR = join(DATA_DIR, 'images');
export const ORIGINALS_DIR = join(IMAGES_DIR, 'original');
export const PROCESSED_DIR = join(IMAGES_DIR, 'processed');
export const MODELS_DIR = join(DATA_DIR, 'models');
export const MANIFEST_PATH = join(OUT_DIR, 'images-us.json');
export const SHEET_PATH = join(IMAGES_DIR, 'review.html');
