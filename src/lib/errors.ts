/**
 * A short, non-personal code describing what went wrong, e.g. "42501 permission denied".
 * Shown in small print so Barbara can pass it on when something fails.
 */
export function errorDetail(e: unknown): string {
  if (!e || typeof e !== 'object') return String(e ?? 'unknown');
  const err = e as { code?: unknown; status?: unknown; message?: unknown };
  const parts = [err.code, err.status, err.message].filter((p) => p !== undefined && p !== null && p !== '');
  return parts.map(String).join(' ').slice(0, 140) || 'unknown';
}
