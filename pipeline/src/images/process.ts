/**
 * One photo through the pipeline: decode, remove the background, run the quality gate and, for a
 * passing photo, frame the can on the card template as a transparent WebP (D-10).
 */
import sharp from 'sharp';
import { CARD_TEMPLATE, place, type Template } from './framing';
import { evaluate, type GateResult } from './gate';
import { components, edgeContact, laplacianVariance, type Gray } from './mask';
import { outline, skinShare } from './outline';
import { MODEL_SIZE } from './segment';

/** Long side of the grayscale copy the sharpness check runs on, so scores compare across photo sizes. */
export const SHARPNESS_SIDE = 512;

export interface Processed {
  gate: GateResult;
  /** Card image, also made for rejected photos with a subject so the review sheet can show the cutout. */
  webp: Buffer | null;
}

export async function processPhoto(
  bytes: Buffer,
  segment: (rgb: Uint8Array) => Promise<Gray>,
  packCount = 1,
  template: Template = CARD_TEMPLATE,
): Promise<Processed> {
  // Apply EXIF orientation once, so every later step sees the photo upright as displayed.
  const upright = await sharp(bytes).rotate().removeAlpha().toColorspace('srgb').png().toBuffer();
  const { width, height } = await sharp(upright).metadata();
  if (!width || !height) throw new Error('Could not read the image size');

  const modelRgb = await sharp(upright).resize(MODEL_SIZE, MODEL_SIZE, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer();
  const mask = await segment(new Uint8Array(modelRgb));
  const parts = components(mask);

  const scale = SHARPNESS_SIDE / Math.max(width, height);
  const gw = Math.max(1, Math.round(width * scale));
  const gh = Math.max(1, Math.round(height * scale));
  const grayBytes = await sharp(upright).resize(gw, gh).greyscale().raw().toBuffer();
  const gray: Gray = { width: gw, height: gh, data: new Uint8Array(grayBytes) };
  const main = parts[0];
  const region = main
    ? { x: Math.round((main.box.x * gw) / MODEL_SIZE), y: Math.round((main.box.y * gh) / MODEL_SIZE), w: Math.round((main.box.w * gw) / MODEL_SIZE), h: Math.round((main.box.h * gh) / MODEL_SIZE) }
    : undefined;
  const sharpness = laplacianVariance(gray, region);

  // Outline and skin checks at the model's resolution, where the mask and RGB line up pixel for pixel.
  const shape = main ? outline(mask, main.box) : { protrusion: 0, protruding: [] as number[], oneSided: 0 };
  const gate = evaluate({
    width,
    height,
    components: parts,
    maskWidth: MODEL_SIZE,
    maskHeight: MODEL_SIZE,
    sharpness,
    edges: edgeContact(mask),
    protrusion: shape.protrusion,
    protrusionSkin: skinShare(new Uint8Array(modelRgb), shape.protruding),
    protrusionOneSided: shape.oneSided,
    packCount,
  });
  if (!gate.subject) return { gate, webp: null };

  // Full-size alpha from the mask, joined to the photo, then cropped and placed on the card.
  // extractChannel keeps the output single-channel: sharp would otherwise widen it to sRGB,
  // and joinChannel would read 3-byte pixels as 1-byte ones (striped, shifted cutouts).
  const alpha = await sharp(Buffer.from(mask.data), { raw: { width: MODEL_SIZE, height: MODEL_SIZE, channels: 1 } })
    .resize(width, height, { fit: 'fill', kernel: 'lanczos3' })
    .extractChannel(0)
    .raw()
    .toBuffer();
  if (alpha.length !== width * height) throw new Error(`Alpha size ${alpha.length} does not match ${width}×${height}`);
  const p = place(gate.subject, width, height, template);
  // Separate passes: inside one pipeline sharp runs extract before joinChannel and resize, which
  // would lay the full-size mask over the already-cropped photo.
  const rgba = await sharp(upright).joinChannel(alpha, { raw: { width, height, channels: 1 } }).png().toBuffer();
  const cropped = await sharp(rgba).extract({ left: p.crop.x, top: p.crop.y, width: p.crop.w, height: p.crop.h }).png().toBuffer();
  const can = await sharp(cropped).resize(p.outWidth, p.outHeight, { fit: 'fill', kernel: 'lanczos3' }).png().toBuffer();
  const webp = await sharp({ create: { width: template.width, height: template.height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: can, left: p.left, top: p.top }])
    .webp({ quality: 88, alphaQuality: 100 })
    .toBuffer();
  return { gate, webp };
}
