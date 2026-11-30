#!/usr/bin/env node
/**
 * PROTOTYPE (not wired into the generator): rewrites an exported theme stylesheet (pkde-theme.css) into a leaner one using only rules the audit proves, so the saving can be
 * measured and the result compared with the original on computed colours before anything changes in the generator.
 *
 *   node bin/theme-lite-prototype.mjs <theme.css> [--out <file>] [--dark] [--keep-scale brand,accent]
 *
 * What it does:
 *  1. A section variable that is always the same as another one in its block (link = text, icon = accent, button border = button background, alt button text = text,
 *     card icon = card accent, card button border = card button background) or a constant (alt button background: transparent) is declared ONCE in a zero-specificity shared
 *     rule, not in every block. A block that really differs keeps its own declaration.
 *  2. The dark-mode blocks (`.dark ...`) are left out unless --dark: a site that has no dark switch never reads them.
 *  3. Colour tokens nothing references are left out: a token stays when a kept rule reads it, when it is in the kept scales (default brand, accent, neutral: what Tailwind
 *     utilities in the kit use), when it is an `-exact` value or an alias chain to one of those.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const file = process.argv[2];
if (!file) { console.error('Usage: node bin/theme-lite-prototype.mjs <theme.css> [--out <file>] [--dark] [--keep-scale brand,accent]'); process.exit(2); }
const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : undefined; };
const withDark = process.argv.includes('--dark');
const keepScale = (arg('keep-scale') ?? 'brand,accent,neutral').split(',');

/** Same-block identities that held in every section theme of every palette tried (see the audit): variable => the variable it equals, or a constant. */
const CARD_ONLY = ['--section-card-icon', '--section-card-button-border']; // a card theme (has-card-theme-*) sets only card variables, so only these two are derived on it
const DERIVED = {
  '--section-link': 'var(--section-text)',
  '--section-icon': 'var(--section-accent)',
  '--section-button-border': 'var(--section-button-bg)',
  '--section-button-alt-text': 'var(--section-text)',
  '--section-button-alt-bg': 'transparent',
  '--section-card-icon': 'var(--section-card-accent)',
  '--section-card-button-border': 'var(--section-card-button-bg)',
};

const css = readFileSync(file, 'utf8');
const rules = [];
{
  let depth = 0; let start = 0; let open = 0;
  const scan = css.replace(/\/\*[\s\S]*?\*\//g, (comment) => ' '.repeat(comment.length)); // braces inside a comment are not rules
  for (let i = 0; i < scan.length; i++) {
    if (scan[i] === '{') { if (depth === 0) open = i; depth++; } else if (scan[i] === '}') {
      depth--;
      if (depth === 0) { rules.push({ head: css.slice(start, open), selector: scan.slice(start, open).trim(), body: css.slice(open + 1, i), text: css.slice(start, i + 1) }); start = i + 1; }
    }
  }
}
const decls = (body) => [...body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]);

