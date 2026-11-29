/**
 * Public post notes (D-39): normalized the same way on the phone and the server, then checked
 * for length, links and blocked words. Private log notes (D-35) don't go through this.
 */
import { ANYWHERE, BLOCKED_WORDS } from './noteWords';

/** Longest post note, counted in characters as people see them (code points). */
export const POST_NOTE_MAX = 200;

export type NoteProblem = 'too_long' | 'link' | 'blocked_word';
export type NoteCheck = { ok: true } | { ok: false; problem: NoteProblem };

/** Control and zero-width characters, which can hide words or break layout. */
const INVISIBLE_RANGES: [number, number][] = [
  [0x00, 0x08],
  [0x0b, 0x1f],
  [0x7f, 0x9f],
  // Zero-width space and marks; the joiner (U+200D) stays, since emoji sequences need it.
  [0x200b, 0x200c],
  [0x200e, 0x200f],
  [0x2028, 0x202f],
  [0x2060, 0x206f],
  [0xfeff, 0xfeff],
];
const INVISIBLE = new RegExp(
  '[' + INVISIBLE_RANGES.map(([a, b]) => String.fromCharCode(a) + '-' + String.fromCharCode(b)).join('') + ']',
  'g',
);

/** Trimmed, whitespace collapsed, invisible characters removed. Empty becomes null. */
export function normalizeNote(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const text = raw.normalize('NFC').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
  return text.length > 0 ? text : null;
}

/** Links are how spam gets in: a scheme, "www.", or a domain followed by a path. */
const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|app|gg|ly|me|info|biz|xyz|shop|link)\b)/i;

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '!': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', $: 's', '7': 't' };

/** Lowercase, accents off, common look-alike digits and symbols read as letters, long repeats cut to two. */
export function foldForCheck(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[01!34@5$7]/g, (ch) => LEET[ch] ?? ch)
    .replace(/([a-z])\1{2,}/g, '$1$1');
}

const blocked = new Set(BLOCKED_WORDS);

function hasBlockedWord(text: string): boolean {
  const folded = foldForCheck(text);
  // Each word as written, and with doubled letters undone ("shiit" → "shit").
  const words = folded.split(/[^a-z]+/).filter(Boolean);
  if (words.some((w) => blocked.has(w) || blocked.has(w.replace(/([a-z])\1/g, '$1')))) return true;
  const joined = folded.replace(/[^a-z]/g, '');
  return ANYWHERE.some((w) => joined.includes(w));
}

/** Whether a normalized note can be posted. */
export function checkNote(note: string): NoteCheck {
  if ([...note].length > POST_NOTE_MAX) return { ok: false, problem: 'too_long' };
  if (LINK.test(note)) return { ok: false, problem: 'link' };
  if (hasBlockedWord(note)) return { ok: false, problem: 'blocked_word' };
  return { ok: true };
}
