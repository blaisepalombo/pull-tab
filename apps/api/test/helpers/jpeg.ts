/**
 * Hand-built JPEG byte streams for the photo tests. They are structurally valid (markers,
 * lengths, a frame header and scan data) but not decodable pictures: the server never decodes.
 */
const enc = new TextEncoder();

function segment(marker: number, payload: Uint8Array | number[]): number[] {
  const body = Array.from(payload);
  const length = body.length + 2;
  return [0xff, marker, length >> 8, length & 0xff, ...body];
}

export function sof(width: number, height: number, marker = 0xc0): number[] {
  return segment(marker, [8, height >> 8, height & 0xff, width >> 8, width & 0xff, 1, 1, 0x11, 0]);
}

export const jfif = () => segment(0xe0, [...enc.encode('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]);
export const exif = () => segment(0xe1, [...enc.encode('Exif\0\0'), ...enc.encode('GPS 51.5N 0.1W')]);
export const xmp = () => segment(0xe1, [...enc.encode('http://ns.adobe.com/xap/1.0/\0'), ...enc.encode('<x:xmpmeta/>')]);
export const iptc = () => segment(0xed, enc.encode('Photoshop 3.0\0 caption'));
export const comment = () => segment(0xfe, enc.encode('taken at home'));
export const icc = () => segment(0xe2, [...enc.encode('ICC_PROFILE\0'), 1, 1, 9, 9, 9]);
export const dqt = () => segment(0xdb, [0, ...new Array(64).fill(1)]);
export const dht = () => segment(0xc4, [0, ...new Array(16).fill(0), 0]);
/** A scan header, then entropy data with a stuffed FF00 and a restart marker. */
export const scan = () => [...segment(0xda, [1, 1, 0, 0, 0x3f, 0]), 0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd0, 0x78];

export interface JpegParts {
  width?: number;
  height?: number;
  before?: number[][];
  sofMarker?: number;
  trailing?: number[];
  progressive?: boolean;
}

export function makeJpeg({ width = 1200, height = 900, before = [], sofMarker = 0xc0, trailing = [], progressive = false }: JpegParts = {}): Uint8Array {
  const bytes = [
    0xff,
    0xd8,
    ...jfif(),
    ...before.flat(),
    ...dqt(),
    ...sof(width, height, progressive ? 0xc2 : sofMarker),
    ...dht(),
    ...scan(),
    // A progressive file has more tables and scans after the first.
    ...(progressive ? [...dht(), ...scan()] : []),
    0xff,
    0xd9,
    ...trailing,
  ];
  return Uint8Array.from(bytes);
}

export function includes(bytes: Uint8Array, text: string): boolean {
  return Buffer.from(bytes).includes(Buffer.from(text));
}
