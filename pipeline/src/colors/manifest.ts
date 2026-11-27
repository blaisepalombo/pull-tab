/** data/out/colors-us.json: can colors sampled from each drink's photo (#28). */
import type { CanColors } from './sample';

export interface ColorManifest {
  generatedAt: string;
  model: string;
  /** Drink key → sampled colors. Drinks without a usable photo are absent and fall back. */
  colors: Record<string, CanColors>;
  /** Drink key → why sampling failed (no photo cached, no can found). */
  skipped: Record<string, string>;
}
