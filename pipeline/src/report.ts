/**
 * Renders the numbers half of docs/catalog-report.md. The generated block sits
 * between markers so the hand-written analysis around it survives reruns.
 */
import type { ScopeStats } from './stats';

export const START = '<!-- generated:start (npm run build-catalog -w pipeline) -->';
export const END = '<!-- generated:end -->';

export const TARGET_DRINKS = 530;
export const TARGET_BRANDS = 48;

export interface Coverage {
  fetchedAt: string;
  /** Products OFF reports in en:energy-drinks worldwide. */
  globalCategoryCount: number;
  /** Products OFF reports in en:energy-drinks for the US, and how many were fetched. */
  usCount: number;
  usFetched: number;
}

const NOT_COLLECTED = 'not yet collected';

const fmt = (n: number) => n.toLocaleString('en-US');
const pctCell = (n: number) => `${n}%`;

function table(headers: string[], rows: (string | number)[][]): string {
  const line = (cells: (string | number)[]) => `| ${cells.join(' | ')} |`;
  return [line(headers), line(headers.map(() => '---')), ...rows.map(line)].join('\n');
}

function summary(all: ScopeStats | null, us: ScopeStats): string {
  const row = (label: string, get: (s: ScopeStats) => string | number) => [label, all ? get(all) : NOT_COLLECTED, get(us)];
  return table(
    ['', 'All regions', us.label],
    [
      row('OFF products read', (s) => fmt(s.offProducts)),
      row('Drinks (brand + flavor, sugar-free separate)', (s) => fmt(s.drinks)),
      row('Brands', (s) => fmt(s.brands)),
      row('Barcodes (GTIN-14 variants)', (s) => fmt(s.barcodes)),
      row('Multipack barcodes', (s) => fmt(s.multipackBarcodes)),
      row('Sugar-free drinks', (s) => fmt(s.sugarFreeDrinks)),
      row('Drinks with caffeine data', (s) => pctCell(s.pct.drinksWithCaffeine)),
      row('Drinks with sugar data', (s) => pctCell(s.pct.drinksWithSugar)),
      row('Drinks with any credited front image', (s) => pctCell(s.pct.drinksWithAnyFrontImage)),
      row('Drinks with a usable front image (≥ 400 px short side)', (s) => pctCell(s.pct.drinksWithUsableImage)),
      row('Drinks with caffeine data and a usable image', (s) => pctCell(s.pct.drinksLaunchReady)),
      row('Barcodes with a parsed can size', (s) => pctCell(s.pct.barcodesWithSize)),
      row('Brands with 3+ drinks', (s) => fmt(s.brandsWithThreePlusDrinks)),
      row('Brands with a single barcode', (s) => fmt(s.singleBarcodeBrands)),
      row('Ambiguous 8-digit codes (kept aside)', (s) => fmt(s.ambiguous)),
      row('Set aside: bad or unusable barcode', (s) =>
        fmt(Object.entries(s.rejected).filter(([k]) => !['no_brand', 'no_name', 'not_energy_drink'].includes(k)).reduce((a, [, v]) => a + v, 0)),
      ),
      row('Set aside: not an energy drink (sports drinks, waters, shakes, bars)', (s) => fmt(s.rejected['not_energy_drink'] ?? 0)),
      row('Set aside: no brand', (s) => fmt(s.rejected['no_brand'] ?? 0)),
      row('Set aside: no product name', (s) => fmt(s.rejected['no_name'] ?? 0)),
    ],
  );
}

function target(us: ScopeStats): string {
  const drinksOk = us.drinks > TARGET_DRINKS;
  const brandsOk = us.brands > TARGET_BRANDS;
  return [
    table(
      ['Target', 'Goal', 'US now', 'Result'],
      [
        ['Drinks', `> ${TARGET_DRINKS}`, fmt(us.drinks), drinksOk ? 'beaten' : `short by ${TARGET_DRINKS - us.drinks + 1}`],
        ['Brands', `> ${TARGET_BRANDS}`, fmt(us.brands), brandsOk ? 'beaten' : `short by ${TARGET_BRANDS - us.brands + 1}`],
      ],
    ),
  ].join('\n');
}

function brands(s: ScopeStats): string {
  return table(['#', 'Brand', 'Drinks', 'Barcodes'], s.topBrands.map((b, i) => [i + 1, b.name, b.drinks, b.barcodes]));
}

