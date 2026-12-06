import type { WisdomDraft } from '../../supabase/functions/_shared/wisdom.ts';

/**
 * The example shown to non-members (Barbara, 2026-12-06: "show, don't just invite"). Made up and
 * clearly labelled as an example. Verses are references only; their text comes from the WEB file.
 */
export const SAMPLE_QUESTION =
  'I’ve been asked to lead the children’s program at church. I love those kids, but I’m already stretched thin with work and my own two. How do I decide?';

export const SAMPLE_ANSWER: WisdomDraft = {
  verse_refs: ['Ecclesiastes 3:1', 'Matthew 11:28-30'],
  weigh: [
    'Saying yes to one good thing means saying no to another. Consider what this season already asks of you and your children.',
    'Jesus offers rest to the weary. Notice whether this role would feel like His easy yoke, or like one more weight.',
    'There may be a smaller way to serve for now, or a later season when this fits. A “not yet” can be faithful too.',
  ],
  prayer:
    'Lord, I want to serve You, and I’m also so tired. Thank You that You see both. Help me be honest about what this season can hold. If this is a yes, give me strength and joy for it. If it is a not yet, free me from guilt about it. Teach me to rest in You, and let my children see a mother at peace. Amen.',
  help_note: '',
};
