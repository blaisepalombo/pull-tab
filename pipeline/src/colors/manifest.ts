/** data/out/colors-us.json: can colors sampled from each drink's photo (#28). */
import type { CanColors } from './sample';

export interface SampledEntry extends CanColors {
  /** The photo the colors came from. If the drink's photo changes, these colors are stale and ignored. */
  imageUrl: string;
}

export interface ColorManifest {
  generatedAt: string;
  model: string;
  /** Drink key → sampled colors. Drinks without a usable photo are absent and fall back. */
  colors: Record<string, SampledEntry>;
  /** Drink key → why its photo wasn't sampled. */
  skipped: Record<string, string>;
}

const HEX = /^#[0-9A-F]{6}$/;

/** Parses and checks the manifest: every color must be a #RRGGBB hex value. */
export function parseColorManifest(text: string): ColorManifest {
  const m = JSON.parse(text) as ColorManifest;
  for (const [key, c] of Object.entries(m.colors ?? {})) {
    if (![c.primary, c.secondary, c.accent].every((v) => typeof v === 'string' && HEX.test(v)) || typeof c.imageUrl !== 'string') {
      throw new Error(`colors-us.json: bad entry for ${key}`);
    }
  }
  return { ...m, colors: m.colors ?? {}, skipped: m.skipped ?? {} };
}
