/**
 * The daily prayer's wait and reveal (Barbara, 2026-12-07; approved demo "PrayerRevealC").
 * Orb while it is written (at least ~1.5 s, so it never flickers), then the prayer settles in line by line
 * like ink: each line from 7px blur, 10px lower and clear, into focus over 1.2 s, 0.42 s apart.
 * Then the verse and the buttons fade in.
 */
export const REVEAL = {
  /** The orb stays at least this long, even when the prayer comes back at once. Tests set it to 0. */
  minWaitMs: 1500,
  /** After this, the small line under the orb gently changes. */
  slowAfterMs: 10_000,
  firstLineDelay: 0.15,
  lineGap: 0.42,
};

/** Seconds after the reveal starts that line i begins. */
export const lineDelay = (i: number) => REVEAL.firstLineDelay + i * REVEAL.lineGap;
/** The verse and buttons come in as the last line settles. */
export const afterDelay = (lines: number) => lineDelay(Math.max(0, lines - 1)) + 0.65;

const LONG = 90;

/**
 * Splits the prayer into lines by sentence; a long sentence is split once more at a comma or semicolon
 * near its middle (never mid-phrase). Joining the lines with spaces gives back the prayer's words.
 */
export function prayerLines(text: string): string[] {
  const out: string[] = [];
  for (const para of text.split(/\n+/)) {
    const sentences = para.trim().match(/[^.!?…]+(?:[.!?…]+["”’)]*|$)/g) ?? [];
    for (const raw of sentences) {
      const s = raw.trim();
      if (!s) continue;
      if (s.length <= LONG) {
        out.push(s);
        continue;
      }
      out.push(...splitPhrase(s));
    }
  }
  return out;
}

function splitPhrase(s: string): string[] {
  const breaks = [...s.matchAll(/[,;:—] /g)].map((m) => m.index! + 1);
  if (!breaks.length) return [s];
  const mid = s.length / 2;
  const at = breaks.reduce((best, b) => (Math.abs(b - mid) < Math.abs(best - mid) ? b : best));
  const a = s.slice(0, at).trim();
  const b = s.slice(at).trim();
  if (a.length < 20 || b.length < 20) return [s];
  return [...(a.length > LONG ? splitPhrase(a) : [a]), ...(b.length > LONG ? splitPhrase(b) : [b])];
}
