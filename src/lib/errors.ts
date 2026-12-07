/**
 * A short, non-personal code describing what went wrong, e.g. "42501 permission denied".
 * Written to the browser console only: she never sees codes (design checkpoint, 2026-12-07).
 */
export function errorDetail(e: unknown): string {
  if (!e || typeof e !== 'object') return String(e ?? 'unknown');
  const err = e as { code?: unknown; status?: unknown; message?: unknown };
  const parts = [err.code, err.status, err.message].filter((p) => p !== undefined && p !== null && p !== '');
  return parts.map(String).join(' ').slice(0, 140) || 'unknown';
}
