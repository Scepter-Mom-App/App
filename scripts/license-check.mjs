// License check (Barbara, 2026-12-16, for the business insurance application).
// Lists every package in package-lock.json with its license, and fails if any license is not on the allowed list.
// Also checks that the server functions (supabase/functions/*/deno.json) only use packages pinned in package-lock.json,
// so they are covered by the same check.
//
//   npm run license-check            the full list, then the result
//   node scripts/license-check.mjs --quiet   the result only (used by `npm run build`, before every deploy)
//
// No extra tools: it reads the license each package declares, as recorded in package-lock.json.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

/** Permissive licenses: anyone may use, change and sell software built with them, keeping the notice. */
const ALLOWED = new Set([
  'MIT',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  '0BSD',
  'Apache-2.0',
  'OFL-1.1', // fonts (EB Garamond, Schibsted Grotesk)
  'BlueOak-1.0.0',
  'Unlicense',
  'CC0-1.0',
  'Python-2.0',
]);

/**
 * Allowed only for named build and test tools that never ship inside the app. A new package with one of these
 * licenses fails until it is looked at and added here by name.
 * - MPL-2.0 (lightningcss): file-level copyleft; it only applies to its own source files, not to CSS it produces.
 * - CC-BY-4.0 (caniuse-lite): browser-support data used while building; attribution is in its package.
 */
const BUILD_TOOL_ONLY = {
  'MPL-2.0': /^lightningcss(-|$)/,
  'CC-BY-4.0': /^caniuse-lite$/,
};

const quiet = process.argv.includes('--quiet');
const root = new URL('..', import.meta.url).pathname;
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));

/** "(MIT OR CC0-1.0)" → passes if any choice is allowed. "A AND B" needs both. */
function allowed(expr, name, dev) {
  const one = (id) => ALLOWED.has(id) || (dev && BUILD_TOOL_ONLY[id]?.test(name));
  const e = expr.replace(/[()]/g, '').trim();
  if (/ AND /.test(e)) return e.split(/ AND /).every((p) => allowed(p, name, dev));
  return e.split(/ OR /).some((id) => one(id.trim()));
}

const rows = [];
const problems = [];
const versions = new Map();
for (const [path, info] of Object.entries(lock.packages ?? {})) {
  if (!path) continue; // the app itself
  const name = path.replace(/^.*node_modules\//, '');
  const license = info.license ?? '';
  versions.set(`${name}@${info.version}`, true);
  rows.push({ name, version: info.version, license: license || '(none)', use: info.dev ? 'build/test' : 'app' });
  if (!license) problems.push(`${name} ${info.version}: no license declared`);
  else if (!allowed(license, name, Boolean(info.dev))) problems.push(`${name} ${info.version}: ${license}${info.dev ? '' : ' (ships in the app)'}`);
}

// Server functions: every npm: import must be a package pinned in package-lock.json.
const fnDir = join(root, 'supabase/functions');
for (const fn of readdirSync(fnDir)) {
  const file = join(fnDir, fn, 'deno.json');
  if (!existsSync(file)) continue;
  for (const spec of Object.values(JSON.parse(readFileSync(file, 'utf8')).imports ?? {})) {
    if (typeof spec !== 'string') continue;
    if (!spec.startsWith('npm:')) {
      problems.push(`supabase/functions/${fn}: "${spec}" is not an npm package, so it can't be checked`);
      continue;
    }
    if (!versions.has(spec.slice(4))) problems.push(`supabase/functions/${fn}: ${spec.slice(4)} is not pinned in package-lock.json`);
  }
}

if (!quiet) {
  rows.sort((a, b) => a.name.localeCompare(b.name));
  for (const r of rows) console.log(`${r.name} ${r.version}  ${r.license}  (${r.use})`);
  console.log('');
}
const counts = {};
for (const r of rows) counts[r.license] = (counts[r.license] ?? 0) + 1;
console.log(
  `License check: ${rows.length} packages. ` +
    Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([l, n]) => `${l} ${n}`)
      .join(', '),
);
if (problems.length) {
  console.error(`License check FAILED (${problems.length}):`);
  for (const p of problems) console.error(`  - ${p}`);
  console.error('See docs/quality-control.md, "Code copyright check".');
  process.exit(1);
}
console.log('License check passed: every license is on the allowed list.');
