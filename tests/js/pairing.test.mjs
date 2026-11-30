// The "pairing" palette setting (which palette colour goes with a coloured section) and the dark background of the white role.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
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
