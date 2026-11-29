/**
 * Feed photos (D-39): the phone re-encodes every photo, and the server makes sure no metadata
 * survives anyway. This walks the JPEG's segments without decoding pixels and keeps only what
 * the image needs: JFIF (APP0), an ICC color profile (APP2), tables, frame and scan data. Exif
 * and XMP (APP1, where GPS lives), every other APPn, comments and anything after the end marker
 * are dropped. Anything that isn't a plain baseline or progressive JPEG is refused.
 */

export class InvalidJpeg extends Error {}

export interface StrippedJpeg {
  bytes: Uint8Array;
  width: number;
  height: number;
}

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const APP0 = 0xe0;
const APP2 = 0xe2;
/** Baseline, extended and progressive Huffman frames: what phones write. */
const SUPPORTED_SOF = new Set([0xc0, 0xc1, 0xc2]);
/** Other frame types (lossless, arithmetic, hierarchical): refused. */
const OTHER_SOF = new Set([0xc3, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xcb, 0xcc, 0xcd, 0xce, 0xcf]);

const ICC = new TextEncoder().encode('ICC_PROFILE\0');
const JFIF = new TextEncoder().encode('JFIF\0');
/** Tables, restart interval and scan headers: the picture itself. */
const PICTURE_SEGMENTS = new Set([0xdb, 0xc4, 0xdd, 0xda]);
const LEFTOVER_SIGNATURES = ['Exif\0\0', 'http://ns.adobe.com/xap'].map((s) => new TextEncoder().encode(s));

function startsWith(bytes: Uint8Array, at: number, prefix: Uint8Array): boolean {
  if (at + prefix.length > bytes.length) return false;
  for (let i = 0; i < prefix.length; i++) if (bytes[at + i] !== prefix[i]) return false;
  return true;
}

function contains(bytes: Uint8Array, needle: Uint8Array): boolean {
  outer: for (let i = 0; i + needle.length <= bytes.length; i++) {
    for (let j = 0; j < needle.length; j++) if (bytes[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}

/** Index of the next real marker after entropy-coded scan data (skips FF00 stuffing and RSTn). */
function endOfScan(bytes: Uint8Array, from: number): number {
  for (let i = from; i + 1 < bytes.length; i++) {
    if (bytes[i] !== 0xff) continue;
    const next = bytes[i + 1]!;
    if (next === 0x00 || next === 0xff || (next >= 0xd0 && next <= 0xd7)) continue;
    return i;
  }
  throw new InvalidJpeg('The image data has no end.');
}

export function stripJpeg(input: Uint8Array): StrippedJpeg {
  if (input.length < 4 || input[0] !== 0xff || input[1] !== SOI) throw new InvalidJpeg('Not a JPEG.');
  const kept: Uint8Array[] = [input.subarray(0, 2)];
  let size: { width: number; height: number } | null = null;
  let sawScan = false;
  let i = 2;
  for (;;) {
    if (i + 1 >= input.length) throw new InvalidJpeg('The image ends early.');
    if (input[i] !== 0xff) throw new InvalidJpeg('A segment is malformed.');
    const marker = input[i + 1]!;
    if (marker === 0xff) {
      i++; // fill byte
      continue;
    }
    if (marker === EOI) {
      if (!sawScan || !size) throw new InvalidJpeg('The image has no picture data.');
      kept.push(input.subarray(i, i + 2));
      break; // anything after the end marker is dropped
    }
    if (marker === SOI || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      throw new InvalidJpeg('A segment is malformed.');
    }
    if (i + 3 >= input.length) throw new InvalidJpeg('The image ends early.');
    const length = (input[i + 2]! << 8) | input[i + 3]!;
    const end = i + 2 + length;
    if (length < 2 || end > input.length) throw new InvalidJpeg('A segment runs past the end of the file.');

    if (OTHER_SOF.has(marker)) throw new InvalidJpeg('This kind of JPEG is not supported.');
    if (SUPPORTED_SOF.has(marker)) {
      if (length < 8) throw new InvalidJpeg('A segment is malformed.');
      const height = (input[i + 5]! << 8) | input[i + 6]!;
      const width = (input[i + 7]! << 8) | input[i + 8]!;
      size = { width, height };
    }
    // An allowlist: only what the picture needs. Any other APPn, comments and extension markers
    // are dropped, wherever they hide.
    const keep =
      PICTURE_SEGMENTS.has(marker) ||
      SUPPORTED_SOF.has(marker) ||
      (marker === APP0 && startsWith(input, i + 4, JFIF)) ||
      (marker === APP2 && startsWith(input, i + 4, ICC));
    if (keep) kept.push(input.subarray(i, end));

    if (marker === SOS) {
      if (!size) throw new InvalidJpeg('The image has no frame header.');
      sawScan = true;
      const scanEnd = endOfScan(input, end);
      kept.push(input.subarray(end, scanEnd));
      i = scanEnd;
    } else {
      i = end;
    }
  }

  const total = kept.reduce((n, part) => n + part.length, 0);
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const part of kept) {
    bytes.set(part, at);
    at += part.length;
  }
  // Belt and braces: nothing that looks like Exif or XMP may be left anywhere.
  if (LEFTOVER_SIGNATURES.some((sig) => contains(bytes, sig))) throw new InvalidJpeg('The image still carries metadata.');
  return { bytes, width: size!.width, height: size!.height };
}
