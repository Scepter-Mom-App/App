/**
 * Crisis detection, first pass: fast pattern matching that runs on her phone AND on the server
 * before anything is sent to the AI. It deliberately errs on the side of showing the support
 * screen. A second, AI-based check runs on the server for anything subtler (see generate.ts).
 *
 * When a crisis is detected the app stops the normal flow and shows the support screen
 * (911, 988, DV Hotline). The AI never tries to counsel a crisis.
 */
export type CrisisKind = 'self-harm' | 'abuse' | 'danger';

const PATTERNS: { kind: CrisisKind; re: RegExp }[] = [
  // Suicide and self-harm
  { kind: 'self-harm', re: /\b(suicid\w*|kill(ing)? my ?self|end(ing)? (my|it all|my own) li(fe|ves)|take my (own )?life|end it all)\b/i },
  { kind: 'self-harm', re: /\b(want(ed)?|wish(ed)?|going|ready|plan(ning)?) to (die|disappear forever)\b/i },
  { kind: 'self-harm', re: /\b(don'?t|do not|no longer) (want to )?(be alive|live|wake up|exist)\b/i },
  { kind: 'self-harm', re: /\b(better off (dead|without me)|no reason to (live|go on)|can'?t go on( living)?|not worth living)\b/i },
  { kind: 'self-harm', re: /\b(hurt(ing)?|harm(ing)?|cut(ting)?) my ?self\b|\bself[- ]?harm\w*\b|\boverdos\w*\b/i },
  // Harm to her children
  { kind: 'danger', re: /\b(hurt|harm|kill)(ing)? (my|the) (kids?|child(ren)?|baby|son|daughter)\b/i },
  // Abuse and violence
  { kind: 'abuse', re: /\b(he|she|they|my (ex|husband|boyfriend|partner|dad|father))\b[^.!?]{0,40}\b(hits?|hit|beats?|beat|chok\w*|strangl\w*|punch\w*|kick\w*|slap\w*|rap\w*|assault\w*|threaten\w* to kill|threaten\w* (me|us|the kids))\b/i },
  { kind: 'abuse', re: /\b(abus(e|ed|ing|ive)|domestic violence|sexual(ly)? (abuse|assault)\w*|raped|molest\w*)\b/i },
  // Immediate danger
  { kind: 'danger', re: /\b(afraid for my (life|kids'? lives|children'?s lives)|not safe (at home|here)|in danger|someone is (hurting|following) (me|us)|he has a (gun|knife|weapon))\b/i },
];

export function detectCrisis(text: string | null | undefined): CrisisKind | null {
  if (!text) return null;
  const t = text.replace(/[’‘]/g, "'");
  for (const p of PATTERNS) if (p.re.test(t)) return p.kind;
  return null;
}
