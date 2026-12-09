/**
 * Night prayers (Milestone 8, Barbara 2026-12-06: a pre-written set that rotates each night).
 * In her voice ("Lord, ..."), short enough to hear half asleep. Two parts each: shown as two
 * paragraphs and read aloud with a pause between. No Scripture quoted here (the verse comes from
 * the WEB file), no "should", no guilt. Every night prayer ends with NIGHT_ENDING, never changed.
 * All 30 approved by Barbara 2026-12-09 (one moment each; Scripture echoed, never quoted; none ends on
 * "rest" before NIGHT_ENDING). Two parts each, split at a sentence break.
 */
export const NIGHT_ENDING = 'I can rest now. God is in charge.';

export const NIGHT_PRAYERS: readonly (readonly [string, string])[] = [
  [
    'Lord, today was full, and I gave it everything I had. Some of it went well, and some of it didn’t.',
    'I hand the whole day back to You now, the finished and the unfinished. Quiet my mind and hold my heart.',
  ],
  [
    'Lord, today did not go the way I planned. Things broke, plans shifted, and I spent the day catching up.',
    'Thank You for carrying me through it anyway. What went wrong today is safe with You until morning.',
  ],
  [
    'Lord, I’m the only grown-up in this house tonight. I’ve checked the doors, and part of me is still on guard.',
    'You never sleep, so I can. Keep watch over this home and everyone in it.',
  ],
  [
    'Lord, I did my best today, and You saw all of it, even the parts no one thanked me for.',
    'Let that be enough tonight. Give me deep sleep and wake me gently.',
  ],
  [
    'Lord, I bring You the things I couldn’t say out loud today, the words I held back and the feelings I had no time for.',
    'You already know them. I give them to You, because You care for me. Give me peace in their place.',
  ],
  [
    'Lord, this is the first quiet moment I’ve had all day. No one needs me right now.',
    'Meet me here in the stillness. Let my breathing slow and my heart settle. You are with me.',
  ],
  [
    'Lord, I’m not feeling well tonight, and there is no one to take over tomorrow.',
    'Touch my body with Your healing while I sleep. Give me what I need for the morning, one hour at a time.',
  ],
  [
    'Father, I worked all day and came home to a second shift. I gave my patience away until there was none left.',
    'Fill me again while I sleep. Restore what was used up, all the way down.',
  ],
  [
    'Lord, You felt far away today. I prayed in the car and in the kitchen, and heard only quiet.',
    'But my feelings are not the measure of Your love. Even when I can’t sense You, You are here. Hold on to me tonight.',
  ],
  [
    'Lord, we argued tonight, my child and I, and we went to bed with it unfinished.',
    'Soften both our hearts while we sleep. Give me gentle words in the morning, and let love be the first thing we say.',
  ],
  [
    'Lord, thank You for the roof over us, the heat in these rooms and the beds we sleep in tonight.',
    'Every one of them came from Your hand. Keep us safe and warm until morning.',
  ],
  [
    'Father, I cried tonight, after the house went quiet. Some of it was tiredness, and some of it was more.',
    'You keep count of every tear, and none of them are wasted. Hold me close, and let me feel that I am not forgotten.',
  ],
  [
    'Lord, Your love for me did not rise with my good moments today or fall with my hard ones.',
    'I am loved the same at the end of this day as I was at the start. Let that settle deep in me tonight.',
  ],
  [
    'Lord, the dishes are still in the sink and the laundry isn’t folded. Some things didn’t get done today.',
    'They can wait. Right now I am Yours, and nothing else needs me.',
  ],
  [
    'Lord, I bring You the people I love who aren’t under this roof tonight. You know their names and what they’re carrying.',
    'Care for them in ways I can’t. And let me sleep, trusting that You are near them too.',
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
    'You already know what tomorrow needs. Slow my thoughts. Loosen my shoulders. Let me stop planning and simply be held.',
  ],
  [
    'Father, I’m lonely tonight. No one asked how my day went, and no one is here to share the weight.',
    'But You see me, and You want to hear all of it. Come close in this quiet room, and let me feel that I am not alone.',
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
    'Let my muscles soften. Let my breathing slow. You give rest to those You love, and tonight I receive it. I don’t have to earn sleep.',
  ],
  [
    'Lord, I’m thinking about my children’s other parent, and my heart feels tight. I give You the hurt, the frustration and the things I can’t control.',
    'Guard my children’s hearts. Guard mine. Give me wisdom for tomorrow and peace for tonight.',
  ],
  [
    'Father, I’m afraid of what’s ahead: the decisions, the changes, the years I can’t see.',
    'But You already know every one of them, and You are already there. I don’t need the whole road tonight. I only need to know that You hold it.',
  ],
  [
    'Lord, I’m grieving something tonight: the life I thought I’d have, the help I hoped for, the plans that changed.',
    'You are close to the brokenhearted. Sit with me in this. You don’t rush me, and You don’t leave. Let Your comfort cover me like a blanket.',
  ],
  [
    'Father, thank You for today: the small laugh, the hug, the meal on the table, the moment it all felt okay.',
    'I don’t want to fall asleep only counting what went wrong. You were good to us today. Let gratitude be the last thing on my heart.',
  ],
  [
    'Lord, I wonder if I’m enough for my children. Some days I don’t feel like it.',
    'But You chose me to be their mother, and You fill in every gap I can’t. Tonight, let me believe that I am loved, and that I am enough in You.',
  ],
  [
    'Father, I can’t sleep, and I don’t even know why. I don’t need to explain it. You understand me fully.',
    'So I’ll just breathe and stay here with You. Let Your quiet fill this room. Let my mind grow still, and let sleep come gently when it’s ready.',
  ],
  [
    'Lord, my children are asleep, and they are safe in Your hands. Watch over them through the night, and watch over me too.',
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
