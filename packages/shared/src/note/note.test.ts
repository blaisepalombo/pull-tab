import { checkNote, foldForCheck, normalizeNote, POST_NOTE_MAX } from './note';

describe('normalizeNote', () => {
  it('trims, collapses whitespace and turns empty into null', () => {
    expect(normalizeNote('  Good   cold.\n\nVery tart. ')).toBe('Good cold. Very tart.');
    expect(normalizeNote('   ')).toBeNull();
    expect(normalizeNote('')).toBeNull();
    expect(normalizeNote(undefined)).toBeNull();
  });

  it('removes zero-width and control characters', () => {
    expect(normalizeNote('sh​it')).toBe('shit');
    expect(normalizeNote('ok\u0007')).toBe('ok');
  });
});

describe('checkNote', () => {
  it('allows ordinary notes, including words that contain a blocked one', () => {
    for (const note of ['Tart, not syrupy.', 'A class act.', 'Hard to assess.', 'Scunthorpe edition', 'Cocktail mixer?', 'Dickens would approve']) {
      expect(checkNote(note)).toEqual({ ok: true });
    }
  });

  it(`counts characters as people see them, up to ${POST_NOTE_MAX}`, () => {
    expect(checkNote('a'.repeat(POST_NOTE_MAX))).toEqual({ ok: true });
    expect(checkNote('a'.repeat(POST_NOTE_MAX + 1))).toEqual({ ok: false, problem: 'too_long' });
    // An emoji is one character, though two UTF-16 units.
    expect(checkNote('a'.repeat(POST_NOTE_MAX - 1) + '\u{1F964}')).toEqual({ ok: true });
  });

  it('reads a sentence missing a space as a sentence, not a link', () => {
    for (const note of ['Tried it.Me too', 'Shared with a free.Co-worker']) expect(checkNote(note)).toEqual({ ok: true });
  });

  it('refuses links', () => {
    for (const note of ['see https://x.example', 'www.cheapcans.com', 'buy at cans.shop/deal']) {
      expect(checkNote(note)).toEqual({ ok: false, problem: 'link' });
    }
  });

  it('refuses blocked words, however they are dressed up', () => {
    for (const note of ['This is shit', 'SH1T', 'sh!t taste', 'shiiiit', 'Fück this', 'what a b1tch']) {
      expect(checkNote(note)).toEqual({ ok: false, problem: 'blocked_word' });
    }
  });

  it('folds look-alikes and repeats', () => {
    expect(foldForCheck('Sh1iiiT')).toBe('shiit');
  });
});
