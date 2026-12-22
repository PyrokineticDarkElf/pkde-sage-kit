// The theme generator run for real on a throwaway theme directory: what a --color run keeps, card colour options, validation messages and the dry run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const generator = fileURLToPath(new URL('../../bin/generate-theme-tokens.mjs', import.meta.url));
const colours = [
  { name: 'brand', hex: '#637972' }, { name: 'accent', hex: '#eac3bf' }, { name: 'slate', hex: '#4d656b' },
  { name: 'black', hex: '#000000' }, { name: 'white', hex: '#ffffff' },
];
const themeJsonText = '{\n  "settings": {\n    "color": {\n      "palette": [\n      ]\n    }\n  }\n}\n';

function run({ palette = {}, colorOverrides = {}, args = [] } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'pkde-review-'));
  const theme = join(root, 'web/app/themes/sage');
  mkdirSync(join(root, 'config'), { recursive: true });
  mkdirSync(theme, { recursive: true });
  const list = colours.map((colour) => ({ ...colour, ...(colorOverrides[colour.name] ?? {}) }));
  writeFileSync(join(root, 'config/brand-palette.json'), JSON.stringify({ colors: list, fonts: { display: 'Poppins', sans: 'Inter' }, ...palette }));
  writeFileSync(join(theme, 'theme.json'), themeJsonText);
  const result = spawnSync('node', [generator, ...args], { cwd: theme, env: { ...process.env, PKDE_THEME_DIR: theme }, encoding: 'utf8' });
  const read = (file) => readFileSync(join(theme, file), 'utf8');
  return { ...result, read, config: () => JSON.parse(readFileSync(join(root, 'config/brand-palette.json'), 'utf8')), theme };
}

const colourArgs = colours.flatMap((colour) => ['--color', `${colour.name}=${colour.hex}`]);

test('a --color run keeps every other top-level setting of the existing file: editorPalette, acceptLowContrast, fonts and pairing', () => {
  const r = run({
    palette: { editorPalette: false, acceptLowContrast: ['accent'], pairing: 'harmony', fonts: { display: 'Lora', sans: 'Inter', mono: 'Fira Code' }, somethingNew: { a: 1 } },
    args: colourArgs,
  });
  assert.equal(r.status, 0, r.stderr);
  const config = r.config();
  assert.equal(config.editorPalette, false);
  assert.deepEqual(config.acceptLowContrast, ['accent']);
  assert.equal(config.pairing, 'harmony');
  assert.deepEqual(config.somethingNew, { a: 1 });
  assert.deepEqual(config.fonts, { display: 'Lora', sans: 'Inter', mono: 'Fira Code' });
  assert.equal(r.read('theme.json'), themeJsonText); // editorPalette: false is honoured, theme.json is left alone
});

test('a font flag still wins over the existing fonts on a --color run', () => {
  const r = run({ palette: { fonts: { display: 'Lora', sans: 'Work Sans' } }, args: [...colourArgs, '--display-font', 'Fraunces'] });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.config().fonts, { display: 'Fraunces', sans: 'Work Sans' }); // the unflagged slot keeps a NON-default existing value
});

test('step themes are not offered as a card colour: no option, no card button list, and no card rule', () => {
  const r = run({ palette: { pairing: '60-30-10', steps: [100, 800] } });
  assert.equal(r.status, 0, r.stderr);
  const sectionCss = r.read('resources/css/generated/section-themes.css');
  assert.match(sectionCss, /\.is-style-brand-brand-100 /); // the step style exists for sections
  assert.doesNotMatch(sectionCss, /has-card-theme-brand-brand-100/);
  const compat = r.read('resources/js/generated/section-compat.js');
  const section = (name) => JSON.parse(compat.match(new RegExp(`export const ${name} = ([\\s\\S]*?);\\n`))[1]);
  assert.ok(section('SECTION_COMPAT')['brand-brand-100']);
  const options = section('SECTION_THEME_OPTIONS').map((option) => option.value);
  assert.ok(options.includes('brand-brand') && options.length > 0);
  assert.deepEqual(options.filter((value) => /-\d+$/.test(value)), []);
  assert.deepEqual(Object.keys(section('CARD_BUTTON_OPTIONS')).filter((key) => /-\d+$/.test(key)), []);
});

