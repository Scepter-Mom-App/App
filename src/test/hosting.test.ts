// The app lives at https://app.scepter.mom/ (Barbara, 2026-12-07).
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

describe('hosting on app.scepter.mom', () => {
  it('the build, the domain file and the hand-off all agree', () => {
    expect(read('.github/workflows/deploy.yml')).toMatch(/BASE_PATH: \/\n/);
    expect(read('public/CNAME').trim()).toBe('app.scepter.mom');
    expect(JSON.parse(read('public/address.json'))).toEqual({ app: 'app.scepter.mom' });
  });

  it('payment, gift and reminder links default to the new address', () => {
    for (const f of readdirSync(join(root, 'supabase/functions'))) {
      let src = '';
      try {
        src = read(`supabase/functions/${f}/index.ts`);
      } catch {
        continue;
      }
      if (src.includes("env('APP_URL')")) expect(src, f).toContain("env('APP_URL') || 'https://app.scepter.mom/'");
      if (src.includes("env('ALLOWED_ORIGINS')")) expect(src, f).toContain('https://app.scepter.mom');
    }
  });
});
