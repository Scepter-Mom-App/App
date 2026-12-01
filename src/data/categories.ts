/** The "What's on your heart today?" categories, from docs/SPEC.md. */
export type CategoryGroup = 'carrying' | 'celebrating' | 'always';

export type Category = { id: string; label: string; group: CategoryGroup };

export const CATEGORIES: Category[] = [
  { id: 'money', label: 'Money stress', group: 'carrying' },
  { id: 'loneliness', label: 'Loneliness', group: 'carrying' },
  { id: 'co-parenting', label: 'Co-parenting conflict', group: 'carrying' },
  { id: 'exhaustion', label: 'Exhaustion', group: 'carrying' },
  { id: 'kids', label: 'Worry about my kids', group: 'carrying' },
  { id: 'fear', label: 'Fear and anxiety', group: 'carrying' },
  { id: 'mom-guilt', label: 'Mom guilt', group: 'carrying' },
  { id: 'strength', label: 'Needing strength', group: 'carrying' },
  { id: 'decision', label: 'A hard decision', group: 'carrying' },
  { id: 'win', label: 'A win or milestone', group: 'celebrating' },
  { id: 'gratitude', label: 'Gratitude', group: 'celebrating' },
  { id: 'rest', label: 'Rest', group: 'always' },
  { id: 'something-else', label: 'Something else', group: 'always' },
];

export const GROUP_TITLES: Record<CategoryGroup, string> = {
  carrying: 'Carrying',
  celebrating: 'Celebrating',
  always: 'Always available',
};
