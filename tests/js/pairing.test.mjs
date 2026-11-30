// The "pairing" palette setting (which palette colour goes with a coloured section) and the dark background of the white role.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createBuilder } from '../../bin/lib/section-themes.mjs';

const colors = [
  { name: 'steelshade', hex: '#174264', role: 'brand' }, { name: 'firebrick-red', hex: '#e62329', role: 'accent' },
  { name: 'skydeck', hex: '#bdd4e7' }, { name: 'tidal-glow', hex: '#40c6bb' }, { name: 'solar', hex: '#f2b705' },
  { name: 'graphite', hex: '#494949', role: 'black' }, { name: 'white', hex: '#ffffff', role: 'white' },
];
// the generator fills `styles`; the builder reads what the palette declares, so give it none and let it work from the colours
const themes = (pairing) => Object.fromEntries(createBuilder(colors, pairing ? { pairing } : {}).themes().map((t) => [t.id, t]));

test('by default the accent colour is tried first: a red button on the light tint of yellow and of teal', () => {
  const t = themes();
  assert.equal(t['brand-solar-light'].matrix.buttonBg, 'firebrick-red');
  assert.equal(t['brand-tidal-glow-light'].matrix.buttonBg, 'firebrick-red');
});

test('with harmony pairing a coloured section takes the colour that goes with it: navy on yellow, teal and light blue, card buttons too', () => {
  const t = themes('harmony');
  for (const id of ['brand-solar', 'brand-solar-light', 'brand-tidal-glow', 'brand-tidal-glow-light', 'brand-skydeck', 'brand-skydeck-light']) {
    assert.equal(t[id].matrix.buttonBg, 'steelshade', id);
    assert.equal(t[id].matrix.cardButtonBg, 'steelshade', `${id} card`);
  }
});

test('harmony pairing leaves a neutral section as it was (accent first) and does not touch headings', () => {
  const a = themes();
  const h = themes('harmony');
  assert.equal(h['brand-white'].matrix.buttonBg, a['brand-white'].matrix.buttonBg);
  assert.equal(h['brand-graphite'].matrix.buttonBg, a['brand-graphite'].matrix.buttonBg);
  for (const id of Object.keys(a)) assert.equal(h[id].matrix.heading, a[id].matrix.heading, id);
});

test('with harmony pairing the card of a coloured section pairs its heading too: a navy price in a white card on yellow', () => {
  assert.equal(themes()['brand-solar'].matrix.cardHeading, 'firebrick-red');
  assert.equal(themes('harmony')['brand-solar'].matrix.cardHeading, 'steelshade');
  assert.equal(themes('harmony')['brand-tidal-glow-light'].matrix.cardHeading, 'steelshade');
});

test('in dark mode the white role is the near-black of the palette, not white; solid colours keep their colour', () => {
  const t = themes();
  assert.equal(t['brand-white'].matrix.bg, 'white');
  assert.equal(t['brand-white'].dark.bg, 'graphite-950');
  assert.equal(t['brand-steelshade'].dark.bg, 'steelshade');
});

test('the generator refuses a pairing it does not know and keeps the setting in the palette file', () => {
  const root = mkdtempSync(join(tmpdir(), 'pkde-pair-'));
  const theme = join(root, 'web/app/themes/sage');
  mkdirSync(join(root, 'config'), { recursive: true });
  mkdirSync(theme, { recursive: true });
  writeFileSync(join(theme, 'theme.json'), '{\n  "settings": {\n    "color": {\n      "palette": [\n      ]\n    }\n  }\n}\n');
  const generator = fileURLToPath(new URL('../../bin/generate-theme-tokens.mjs', import.meta.url));
  const run = (pairing) => {
    writeFileSync(join(root, 'config/brand-palette.json'), JSON.stringify({ colors, fonts: { display: 'Poppins', sans: 'Inter' }, pairing }));
    return spawnSync('node', [generator], { cwd: theme, env: { ...process.env, PKDE_THEME_DIR: theme }, encoding: 'utf8' });
  };
  assert.notEqual(run('best').status, 0);
  assert.equal(run('harmony').status, 0);
});

const themesWith = (options) => Object.fromEntries(createBuilder(colors, options).themes().map((t) => [t.id, t]));

