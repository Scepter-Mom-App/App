/**
 * Draws a prayer as a share card (1080 x 1350, a portrait size that suits social apps),
 * in Scepter's style, entirely on her phone. Nothing is uploaded.
 */
import { DIVINE_NAME } from '../../supabase/functions/_shared/scripture.ts';

const W = 1080;
const H = 1350;
const M = 96;
const C = { paper: '#F5F4F2', ink: '#1B1320', tyrian: '#66023C', grey: '#6E6672', rule: '#D8D3D6', gilt: '#A88550' };

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/** Fits text into a box by shrinking the font until it fits. Returns the lines and size used. */
function fit(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, maxWidth: number, maxHeight: number, start: number, lead: number) {
  for (let px = start; px >= 18; px -= 1) {
    ctx.font = font(px);
    const lines = wrap(ctx, text, maxWidth);
    if (lines.length * px * lead <= maxHeight) return { lines, px };
  }
  ctx.font = font(18);
  return { lines: wrap(ctx, text, maxWidth), px: 18 };
}

export async function drawShareCard(p: { verseText: string; verseRef: string; prayer: string }): Promise<Blob> {
  const serif = (px: number, italic = false) => `${italic ? 'italic ' : ''}400 ${px}px "EB Garamond", serif`;
  const sans = (px: number, weight = 500) => `${weight} ${px}px "Schibsted Grotesk", sans-serif`;
  try {
    await Promise.all([document.fonts.load(serif(40)), document.fonts.load(serif(40, true)), document.fonts.load(sans(28))]);
  } catch {
    /* the fonts are stored in the app; this only waits for them */
  }

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'top';

  // Wordmark
  ctx.font = serif(52);
  ctx.fillStyle = C.ink;
  ctx.fillText('Scepter', M, M);
  const wm = ctx.measureText('Scepter').width;
  ctx.fillStyle = C.tyrian;
  ctx.fillText('.', M + wm, M);
  // Tyrian bar
  ctx.fillRect(M, M + 92, W - 2 * M, 6);

  // Verse ("LORD" shown as "Lord" here; small caps aren't available in canvas)
  const verse = p.verseText.replace(DIVINE_NAME, (_m, w: string, s?: string) => w[0] + w.slice(1).toLowerCase() + (s ? s.toLowerCase() : ''));
  let y = M + 150;
  const v = fit(ctx, verse, (px) => serif(px), W - 2 * M, 330, 50, 1.32);
  ctx.fillStyle = C.ink;
  for (const line of v.lines) {
    ctx.font = serif(v.px);
    ctx.fillText(line, M, y);
    y += v.px * 1.32;
  }
  ctx.font = sans(28);
  ctx.fillStyle = C.grey;
  ctx.fillText(`${p.verseRef} · World English Bible`, M, y + 12);
  y += 80;

  // Thin gilt rule
  ctx.fillStyle = C.gilt;
  ctx.fillRect(M, y, 120, 2);
  y += 40;

  // Prayer
  const bottom = H - M - 60;
  const pr = fit(ctx, p.prayer, (px) => serif(px, true), W - 2 * M, bottom - y, 36, 1.42);
  ctx.fillStyle = C.ink;
  for (const line of pr.lines) {
    ctx.font = serif(pr.px, true);
    ctx.fillText(line, M, y);
    y += pr.px * 1.42;
  }

  // Footer
  ctx.font = sans(26);
  ctx.fillStyle = C.tyrian;
  ctx.fillText('Come boldly.', M, H - M - 26);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('image'))), 'image/png'));
}

/** Opens the phone's share sheet with the image, or downloads it where sharing isn't available. */
export async function sharePrayerImage(p: { verseText: string; verseRef: string; prayer: string }): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = await drawShareCard(p);
  const file = new File([blob], 'scepter-prayer.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'A prayer from Scepter' });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'scepter-prayer.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}
