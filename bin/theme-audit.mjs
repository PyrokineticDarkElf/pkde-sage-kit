#!/usr/bin/env node
/**
 * Audits the CSS a theme generates (resources/css/generated/brand-tokens.css and section-themes.css): how many bytes each part takes, and which of the custom properties
 * and classes it defines anything actually reads. It answers "what is in this theme that nothing uses?" before anyone changes the generator.
 *
 *   node bin/theme-audit.mjs --theme-dir <theme folder> [--scan <folder>]... [--json]
 *
 * --theme-dir  the theme folder whose resources/css/generated is audited (default: the current folder)
 * --scan       a folder whose files are read for uses (repeat it): the kit, the theme's own resources/app, the pattern library. The generated folder, node_modules, vendor,
 *              public/build and .git are skipped. Default: <theme folder>/resources, <theme folder>/app and this kit.
 *
 * A use is a literal `--name` (var(--color-brand-600), a `[--section-bg]`), a Tailwind utility (`bg-brand-600`, `text-brand-600-fg`), a class (`is-style-role-brand`,
 * `theme-alpha`, `has-card-theme-brand-x`, `.dark`) or the pattern library's role classes. Read-only: nothing is written.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const SKIP = new Set(['node_modules', 'vendor', '.git', 'build', 'generated', 'dist', 'rendered', 'base', 'themes', 'reports']);
const TEXT = /\.(php|js|jsx|mjs|css|html|json|md|blade\.php)$/;
const UTILITIES = 'bg|text|border|ring|fill|stroke|outline|from|via|to|divide|decoration|accent|caret|shadow|placeholder|border-t|border-b|border-l|border-r|ring-offset';

function files(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) files(path, out);
    else if (TEXT.test(name) && stat.size < 2_000_000) out.push(path);
  }
  return out;
}

/** Top-level rules of a stylesheet: [{selector, body, bytes}] (at-rules such as @theme keep their inner text as the body). */
function rules(css) {
  const out = [];
  let depth = 0;
  let start = 0;
  let selector = '';
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (comment) => ' '.repeat(0) + (comment.includes('\n') ? '\n' : ''));
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') {
      if (depth === 0) selector = text.slice(start, i).trim();
      depth++;
    } else if (text[i] === '}') {
      depth--;
      if (depth === 0) { out.push({ selector, body: text.slice(text.indexOf('{', start) + 1, i), bytes: i + 1 - start }); start = i + 1; }
    }
  }
  return out;
}