test('a palette that cannot be built stops with a one-line error, not a stack trace', () => {
  const r = run({ colorOverrides: { slate: { styles: { highlight: 'ghost-500' } } } });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /^Error: Unknown colour reference "ghost-500"\n$/);
});

test('the header check reads a bare colour name, a hex value and refuses a reference it cannot resolve', () => {
  const header = { theme: 'slate' };
  const bare = run({ palette: { header }, colorOverrides: { slate: { styles: { background: 'black', content: 'black', highlight: 'transparent' } } } });
  assert.equal(bare.status, 1);
  assert.match(bare.stderr, /header\.theme "slate": the header's content colour \(black\) measures 1\.00:1/);
  const hex = run({ palette: { header }, colorOverrides: { slate: { styles: { background: 'white', content: '#eeeeee', highlight: 'transparent' } } } });
  assert.equal(hex.status, 1);
  assert.match(hex.stderr, /content colour \(#eeeeee\) measures/);
  const unknown = run({ palette: { header }, colorOverrides: { slate: { styles: { background: 'white', content: 'ghost-500' } } } });
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /header\.theme "slate": styles\.content \("ghost-500"\) is not a colour of the palette/);
  const ok = run({ palette: { header }, colorOverrides: { slate: { styles: { background: 'white', content: 'black', highlight: 'transparent' } } } });
  assert.equal(ok.status, 0, ok.stderr);
});

test('pairs and avoid take non-neutral colours only, and the error names the valid ones', () => {
  for (const key of ['pairs', 'avoid']) {
    const r = run({ palette: { [key]: { slate: ['white'] } } });
    assert.equal(r.status, 1, key);
    assert.match(r.stderr, new RegExp(`"${key}\\.slate" must be a list of other non-neutral colours of the palette \\(not black or white\\): brand, accent\\.`));
  }
  assert.equal(run({ palette: { pairs: { white: ['slate'] } } }).status, 0); // the section itself may be neutral
});

test('--dry-run prints the contrast warnings to stderr like a real run', () => {
  const r = run({ args: ['--dry-run'] });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /Warning, colour contrast:/);
  assert.match(r.stdout, /--color-brand-600:/);
});

const headerOptions = (result) => result.read('resources/generated/header-options.php').match(/^return (.*);$/m)[1];

test('the header options carry the header background as a hex for the browser bar, and stay empty without a header setting', () => {
  const themed = (background) => headerOptions(run({ palette: { header: { theme: 'slate' } }, colorOverrides: { slate: { styles: { background, content: 'white', highlight: 'white' } } } }));

  assert.equal(themed('slate-exact'), "['theme' => 'slate', 'light' => '#4d656b']");
  assert.match(themed('slate-800'), /^\['theme' => 'slate', 'light' => '#[0-9a-f]{6}'\]$/);
  assert.notEqual(themed('slate-800'), themed('slate-exact'));
  assert.equal(themed('transparent'), "['theme' => 'slate']");
  assert.equal(headerOptions(run()), '[]');
});

test('a dark palette gives the header no dark colour, because the class the header wears has no dark-mode rule', () => {
  const result = run({ palette: { header: { theme: 'slate' }, dark: true } });
  const css = result.read('resources/css/generated/section-themes.css');

  assert.match(css, /^\.dark \.is-style-brand-slate/m, 'the dark blocks are on');
  assert.doesNotMatch(css, /\.dark [^{]*\.theme-slate/);
  assert.match(headerOptions(result), /^\['theme' => 'slate', 'light' => '#[0-9a-f]{6}'\]$/);
});