const keptBy = new Map(); // base selector (without .dark) => the variables its kept block declares itself
const kept = []; // rules that stay, in order
const colourRules = []; // :root blocks of --color-* tokens
let droppedDark = 0;
const isDark = (rule) => rule.selector.includes('.dark');
for (const rule of [...rules.filter((r) => !isDark(r)), ...rules.filter(isDark)].sort((a, b) => rules.indexOf(a) - rules.indexOf(b) + (isDark(a) === isDark(b) ? 0 : (isDark(a) ? 1e6 : -1e6)))) {
  const sel = rule.selector;
  const isSection = decls(rule.body).some(([n]) => n.startsWith('--section-')) && /is-style-|has-card-theme-|\.theme-/.test(sel);
  if (sel === ':root' && decls(rule.body).some(([n]) => n.startsWith('--color-'))) { colourRules.push(rule); continue; }
  if (!isSection) { kept.push(rule.text.trim()); continue; }
  if (sel.includes('.dark') && !withDark) { droppedDark++; continue; }
  const own = decls(rule.body);
  const map = new Map(own);
  // the legacy .theme-* blocks set a subset of the variables (no card ones, no button border): they keep every declaration, and the shared rule does not apply to them
  const legacy = /\.theme-/.test(sel) && !/is-style-|has-card-theme-/.test(sel);
  const baseKey = sel.replace(/\.dark\s+/g, '');
  const base = sel.includes('.dark') ? keptBy.get(baseKey) : null; // a dark block overrides its light block on the same element: it may drop a derived value only when the light block does not declare that variable itself
  const cardTheme = /has-card-theme-/.test(sel) && !/is-style-/.test(sel);
  const left = own.filter(([name, value]) => legacy || !(DERIVED[name] && (!cardTheme || CARD_ONLY.includes(name)) && !base?.has(name) && (DERIVED[name] === 'transparent' ? value === 'transparent' : map.get(DERIVED[name].slice(4, -1)) === value)));
  if (!sel.includes('.dark')) keptBy.set(baseKey, new Set(left.map(([n]) => n)));
  // a rule that keeps nothing disappears; the others keep only what differs
  if (left.length) kept.push(`${rule.head.trim()} {\n${left.map(([n, v]) => `  ${n}: ${v};`).join('\n')}\n}`);
}

// ---- tokens ----
const tokens = new Map();
for (const rule of colourRules) for (const [name, value] of decls(rule.body)) tokens.set(name, value);
const reads = (text) => [...text.matchAll(/var\((--color-[a-z0-9-]+)\)/g)].map((m) => m[1]);
const need = new Set();
const queue = [...reads(kept.join('\n'))];
for (const [name] of tokens) {
  const m = name.match(/^--color-(.+?)(?:-(?:50|100|200|300|400|500|600|700|800|900|950))?(?:-fg|-exact)?$/);
  if (m && keepScale.includes(m[1])) queue.push(name);
  if (/^--color-(action|highlight)/.test(name)) queue.push(name);
}
while (queue.length) {
  const name = queue.pop();
  if (need.has(name) || !tokens.has(name)) continue;
  need.add(name);
  queue.push(...reads(tokens.get(name)));
}
const tokenCss = `:root {\n${[...tokens].filter(([n]) => need.has(n)).map(([n, v]) => `  ${n}: ${v};`).join('\n')}\n}`;

const sectionDerived = Object.entries(DERIVED).map(([n, v]) => `  ${n}: ${v};`).join('\n');
const cardDerived = Object.entries(DERIVED).filter(([n]) => CARD_ONLY.includes(n)).map(([n, v]) => `  ${n}: ${v};`).join('\n');
const shared = `/* Derived once: a section's link is its text, its icon its accent, a button's border its background (and the same for a card). A theme rule that differs says so itself. */\n:where([class*="is-style-"]) {\n${sectionDerived}\n}\n:where([class*="is-style-"], [class*="has-card-theme-"]) {\n${cardDerived}\n}`;
const fonts = rules.filter((r) => r.selector.startsWith('@font-face') || (r.selector === ':root' && !decls(r.body).some(([n]) => n.startsWith('--color-')))).map((r) => r.text.trim());
const comments = css.match(/^\/\*[\s\S]*?\*\//)?.[0] ?? '';
const out = [comments, ...fonts, tokenCss, shared, ...kept.filter((t) => !fonts.includes(t))].filter(Boolean).join('\n\n') + '\n';

const target = arg('out') ?? file.replace(/\.css$/, '-lite.css');
writeFileSync(target, out);
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
console.log(`${file}\n  before ${kb(css.length)} (gzip ${kb(gzipSync(css).length)})\n  after  ${kb(out.length)} (gzip ${kb(gzipSync(out).length)})  -> ${target}\n  tokens ${tokens.size} -> ${need.size}; dark blocks ${withDark ? 'kept' : `dropped: ${droppedDark}`}`);
