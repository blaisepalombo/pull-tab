/**
 * Before/after sheet for #28: each drink's photo next to a flat can in the old brand palette and
 * in the new colors. A local review image only (data/colors-preview.png); not app UI.
 * Usage: npm run colors:sample -w pipeline && npm run colors:preview -w pipeline [-- 40]
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import type { ColorManifest } from '../colors/manifest';
import { cachePath } from '../images/download';
import { ORIGINALS_DIR } from '../images/paths';
import { drinkColors, placeholderColors, type CanColors } from '../load/colors';
import { DATA_DIR, OUT_DIR } from '../paths';
import type { Catalog } from '../types';

const count = Number(process.argv[2] ?? 40);
const TILE_H = 180;
const CAN_W = 70;
const COLS = 4;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A flat can: body, a band behind the name, a thin accent stripe. */
function canSvg(c: CanColors, label: string): Buffer {
  const w = CAN_W;
  const h = TILE_H;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <rect x="6" y="12" width="${w - 12}" height="${h - 34}" rx="10" fill="${c.primary}" stroke="#999" stroke-width="1"/>
  <rect x="6" y="${h / 2 - 22}" width="${w - 12}" height="34" fill="${c.secondary}"/>
  <rect x="6" y="${h / 2 + 18}" width="${w - 12}" height="6" fill="${c.accent}"/>
  <text x="${w / 2}" y="${h - 6}" font-family="Arial" font-size="11" text-anchor="middle" fill="#333">${esc(label)}</text>
</svg>`);
}

function labelSvg(text: string, width: number): Buffer {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="16"><text x="2" y="12" font-family="Arial" font-size="11" fill="#222">${esc(text)}</text></svg>`,
  );
}

const catalog = JSON.parse(await readFile(join(OUT_DIR, 'catalog-us.json'), 'utf8')) as Catalog;
const manifest = JSON.parse(await readFile(join(OUT_DIR, 'colors-us.json'), 'utf8')) as ColorManifest;
const brandName = new Map(catalog.brands.map((b) => [b.key, b.name]));
const withPhoto = catalog.drinks.filter((d) => d.image !== null && manifest.colors[d.key]);
const step = Math.max(1, Math.floor(withPhoto.length / count));
const picked = withPhoto.filter((_, i) => i % step === 0).slice(0, count);

const cellW = 120 + 2 * CAN_W + 30;
const cellH = TILE_H + 22;
const layers: OverlayOptions[] = [];
for (const [i, d] of picked.entries()) {
  const left = (i % COLS) * cellW;
  const top = Math.floor(i / COLS) * cellH;
  const photo = await sharp(await readFile(cachePath(ORIGINALS_DIR, d.image!.url)))
    .rotate()
    .resize(120, TILE_H, { fit: 'contain', background: '#ffffff' })
    .png()
    .toBuffer();
  layers.push(
    { input: photo, left, top },
    { input: canSvg(placeholderColors(d), 'before'), left: left + 124, top },
    { input: canSvg(drinkColors(d, manifest.colors), 'after'), left: left + 124 + CAN_W + 4, top },
    { input: labelSvg(`${brandName.get(d.brandKey) ?? d.brandKey} ${d.flavor}`.slice(0, 38), cellW - 8), left, top: top + TILE_H + 2 },
  );
}
const rows = Math.ceil(picked.length / COLS);
const out = join(DATA_DIR, 'colors-preview.png');
await sharp({ create: { width: COLS * cellW, height: rows * cellH, channels: 3, background: '#ffffff' } })
  .composite(layers)
  .png()
  .toFile(out);
console.log(`Wrote ${out} (${picked.length} drinks).`);
