/**
 * Ask for Wisdom (Milestone 7, SPEC section 4): she describes a decision or situation; the answer has
 * 2-3 verses (WEB text, looked up here, never written by the AI), "things to weigh" and a short prayer.
 * Never legal, medical, financial or mental-health advice; never God's specific will; never prophecy;
 * never shame. These are the deterministic rule checks and the pre-written answers used when the AI
 * can't give a good one.
 */
import type { Library } from './picker.ts';
import { lookup, type VerseMap } from './scripture.ts';
import { BANNED, bibleReferences } from './validate.ts';
import { cleanText } from './text.ts';

export type WisdomDraft = { verse_refs: string[]; weigh: string[]; prayer: string; help_note: string };

export type WisdomAnswer = {
  verses: { ref: string; text: string }[];
  weigh: string[];
  prayer: string;
  helpNote: string | null;
  source: 'ai' | 'fallback';
};

/** Answers per rolling 24 hours (Barbara, 2026-12-06). */
export const WISDOM_DAILY = 3;
export const QUESTION_MIN = 10;
export const QUESTION_MAX = 1000;

/** Every reference the AI may choose from: the verse library, each once. */
export function libraryRefs(library: Library): string[] {
  return [...new Set(Object.values(library.categories).flatMap((c) => c.refs))];
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** Wisdom never steers her: no orders, no claims about God's plan for her. */
const DIRECTIVE: RegExp[] = [
  /\byou (should|must|need to|have to|ought to)\b/i,
  /\bGod (wants|is telling|is calling|told|has told|is leading) you\b/i,
  /\b(God'?s|His) (specific |perfect )?(will|plan) (for you|for your life) is\b/i,
  /\bthe right (answer|choice|decision) is\b/i,
  /\b(is|was|it'?s) a sign\b/i,
  /\bsign from (God|the Lord|heaven)\b/i,
];

export function wisdomProblems(d: WisdomDraft, allowed: Set<string>): string[] {
  const problems: string[] = [];
  const refs = Array.isArray(d.verse_refs) ? d.verse_refs.map((r) => String(r).trim()) : [];
  const weigh = Array.isArray(d.weigh) ? d.weigh.map((w) => String(w).trim()) : [];
  const prayer = String(d.prayer ?? '').trim();
  const help = String(d.help_note ?? '').trim();

  if (refs.length < 2 || refs.length > 3) problems.push(`needs 2 or 3 verses, got ${refs.length}`);
  if (new Set(refs).size !== refs.length) problems.push('a verse is repeated');
  for (const r of refs) if (!allowed.has(r)) problems.push(`verse not in the library: ${r}`);

  if (weigh.length < 2 || weigh.length > 4) problems.push(`needs 2 to 4 things to weigh, got ${weigh.length}`);
  for (const w of weigh) {
    const n = words(w);
    if (n < 6 || n > 55) problems.push(`a thing to weigh is ${n} words`);
    if (/\n/.test(w)) problems.push('a thing to weigh spans lines');
  }

  const pw = words(prayer);
  if (pw < 45 || pw > 130) problems.push(`prayer is ${pw} words`);
  if (!/^Lord\b/.test(prayer)) problems.push('prayer must begin with "Lord"');
  if (!/Amen\.$/.test(prayer)) problems.push('prayer must end with "Amen."');

  if (help.length > 300) problems.push('help note too long');

  const all = [...weigh, prayer, help].join('\n');
  for (const r of bibleReferences(all)) problems.push(`contains a Bible reference: ${r}`);
  // The AI never sees verse text, so it must not quote Scripture (or anything) at length.
  for (const m of all.matchAll(/[“"]([^”"]+)[”"]/g)) if (words(m[1]) >= 5) problems.push('quotes a long passage');
  for (const re of [...BANNED, ...DIRECTIVE]) if (re.test(all)) problems.push(`not allowed: ${re.source}`);
  return problems;
}

export function toAnswer(d: WisdomDraft, verses: VerseMap, source: 'ai' | 'fallback'): WisdomAnswer {
  return {
    verses: d.verse_refs.map((ref) => ({ ref: ref.trim(), text: lookup(ref.trim(), verses) })),
    weigh: d.weigh.map((w) => w.trim()),
    prayer: d.prayer.trim(),
    helpNote: d.help_note?.trim() || null,
    source,
  };
}

/**
 * Pre-written answers (at least 5) for when the AI is unavailable or its drafts fail the checks.
 * General enough for any decision; verses are references only (text comes from the WEB file).
 */
export const FALLBACK_WISDOM: WisdomDraft[] = [
  {
    verse_refs: ['James 1:5', 'Proverbs 3:5-6'],
    weigh: [
      'God gives wisdom generously to those who ask, and He is not annoyed by your questions. Asking is already an act of trust.',
      'Notice which choice gives you peace when you pray about it, and which one you keep explaining away.',
      'Consider who else this choice touches, and what each path would ask of you over the next few months.',
    ],
    prayer:
      'Lord, I bring You this choice because I can’t see the whole road. Thank You that You give wisdom freely when I ask. Quiet the noise in my head, and help me notice where Your peace is leading. Give me courage for the next small step, and grace if I get it wrong. I trust You with what I can’t control. Amen.',
    help_note: '',
  },
  {
    verse_refs: ['Psalm 32:8', 'Isaiah 30:21'],
    weigh: [
      'You don’t have to see every step before you take the first one. God promises to guide, often one step at a time.',
      'Ask what you would choose if fear were not in the room, and what you would choose if hurry were not either.',
      'Talking it through with someone you trust, who knows you and loves God, can bring clarity you can’t find alone.',
    ],
    prayer:
      'Lord, You promise to instruct me and teach me the way I should go. I’m tired of turning this over in my mind. Slow me down. Help me hear Your voice above my worries and other people’s opinions. Show me the next right step, and give me peace to take it. I place this decision in Your hands. Amen.',
    help_note: '',
  },
  {
    verse_refs: ['Philippians 4:6-7', 'Psalm 25:4-5'],
    weigh: [
      'Anxiety pushes for a fast answer. It is okay to give this decision some time, as long as you keep bringing it to God.',
      'Write down what you know for certain, and what you are only afraid of. They are often not the same list.',
      'Look at what each option would mean for your rest and your children’s steadiness, not only for this week.',
    ],
    prayer:
      'Lord, my heart is anxious about this, and I’m bringing it to You instead of carrying it alone. Thank You for every way You’ve provided before. Teach me Your paths and lead me in Your truth. Guard my heart and mind with Your peace while I wait, and help me choose with a calm heart. Amen.',
    help_note: '',
  },
  {
    verse_refs: ['Proverbs 15:22', 'Proverbs 19:20'],
    weigh: [
      'Wise decisions are rarely made alone. Plans succeed with many advisers who know you and care about your good.',
      'Notice whether you are looking for advice, or only for someone to agree with you. Both are human; only one brings clarity.',
      'If this question touches your health, money, legal matters or your safety, a trusted professional can help you see clearly.',
    ],
    prayer:
      'Lord, I don’t want to decide this in isolation. Bring the right people around me, people who are honest and kind. Give me a teachable heart to listen, and wisdom to weigh what I hear. Where I need help from someone with training, give me the courage to ask. Thank You that I am never truly alone in this. Amen.',
    help_note: 'For questions about health, money, legal matters or safety, please also talk with a trusted professional or your pastor.',
  },
  {
    verse_refs: ['Micah 6:8', 'James 3:17'],
    weigh: [
      'Whatever you choose, God cares about how you walk it out: with justice, kindness and humility.',
      'Wisdom from above is peaceable, gentle and full of mercy. Notice which path lets you live that way.',
      'There may be more than one good choice here. God’s love for you does not depend on choosing perfectly.',
    ],
    prayer:
      'Lord, help me do what is right, love kindness and walk humbly with You in this. Free me from the fear of choosing wrong. Fill me with wisdom that is gentle and full of mercy, toward others and toward myself. Whatever I decide, keep my heart close to Yours, and let my children see You in how I walk. Amen.',
    help_note: '',
  },
  {
    verse_refs: ['Psalm 46:10', 'Lamentations 3:25-26'],
    weigh: [
      'Sometimes the wisest step is to wait quietly before deciding. Stillness is not the same as doing nothing.',
      'Notice what would change if you gave this one more day, one more conversation, or one more night of sleep.',
      'God is good to those who wait for Him. You are allowed to not have the answer yet.',
    ],
    prayer:
      'Lord, I want an answer now, and You are asking me to be still. Help me rest in knowing You are God and I am not. Calm the hurry in me. Give me patience to wait well, and clarity when it is time to move. Thank You that Your goodness meets me in the waiting. Amen.',
    help_note: '',
  },
];

/** Plain question text: no invisible characters, sensible spacing, cut to length. */
export function cleanQuestion(x: unknown): string | null {
  const s = cleanText(x, QUESTION_MAX, true);
  return s && s.length >= QUESTION_MIN ? s : null;
}
