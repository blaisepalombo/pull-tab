/**
 * Colors from a drink's own photo (#28): the IS-Net cutout (#7) picks out the can, then its pixels
 * are clustered (see `sample.ts`). Works on photos the quality gate rejected too: a hand or a clipped
 * edge doesn't change what color the can is.
 */
import sharp from 'sharp';
import { mainComponentMask, type Gray } from '../images/mask';
import { MODEL_SIZE } from '../images/segment';
import { sampleColors, type CanColors } from './sample';

/** Mask value from which a pixel is surely can, not the blended edge between can and background. */
export const CAN_PIXEL = 220;

/** RGB of the can pixels: those the main mask component marks as surely can. */
export function canPixels(rgb: Uint8Array, mask: Gray, threshold = CAN_PIXEL): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < mask.data.length; i++) {
    if (mask.data[i]! >= threshold) out.push(rgb[i * 3]!, rgb[i * 3 + 1]!, rgb[i * 3 + 2]!);
  }
  return Uint8Array.from(out);
}

export async function colorsFromPhoto(bytes: Buffer, segment: (rgb: Uint8Array) => Promise<Gray>): Promise<CanColors | null> {
  const rgb = new Uint8Array(
    await sharp(bytes).rotate().removeAlpha().toColorspace('srgb').resize(MODEL_SIZE, MODEL_SIZE, { fit: 'fill' }).raw().toBuffer(),
  );
  const can = mainComponentMask(await segment(rgb));
  return sampleColors(canPixels(rgb, can));
}
