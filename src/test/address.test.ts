// Moving from scepter-mom-app.github.io/App/ to app.scepter.mom (Barbara, 2026-12-07).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const html = readFileSync(join(import.meta.dirname, '..', '..', 'index.html'), 'utf8');
const script = html.slice(html.indexOf('ADDRESS:START'), html.indexOf('ADDRESS:END'));
const code = script.slice(script.indexOf('<script>') + 8, script.indexOf('</script>'));

function run(url: string, answer: unknown | Error) {
  const u = new URL(url);
  const replace = vi.fn();
  const replaceState = vi.fn();
  const fetch = vi.fn(async () => {
    if (answer instanceof Error) throw answer;
    return { ok: answer !== null, json: async () => answer };
  });
  const location = { hostname: u.hostname, pathname: u.pathname, search: u.search, hash: u.hash, replace };
  new Function('location', 'history', 'fetch', 'window', code)(location, { replaceState }, fetch, { fetch });
  return { replace, replaceState, fetch };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => vi.restoreAllMocks());

describe('moving to app.scepter.mom', () => {
  it('runs first, before anything else on the page', () => {
    expect(html.indexOf('ADDRESS:START')).toBeLessThan(html.indexOf('THEME:START'));
  });

  it('the old address moves on, keeping her page, once the new address answers', async () => {
    const r = run('https://scepter-mom-app.github.io/App/journal/e/1?x=1#top', { app: 'app.scepter.mom' });
    await tick();
    expect(r.fetch).toHaveBeenCalledWith('https://app.scepter.mom/address.json', { cache: 'no-store' });
    expect(r.replace).toHaveBeenCalledWith('https://app.scepter.mom/journal/e/1?x=1#top');
  });

  it('stays put while the new address is not ready (no answer, or GitHub’s 404 page)', async () => {
    const a = run('https://scepter-mom-app.github.io/App/', new Error('offline'));
    const b = run('https://scepter-mom-app.github.io/App/', null);
    await tick();
    expect(a.replace).not.toHaveBeenCalled();
    expect(b.replace).not.toHaveBeenCalled();
  });

  it('on app.scepter.mom, old links lose "/App" so the right page opens', () => {
    expect(run('https://app.scepter.mom/App/settings?a=1', null).replaceState).toHaveBeenCalledWith(null, '', '/settings?a=1');
    expect(run('https://app.scepter.mom/App', null).replaceState).toHaveBeenCalledWith(null, '', '/');
    const fine = run('https://app.scepter.mom/Apple', null);
    expect(fine.replaceState).not.toHaveBeenCalled();
    expect(fine.fetch).not.toHaveBeenCalled();
  });
});
