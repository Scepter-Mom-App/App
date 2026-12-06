/**
 * Night prayers (Milestone 8, Barbara 2026-12-06: a pre-written set that rotates each night).
 * In her voice ("Lord, ..."), short enough to hear half asleep. Two parts each: shown as two
 * paragraphs and read aloud with a pause between. No Scripture quoted here (the verse comes from
 * the WEB file), no "should", no guilt. Every night prayer ends with NIGHT_ENDING, never changed.
 * Prayers 1–17: Barbara's revised wording (2026-12-06). 18–30: draft, waiting for the rest of her revision.
 */
export const NIGHT_ENDING = 'I can rest now. God is in charge.';

export const NIGHT_PRAYERS: readonly (readonly [string, string])[] = [
  [
    'Lord, today was full. I gave what I had, and where I fell short, Your grace covers it.',
    'I hand You the worries I can’t fix tonight. Watch over my family while we sleep. Quiet my mind and hold my heart.',
  ],
  [
    'Lord, thank You for carrying me through this day, even the parts I would rather forget.',
    'I lay down every conversation, every bill, every unfinished task. They are safe with You until morning.',
  ],
  [
    'Lord, my body is tired and my mind keeps running. Slow it down, one breath at a time.',
    'You never sleep, so I can. Keep watch over this home and everyone in it.',
  ],
  [
    'Lord, I did my best today, and You saw all of it, the parts no one thanked me for.',
    'Let that be enough tonight. Give me deep rest and wake me gently.',
  ],
  [
    'Lord, I bring You the things I couldn’t say out loud today.',
    'You already know them. I cast them on You, because You care for me. Give me peace in their place.',
  ],
  [
    'Lord, thank You for the small good things today: a kind word, a laugh, a moment of quiet.',
    'Help me fall asleep remembering those, and not the noise.',
  ],
  [
    'Lord, I am not doing this alone, even when it feels that way. You are here, in this room.',
    'Wrap Your peace around me and around the ones I love. Let tonight be gentle.',
  ],
  [
    'Lord, some days I parent on empty. Today was one of them. Thank You for filling the gaps.',
    'Restore what was used up. Give me rest that reaches all the way down.',
  ],
  [
    'Lord, I can’t solve tomorrow tonight. I give it to You.',
    'Tomorrow’s needs will meet Your mercy in the morning.',
  ],
  [
    'Lord, I forgive myself for the hurried words and the things left undone, because You already have.',
    'Wash this day clean. Let me sleep as one who is loved.',
  ],
  [
    'Lord, thank You for the roof over us and the beds we sleep in tonight.',
    'Provide for what we need, and help me trust You with the rest. Keep us safe until morning.',
  ],
  [
    'Lord, if my heart is heavy tonight, I don’t have to carry it into sleep.',
    'I set it down in Your hands. Hold me close, and let me feel that I am not forgotten.',
  ],
  [
    'Lord, You saw every moment of this day, the patient ones and the hard ones.',
    'Thank You that Your love for me didn’t change with any of them. Let me rest in that.',
  ],
  [
    'Lord, quiet the list in my head. The dishes, the forms, the calls can all wait.',
    'Right now I am Yours, and nothing else needs me.',
  ],
  [
    'Lord, bless the ones I love as they sleep. Guard their dreams and their hearts.',
    'And guard mine too. I trust You with all of us tonight.',
  ],
  [
    'Lord, I was strong for everyone today. Tonight I don’t have to be.',
    'I can be small and tired in Your presence. Hold me the way I hold my children.',
  ],
  [
    'Lord, thank You for the strength You gave me today, more than I knew I had.',
    'Now restore it while I sleep, so I can meet tomorrow with a soft heart.',
  ],
  [
    'Lord, I give You my fears about money, about the future, about doing this right.',
    'You have been faithful before, and You will be faithful again. Help me rest on that.',
  ],
  [
    'Lord, if I wake in the night, let my first thought be of You.',
    'Turn my worry into prayer and my prayer into peace. Then help me drift back to sleep.',
  ],
  [
    'Lord, this home is not perfect, but You are here. Fill it with Your peace tonight.',
    'Let every room be quiet, every heart be calm, and every sleeper be safe.',
  ],
  [
    'Lord, thank You that tomorrow is a new day and Your mercy comes with it.',
    'I let go of today, the good and the hard. I am ready to rest.',
  ],
  [
    'Lord, I bring You the people who weigh on my heart tonight. You know their names.',
    'Care for them in ways I can’t. And let me sleep, trusting that You are near them too.',
  ],
  [
    'Lord, I am grateful for this moment of stillness, the first all day.',
    'Meet me in it. Let my breathing slow and my shoulders drop. You are with me.',
  ],
  [
    'Lord, I didn’t get everything right today. Thank You that You don’t ask me to be perfect.',
    'Only to come to You. So here I am. Give me rest.',
  ],
  [
    'Lord, when I feel alone at night, remind me that You are closer than my next breath.',
    'Let Your presence fill the quiet. I am held, I am seen, and I am safe with You.',
  ],
  [
    'Lord, thank You for the laughter in this home, the hugs, and even the endless questions.',
    'Help me treasure today’s small moments, and give us all good sleep tonight.',
  ],
  [
    'Lord, I put down the role I play all day: planner, provider, fixer.',
    'Tonight I am simply Your daughter. Let me rest like one.',
  ],
  [
    'Lord, calm the parts of me that are still braced for trouble.',
    'Nothing tonight is too big for You. Let my body learn that it is safe to rest.',
  ],
  [
    'Lord, thank You for walking with me through this whole week, step by step.',
    'Give me rest tonight, and courage for whatever comes next.',
  ],
  [
    'Lord, I am tired in more ways than one. You know exactly how tired.',
    'Refresh my body, my mind and my spirit while I sleep. I trust You with the night.',
  ],
];

/** Days since 1 Jan 1970 in her local time zone, so the prayer changes at her midnight. */
export function localDayNumber(now: Date): number {
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
}

/**
 * Which prayer (or verse) tonight. Before 5 AM still counts as the evening before, so a mom who
 * wakes at 2 AM hears the same prayer as at bedtime. The day number walks through the list, so
 * every item is used once before any repeats.
 */
export function nightIndex(now: Date, length: number): number {
  const evening = new Date(now.getTime());
  if (evening.getHours() < 5) evening.setDate(evening.getDate() - 1);
  const n = localDayNumber(evening) % length;
  return n < 0 ? n + length : n;
}

/** 8 PM to 5 AM, her local time: night prayer is the main button on Today (Barbara, 2026-12-02). */
export function isNightHours(now: Date): boolean {
  const h = now.getHours();
  return h >= 20 || h < 5;
}
