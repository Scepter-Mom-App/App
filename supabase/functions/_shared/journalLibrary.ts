/**
 * The journal prompt library, TODAY mode (Barbara, 2026-12-02), word for word.
 * Each entry walks through four movements: Come, Linger, Ask (or Thank on celebrating days), Rise.
 * The AI may vary the wording daily, keeping the meaning, warmth and length; if it fails, these are
 * used exactly as written.
 */
export const COME = 'How are you, honestly?';

export type MovementKey = 'come' | 'linger' | 'ask' | 'thank' | 'rise';

export type LibraryPrompts = { linger: string; ask?: string; thank?: string; rise: string };

export const JOURNAL_LIBRARY: Record<string, LibraryPrompts> = {
  money: {
    linger: 'Why this word, today, with what you’re carrying financially?',
    ask: 'What money worry are you laying down, and what provision are you asking for?',
    rise: 'What is one small, wise step you’ll take with money today?',
  },
  loneliness: {
    linger: 'Why this word, on a day you feel alone?',
    ask: 'What are you laying down about feeling unseen, and who or what are you asking God for?',
    rise: 'Who is one person you could reach toward today?',
  },
  'co-parenting': {
    linger: 'Why this word, with everything that’s been said?',
    ask: 'What are you laying down that’s not yours to carry, and what wisdom are you asking for?',
    rise: 'What will you protect your peace from today?',
  },
  exhaustion: {
    linger: 'Why this word, on a day you’re running on empty?',
    ask: 'What are you laying down so you can rest, and what strength are you asking for?',
    rise: 'What is one thing you’ll let go undone today?',
  },
  kids: {
    linger: 'Why this word, as you think about your children?',
    ask: 'Which worry about them are you placing in God’s hands, and what are you asking for them?',
    rise: 'How will you show them they’re loved today?',
  },
  fear: {
    linger: 'Why this word, with what’s making you afraid?',
    ask: 'What fear are you laying down, and what are you asking God to be for you right now?',
    rise: 'What truth will you hold onto when the worry comes back today?',
  },
  'mom-guilt': {
    linger: 'Why this word, with what you’re blaming yourself for?',
    ask: 'What are you laying down at His feet, and what grace are you asking for yourself?',
    rise: 'What is one kind thing you’ll say to yourself today?',
  },
  strength: {
    linger: 'Why this word, for what’s in front of you?',
    ask: 'What are you laying down that’s too heavy, and where do you need His strength most?',
    rise: 'What is the one next thing you’ll face with Him today?',
  },
  decision: {
    linger: 'Why this word, with the decision in front of you?',
    ask: 'What are you laying down about needing to get it perfect, and what wisdom are you asking for?',
    rise: 'What is one thing you’ll do today to seek clarity?',
  },
  win: {
    linger: 'Why this word, on a day worth celebrating?',
    thank: 'What did He do? Tell it like you’d tell a friend.',
    rise: 'How will you remember this on a hard day?',
  },
  gratitude: {
    linger: 'Why this word, with a thankful heart?',
    thank: 'What are three things He’s given you that you almost overlooked?',
    rise: 'Who will you share some of this goodness with today?',
  },
  rest: {
    linger: 'Why this word, at the end of this day?',
    ask: 'What from today are you handing back to Him, and what rest are you asking for?',
    rise: 'What will you trust Him with while you sleep?',
  },
  'something-else': {
    linger: 'Why this word, today?',
    ask: 'What are you laying down, and what are you asking for?',
    rise: 'What will you carry with you today?',
  },
};

/** The four prompts for an entry. `kind` is "thank" on celebrating days, else "ask". */
export type EntryPrompts = { kind: 'ask' | 'thank'; come: string; linger: string; third: string; rise: string };

export function libraryPrompts(category: string): EntryPrompts {
  const p = JOURNAL_LIBRARY[category] ?? JOURNAL_LIBRARY['something-else'];
  return p.thank
    ? { kind: 'thank', come: COME, linger: p.linger, third: p.thank, rise: p.rise }
    : { kind: 'ask', come: COME, linger: p.linger, third: p.ask as string, rise: p.rise };
}

/** Rules every journal prompt must keep: a question, one sentence, under 25 words, no "should". */
export function promptProblems(text: string): string[] {
  const t = text.trim();
  const problems: string[] = [];
  if (!t.endsWith('?')) problems.push('not a question');
  if (t.split(/\s+/).filter(Boolean).length >= 25) problems.push('25 words or more');
  if ((t.match(/[.!?](\s|$)/g) ?? []).length > 1) problems.push('more than one sentence');
  if (/\bshould\b|\bmust\b|\bneed to\b/i.test(t)) problems.push('instructs her');
  if (/["“”]/.test(t)) problems.push('quotes');
  if (/\b(therap(y|ies|ist|ists|eutic)|counsel(l)?(ing|or|ors)|mental[- ]health support|treatments?|diagnos\w*)\b/i.test(t)) problems.push('not allowed word');
  return problems;
}
