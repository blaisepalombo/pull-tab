import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { CARD_TEMPLATE } from '../src/images/framing';
import { components, type Gray } from '../src/images/mask';
import { outline } from '../src/images/outline';
import { processPhoto } from '../src/images/process';
import { MODEL_SIZE } from '../src/images/segment';

/** A 600 × 900 photo: grey background, a red "can" at x 200-399, y 150-749, with a blue stripe on its left half. */
async function photo(): Promise<Buffer> {
  const can = await sharp({ create: { width: 200, height: 600, channels: 3, background: '#d02020' } })
    .composite([{ input: await sharp({ create: { width: 100, height: 600, channels: 3, background: '#2040d0' } }).png().toBuffer(), left: 0, top: 0 }])
    .png()
    .toBuffer();
  return sharp({ create: { width: 600, height: 900, channels: 3, background: '#808080' } })
    .composite([{ input: can, left: 200, top: 150 }])
    .jpeg({ quality: 95 })
    .toBuffer();
}

/** Stands in for IS-Net: marks exactly the can's rectangle, scaled to the model's square input. */
async function fakeSegment(): Promise<Gray> {
  const data = new Uint8Array(MODEL_SIZE * MODEL_SIZE);
  const x0 = Math.round((200 / 600) * MODEL_SIZE);
  const x1 = Math.round((400 / 600) * MODEL_SIZE);
  const y0 = Math.round((150 / 900) * MODEL_SIZE);
  const y1 = Math.round((750 / 900) * MODEL_SIZE);
  for (let y = y0; y < y1; y++) data.fill(255, y * MODEL_SIZE + x0, y * MODEL_SIZE + x1);
  return { width: MODEL_SIZE, height: MODEL_SIZE, data };
}

async function pixel(webp: Buffer, x: number, y: number): Promise<number[]> {
  const { data, info } = await sharp(webp).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * 4;
  return [...data.subarray(i, i + 4)];
}

describe('processPhoto', () => {
  it('cuts the can out where the mask says and frames it on the card template', async () => {
    const { gate, webp } = await processPhoto(await photo(), fakeSegment);
    expect(gate.subject).not.toBeNull();
    expect(webp).not.toBeNull();
    const meta = await sharp(webp!).metadata();
    expect([meta.width, meta.height, meta.hasAlpha]).toEqual([CARD_TEMPLATE.width, CARD_TEMPLATE.height, true]);

    // The can is 600 px tall in the photo and 780 px on the card: 200 px wide becomes 260, centered.
    const canTop = CARD_TEMPLATE.height - CARD_TEMPLATE.bottomMargin - CARD_TEMPLATE.canHeight;
    const midY = canTop + CARD_TEMPLATE.canHeight / 2;
    const [r, g, b, a] = await pixel(webp!, 300 + 65, midY); // right half: red
    expect(a).toBeGreaterThan(240);
    expect(r).toBeGreaterThan(150);
    expect(b).toBeLessThan(90);
    const [r2, , b2, a2] = await pixel(webp!, 300 - 65, midY); // left half: blue stripe, not shifted
    expect(a2).toBeGreaterThan(240);
    expect(b2).toBeGreaterThan(150);
    expect(r2).toBeLessThan(90);

    expect((await pixel(webp!, 20, 20))[3]).toBe(0); // canvas corner: transparent
    expect((await pixel(webp!, 300, canTop - 20))[3]).toBe(0); // above the can: transparent
  });

  it('straightens a slightly leaning can', async () => {
    // A 200 × 600 red can leaning so its bottom is 48 px right of its top (lean 0.08, ~4.6°).
    const lean = 0.08;
    const raw = Buffer.alloc(600 * 900 * 3, 128);
    const inCan = (x: number, y: number) => y >= 150 && y < 750 && x >= 200 + lean * (y - 150) && x < 400 + lean * (y - 150);
    for (let y = 0; y < 900; y++) for (let x = 0; x < 600; x++) if (inCan(x, y)) raw.set([208, 32, 32], (y * 600 + x) * 3);
    const leaning = await sharp(raw, { raw: { width: 600, height: 900, channels: 3 } }).png().toBuffer();
    const segment = async (): Promise<Gray> => {
      const data = new Uint8Array(MODEL_SIZE * MODEL_SIZE);
      for (let y = 0; y < MODEL_SIZE; y++) {
        for (let x = 0; x < MODEL_SIZE; x++) if (inCan((x * 600) / MODEL_SIZE, (y * 900) / MODEL_SIZE)) data[y * MODEL_SIZE + x] = 255;
      }
      return { width: MODEL_SIZE, height: MODEL_SIZE, data };
    };
    const { gate, webp } = await processPhoto(leaning, segment);
    expect(gate.metrics!.tilt).toBeGreaterThan(0.05);
    expect(gate.reasons).not.toContain('not_upright');

    const { data, info } = await sharp(webp!).extractChannel(3).raw().toBuffer({ resolveWithObject: true });
    const alpha: Gray = { width: info.width, height: info.height, data: new Uint8Array(data) };
    const main = components(alpha)[0]!;
    expect(outline(alpha, main.box).tilt).toBeLessThan(0.02);
    expect(main.box.h).toBeGreaterThanOrEqual(CARD_TEMPLATE.canHeight - 2);
  });

  it('reports no card when the mask is empty', async () => {
    const empty = async (): Promise<Gray> => ({ width: MODEL_SIZE, height: MODEL_SIZE, data: new Uint8Array(MODEL_SIZE * MODEL_SIZE) });
    const { gate, webp } = await processPhoto(await photo(), empty);
    expect(gate.reasons).toEqual(['no_subject']);
    expect(webp).toBeNull();
  });
});
