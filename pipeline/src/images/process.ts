/**
 * One photo through the pipeline: decode, remove the background, run the quality gate and, for a
 * passing photo, frame the can on the card template as a transparent WebP (D-10).
 */
import sharp from 'sharp';
import { CARD_TEMPLATE, place, type Template } from './framing';
import { evaluate, type GateResult } from './gate';
import { components, edgeContact, laplacianVariance, mainComponentMask, type Box, type Gray } from './mask';
import { appearance } from './appearance';
import { outline, skinShare } from './outline';
import { MODEL_SIZE } from './segment';

/** Long side of the grayscale copy the sharpness check runs on, so scores compare across photo sizes. */
export const SHARPNESS_SIDE = 512;

/** Leans below this (dx per dy, ~0.6°) are left alone: rotating would only soften the image. */
export const MIN_DESKEW_LEAN = 0.01;

/**
 * Clockwise rotation in degrees that makes a can with this lean upright. In image coordinates
 * (y down) a side running x = a + lean·y turns vertical after rotating clockwise by atan(lean).
 */
export function deskewAngle(lean: number): number {
  return Math.abs(lean) < MIN_DESKEW_LEAN ? 0 : (Math.atan(lean) * 180) / Math.PI;
}

/** Bounding box of the opaque (alpha ≥ 128) pixels of a PNG, with the image size. */
async function alphaBox(png: Buffer): Promise<{ box: Box; width: number; height: number } | null> {
  const { data, info } = await sharp(png).extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  let minX = info.width;
  let minY = info.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[y * info.width + x]! < 128) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return null;
  return { box: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 }, width: info.width, height: info.height };
}

/** What the catalog says about the photo's product. */
export interface ProductFacts {
  packCount: number;
  notACan: boolean;
}

export interface Processed {
  gate: GateResult;
  /** Card image, also made for rejected photos with a subject so the review sheet can show the cutout. */
  webp: Buffer | null;
}

export async function processPhoto(
  bytes: Buffer,
  segment: (rgb: Uint8Array) => Promise<Gray>,
  product: ProductFacts = { packCount: 1, notACan: false },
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

  // Edge, outline and skin checks, and the cutout itself, use only the main component, at the
  // model's resolution where the mask and RGB line up pixel for pixel.
  const can = mainComponentMask(mask);
  const rgb = new Uint8Array(modelRgb);
  const shape = main ? outline(can, main.box) : { bodyWidth: 0, protrusion: 0, protruding: [] as number[], oneSided: 0, tilt: 0, lean: 0, caps: [] as number[], capOffset: 0 };
  const look = main ? appearance(rgb, can) : { textDensity: 0, saturation: 0, lumaRange: 0 };
  // The mask is the photo squashed to a square, so a lean measured on it is scaled by height ÷ width.
  const lean = shape.lean * (width / height);
  const gate = evaluate({
    width,
    height,
    components: parts,
    maskWidth: MODEL_SIZE,
    maskHeight: MODEL_SIZE,
    sharpness,
    edges: edgeContact(can),
    protrusion: shape.protrusion,
    protrusionSkin: skinShare(rgb, shape.protruding),
    protrusionOneSided: shape.oneSided,
    tilt: Math.abs(lean),
    capSkin: skinShare(rgb, shape.caps),
    capOffset: shape.capOffset,
    packCount: product.packCount,
    bodyWidth: shape.bodyWidth,
    ...look,
    notACan: product.notACan,
  });
  if (!gate.subject) return { gate, webp: null };

  // Full-size alpha from the main component, joined to the photo, then cropped and placed on the card.
  // extractChannel keeps the output single-channel: sharp would otherwise widen it to sRGB,
  // and joinChannel would read 3-byte pixels as 1-byte ones (striped, shifted cutouts).
  const alpha = await sharp(Buffer.from(can.data), { raw: { width: MODEL_SIZE, height: MODEL_SIZE, channels: 1 } })
    .resize(width, height, { fit: 'fill', kernel: 'lanczos3' })
    .extractChannel(0)
    .raw()
    .toBuffer();
  if (alpha.length !== width * height) throw new Error(`Alpha size ${alpha.length} does not match ${width}×${height}`);
  // Separate passes: inside one pipeline sharp runs extract before joinChannel and resize, which
  // would lay the full-size mask over the already-cropped photo.
  let rgba = await sharp(upright).joinChannel(alpha, { raw: { width, height, channels: 1 } }).png().toBuffer();
  let subject = gate.subject;
  let frameW = width;
  let frameH = height;
  const angle = deskewAngle(lean);
  if (angle !== 0) {
    // Straighten a slightly leaning can, then find it again in the rotated (larger) frame.
    rgba = await sharp(rgba).rotate(angle, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    const rotated = await alphaBox(rgba);
    if (!rotated) return { gate, webp: null };
    ({ box: subject, width: frameW, height: frameH } = rotated);
  }
  const p = place(subject, frameW, frameH, template);
  const cropped = await sharp(rgba).extract({ left: p.crop.x, top: p.crop.y, width: p.crop.w, height: p.crop.h }).png().toBuffer();
  const sized = await sharp(cropped).resize(p.outWidth, p.outHeight, { fit: 'fill', kernel: 'lanczos3' }).png().toBuffer();
  const webp = await sharp({ create: { width: template.width, height: template.height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: sized, left: p.left, top: p.top }])
    .webp({ quality: 88, alphaQuality: 100 })
    .toBuffer();
  return { gate, webp };
}
