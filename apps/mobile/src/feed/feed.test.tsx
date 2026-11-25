import { render, screen } from '@testing-library/react-native';
import { demoCatalog, demoDrinkId } from '../data/seed/demoCatalog';
import { ThemeProvider } from '../theme';
import { FontOverrideProvider } from '../ui/FontOverride';
import { Text } from '../ui/Text';
import { demoFeed } from './demoFeed';
import { FeedEntryRow } from './FeedEntryRow';
import { photoAspect } from './FeedPhoto';

describe('photoAspect', () => {
  it('keeps ordinary shapes and clamps extreme ones', () => {
    expect(photoAspect({ url: 'x', width: 1080, height: 1080 })).toBe(1);
    expect(photoAspect({ url: 'x', width: 1000, height: 5000 })).toBe(1);
    expect(photoAspect({ url: 'x', width: 5000, height: 1000 })).toBe(1.91);
    expect(photoAspect({ url: 'x', width: 0, height: 0 })).toBe(1);
  });
});

describe('demoFeed', () => {
  it('has entries with and without photos, and never a location', () => {
    const feed = demoFeed(new Date('2026-11-25T12:00:00Z'));
    expect(feed.some((e) => e.photo)).toBe(true);
    expect(feed.some((e) => !e.photo)).toBe(true);
    for (const e of feed) expect(JSON.stringify(e)).not.toMatch(/"(geohash5?|lat|lng|latitude|longitude|location)"\s*:/i);
  });
});

describe('FeedEntryRow', () => {
  const drink = demoCatalog.drinks.find((d) => d.id === demoDrinkId(412))!;
  const brand = demoCatalog.brands.find((b) => b.id === drink.brandId);
  const base = demoFeed(new Date('2026-11-25T12:00:00Z')).find((e) => e.drinkId === drink.id)!;

  it.each([
    ['with a photo', base],
    ['without a photo', { ...base, photo: null }],
  ])('shows who, the drink, the note and a report action %s', async (_label, entry) => {
    await render(
      <ThemeProvider override="paper">
        <FeedEntryRow entry={entry} drink={drink} brand={brand} now={new Date('2026-11-25T12:00:00Z')} onOpenDrink={jest.fn()} onReport={jest.fn()} />
      </ThemeProvider>,
    );
    expect(screen.getByText('Ines R.')).toBeTruthy();
    expect(screen.getByText('Glacier Lime')).toBeTruthy();
    expect(screen.getByText('Report')).toBeTruthy();
    expect(screen.queryByLabelText(/^Photo of/) !== null).toBe(!!entry.photo);
  });
});

describe('Text font override', () => {
  it('swaps UI families and leaves the display face alone', async () => {
    await render(
      <ThemeProvider override="paper">
        <FontOverrideProvider value={{ 'Archivo-Regular': 'Geist-Regular' }}>
          <Text variant="body">Body</Text>
          <Text variant="display">Heading</Text>
        </FontOverrideProvider>
      </ThemeProvider>,
    );
    const family = (t: string) => [screen.getByText(t).props.style].flat(2).find((s) => s?.fontFamily)?.fontFamily;
    expect(family('Body')).toBe('Geist-Regular');
    expect(family('Heading')).toBe('ArchivoCondensed-ExtraBold');
  });
});
