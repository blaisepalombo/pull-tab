import type { Drink, FeedEntry, FeedPhoto } from '@app/shared/types';
import { DEMO_PHOTO_SCHEME } from './FeedPhoto';

type Shape = 'portrait' | 'square' | 'landscape';

/** A portrait upload is shown square (the clamp); most phone photos land at 4:3. */
const SHAPES: Record<Shape, { width: number; height: number }> = {
  portrait: { width: 1080, height: 1350 },
  square: { width: 1080, height: 1080 },
  landscape: { width: 1440, height: 1080 },
};

/**
 * Invented people and logs for the placeholder Feed (D-20). No locations, ever. Each row
 * prefers the drink with that catalog number and otherwise takes one from whatever catalog
 * is loaded (the bundled seed or the API's), so the notes stay generic.
 */
const rows: [user: string, drinkNo: number, minutesAgo: number, rating: number | null, note: string | null, photo?: Shape][] = [
  ['Ines R.', 412, 4, 4, 'Tart, not syrupy. Much better ice cold.', 'landscape'],
  ['Marco T.', 533, 38, 5, null],
  ['Dee', 601, 95, 3, 'Hard to find. Worth it.', 'portrait'],
  ['Sam Okafor', 207, 240, null, null],
  ['Priya', 547, 600, 4, 'Sweeter than I expected. Good cold.', 'landscape'],
  ['J. Lindqvist', 315, 1500, 2, 'Not for me. Too sweet.'],
  ['Ines R.', 88, 2900, 3, null],
];

export function demoFeed(now: Date, drinks: readonly Drink[]): FeedEntry[] {
  if (drinks.length === 0) return [];
  return rows.map(([name, no, minutesAgo, rating, note, shape], i) => {
    const drink = drinks.find((d) => d.catalogNumber === no) ?? drinks[(i * 5) % drinks.length]!;
    const photo: FeedPhoto | null = shape ? { url: `${DEMO_PHOTO_SCHEME}${drink.id}`, ...SHAPES[shape] } : null;
    return {
      id: `demo-feed-${i}`,
      user: { id: `demo-person-${name}`, displayName: name, avatarUrl: null },
      drinkId: drink.id,
      postedAt: new Date(now.getTime() - minutesAgo * 60000).toISOString(),
      isMine: false,
      rating,
      note,
      photo,
    };
  });
}
