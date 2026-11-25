/**
 * Opaque cursors: base64url of a versioned JSON value. Clients pass them back unchanged;
 * anything that doesn't decode to the expected shape is a 400, never a crash.
 */
import { ApiProblem } from './errors';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
}

export function encodeCursor(value: unknown): string {
  return toBase64Url(textEncoder.encode(JSON.stringify({ v: 1, d: value })));
}

/** Decodes a cursor and checks it with `guard`; throws a 400 when it doesn't match. */
export function decodeCursor<T>(cursor: string, guard: (value: unknown) => value is T): T {
  try {
    const parsed: unknown = JSON.parse(textDecoder.decode(fromBase64Url(cursor)));
    if (typeof parsed === 'object' && parsed !== null && 'v' in parsed && parsed.v === 1 && 'd' in parsed) {
      if (guard(parsed.d)) return parsed.d;
    }
  } catch {
    // fall through
  }
  throw new ApiProblem(400, 'validation_failed', 'Invalid cursor.', { cursor: 'Invalid cursor.' });
}

export { fromBase64Url, toBase64Url };
