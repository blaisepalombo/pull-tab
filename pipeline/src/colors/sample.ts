/**
 * Can colors sampled from a photo's can region (#28). Pixels are clustered with k-means in OKLab;
 * the biggest cluster is the body (`primary`), a clearly different cluster is the band behind the
 * name (`secondary`), and the most colorful remaining cluster is the `accent`.
 * Deterministic: same pixels, same colors.
 */
import { chroma, distance, hex, oklabToRgb, rgbToOklab, type Lab } from './oklab';

export interface CanColors {
  primary: string;
  secondary: string;
  accent: string;
}

export const SAMPLE = {
  clusters: 6,
  iterations: 12,
  /** OKLab lightness of specular glare (near pure white, ~250+) and of deep shadow (near-black). Printed whites (~240) stay. */
  glareL: 0.975,
  shadowL: 0.12,
  /** Below this chroma a very light or very dark pixel counts as glare or shadow, not label color. */
  neutralChroma: 0.03,
  /**
   * Glare and shadow are small patches. When near-white or near-black pixels are more than this share
   * of the can they are part of the design (a white band, a black can) and are kept.
   */
  maxGlareShare: 0.2,
  /** OKLab distance the band must be from the body to read as a separate color. */
  minBandDistance: 0.12,
  /** Clusters under this share of the can are too small to be the band. */
  minBandShare: 0.06,
  /** At most this many pixels are clustered (evenly strided). */
  maxPixels: 20_000,
};

interface Cluster {
  center: Lab;
  share: number;
}

function isHighlight(c: Lab): boolean {
  return chroma(c) < SAMPLE.neutralChroma && (c.L > SAMPLE.glareL || c.L < SAMPLE.shadowL);
}

/** Lightness-sorted quantiles as starting centers: deterministic and spread over the range. */
function initialCenters(points: Lab[], k: number): Lab[] {
  const sorted = [...points].sort((x, y) => x.L - y.L || x.a - y.a || x.b - y.b);
  return Array.from({ length: k }, (_, i) => sorted[Math.min(sorted.length - 1, Math.floor(((i + 0.5) / k) * sorted.length))]!);
}

export function kmeans(points: Lab[], k = SAMPLE.clusters, iterations = SAMPLE.iterations): Cluster[] {
  if (points.length === 0) return [];
  let centers = initialCenters(points, Math.min(k, points.length));
  const assign = new Int32Array(points.length);
  for (let it = 0; it < iterations; it++) {
    for (let p = 0; p < points.length; p++) {
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < centers.length; c++) {
        const d = distance(points[p]!, centers[c]!);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      assign[p] = best;
    }
    const sums = centers.map(() => ({ L: 0, a: 0, b: 0, n: 0 }));
    for (let p = 0; p < points.length; p++) {
      const s = sums[assign[p]!]!;
      s.L += points[p]!.L;
      s.a += points[p]!.a;
      s.b += points[p]!.b;
      s.n++;
    }
    centers = centers.map((c, i) => {
      const s = sums[i]!;
      return s.n === 0 ? c : { L: s.L / s.n, a: s.a / s.n, b: s.b / s.n };
    });
  }
  const counts = new Array<number>(centers.length).fill(0);
  for (const a of assign) counts[a]!++;
  return centers
    .map((center, i) => ({ center, share: counts[i]! / points.length }))
    .filter((c) => c.share > 0)
    .sort((x, y) => y.share - x.share);
}

const toHex = (c: Lab) => hex(oklabToRgb(c));

/** Body, band and accent from clusters (largest first). */
export function pickColors(clusters: Cluster[]): CanColors | null {
  const body = clusters[0];
  if (!body) return null;
  const band =
    clusters.slice(1).find((c) => c.share >= SAMPLE.minBandShare && distance(c.center, body.center) >= SAMPLE.minBandDistance) ??
    // A one-color can: the band is a clearly lighter or darker shade of the body.
    { center: { ...body.center, L: body.center.L > 0.6 ? body.center.L - 0.35 : body.center.L + 0.35 }, share: 0 };
  const rest = clusters.filter((c) => c !== body && c !== band);
  const accent =
    [...rest].sort((x, y) => chroma(y.center) * Math.sqrt(y.share) - chroma(x.center) * Math.sqrt(x.share))[0] ?? band;
  return { primary: toHex(body.center), secondary: toHex(band.center), accent: toHex(accent.center) };
}

/** Interleaved RGB pixels of the can → its colors, or null when there are too few pixels. */
export function sampleColors(rgb: Uint8Array, minPixels = 200): CanColors | null {
  const total = rgb.length / 3;
  if (total < minPixels) return null;
  const stride = Math.max(1, Math.floor(total / SAMPLE.maxPixels));
  const all: Lab[] = [];
  for (let i = 0; i < total; i += stride) all.push(rgbToOklab(rgb[i * 3]!, rgb[i * 3 + 1]!, rgb[i * 3 + 2]!));
  const kept = all.filter((c) => !isHighlight(c));
  const points = all.length - kept.length <= SAMPLE.maxGlareShare * all.length ? kept : all;
  return pickColors(kmeans(points));
}
