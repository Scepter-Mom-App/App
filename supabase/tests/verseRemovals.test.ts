// Milestone 10: verses Barbara removes are skipped everywhere, and a category never ends up empty.
import { describe, expect, it } from 'vitest';
import { pickVerse, removedVerses, withoutRemoved, type Library } from '../functions/_shared/picker.ts';
import { keptRefs, setVerseRemovals } from '../../src/lib/verseRemovals.ts';
import { nightPlan } from '../../src/lib/night.ts';
import library from '../../src/data/verse-library.json';

const lib: Library = {
  categories: {
    fear: { label: 'Fear', group: 'hard', reviewed: false, refs: ['Psalm 4:8', 'Psalm 23:4', 'Isaiah 41:10'] },
    rest: { label: 'Rest', group: 'hard', reviewed: false, refs: ['Psalm 4:8'] },
  },
};

describe('removed verses', () => {
  it('are taken out of their category only', () => {
    const l = withoutRemoved(lib, [{ category: 'fear', ref: 'Psalm 4:8' }]);
    expect(l.categories.fear.refs).toEqual(['Psalm 23:4', 'Isaiah 41:10']);
    expect(l.categories.rest.refs).toEqual(['Psalm 4:8']);
    for (let i = 0; i < 20; i++) expect(pickVerse(['fear'], l, [], Math.random).ref).not.toBe('Psalm 4:8');
  });

  it('never leave a category empty', () => {
    expect(withoutRemoved(lib, [{ category: 'rest', ref: 'Psalm 4:8' }]).categories.rest.refs).toEqual(['Psalm 4:8']);
  });

  it('if the list can’t be read, nothing is removed and the prayer still comes', async () => {
    expect(await removedVerses({ from: () => ({ select: async () => ({ data: null, error: { message: 'down' } }) }) })).toEqual([]);
    expect(
      await removedVerses({
        from: () => {
          throw new Error('offline');
        },
      }),
    ).toEqual([]);
  });

  it('in the app: tonight’s rest verse skips removed ones', () => {
    const rest = library.categories.rest.refs;
    const tonight = nightPlan(new Date(2026, 11, 7, 21)).verse!.ref;
    setVerseRemovals([{ category: 'rest', ref: tonight }]);
    expect(keptRefs('rest', rest)).not.toContain(tonight);
    expect(nightPlan(new Date(2026, 11, 7, 21)).verse!.ref).not.toBe(tonight);
    setVerseRemovals([]);
  });
});
