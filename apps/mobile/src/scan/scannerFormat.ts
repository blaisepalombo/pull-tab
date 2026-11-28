import type { BarcodeFormat } from '@app/shared/gtin';

/** The barcode types the camera looks for: the retail codes printed on cans and packs (D-03). */
export const RETAIL_BARCODE_TYPES = ['ean13', 'ean8', 'upc_a', 'upc_e', 'itf14'] as const;

const FORMATS: Record<string, BarcodeFormat> = {
  ean13: 'ean13',
  ean8: 'ean8',
  upc_a: 'upc_a',
  upc_e: 'upc_e',
  itf14: 'itf14',
  // Some Android builds report the GS1 names.
  'org.gs1.ean-13': 'ean13',
  'org.gs1.ean-8': 'ean8',
  'org.gs1.upc-e': 'upc_e',
  'org.gs1.itf14': 'itf14',
};

/**
 * The scanner's reported type as a GTIN format, so `gtinCandidates` reads an 8-digit code the
 * right way. Null for anything that isn't a retail barcode (a QR code on the can, say).
 */
export function scannerFormat(type: string): BarcodeFormat | null {
  return FORMATS[type.toLowerCase()] ?? null;
}
