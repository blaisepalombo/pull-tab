import type { RegionCode } from '@app/shared/types';

/** US fluid ounce (D-31). Storage and the API stay in ml; this is display only. */
export const ML_PER_FL_OZ = 29.5735;

/** Common US can sizes. A conversion within SNAP_OZ of one shows that size. */
export const US_CAN_OZ = [8.4, 12, 15.5, 16, 19.2, 24] as const;
const SNAP_OZ = 0.2;

export const SIZE_NOT_LISTED = 'Size not listed';

/** Regions that read sizes in fluid ounces. */
const FL_OZ_REGIONS: readonly RegionCode[] = ['US'];

function oneDecimal(n: number): string {
  // 12.0 → "12", 8.45 → "8.5".
  return String(Math.round(n * 10) / 10);
}

/** ml → fl oz, snapped to a standard can size when close (355 ml → 12, 250 ml → 8.4). */
export function mlToFlOz(ml: number): number {
  const oz = ml / ML_PER_FL_OZ;
  const can = US_CAN_OZ.find((c) => Math.abs(c - oz) <= SNAP_OZ);
  return can ?? Math.round(oz * 10) / 10;
}

function unitFor(region: RegionCode): 'fl oz' | 'ml' {
  return FL_OZ_REGIONS.includes(region) ? 'fl oz' : 'ml';
}

/** One size for display: "12 fl oz", "250 ml", or "Size not listed" when it's unknown (D-30). */
export function formatSize(ml: number | null, region: RegionCode): string {
  if (ml === null || !Number.isFinite(ml) || ml <= 0) return SIZE_NOT_LISTED;
  const unit = unitFor(region);
  return `${oneDecimal(unit === 'fl oz' ? mlToFlOz(ml) : ml)} ${unit}`;
}

/**
 * A drink's sizes on one line, smallest first, unit once at the end: "12 · 16 fl oz".
 * Unknown sizes are never guessed (D-30): all unknown reads "Size not listed"; some
 * unknown adds "size not listed" after the known ones.
 */
export function formatSizes(sizesMl: readonly (number | null)[], region: RegionCode): string {
  const unit = unitFor(region);
  const known = sizesMl.filter((v): v is number => v !== null && Number.isFinite(v) && v > 0);
  if (known.length === 0) return SIZE_NOT_LISTED;
  const shown = [...new Set(known.map((ml) => (unit === 'fl oz' ? mlToFlOz(ml) : ml)))].sort((a, b) => a - b);
  const line = `${shown.map(oneDecimal).join(' · ')} ${unit}`;
  return known.length < sizesMl.length ? `${line} · size not listed` : line;
}
