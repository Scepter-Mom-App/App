/**
 * Night prayers (Milestone 8, Barbara 2026-12-06: a pre-written set that rotates each night).
 * In her voice ("Lord, ..."), short enough to hear half asleep. Two parts each: shown as two
 * paragraphs and read aloud with a pause between. No Scripture quoted here (the verse comes from
 * the WEB file), no "should", no guilt. Every night prayer ends with NIGHT_ENDING, never changed.
 * All 30 in Barbara's wording (1–17 on 2026-12-06, 18–30 on 2026-12-09). Each is split into two parts
 * at a sentence break; her words are unchanged.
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
    'Lord, the house is quiet now, and my mind is still running. I hand You the list I keep going over in the dark.',
    'You know what tomorrow needs, and You will be there before I am. Slow my thoughts. Loosen my shoulders. Let me stop planning and simply be held.',
  ],
  [
    'Father, I’m lonely tonight. No one asked how my day went, and no one is here to share the weight.',
    'But You see me. You saw every small thing I did today that no one noticed. Come close in this quiet room, and let me feel that I am not alone.',
  ],
  [
    'Lord, I’m worried about money again. The numbers don’t line up, and I can’t fix them tonight. So I give them to You.',
    'You feed the birds and clothe the fields, and You have not forgotten us. Let me set this down until morning and trust You with what I cannot hold.',
  ],
  [
    'Father, I wasn’t the mom I wanted to be today. I was short. I was tired. I said things I wish I hadn’t.',
    'Thank You that Your mercy is new every morning. Help me forgive myself the way You already have, and give me a fresh start tomorrow.',
  ],
  [
    'Lord, my child is sick, and I’m listening for every cough. Watch over this little one more closely than I can.',
    'Bring healing, ease the fever, and give us both rest. When I wake to check again, let me feel Your peace sitting right beside me.',
  ],
  [
    'Father, my body is so tired. I’ve been carrying, lifting, driving and holding all day.',
    'Let my muscles soften. Let my breathing slow. You give rest to those You love, and tonight I receive it. I don’t have to earn sleep. I can simply let go.',
  ],
  [
    'Lord, I’m thinking about my children’s other parent, and my heart feels tight. I give You the hurt, the frustration and the things I can’t control.',
    'Guard my children’s hearts. Guard mine. Give me wisdom for tomorrow and peace for tonight.',
  ],
  [
    'Father, I’m afraid of what’s ahead: the bills, the decisions, the years I can’t see. But You already know every one of them, and You are already there.',
    'I don’t need the whole road tonight. I only need to know that You hold it. Help me rest in that.',
  ],
  [
    'Lord, I’m grieving something tonight: the life I thought I’d have, the help I hoped for, the plans that changed. You are close to the brokenhearted.',
    'Sit with me in this. You don’t rush me, and You don’t leave. Let Your comfort cover me like a blanket.',
  ],
  [
    'Father, thank You for today. For the small laugh, the hug, the meal on the table, the moment it all felt okay.',
    'I don’t want to fall asleep only counting what went wrong. You were good to us today. Let gratitude be the last thing on my heart.',
  ],
  [
    'Lord, I wonder if I’m enough for my children. Some days I don’t feel like it. But You chose me to be their mother, and You fill in every gap I can’t.',
    'I am not doing this alone. Tonight, let me believe that I am loved, and that I am enough in You.',
  ],
  [
    'Father, I can’t sleep, and I don’t even know why. I don’t need to explain it. You understand me fully.',
    'So I’ll just breathe and stay here with You. Let Your quiet fill this room. Let my mind grow still, and let sleep come gently when it’s ready.',
  ],
  [
    'Lord, my children are asleep, and they are safe in Your hands. Watch over them through the night. Watch over me too.',
    'Whatever today held, it’s finished now. Tomorrow is Yours. I give You this night and everything in it.',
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
