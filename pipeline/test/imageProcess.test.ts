import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { CARD_TEMPLATE } from '../src/images/framing';
import type { Gray } from '../src/images/mask';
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

  it('reports no card when the mask is empty', async () => {
    const empty = async (): Promise<Gray> => ({ width: MODEL_SIZE, height: MODEL_SIZE, data: new Uint8Array(MODEL_SIZE * MODEL_SIZE) });
    const { gate, webp } = await processPhoto(await photo(), empty);
    expect(gate.reasons).toEqual(['no_subject']);
    expect(webp).toBeNull();
  });
});
