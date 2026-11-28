import { addedToastText } from './addDrink';

describe('addedToastText (D-36)', () => {
  it('says new the first time, and just "Added" after that', () => {
    expect(addedToastText('added', 'Halden', 'Cedar Lime')).toBe('New to your collection · Halden Cedar Lime');
    expect(addedToastText('alreadyLogged', 'Halden', 'Cedar Lime')).toBe('Added · Halden Cedar Lime');
  });

  it('never says "logged" and never counts (D-12)', () => {
    const text = `${addedToastText('added', 'A', 'B')} ${addedToastText('alreadyLogged', 'A', 'B')}`;
    expect(text).not.toMatch(/logged|\d/i);
  });

  it('copes with a missing brand', () => {
    expect(addedToastText('alreadyLogged', '', 'Cedar Lime')).toBe('Added · Cedar Lime');
  });
});
