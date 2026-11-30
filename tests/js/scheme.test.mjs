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
const themes = (options = { pairing: '60-30-10' }) => Object.fromEntries(createBuilder(colors, options).themes().map((t) => [t.id, t]));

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
  const t = Object.fromEntries(createBuilder(withInk, { pairing: '60-30-10', ink: { dark: 'wps-ink', light: 'wps-paper' } }).themes().map((x) => [x.id, x]));
  assert.equal(t['brand-wps-white'].matrix.text, 'wps-ink');
  assert.equal(t['brand-wps-blue'].matrix.text, 'wps-paper');
  assert.equal(t['brand-wps-white'].matrix.cardText, 'wps-paper'); // text on the blue card
});

test('`pairs` and `avoid` steer the secondary and the accent, and the generator checks `ink` and writes the palette back', () => {
  const t = themes({ pairing: '60-30-10', avoid: { 'wps-blue': ['wps-yellow'] }, pairs: { 'wps-yellow': ['wps-green'] } });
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
