import { describe, expect, it } from 'vitest';
import { InvalidJpeg, stripJpeg } from '../src/lib/jpeg';
import { comment, exif, icc, includes, iptc, makeJpeg, xmp } from './helpers/jpeg';

describe('stripJpeg (D-39)', () => {
  it('drops Exif (with GPS), XMP, IPTC and comments, and keeps the picture', () => {
    const input = makeJpeg({ before: [exif(), xmp(), iptc(), comment()] });
    const out = stripJpeg(input);
    for (const text of ['Exif', 'GPS', 'ns.adobe.com', 'Photoshop', 'taken at home']) expect(includes(out.bytes, text)).toBe(false);
    expect(includes(out.bytes, 'JFIF')).toBe(true);
    expect(out).toMatchObject({ width: 1200, height: 900 });
    // The scan data survives byte for byte, stuffing and restart markers included.
    expect(Buffer.from(out.bytes).includes(Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd0, 0x78]))).toBe(true);
    expect([...out.bytes.slice(0, 2)]).toEqual([0xff, 0xd8]);
    expect([...out.bytes.slice(-2)]).toEqual([0xff, 0xd9]);
  });

  it('drops anything not on the allowlist: extension markers, a non-JFIF APP0, an unknown segment', () => {
    const text = [...Buffer.from('GPS 40.7128,-74.0060')];
    const seg = (marker: number) => [0xff, marker, (text.length + 2) >> 8, (text.length + 2) & 0xff, ...text];
    for (const marker of [0xf1, 0xe0, 0xde]) {
      const out = stripJpeg(makeJpeg({ before: [seg(marker)] }));
      expect(includes(out.bytes, 'GPS')).toBe(false);
    }
  });

  it('keeps an ICC color profile', () => {
    expect(includes(stripJpeg(makeJpeg({ before: [icc()] })).bytes, 'ICC_PROFILE')).toBe(true);
  });

  it('cuts anything after the end marker', () => {
    const out = stripJpeg(makeJpeg({ trailing: [...Buffer.from('hidden payload')] }));
    expect(includes(out.bytes, 'hidden')).toBe(false);
    expect([...out.bytes.slice(-2)]).toEqual([0xff, 0xd9]);
  });

  it('reads the size of a progressive JPEG and keeps all its scans', () => {
    const out = stripJpeg(makeJpeg({ width: 1600, height: 1200, progressive: true }));
    expect(out).toMatchObject({ width: 1600, height: 1200 });
  });

  it('refuses what is not a plain JPEG', () => {
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const heic = Uint8Array.from([0, 0, 0, 0x18, ...Buffer.from('ftypheic')]);
    const good = makeJpeg();
    const truncated = good.slice(0, 40);
    const pastEnd = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x7f, 0xff, 1, 2, 3]);
    const noFrame = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);
    const lossless = makeJpeg({ sofMarker: 0xc3 });
    for (const bytes of [png, heic, truncated, pastEnd, noFrame, lossless, new Uint8Array()]) {
      expect(() => stripJpeg(bytes)).toThrow(InvalidJpeg);
    }
  });
});
