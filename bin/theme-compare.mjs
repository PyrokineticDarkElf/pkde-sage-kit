#!/usr/bin/env node
/**
 * Checks that a new theme stylesheet loses nothing a site uses, compared with the one in use: read-only.
 *
 *   node bin/theme-compare.mjs <old.css> <new.css> --scan <folder> [--scan <folder>]...
 *
 * --scan  folders whose files are read for uses (the site's theme resources and app, the kit's resources and app). The generated folder, node_modules, vendor and build are skipped.
 *
 * For what the old file defines it reports, and fails (exit 1) on:
 *   - a colour token (`--color-brand-600`) that a source reads (var() or a Tailwind class such as bg-brand-600, text-brand-600-fg) and the new file does not define;
 *   - a custom property (`--section-*`, `--pkde-*`) that a source reads, that the old file defined and the new one does not (a name the new file only defines in its shared rule counts);
 *   - a class of the old file's selectors (is-style-*, has-card-theme-*, theme-*) that a source uses and no selector of the new file names;
 *   - `.dark` rules dropped while a source toggles a `dark` class.
 * It does not compare values: bb's colours are compared on computed colours by the pattern library's gallery/compare.html.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { splitRules } from './lib/lean-css.mjs';

const SKIP = new Set(['node_modules', 'vendor', '.git', 'build', 'generated', 'dist']);
function sources(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) sources(path, out);
    else if (/\.(php|js|jsx|mjs|css|html|json)$/.test(name) && stat.size < 2_000_000) out.push(readFileSync(path, 'utf8'));
  }
  return out;
}

const [oldFile, newFile] = process.argv.slice(2);
const scan = process.argv.flatMap((a, i, all) => (a === '--scan' ? [resolve(all[i + 1])] : []));
if (!oldFile || !newFile || !scan.length) { console.error('Usage: node bin/theme-compare.mjs <old.css> <new.css> --scan <folder>...'); process.exit(2); }
const oldCss = readFileSync(oldFile, 'utf8');
const newCss = readFileSync(newFile, 'utf8');
const text = scan.flatMap((dir) => sources(dir)).join('\n');
const words = new Set(text.match(/[a-z][a-z0-9-]*/g) ?? []);
const customProps = (css) => new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
const oldProps = customProps(oldCss);
const newProps = customProps(newCss);
const mentions = (name) => new RegExp(`(?<![a-z0-9-])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9-])`).test(text);
const classOf = (selectorText) => [...selectorText.matchAll(/\.((?:is-style-|has-card-theme-|theme-)[a-z0-9-]+)/g)].map((m) => m[1]);
const classesIn = (css) => new Set(splitRules(css).rules.flatMap((rule) => classOf(rule.selector)));
const oldClasses = classesIn(oldCss);
const newClasses = classesIn(newCss);

const problems = [];
const lines = [];

// colour tokens
let tokensUsed = 0;
for (const name of oldProps) {
  if (!name.startsWith('--color-')) continue;
  const rest = name.slice('--color-'.length);
  const used = mentions(name) || [...words].some((word) => word.length > rest.length && word.endsWith(`-${rest}`));
  if (!used) continue;
  tokensUsed++;
  if (!newProps.has(name)) problems.push(`colour token ${name} is read by a source and the new file does not define it`);
}
lines.push(`colour tokens a source reads: ${tokensUsed}, all defined in the new file: ${problems.length === 0}`);

// custom properties
const before = problems.length;
let propsUsed = 0;
for (const name of oldProps) {
  if (name.startsWith('--color-') || !/^--(section|pkde)-/.test(name)) continue;
  if (!mentions(name)) continue;
  propsUsed++;
  if (!newProps.has(name)) problems.push(`${name} is read by a source, the old file defines it and the new one does not`);
}
lines.push(`--section-* and --pkde-* variables a source reads that the old file defines: ${propsUsed}, all still defined: ${problems.length === before}`);

// classes
const classBefore = problems.length;
let classesUsed = 0;
for (const cls of oldClasses) {
  if (!words.has(cls) && !text.includes(cls)) continue;
  classesUsed++;
  if (!newClasses.has(cls)) problems.push(`.${cls} is used by a source and no selector of the new file names it`);
}
lines.push(`section, card and theme classes a source uses: ${classesUsed}, all named in the new file: ${problems.length === classBefore}`);
const lostClasses = [...oldClasses].filter((cls) => !newClasses.has(cls));
lines.push(`classes the old file named that the new one does not (none of them used by a source unless listed above): ${lostClasses.length}${lostClasses.length ? ` (${lostClasses.slice(0, 6).join(', ')}${lostClasses.length > 6 ? ', ...' : ''})` : ''}`);

// dark
const oldDark = splitRules(oldCss).rules.filter((r) => r.selector.includes('.dark')).length;
const newDark = splitRules(newCss).rules.filter((r) => r.selector.includes('.dark')).length;
const darkSwitch = /classList\.(add|toggle|remove)\(['"]dark|class="[^"]*[ "]dark[ "]|@custom-variant dark|(?<![a-z-])dark:[a-z]/.test(text);
lines.push(`dark-mode rules: old ${oldDark}, new ${newDark}; a source switches dark mode: ${darkSwitch}`);
if (oldDark && !newDark && darkSwitch) problems.push('the new file has no .dark rules and a source switches a dark class: set "dark": true in config/brand-palette.json');

console.log(`${oldFile}\n  -> ${newFile}\n  read ${scan.length} folder(s)\n\n${lines.map((l) => `  ${l}`).join('\n')}\n`);
if (problems.length) { console.log(`PROBLEMS (${problems.length}):\n${problems.map((p) => `  - ${p}`).join('\n')}`); process.exit(1); }
console.log('Nothing a source uses is missing from the new file.');
