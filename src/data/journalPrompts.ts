/**
 * Gentle journal prompts, tied to the category of today's verse. Three per category;
 * the day of the year chooses one, so the prompt is steady through the day.
 */
export const JOURNAL_PROMPTS: Record<string, string[]> = {
  money: [
    'Where have you seen provision this week, even something small?',
    'What money worry would you like to hand to God today?',
    'What is enough, for today?',
  ],
  loneliness: [
    'When did you last feel truly seen? Write about it.',
    'What would you say to God if he were sitting across the table?',
    'Who is one person you could let a little closer?',
  ],
  'co-parenting': [
    'What do you want your children to remember about how you handled this season?',
    'What is yours to carry today, and what can you let go?',
    'Write the words you wish you could say, then pray over them.',
  ],
  exhaustion: [
    'What is one thing you can set down today?',
    'Where does your body need rest, and what would help?',
    'What would it look like to let God carry part of today?',
  ],
  kids: [
    'Write a prayer for each of your children, one line each.',
    'What do you love about who your children are becoming?',
    'Which worry about your kids would you like to hand to God?',
  ],
  fear: [
    'Name the fear. Then write what you know to be true about God.',
    'What would you do today if you felt a little braver?',
    'When has God been faithful to you before?',
  ],
  'mom-guilt': [
    'What did you do well as a mom this week?',
    'What would you say to a friend who felt the way you feel?',
    'Write down what grace looks like for you today.',
  ],
  strength: [
    'Where do you need strength today, specifically?',
    'What hard thing have you already come through?',
    'What does leaning on God look like this morning?',
  ],
  decision: [
    'Write down what you know for sure, and what you still need to find out.',
    'Which choice brings you more peace when you sit with it quietly?',
    'Who could you ask for wise counsel?',
  ],
  win: [
    'Tell the story of this good thing. How did God show up?',
    'Who helped you get here? Write a thank-you to them.',
    'How do you want to remember this day?',
  ],
  gratitude: [
    'List five small gifts from the last day.',
    'What is something good you almost missed?',
    'Write a thank-you note to God.',
  ],
  rest: [
    'What do you want to leave with God before you sleep?',
    'What was one good moment today?',
    'What can wait until tomorrow?',
  ],
  'something-else': [
    'What is on your heart right now?',
    'Where did you notice God today?',
    'What would you like to ask God for, plainly?',
  ],
};

export function promptFor(category: string, date: string): string {
  const list = JOURNAL_PROMPTS[category] ?? JOURNAL_PROMPTS['something-else'];
  const [y, m, d] = date.split('-').map(Number);
  const dayOfYear = Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 86400000);
  return list[dayOfYear % list.length];
}
