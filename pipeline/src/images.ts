/**
 * Front image selection with D-07 provenance. Only Open Food Facts URLs and credits
 * are recorded here; nothing is downloaded, and no brand or retailer image is ever used.
 */
import type { OffProduct } from './off/schema';
import type { PipelineImage } from './types';

export const OFF_IMAGE_LICENSE = 'CC-BY-SA-3.0';
const IMAGE_HOST = 'https://images.openfoodfacts.org/images/products';
const PRODUCT_PAGE = 'https://world.openfoodfacts.org/product';
/** Shortest side, in px, below which a photo can't fill a card. The real quality gate comes later (D-10). */
export const MIN_USABLE_SIDE_PX = 400;

/** OFF's image folder: numeric codes padded to 13 digits, then split 3/3/3/rest. */
export function imageFolder(code: string): string {
  const padded = /^\d+$/.test(code) && code.length < 13 ? code.padStart(13, '0') : code;
  const m = /^(.{3})(.{3})(.{3})(.+)$/.exec(padded);
  return m ? `${m[1]}/${m[2]}/${m[3]}/${m[4]}` : padded;
}

function frontKey(images: NonNullable<OffProduct['images']>, lang: string | undefined): string | null {
  if (images.front_en) return 'front_en';
  if (lang && images[`front_${lang}`]) return `front_${lang}`;
  return Object.keys(images).find((k) => k.startsWith('front_')) ?? null;
}

/** The selected front image with its uploader as author, or null when there is no credited front image. */
export function selectFrontImage(product: OffProduct): PipelineImage | null {
  const images = product.images;
  if (!images) return null;
  const key = frontKey(images, product.lang);
  if (key === null) return null;
  const selected = images[key];
  if (!selected?.imgid || !selected.rev) return null;
  const uploaded = images[selected.imgid];
  const author = uploaded?.uploader;
  if (!author) return null;
  // The URL is the selected (cropped) image, so its size is what a card would show.
  const full = selected.sizes?.full ?? uploaded.sizes?.full;
  return {
    url: `${IMAGE_HOST}/${imageFolder(product.code)}/${key}.${selected.rev}.full.jpg`,
    source: 'openfoodfacts',
    author,
    license: OFF_IMAGE_LICENSE,
    sourceUrl: `${PRODUCT_PAGE}/${product.code}`,
    quality: null,
    width: full?.w ?? 0,
    height: full?.h ?? 0,
  };
}

export function isUsableImage(image: PipelineImage | null): boolean {
  return image !== null && Math.min(image.width, image.height) >= MIN_USABLE_SIDE_PX;
}
