// The lean form of the generated theme CSS (bin/lib/lean-css.mjs): what it drops, what it must keep, on small fixtures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leanSectionCss, neededColourTokens, pruneColourTokens, colourTokens, splitRules } from '../../bin/lib/lean-css.mjs';

const block = (selector, lines) => `${selector} {\n${lines.map((l) => `  ${l};`).join('\n')}\n}\n`;
const light = block('.is-style-role-brand', [
  '--section-bg: var(--color-a-600)', '--section-text: var(--color-white-exact)', '--section-link: var(--color-white-exact)', '--section-accent: var(--color-b-400)',
  '--section-icon: var(--color-b-400)', '--section-button-bg: var(--color-white-exact)', '--section-button-border: var(--color-white-exact)',
  '--section-button-alt-text: var(--color-white-exact)', '--section-button-alt-bg: transparent',
]);

test('a variable equal to its source is left to the shared rule, the others stay', () => {
  const out = leanSectionCss(light);
  assert.match(out, /:where\(\[class\*="is-style-"\]\)/);
  const rule = out.slice(out.indexOf('.is-style-role-brand {'));
  assert.doesNotMatch(rule, /--section-link|--section-icon|--section-button-border|--section-button-alt/);
  assert.match(rule, /--section-bg: var\(--color-a-600\)/);
  assert.match(rule, /--section-accent/);
});

test('a block that differs from the default keeps its own declaration', () => {
  const out = leanSectionCss(block('.is-style-role-brand', ['--section-text: var(--color-white-exact)', '--section-link: var(--color-b-400)', '--section-button-bg: var(--color-white-exact)', '--section-button-border: var(--color-b-400)']));
  assert.match(out, /--section-link: var\(--color-b-400\)/);
  assert.match(out, /--section-button-border: var\(--color-b-400\)/);
});

test('dark blocks are left out unless the palette asks for them', () => {
  const css = `${light}\n${block('.dark .is-style-role-brand', ['--section-bg: var(--color-a-900)', '--section-text: var(--color-white-exact)'])}`;
  assert.doesNotMatch(leanSectionCss(css), /\.dark/);
  assert.match(leanSectionCss(css, { dark: true }), /\.dark \.is-style-role-brand/);
});

test('a dark block keeps a value its light block declares differently on the same element', () => {
  const lightBlock = block('.is-style-role-x', ['--section-text: var(--color-a-900)', '--section-button-alt-text: var(--color-black-exact)']);
  const darkBlock = block('.dark .is-style-role-x', ['--section-text: var(--color-white-exact)', '--section-button-alt-text: var(--color-white-exact)']);
  const out = leanSectionCss(`${lightBlock}\n${darkBlock}`, { dark: true });
  assert.match(out.slice(out.indexOf('.dark .is-style-role-x')), /--section-button-alt-text: var\(--color-white-exact\)/);
});

test('a card theme only gets the two card derivations, and the older .theme-* blocks keep everything', () => {
  const card = block('.has-card-theme-x', ['--section-card-accent: var(--color-a-500)', '--section-card-icon: var(--color-a-500)', '--section-button-alt-bg: transparent']);
  const legacy = block('.theme-alpha', ['--section-text: var(--pkde-theme-content)', '--section-link: var(--pkde-theme-content)', '--section-button-alt-bg: transparent']);
  const out = leanSectionCss(`${card}\n${legacy}`);
  const cardRule = out.slice(out.indexOf('.has-card-theme-x {'), out.indexOf('.theme-alpha {'));
  assert.doesNotMatch(cardRule, /--section-card-icon/);
  assert.match(cardRule, /--section-button-alt-bg: transparent/);
  assert.match(out.slice(out.indexOf('.theme-alpha {')), /--section-link: var\(--pkde-theme-content\)[\s\S]*--section-button-alt-bg: transparent/);
});

test('braces inside a comment are not rules', () => {
  const css = `/** the .theme-{name} classes */\n${light}`;
  assert.equal(splitRules(css).rules.length, 1);
  assert.match(leanSectionCss(css), /\.is-style-role-brand \{/);
});

const tokens = `@theme {\n  /* a: #111 */\n  --color-a-500: red;\n  --color-a-600: blue;\n  --color-a-exact: #111;\n\n  /* b: #222 */\n  --color-b-500: green;\n  --color-b-exact: #222;\n\n  /* brand */\n  --color-brand-500: var(--color-a-500);\n\n  --radius-md: 1rem;\n}\n`;

test('colour tokens nothing reads are removed, with their comment; what a rule or a source reads stays', () => {
  const defined = colourTokens(tokens);
  const need = neededColourTokens(defined, { rulesCss: '.x { color: var(--color-a-600); }', keepNames: ['brand'], sourceText: '<div class="bg-b-exact">' });
  const out = pruneColourTokens(tokens, need);
  assert.match(out, /--color-a-600/);
  assert.doesNotMatch(out, /--color-a-exact/);
  assert.match(out, /--color-b-exact/); // a source uses bg-b-exact
  assert.doesNotMatch(out, /--color-b-500/);
  assert.match(out, /--color-brand-500/);
  assert.match(out, /--color-a-500/); // read through the brand alias
  assert.match(out, /--radius-md: 1rem;/);
  assert.match(out, /^@theme \{/);
  assert.match(out.trim(), /\}$/);
});

test('a colour with nothing left loses its comment line too', () => {
  const need = neededColourTokens(colourTokens(tokens), { rulesCss: '', keepNames: ['brand'] });
  const out = pruneColourTokens(tokens, need);
  assert.doesNotMatch(out, /\/\* b: #222 \*\//);
});
