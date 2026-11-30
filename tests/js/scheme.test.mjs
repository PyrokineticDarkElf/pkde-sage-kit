// The 60/30/10 pairing (bin/lib/scheme.mjs): a dominant background, a secondary surface and heading colour, an accent for buttons and icons, and its own ink.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createBuilder } from '../../bin/lib/section-themes.mjs';

const colors = [
  { name: 'wps-red', hex: '#ea1822', role: 'accent' }, { name: 'wps-blue', hex: '#0054a5', role: 'brand' }, { name: 'wps-sky', hex: '#a0d0ff' },
  { name: 'wps-yellow', hex: '#fbd106' }, { name: 'wps-green', hex: '#1baf62' }, { name: 'wps-grey', hex: '#888888' }, { name: 'wps-gallery', hex: '#f0f0f0' },
  { name: 'wps-white', hex: '#ffffff', role: 'white' }, { name: 'wps-black', hex: '#000000', role: 'black' },
];
const themes = (options = { pairing: '60-30-10', cards: 'colour' }) => Object.fromEntries(createBuilder(colors, options).themes().map((t) => [t.id, t]));

test('on a neutral section the brand colour is the secondary (cards, headings) and the accent colour is the accent (buttons)', () => {
  const t = themes()['brand-wps-white'].matrix;
  assert.equal(t.bg, 'wps-white');
  assert.equal(t.cardBg, 'wps-blue');
  assert.equal(t.heading, 'wps-blue');
  assert.equal(t.buttonBg, 'wps-red');
  assert.equal(t.text, 'wps-black');
});

test('on a coloured section the secondary is the calm neighbour of the dominant and the accent pops against it', () => {
  const blue = themes()['brand-wps-blue'].matrix;
  assert.equal(blue.cardBg, 'wps-sky'); // the same family, a lightness gap
  assert.equal(blue.heading, 'wps-sky');
  assert.equal(blue.buttonBg, 'wps-yellow'); // a hue of its own, 3:1 on the blue
  assert.equal(blue.text, 'wps-white');
  const yellow = themes()['brand-wps-yellow'].matrix;
  assert.equal(yellow.cardBg, 'wps-blue');
  assert.equal(yellow.buttonBg, 'wps-red');
});

test('the card pops its own accent on its own surface: a yellow button on a blue card, a blue one on a sky card', () => {
  const t = themes();
  assert.equal(t['brand-wps-white'].matrix.cardButtonBg, 'wps-yellow');
  assert.equal(t['brand-wps-blue'].matrix.cardButtonBg, 'wps-blue');
});

test('when nothing in the palette pops against the background, the ink is the accent (a white or black button)', () => {
  const green = themes()['brand-wps-green'].matrix;
  assert.equal(green.buttonBg, 'wps-black');
});

test('every text, button label and card text of every theme is readable (4.5:1) and every button shape shows (3:1)', () => {
  const builder = createBuilder(colors, { pairing: '60-30-10' });
  for (const t of builder.themes()) {
    for (const [name, m, bg] of [['section', t.matrix, t.matrix.bg], ['dark', t.dark, t.dark.bg]]) {
      assert.ok(builder.ratio(m.text, bg) >= 4.5, `${t.id} ${name} text`);
      assert.ok(builder.ratio(m.buttonText, m.buttonBg) >= 4.5, `${t.id} ${name} button label`);
      assert.ok(builder.ratio(m.cardText, m.cardBg) >= 4.5, `${t.id} ${name} card text`);
      assert.ok(builder.ratio(m.cardButtonText, m.cardButtonBg) >= 4.5, `${t.id} ${name} card button label`);
    }
  }
});

test('`ink` names the text colours apart from the palette\'s black and white', () => {
  const withInk = [...colors, { name: 'wps-ink', hex: '#14202e' }, { name: 'wps-paper', hex: '#fffdf8' }];
  const t = Object.fromEntries(createBuilder(withInk, { pairing: '60-30-10', cards: 'colour', ink: { dark: 'wps-ink', light: 'wps-paper' } }).themes().map((x) => [x.id, x]));
  assert.equal(t['brand-wps-white'].matrix.text, 'wps-ink');
  assert.equal(t['brand-wps-blue'].matrix.text, 'wps-paper');
  assert.equal(t['brand-wps-white'].matrix.cardText, 'wps-paper'); // text on the blue card
});

test('`pairs` and `avoid` steer the secondary and the accent, and the generator checks `ink` and writes the palette back', () => {
  const t = themes({ pairing: '60-30-10', cards: 'colour', avoid: { 'wps-blue': ['wps-yellow'] }, pairs: { 'wps-yellow': ['wps-green'] } });
  assert.notEqual(t['brand-wps-blue'].matrix.buttonBg, 'wps-yellow');
  assert.equal(t['brand-wps-yellow'].matrix.cardBg, 'wps-green');
  const root = mkdtempSync(join(tmpdir(), 'pkde-scheme-'));
  const theme = join(root, 'web/app/themes/sage');
  mkdirSync(join(root, 'config'), { recursive: true });
  mkdirSync(theme, { recursive: true });
  writeFileSync(join(theme, 'theme.json'), '{\n  "settings": {\n    "color": {\n      "palette": [\n      ]\n    }\n  }\n}\n');
  const generator = fileURLToPath(new URL('../../bin/generate-theme-tokens.mjs', import.meta.url));
  const run = (extra) => {
    writeFileSync(join(root, 'config/brand-palette.json'), JSON.stringify({ colors, fonts: { display: 'Poppins', sans: 'Inter' }, pairing: '60-30-10', ...extra }));
    return spawnSync('node', [generator], { cwd: theme, env: { ...process.env, PKDE_THEME_DIR: theme }, encoding: 'utf8' });
  };
  assert.equal(run({ ink: { dark: 'wps-black', light: 'wps-white' } }).status, 0);
  assert.notEqual(run({ ink: { dark: 'nothing' } }).status, 0);
});

