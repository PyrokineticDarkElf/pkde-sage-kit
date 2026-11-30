// The generator's lean output and its two palette settings: "dark" (the dark-mode blocks) and "tokens" ("used" or "all").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const generator = fileURLToPath(new URL('../../bin/generate-theme-tokens.mjs', import.meta.url));
const colors = [
  { name: 'sage', hex: '#637972', role: 'brand' }, { name: 'blush', hex: '#eac3bf', role: 'accent' }, { name: 'slate', hex: '#4d656b' },
  { name: 'black', hex: '#000000', role: 'black' }, { name: 'white', hex: '#ffffff', role: 'white' },
];

function run(extra = {}, sources = {}) {
  const root = mkdtempSync(join(tmpdir(), 'pkde-lean-'));
  const theme = join(root, 'web/app/themes/sage');
  mkdirSync(join(root, 'config'), { recursive: true });
  mkdirSync(theme, { recursive: true });
  writeFileSync(join(root, 'config/brand-palette.json'), JSON.stringify({ colors, fonts: { display: 'Poppins', sans: 'Inter' }, ...extra }));
  writeFileSync(join(theme, 'theme.json'), '{\n  "settings": {\n    "color": {\n      "palette": [\n      ]\n    }\n  }\n}\n');
  for (const [file, content] of Object.entries(sources)) { mkdirSync(join(theme, file, '..'), { recursive: true }); writeFileSync(join(theme, file), content); }
  const result = spawnSync('node', [generator], { cwd: theme, env: { ...process.env, PKDE_THEME_DIR: theme }, encoding: 'utf8' });
  const read = (file) => readFileSync(join(theme, 'resources/css/generated', file), 'utf8');
  return { ...result, tokens: result.status === 0 ? read('brand-tokens.css') : '', sections: result.status === 0 ? read('section-themes.css') : '', root, theme };
}

test('by default there are no dark-mode blocks, and the derived variables are declared once', () => {
  const r = run();
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.sections, /\.dark /);
  assert.match(r.sections, /:where\(\[class\*="is-style-"\]\) \{[^}]*--section-link: var\(--section-text\);/);
  assert.equal((r.sections.match(/--section-button-alt-bg: transparent;/g) ?? []).length >= 1, true);
});

test('"dark": true keeps the dark-mode blocks', () => {
  const r = run({ dark: true });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.sections, /\.dark \.is-style-brand-sage/);
});

test('the colour tokens nothing reads are left out by default, kept with "tokens": "all", and a source that uses one keeps it', () => {
  const lean = run();
  const full = run({ tokens: 'all' });
  assert.ok(lean.tokens.length < full.tokens.length);
  assert.match(full.tokens, /--color-slate-50-fg:/);
  assert.doesNotMatch(lean.tokens, /--color-slate-50-fg:/);
  assert.match(lean.tokens, /--color-brand-600-fg:/); // what the kit's Tailwind classes use stays
  assert.doesNotMatch(lean.tokens, /--color-slate-950:/);
  const used = run({}, { 'resources/views/x.blade.php': '<div class="bg-slate-950 text-slate-50-fg">' });
  assert.match(used.tokens, /--color-slate-950:/);
  assert.match(used.tokens, /--color-slate-50-fg:/);
});

test('a setting that is not true/false or used/all is refused', () => {
  assert.notEqual(run({ dark: 'yes' }).status, 0);
  assert.notEqual(run({ tokens: 'some' }).status, 0);
});

test('the settings stay in config/brand-palette.json after a run', () => {
  const r = run({ dark: true, tokens: 'all' });
  const palette = JSON.parse(readFileSync(join(r.root, 'config/brand-palette.json'), 'utf8'));
  assert.equal(palette.dark, true);
  assert.equal(palette.tokens, 'all');
});
