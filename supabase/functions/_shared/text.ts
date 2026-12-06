/** Small text helpers shared by the server functions (no imports, so any function can use them). */

/** Plain, single-spaced text; nothing invisible; cut to length. */
export function cleanText(x: unknown, max: number, multiline = false): string | null {
  if (typeof x !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  let s = x.replace(/[\u0000-\u0008\u000B-\u001F\u007F\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF]/g, '');
  s = multiline ? s.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ');
  s = s.trim().slice(0, max).trim();
  return s || null;
}