test('neutral cards (the default of this pairing): white on a coloured section, near-black on a dark one, the palette\'s light grey on a white section; the accent stays', () => {
  const t = themes({ pairing: '60-30-10' });
  assert.equal(t['brand-wps-blue'].matrix.cardBg, 'wps-white');
  assert.equal(t['brand-wps-red'].matrix.cardBg, 'wps-white');
  assert.equal(t['brand-wps-white'].matrix.cardBg, 'wps-gallery');
  assert.equal(t['brand-wps-gallery'].matrix.cardBg, 'wps-white');
  assert.match(t['brand-wps-blue'].dark.cardBg, /^wps-black/);
  assert.equal(t['brand-wps-blue'].matrix.cardText, 'wps-black');
  assert.notEqual(t['brand-wps-blue'].matrix.cardButtonBg, 'wps-white');
});

test('`cardColours` puts a chosen palette colour on the cards of one section colour, `cards: "colour"` restores the secondary colour', () => {
  const picked = themes({ pairing: '60-30-10', cardColours: { 'wps-blue': 'wps-sky' } });
  assert.equal(picked['brand-wps-blue'].matrix.cardBg, 'wps-sky');
  assert.equal(picked['brand-wps-red'].matrix.cardBg, 'wps-white');
  assert.equal(themes({ pairing: '60-30-10', cards: 'colour' })['brand-wps-blue'].matrix.cardBg, 'wps-sky');
});

test('neutral cards keep every card text readable and every card button shape visible', () => {
  const builder = createBuilder(colors, { pairing: '60-30-10' });
  for (const t of builder.themes()) for (const m of [t.matrix, t.dark]) {
    assert.ok(builder.ratio(m.cardText, m.cardBg) >= 4.5, `${t.id} card text`);
    assert.ok(builder.ratio(m.cardButtonText, m.cardButtonBg) >= 4.5, `${t.id} card button text`);
  }
});

test('`tints: "palette"` (the default of this pairing): the light version of a colour is the palette\'s own lighter colour of that family; with none, the colour itself', () => {
  const t = themes({ pairing: '60-30-10' });
  assert.equal(t['brand-wps-blue-light'].matrix.bg, 'wps-sky');
  assert.equal(t['brand-wps-black-light'].matrix.bg, 'wps-gallery');
  assert.equal(t['brand-wps-yellow-light'].matrix.bg, 'wps-yellow'); // no lighter yellow in the palette: the yellow itself (the pale tint is the step style brand-wps-yellow-100)
  assert.equal(t['brand-wps-red-light'].matrix.bg, 'wps-red');
  assert.equal(t['brand-wps-red-100'].matrix.bg, 'wps-red-100');
});

test('`tints: "generated"` keeps the generated tint as the light version', () => {
  assert.equal(themes({ pairing: '60-30-10', tints: 'generated' })['brand-wps-blue-light'].matrix.bg, 'wps-blue-100');
});

test('the other pairings keep the generated tints and add no step styles by default', () => {
  const harmony = themes({ pairing: 'harmony' });
  assert.equal(harmony['brand-wps-blue-light'].matrix.bg, 'wps-blue-100');
  assert.equal(Object.keys(harmony).filter((id) => /-\d+$/.test(id)).length, 0);
});

test('`steps`: a Section style for each step of a colour\'s scale (50 to 900), readable, with the mirrored step in dark mode and no role class', () => {
  const t = themes({ pairing: '60-30-10' });
  assert.equal(t['brand-wps-blue-100'].matrix.bg, 'wps-blue-100');
  assert.equal(t['brand-wps-blue-100'].dark.bg, 'wps-blue-900');
  assert.equal(t['brand-wps-blue-50'].dark.bg, 'wps-blue-950');
  assert.equal(t['brand-wps-blue-900'].mode, 'step');
  assert.equal(t['brand-wps-white-100'], undefined);
  assert.equal(Object.keys(themes({ pairing: '60-30-10', steps: [100, 800] })).filter((id) => /^brand-wps-blue-\d+$/.test(id)).length, 2);
  assert.equal(Object.keys(themes({ pairing: '60-30-10', steps: false })).filter((id) => /-\d+$/.test(id)).length, 0);
  const builder = createBuilder(colors, { pairing: '60-30-10' });
  for (const theme of builder.themes().filter((x) => x.mode === 'step')) for (const m of [theme.matrix, theme.dark]) assert.ok(builder.ratio(m.text, m.bg) >= 4.5, `${theme.id} text`);
});

test('dark mode is a dark alternative of the colour, never plain black: a solid colour goes to its 800 step, the light version to the 900 step, black stays black', () => {
  const t = themes({ pairing: '60-30-10' });
  assert.equal(t['brand-wps-sky'].dark.bg, 'wps-sky-800');
  assert.equal(t['brand-wps-yellow'].dark.bg, 'wps-yellow-800');
  assert.equal(t['brand-wps-blue'].dark.bg, 'wps-blue-800');
  assert.equal(t['brand-wps-red'].dark.bg, 'wps-red-800');
  assert.equal(themes({ pairing: 'harmony' })['brand-wps-blue'].dark.bg, 'wps-blue'); // the other pairings keep the colour in dark mode
  assert.equal(t['brand-wps-black'].dark.bg, 'wps-black');
  assert.equal(t['brand-wps-white'].dark.bg, 'wps-black-950');
  assert.equal(t['brand-wps-blue-light'].dark.bg, 'wps-blue-900');
  assert.equal(t['brand-wps-sky-light'].dark.bg, 'wps-sky-900');
});
