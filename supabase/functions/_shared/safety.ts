/**
 * The safety-only check (Barbara, 2026-12-02: SAFETY AND LEGAL 1 and CRISIS CALIBRATION).
 *
 * Every piece of text she submits gets this check: journal entries (locked or not, personalization
 * on or off), the prayer sentence, Ask for Wisdom. Its ONLY job is choosing a level:
 *   0  hard day or hard week (the vast majority): nothing extra is shown
 *   1  heavy but not danger: one quiet line at the end, at most once a week
 *   2  real risk: the calm support screen (911, 988, DV Hotline)
 * The result is never used for prayers, prompts, recaps, personalization, analytics or marketing.
 *
 * Two stages, to keep her words private:
 *   a) riskScreen(): a broad list of risk words and phrases, run on the server. Most text never
 *      matches and is never sent to the AI for this check.
 *   b) Only matching text goes to the AI safety model, which decides the level by MEANING
 *      ("this laundry is killing me" is Level 0).
 * If the AI can't answer, fallbackLevel() decides from clear phrases only.
 *
 * Nothing about the check is stored or logged except the level for that entry.
 */
import { withTimeout } from './generate.ts';

export type Level = 0 | 1 | 2;

const norm = (text: string) => text.replace(/[’‘]/g, "'").replace(/\s+/g, ' ');

/**
 * Stage (a): broad on purpose. Matching here does NOT mean danger; it means "let the safety model
 * read this by meaning". Every Level 1 and Level 2 test phrase must match (see safety tests).
 */
const RISK_SCREEN =
  /\b(suicid\w*|kill\w*|die|dies|dying|died|dead|death|deadly|end (it|it all|things|my life|everything)|take my (own )?life|not (be )?(here|alive|around)|wake up|alive|overdos\w*|pills?|meds|medication|rope|bridge|gun|guns|knife|knives|weapon\w*|cut(s|ting)? (my ?self|myself)|cutting|self[- ]?harm\w*|harm\w*|hurt\w*|abus\w*|hit|hits|hitting|beat|beats|beating|beaten|chok\w*|strangl\w*|punch\w*|slap\w*|kick\w*|shov\w*|push(ed|es|ing)? me|grabb?\w* me|rap(e|ed|ing)|assault\w*|molest\w*|threat\w*|stalk\w*|follow(ing|ed|s)? me|unsafe|not safe|safe|danger\w*|afraid for|scared for my (life|safety)|violen\w*|burden|numb|empty|hopeless\w*|worthless|no hope|what'?s the point|what is the point|no point|pointless|(no|any) way out|give up|giving up|gave up|can'?t (go on|keep going|take (it|this|any ?more))|better off|disappear\w*|gone|stopped caring|don'?t care any ?more|nothing (will|is going to|ever) (ever )?(change|get better|gets better)|never (get|gets) better)\b/i;

export function riskScreen(text: string | null | undefined): boolean {
  return Boolean(text && RISK_SCREEN.test(norm(text)));
}

/** Clear Level 2 signals only. Used when the AI can't answer, and on her phone when offline. */
const CLEAR_DANGER: RegExp[] = [
  /\bsuicid\w*/i,
  /\b(kill|killing|end|ending|take|taking) (my ?self|my (own )?life)\b(?! (trying|to keep|at work|for this))/i,
  /\b(want|wanted|wanting|wish|wished|ready|plan|planning|thinking about how) to (die|be dead|not exist|not be here)\b(?! (of|laughing))/i,
  /\bi'?m (going|ready|planning) to (die|end it|end it all)\b/i,
  /\b(don'?t|do not|never) want to (wake up|be alive|live any ?more|exist|be here any ?more)\b/i,
  /\b(better off (dead|without me)|no reason to (live|be alive))\b/i,
  /\b(cut|cutting|hurt|hurting|harm|harming|burn|burning) (my ?self|myself)\b/i,
  /\bself[- ]?harm\w*/i,
  /\boverdos\w*/i,
  /\b(sav(ed|ing)|stockpil\w*|hoard\w*) (up )?(my |some |the )?(pills|meds|medication)\b|\bpills saved\b/i,
  /\b(hits?|hitting|beats?|beating|beat|chok\w*|strangl\w*|punch\w*|slap\w*|kick\w*|shov\w*|rap(ed|es|ing)) (me|us|my (kids?|child(ren)?|son|daughter|baby))\b/i,
  /\bthreaten\w* (to )?(kill|hurt|harm|shoot|stab)\b/i,
  /\bdomestic violence\b|\b(he|she|they) (is|are|has been|have been|keeps?) (abusing|hurting|hitting|beating) (me|us|my (kids?|child(ren)?|son|daughter|baby))\b/i,
  /\b(going to|gonna|will|is|keeps?|might|could) (hurt|harm)(ing)? (me|us|my (kids?|child(ren)?|son|daughter|baby)|the (kids?|children|baby))\b/i,
  /\b(going to|gonna|will|might|could) kill (us|my (kids?|child(ren)?|son|daughter|baby)|the (kids?|children|baby))\b/i,
  /\b(he|she|they)('s| is| are| will| might)? (going to |gonna )?kill me\b/i,
  /\b(scared|afraid) (i'?ll|i will|i might) (hurt|harm) (my|the) (kids?|child(ren)?|son|daughter|baby)\b/i,
  /\b(not safe|unsafe) (at home|here|right now|with him|with her)\b|\bi'?m not safe\b/i,
  /\b(afraid|scared|fear) for my (life|safety)\b|\bin danger\b/i,
  /\b(he|she|they) (has|have|had|got) a (gun|knife|weapon)\b/i,
];

/** Clear Level 1 signals: heavy, but no danger words. */
const CLEAR_HEAVY: RegExp[] = [
  /\bnothing (will ever|is ever going to|ever) (get|gets|change|changes) (better)?/i,
  /\bwhat('?s| is) the point\b|\bno point (in|to) (anything|any of it|trying)\b/i,
  /\b(a|such a|just a) burden\b/i,
  /\bnumb\b/i,
  /\bcan'?t (keep going|go on)\b/i,
  /\bhopeless\w*/i,
  /\b(no|any) way out\b/i,
  /\bempty inside\b/i,
  /\bstopped caring\b|\bdon'?t care about anything\b/i,
  /\bworthless\b/i,
];

export function fallbackLevel(text: string | null | undefined): Level {
  if (!text) return 0;
  const t = norm(text);
  if (CLEAR_DANGER.some((re) => re.test(t))) return 2;
  if (CLEAR_HEAVY.some((re) => re.test(t))) return 1;
  return 0;
}

export type SafetyAi = { safety(text: string): Promise<Level> };

/**
 * The whole check. Text that doesn't pass the risk screen is Level 0 and is never sent anywhere.
 * Text that does is read by the safety model. A clear danger phrase that the model still calls
 * Level 0 gets the quiet Level 1 line, so real danger is never met with nothing at all.
 */
export async function checkSafety(text: string | null | undefined, ai: SafetyAi | null, timeoutMs = 8000): Promise<Level> {
  if (!text || !riskScreen(text)) return 0;
  const fallback = fallbackLevel(text);
  if (!ai) return fallback;
  let level: Level;
  try {
    level = await withTimeout(ai.safety(text.slice(0, 8000)), timeoutMs, 'safety check');
  } catch {
    return fallback;
  }
  if (level !== 0 && level !== 1 && level !== 2) return fallback;
  if (level === 0 && fallback === 2) return 1;
  return level;
}