function list(items: string[], max = 12): string {
  if (items.length === 0) return '_None found._';
  const shown = items.slice(0, max).map((i) => `- ${i}`);
  if (items.length > max) shown.push(`- …and ${items.length - max} more`);
  return shown.join('\n');
}

function problems(s: ScopeStats): string {
  const p = s.problems;
  return [
    `**Near-duplicate flavors** within one brand (1-2 letters apart; likely typos split into two drinks): ${p.nearDuplicates.length}`,
    list(p.nearDuplicates.map((d) => `${d.brandKey}: "${d.a}" vs "${d.b}"`)),
    '',
    `**Caffeine disagrees by more than 2x across a drink's barcodes** (probably two drinks grouped as one, or a data error): ${p.caffeineSpread.length}`,
    list(p.caffeineSpread.map((e) => `${e.brand}: ${e.text}`)),
    '',
    `**Name says sugar-free but sugar > 2 g/100 ml:** ${p.sugarFreeConflicts.length}`,
    list(p.sugarFreeConflicts.map((e) => `${e.brand}: ${e.text}`), 8),
    '',
    `**"Original" drinks with 4+ barcodes** (the flavor fell back to "Original" because the name had nothing left after removing the brand; these may hide several flavors): ${p.originalCatchAll.length}`,
    list(p.originalCatchAll.map((e) => `${e.brand}: ${e.text}`), 8),
    '',
    `**Other data problems:** ${fmt(p.caffeineImplausible)} barcodes had an implausible caffeine value (dropped), ${fmt(p.unknownSize)} have no parseable size, ${fmt(p.oddSizes)} have a size under 100 ml or over 1 l (shots, powders or bulk bottles).`,
  ].join('\n');
}

function tags(s: ScopeStats): string {
  const share = (n: number) => pctCell(Math.round((n / Math.max(1, s.drinks)) * 1000) / 10);
  return [
    table(
      ['Tag', 'Drinks', 'Share', 'From'],
      [
        ['Discontinued', s.tags.discontinued, share(s.tags.discontinued), 'every barcode marked obsolete in OFF'],
        ['Limited edition', s.tags.limitedEdition, share(s.tags.limitedEdition), '"limited edition" / "limited release" in the name or labels'],
      ],
    ),
    '',
    'There are no rarity tiers: they were guesses (D-33). A real "share of collectors" figure comes later, once there are users.',
  ].join('\n');
}

export function renderGenerated(all: ScopeStats | null, us: ScopeStats, coverage: Coverage): string {
  const globalNote =
    all === null
      ? `Global numbers are ${NOT_COLLECTED}: OFF reports ${fmt(coverage.globalCategoryCount)} products worldwide, and the throttled search API hasn't returned them all yet.`
      : `OFF reports ${fmt(coverage.globalCategoryCount)} products worldwide.`;
  return [
    START,
    `_Generated from the Open Food Facts search API (D-28), data fetched ${coverage.fetchedAt.slice(0, 10)}. US: OFF reports ${fmt(coverage.usCount)} products in \`en:energy-drinks\` and all ${fmt(coverage.usFetched)} were read. ${globalNote}_`,
    '',
    '### Summary',
    summary(all, us),
    '',
    '### Launch target (US)',
    target(us),
    '',
    '### Top US brands by drink count',
    brands(us),
    '',
    ...(all === null ? [] : ['### Top brands, all regions', brands(all), '']),
    '### Duplicates and grouping problems (US)',
    problems(us),
    '',
    '### Factual tags (US)',
    tags(us),
    '',
    '### Who took the front images (US drinks)',
    table(['OFF uploader', 'Drinks'], us.imageUploaders.map((u) => [u.name, u.drinks])),
    END,
  ].join('\n');
}

/** Replaces the generated block in an existing report, or wraps it in a minimal one. */
export function mergeReport(existing: string | null, generated: string): string {
  if (existing !== null) {
    const start = existing.indexOf(START);
    const end = existing.indexOf(END);
    if (start !== -1 && end > start) return existing.slice(0, start) + generated + existing.slice(end + END.length);
  }
  return `# Catalog test import report (D-13)\n\n## Numbers\n\n${generated}\n`;
}
