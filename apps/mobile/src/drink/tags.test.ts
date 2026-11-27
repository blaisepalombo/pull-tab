import { drinkTags } from './tags';

describe('drinkTags (D-33)', () => {
  it('shows only facts, and nothing for most drinks', () => {
    expect(drinkTags({ status: 'active', limitedEdition: false })).toEqual([]);
    expect(drinkTags({ status: 'discontinued', limitedEdition: false })).toEqual(['Discontinued']);
    expect(drinkTags({ status: 'active', limitedEdition: true })).toEqual(['Limited edition']);
    expect(drinkTags({ status: 'discontinued', limitedEdition: true })).toEqual(['Discontinued', 'Limited edition']);
  });

  it('ignores a missing field from an older stored catalog', () => {
    expect(drinkTags({ status: 'active' } as never)).toEqual([]);
  });
});
