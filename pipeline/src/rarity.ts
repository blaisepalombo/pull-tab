/**
 * First-pass rarity from data (D-09). This is the data pass only: every result is
 * `verified: false` until the two independent review passes have run.
 *
 * Signals: discontinued status, "limited/seasonal/edition" wording, how many
 * countries and barcodes the drink has, and OFF unique scans as rough popularity.
 * "Regional" (sold in only part of a region) can't be told from OFF data, so it is
 * never assigned here; drinks that might be regional are flagged for review instead.
 */
import type { DrinkGroup } from './group';
import type { RarityResult } from './types';

export interface RarityThresholds {
  /** Median unique scans per drink in the set being rated. */
  scansMedian: number;
  /** 80th percentile of unique scans per drink. */
  scansP80: number;
}

export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[i]!;
}

export function thresholdsFor(groups: DrinkGroup[]): RarityThresholds {
  const scans = groups.map(totalScans).sort((a, b) => a - b);
  return { scansMedian: percentile(scans, 0.5), scansP80: percentile(scans, 0.8) };
}

function totalScans(g: DrinkGroup): number {
  return g.records.reduce((sum, r) => sum + r.uniqueScans, 0);
}

export function firstPassRarity(g: DrinkGroup, t: RarityThresholds): RarityResult {
  if (g.records.every((r) => r.obsolete)) {
    return { tier: 'discontinued', reasons: ['every barcode is marked obsolete in OFF'], nearBoundary: false, verified: false };
  }
  if (g.records.some((r) => r.limitedSignal)) {
    return { tier: 'limited', reasons: ['name or labels say limited, seasonal or edition'], nearBoundary: true, verified: false };
  }

  const countries = Math.max(...g.records.map((r) => r.countryCount));
  const barcodes = g.records.length;
  const scans = totalScans(g);
  const reasons: string[] = [];
  let points = 0;
  if (countries >= 3) {
    points++;
    reasons.push(`sold in ${countries} countries`);
  }
  if (barcodes >= 2) {
    points++;
    reasons.push(`${barcodes} barcodes`);
  }
  if (scans >= t.scansMedian && scans > 0) {
    points++;
    reasons.push(`${scans} OFF scans (≥ median ${t.scansMedian})`);
  }
  if (scans >= t.scansP80 && scans > 0) {
    points++;
    reasons.push(`top 20% by OFF scans`);
  }
  if (reasons.length === 0) reasons.push('one barcode, few countries, few scans');
  return { tier: points >= 2 ? 'common' : 'uncommon', reasons, nearBoundary: points === 1 || points === 2, verified: false };
}
