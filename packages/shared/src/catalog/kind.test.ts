import { looksLikeEnergyDrink } from './normalize/kind';

describe('looksLikeEnergyDrink (#14 live lookup)', () => {
  it.each([
    [['en:beverages', 'en:energy-drinks'], 'Cream Soda', null, true],
    [['en:beverages'], 'Volt Energy Cream Soda', null, true],
    [['en:beverages', 'en:sodas'], 'Cream Soda', 32, true],
    [['en:beverages', 'en:sodas'], 'Cola', 10, false],
    [['en:beverages', 'en:juices-and-nectars'], 'Orange Juice', null, false],
    [[], 'Breakfast Cereal', null, false],
  ] as [string[], string, number | null, boolean][])('%j %s caffeine %s → %s', (tags, name, caffeine, expected) => {
    expect(looksLikeEnergyDrink(tags, name, caffeine)).toBe(expected);
  });
});
