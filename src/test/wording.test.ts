// NEVER "THERAPY" (Barbara, 2026-12-02: SAFETY AND LEGAL 5). Scepter is a prayer and Scripture app.
// Fails the build if these words appear in user-facing text: the app's screens and data, page titles
// and app metadata. Allowed only where we say what Scepter is NOT: the Terms, the support page and the
// onboarding disclosure.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..');

export const NEVER = /\b(therap(y|ies|ist|ists|eutic)|counsel(l)?(ing|or|ors)|mental[- ]health support|treatments?|diagnos(e|es|ed|is|ing))\b/i;

const ALLOWED = new Set([
  'src/pages/CrisisSupport.tsx', // the support page
  'src/data/crisisResources.ts', // the support page's resources
  'src/data/disclosures.ts', // "Scepter is not a person, a counselor or an emergency service."
  'src/pages/legal/Terms.tsx', // the Terms
]);

// Scripture is never altered ("Wonderful Counselor", Isaiah 9:6), so the Bible text is not checked.
const SKIP = new Set(['src/data/verses.json']);

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === 'test' ? [] : walk(p);
    return /\.(tsx?|json|html|css)$/.test(name) ? [p] : [];
  });
}

/** Comments are for developers, not her: remove them before checking. */
const stripComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1').replace(/<!--[\s\S]*?-->/g, '');

const files = [
  ...walk(join(ROOT, 'src')),
  join(ROOT, 'index.html'),
  join(ROOT, 'vite.config.ts'), // app name, description and manifest
  ...readdirSync(join(ROOT, 'supabase/functions/_shared/data'))
    .filter((f) => f.startsWith('fallback'))
    .map((f) => join(ROOT, 'supabase/functions/_shared/data', f)),
]
  .map((p) => relative(ROOT, p))
  .filter((p) => !ALLOWED.has(p) && !SKIP.has(p));

describe('never "therapy" in user-facing text', () => {
  it('checks the app’s screens, data, title and metadata', () => {
    expect(files.length).toBeGreaterThan(30);
    expect(files).toContain('index.html');
  });

  it.each(files)('%s', (file) => {
    const text = stripComments(readFileSync(join(ROOT, file), 'utf8'));
    const m = text.match(NEVER);
    expect(m?.[0] ?? null, m ? `"${m[0]}" in ${file}` : '').toBeNull();
  });

  it('catches the words it should', () => {
    for (const w of ['therapy', 'Therapist', 'counseling', 'counselor', 'mental health support', 'treatment', 'diagnose']) expect(w).toMatch(NEVER);
    expect('wise counsel').not.toMatch(NEVER); // a Bible word, not a service
  });
});

// NEVER "generated" (Barbara, 2026-12-13): prayers are "written for you", never "generated" or "AI-generated".
// Checked everywhere she reads, with no exceptions (comments are for developers and are not checked).
export const NO_GENERATED = /\b(ai[- ])?generated\b/i;
const everything = [...files, ...ALLOWED];

describe('never "generated" in user-facing text', () => {
  it.each(everything)('%s', (file) => {
    const text = stripComments(readFileSync(join(ROOT, file), 'utf8'));
    const m = text.match(NO_GENERATED);
    expect(m?.[0] ?? null, m ? `"${m[0]}" in ${file}` : '').toBeNull();
  });

  it('catches the words it should', () => {
    for (const w of ['generated', 'AI-generated', 'AI generated']) expect(w).toMatch(NO_GENERATED);
    expect('written for you').not.toMatch(NO_GENERATED);
  });
});