const declarations = (body) => [...body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map((m) => ({ name: m[1], value: m[2].trim(), bytes: m[0].length + 3 }));

export function audit({ themeDir, scan }) {
  const generated = join(themeDir, 'resources/css/generated');
  const read = (name) => (existsSync(join(generated, name)) ? readFileSync(join(generated, name), 'utf8') : '');
  const tokens = read('brand-tokens.css');
  const sections = read('section-themes.css');
  if (!tokens && !sections) throw new Error(`No generated CSS in ${generated}: run npm run theme:generate first.`);

  // ---- what is defined ----
  const defined = []; // {name, part, family, bytes}
  const parts = {};
  const partText = {};
  const add = (part, bytes, text = '') => { parts[part] = (parts[part] ?? 0) + bytes; partText[part] = (partText[part] ?? '') + text; };
  const colourNames = new Set();
  for (const d of declarations(tokens)) {
    const m = d.name.match(/^--color-(.+?)(?:-(50|100|200|300|400|500|600|700|800|900|950))?(-fg|-exact)?$/);
    const family = d.name.startsWith('--color-neutral') ? 'neutral' : /^--color-(action|highlight)/.test(d.name) ? 'action' : m?.[3] === '-fg' ? 'fg' : m?.[3] === '-exact' ? 'exact' : m?.[2] ? 'scale' : 'bare';
    if (family !== 'neutral' && family !== 'action' && m) colourNames.add(m[1]);
    defined.push({ ...d, part: 'tokens', family });
    add(`tokens: ${family}`, d.bytes, `${d.name}:${d.value};`);
  }
  const selectors = [];
  for (const rule of rules(sections)) {
    const sel = rule.selector;
    const kind = sel.includes('.dark') ? 'dark' : /has-card-theme/.test(sel) ? 'card theme' : /^\.theme-/.test(sel) || /\.theme-[a-z]/.test(sel) ? 'legacy .theme-*' : /is-style-/.test(sel) ? 'section roles' : 'other rules';
    add(`section-themes: ${kind}`, rule.bytes, `${sel}{${rule.body}}`);
    selectors.push({ kind, selector: sel.replace(/\s+/g, ' ').slice(0, 120), bytes: rule.bytes, declarations: declarations(rule.body).length });
    if (kind !== 'other rules') for (const d of declarations(rule.body)) defined.push({ ...d, part: 'section-themes', family: kind });
  }
  parts.total = Buffer.byteLength(tokens) + Buffer.byteLength(sections);
  const gzip = Object.fromEntries(Object.entries(partText).map(([k, v]) => [k, gzipSync(v).length]));
  gzip.total = gzipSync(tokens + sections).length;

  // ---- what reads it ----
  const corpus = [];
  for (const root of scan) for (const file of files(root)) corpus.push(readFileSync(file, 'utf8'));
  const text = corpus.join('\n');
  const used = (name) => text.includes(`${name})`) || text.includes(`${name},`) || text.includes(`${name} `) || text.includes(`${name}:`) || text.includes(`${name}'`) || text.includes(`${name}"`) || text.includes(`${name}]`) || text.includes(`${name};`);
  const utilityUse = new Map();
  const utilityRe = new RegExp(`(?:^|[^a-z0-9-])(?:[a-z-]+:)*(?:${UTILITIES})-([a-z][a-z0-9-]*?)(?:-(50|100|200|300|400|500|600|700|800|900|950))?(-fg|-exact)?(?=[^a-z0-9-]|$)`, 'g');
  for (const m of text.matchAll(utilityRe)) {
    const key = `${m[1]}${m[2] ? `-${m[2]}` : ''}${m[3] ?? ''}`;
    utilityUse.set(key, (utilityUse.get(key) ?? 0) + 1);
  }
  const readBy = (d) => {
    if (d.part === 'tokens') return used(d.name) || utilityUse.has(d.name.replace('--color-', ''));
    return used(d.name);
  };
  const families = {};
  for (const d of defined) {
    const key = `${d.part} / ${d.family}`;
    const f = (families[key] ??= { defined: 0, bytes: 0, read: 0, unreadBytes: 0, unread: new Set() });
    f.defined++; f.bytes += d.bytes;
    // a section variable is "read" when any source mentions it; a token when a source mentions it or a utility class of it exists (the generated CSS itself does not count)
    if (readBy(d)) f.read++; else { f.unreadBytes += d.bytes; f.unread.add(d.name); }
  }

  const darkRe = /classList\.(add|toggle|remove)\(['"]dark|class="[^"]*[ "]dark[ "]|@custom-variant dark|(?<![a-z-])dark:[a-z]/;
  const darkFiles = scan.flatMap((root) => files(root).filter((file) => darkRe.test(readFileSync(file, 'utf8')))).slice(0, 6);
  const classes = {
    'is-style-role-* classes': (text.match(/is-style-role-[a-z-]+/g) ?? []).length,
    'is-style-brand-* classes': (text.match(/is-style-brand-[a-z-]+/g) ?? []).length,
    'theme-<name> classes (legacy .theme-*)': (text.match(/(?<![a-z-])theme-(?!json|options|color|dir|file|base|css|check|export|generate|tokens|name|key|id)[a-z]+/g) ?? []).length,
    'has-card-theme-* classes': (text.match(/has-card-theme-[a-z-]+/g) ?? []).length,
  };

  const tokenUse = {};
  for (const [key, n] of utilityUse) if (colourNames.has(key.replace(/-(50|100|200|300|400|500|600|700|800|900|950)(-fg|-exact)?$|-(fg|exact)$/, ''))) tokenUse[key] = n;

  return { parts, gzip, families, selectors, classes, darkFiles, tokenUse, colours: [...colourNames], scanned: corpus.length };
}

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (name) => { const out = []; process.argv.forEach((a, i) => { if (a === `--${name}`) out.push(process.argv[i + 1]); }); return out; };
  const themeDir = resolve(arg('theme-dir')[0] ?? process.cwd());
  const kit = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const scan = (arg('scan').length ? arg('scan') : [join(themeDir, 'resources'), join(themeDir, 'app'), kit]).map((p) => resolve(p));
  const result = audit({ themeDir, scan });
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(result, (key, value) => (value instanceof Set ? [...value] : value), 2));
    process.exit(0);
  }
  console.log(`Theme audit of ${themeDir}\nColours (${result.colours.length}): ${result.colours.join(', ')}\nRead ${result.scanned} files for uses.\n`);
  console.log('## Bytes by part');
  console.log('                                          raw        gzip');
  for (const [part, bytes] of Object.entries(result.parts).sort((a, b) => b[1] - a[1])) console.log(`  ${part.padEnd(36)} ${kb(bytes).padStart(10)} ${kb(result.gzip[part] ?? 0).padStart(10)}  ${part === 'total' ? '' : `${((bytes / result.parts.total) * 100).toFixed(1)}%`}`);
  console.log('\n## Variables: defined, read by anything, and the bytes of those nothing reads');
  for (const [key, f] of Object.entries(result.families).sort((a, b) => b[1].bytes - a[1].bytes)) console.log(`  ${key.padEnd(36)} defined ${String(f.defined).padStart(5)}  read ${String(f.read).padStart(5)}  unread ${String(f.defined - f.read).padStart(5)} (${kb(f.unreadBytes)})`);
  console.log('\n## Classes and switches found in the sources');
  for (const [name, value] of Object.entries(result.classes)) console.log(`  ${name.padEnd(44)} ${value}`);
  console.log(`\n## A dark-mode switch (a script, a class="dark", or a dark: variant) found in: ${result.darkFiles.length ? result.darkFiles.map((f) => f.split('/').slice(-3).join('/')).join(', ') : 'nothing scanned'}`);
  console.log('\n## Colour tokens that sources use as Tailwind utilities (name-step, -fg, -exact: count)');
  console.log(`  ${Object.entries(result.tokenUse).sort((a, b) => a[0].localeCompare(b[0])).map(([k, n]) => `${k}:${n}`).join('  ') || 'none'}`);
  console.log('\n## Largest rules');
  for (const rule of result.selectors.sort((a, b) => b.bytes - a.bytes).slice(0, 8)) console.log(`  ${kb(rule.bytes).padStart(9)}  ${rule.declarations} declarations  [${rule.kind}] ${rule.selector}`);
}
