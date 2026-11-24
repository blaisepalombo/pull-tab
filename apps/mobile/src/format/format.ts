const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] as const;

/** 412 → "No.0412". Numbers past 9999 keep all their digits. */
export function formatCatalogNumber(n: number): string {
  return `No.${String(n).padStart(4, '0')}`;
}

/** ISO date → "14 NOV 2026" in the device's local calendar day. */
export function formatStampDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** 26.666 → "26.7%". 0 of 0 is 0%. */
export function formatPercent(part: number, whole: number): string {
  if (whole <= 0) return '0%';
  const pct = Math.round((part / whole) * 1000) / 10;
  return `${pct}%`;
}

/** Relative time for the feed: "now", "5 min", "3 h", "2 d", then a date. */
export function formatAgo(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} d`;
  return formatStampDate(iso);
}

/** Joins distinct values with a middle dot: [355, 473] → "355 ml · 473 ml". */
export function joinValues(values: readonly number[], unit: string): string {
  return [...new Set(values)].sort((a, b) => a - b).map((v) => `${v} ${unit}`).join(' · ');
}
