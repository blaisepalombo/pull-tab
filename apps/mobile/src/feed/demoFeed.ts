import type { FeedEntry } from '@app/shared/types';
import { demoDrinkId } from '../data/seed/demoCatalog';

/** Invented people and logs for the placeholder Feed (D-20). No locations, ever. */
const rows: [user: string, drinkNo: number, minutesAgo: number, rating: number | null, note: string | null][] = [
  ['Ines R.', 412, 4, 4, 'Tart, not syrupy. Much better ice cold.'],
  ['Marco T.', 533, 38, 5, null],
  ['Dee', 601, 95, 3, 'Salty in a good way. Hard to find.'],
  ['Sam Okafor', 207, 240, null, null],
  ['Priya', 547, 600, 4, 'Long name, short can. Mostly watermelon.'],
  ['J. Lindqvist', 315, 1500, 2, 'Tastes like flat cola with coffee.'],
  ['Ines R.', 88, 2900, 3, null],
];

export function demoFeed(now: Date): FeedEntry[] {
  return rows.map(([name, no, minutesAgo, rating, note], i) => ({
    id: `demo-feed-${i}`,
    user: { id: `demo-person-${name}`, displayName: name, avatarUrl: null },
    drinkId: demoDrinkId(no),
    loggedAt: new Date(now.getTime() - minutesAgo * 60000).toISOString(),
    rating,
    note,
  }));
}