test('`pairs` puts the named colours first for a section, in either mode, and the contrast gates still apply', () => {
  const harmony = themesWith({ pairing: 'harmony', pairs: { 'tidal-glow': ['firebrick-red'] } });
  assert.equal(harmony['brand-tidal-glow-light'].matrix.buttonBg, 'firebrick-red');
  assert.equal(harmony['brand-tidal-glow-light'].matrix.cardButtonBg, 'firebrick-red');
  assert.equal(harmony['brand-tidal-glow'].matrix.buttonBg, 'steelshade'); // red on solid teal is under 3:1: the override cannot break the contrast gate
  assert.equal(harmony['brand-solar'].matrix.buttonBg, 'steelshade'); // another section: unchanged
  assert.equal(themesWith({ pairs: { 'tidal-glow': ['firebrick-red'] } })['brand-tidal-glow-light'].matrix.buttonBg, 'firebrick-red'); // the accent pairing too
  // a partner that cannot reach the contrast is skipped (yellow text-on-yellow is not a button on a yellow section: its own colour is excluded)
  assert.notEqual(themesWith({ pairing: 'harmony', pairs: { solar: ['solar'] } })['brand-solar'].matrix.buttonBg, 'solar');
});

test('`avoid` keeps a colour out of a section: buttons, accents and the card, whatever its score', () => {
  const t = themesWith({ pairing: 'harmony', avoid: { solar: ['steelshade'] } })['brand-solar-light'];
  for (const role of ['buttonBg', 'accent', 'cardButtonBg', 'cardHeading', 'heading']) assert.notEqual(t.matrix[role], 'steelshade', role);
});

test('pairs and avoid must name colours of the palette, and `--color` runs keep the pairing settings of the file', () => {
  const root = mkdtempSync(join(tmpdir(), 'pkde-pair2-'));
  const theme = join(root, 'web/app/themes/sage');
  mkdirSync(join(root, 'config'), { recursive: true });
  mkdirSync(theme, { recursive: true });
  writeFileSync(join(theme, 'theme.json'), '{\n  "settings": {\n    "color": {\n      "palette": [\n      ]\n    }\n  }\n}\n');
  const generator = fileURLToPath(new URL('../../bin/generate-theme-tokens.mjs', import.meta.url));
  const write = (extra) => writeFileSync(join(root, 'config/brand-palette.json'), JSON.stringify({ colors, fonts: { display: 'Poppins', sans: 'Inter' }, ...extra }));
  const run = (...args) => spawnSync('node', [generator, ...args], { cwd: theme, env: { ...process.env, PKDE_THEME_DIR: theme }, encoding: 'utf8' });
  write({ pairing: 'harmony', pairs: { solar: ['nothing'] } });
  assert.notEqual(run().status, 0);
  write({ pairing: 'harmony', pairs: { solar: ['accent'] }, dark: true });
  const again = run('--color', 'brand=#174264', '--color', 'accent=#e62329', '--color', 'solar=#f2b705');
  assert.equal(again.status, 0, again.stderr);
  const kept = JSON.parse(readFileSync(join(root, 'config/brand-palette.json'), 'utf8'));
  assert.equal(kept.pairing, 'harmony');
  assert.deepEqual(kept.pairs, { solar: ['accent'] });
  assert.equal(kept.dark, true);
});

test('--explain-pairing prints the order and the reason for every section and writes nothing', () => {
  const root = mkdtempSync(join(tmpdir(), 'pkde-pair3-'));
  const theme = join(root, 'web/app/themes/sage');
  mkdirSync(join(root, 'config'), { recursive: true });
  mkdirSync(theme, { recursive: true });
  writeFileSync(join(theme, 'theme.json'), '{}');
  writeFileSync(join(root, 'config/brand-palette.json'), JSON.stringify({ colors, fonts: { display: 'Poppins', sans: 'Inter' }, pairing: 'harmony' }));
  const generator = fileURLToPath(new URL('../../bin/generate-theme-tokens.mjs', import.meta.url));
  const out = spawnSync('node', [generator, '--explain-pairing'], { cwd: theme, env: { ...process.env, PKDE_THEME_DIR: theme }, encoding: 'utf8' });
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /solar \(solid\)\n {2}order: steelshade >/);
  assert.match(out.stdout, /steelshade +[\d.]+ +complementary, hue \d+ deg apart, lightness gap [\d.]+/);
  assert.match(out.stdout, /white \(solid\) - a neutral section/);
});
