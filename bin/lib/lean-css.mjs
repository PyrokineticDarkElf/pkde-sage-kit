/**
 * The lean form of the generated theme CSS. Pure functions on CSS text (no files, no process.exit), used by bin/generate-theme-tokens.mjs and by the tests.
 *
 * What it does, each part checked equal on computed colours in a browser against the full output (docs/theme-audit.md):
 *  1. Derived once. In the section themes some variables are, by default, the same as another one: a section's link is its text, its icon its accent, a button's border
 *     its background, the alternative button's text the section's text, the alternative button's background transparent, and the same for a card's icon and button border.
 *     They are declared once in a rule with no specificity; a theme rule that really differs keeps its own declaration (a site may set `buttonStyle` or `highlight` itself).
 *     Two cascade rules are respected: a dark block (`.dark ...`) overrides its light block on the same element, so it may drop a derived value only when the light block
 *     does not declare that variable itself; and the older `.theme-*` blocks set only some variables, so they keep every declaration and get no derived ones.
 *  2. Dark mode is a setting. The dark blocks only apply under a `.dark` class that the site's own script sets; a palette without `"dark": true` leaves them out.
 *  3. Colour tokens that nothing reads are left out (see pruneColourTokens).
 */

/** Same-block identities of the default section themes: variable => what it equals. A constant is written as itself. */
export const DERIVED = {
  '--section-link': 'var(--section-text)',
  '--section-icon': 'var(--section-accent)',
  '--section-button-border': 'var(--section-button-bg)',
  '--section-button-alt-text': 'var(--section-text)',
  '--section-button-alt-bg': 'transparent',
  '--section-card-icon': 'var(--section-card-accent)',
  '--section-card-button-border': 'var(--section-card-button-bg)',
};
/** A card theme (`has-card-theme-*`) sets only card variables, so only these two are derived on it. */
export const CARD_DERIVED = ['--section-card-icon', '--section-card-button-border'];

/** The top-level rules of a stylesheet: {head (with its comments), selector, body, text}. Braces inside comments are not rules. */
export function splitRules(css) {
  const rules = [];
  const scan = css.replace(/\/\*[\s\S]*?\*\//g, (comment) => ' '.repeat(comment.length));
  let depth = 0;
  let start = 0;
  let open = 0;
  for (let i = 0; i < scan.length; i++) {
    if (scan[i] === '{') {
      if (depth === 0) open = i;
      depth++;
    } else if (scan[i] === '}') {
      depth--;
      if (depth === 0) {
        rules.push({ head: css.slice(start, open), selector: scan.slice(start, open).trim(), body: css.slice(open + 1, i), text: css.slice(start, i + 1) });
        start = i + 1;
      }
    }
  }

  return { rules, tail: css.slice(start) };
}

const declarations = (body) => [...body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]);

/**
 * The section-theme CSS in its lean form. `dark: false` leaves out every rule whose selector has `.dark`.
 * Rules that are not section themes (underlines, form buttons, comments) pass through unchanged.
 */
export function leanSectionCss(css, { dark = false } = {}) {
  const { rules, tail } = splitRules(css);
  const isDark = (rule) => rule.selector.includes('.dark');
  const isSection = (rule) => declarations(rule.body).some(([name]) => name.startsWith('--section-')) && /is-style-|has-card-theme-|\.theme-/.test(rule.selector);
  const order = new Map(rules.map((rule, index) => [rule, index]));
  const keptBy = new Map(); // base selector (without .dark) => the variables its kept block declares itself
  const kept = new Map(); // rule => its text in the output
  let hasSection = false;

  // light blocks first, so a dark block can look at what its light block kept
  for (const rule of [...rules.filter((r) => !isDark(r)), ...rules.filter(isDark)]) {
    if (!isSection(rule)) {
      if (isDark(rule) && !dark) continue; // e.g. a dark-mode underline rule
      kept.set(rule, rule.text.trim());
      continue;
    }
    if (isDark(rule) && !dark) continue;
    hasSection = true;
    const sel = rule.selector;
    const own = declarations(rule.body);
    const map = new Map(own);
    const baseKey = sel.replace(/\.dark\s+/g, '');
    const base = isDark(rule) ? keptBy.get(baseKey) : null;
    const legacy = /\.theme-/.test(sel) && !/is-style-|has-card-theme-/.test(sel);
    const cardTheme = /has-card-theme-/.test(sel) && !/is-style-/.test(sel);
    const droppable = ([name, value]) => {
      const source = DERIVED[name];
      if (legacy || !source || (cardTheme && !CARD_DERIVED.includes(name)) || base?.has(name)) return false;

      return source === 'transparent' ? value === 'transparent' : map.get(source.slice(4, -1)) === value;
    };
    const left = own.filter((declaration) => !droppable(declaration));
    if (!isDark(rule)) keptBy.set(baseKey, new Set(left.map(([name]) => name)));
    if (left.length) kept.set(rule, `${rule.head.trim()} {\n${left.map(([name, value]) => `  ${name}: ${value};`).join('\n')}\n}`);
  }

  const out = [...kept.entries()].sort((a, b) => order.get(a[0]) - order.get(b[0])).map(([, text]) => text);
  if (!hasSection) return css;
  const line = (names) => names.map((name) => `  ${name}: ${DERIVED[name]};`).join('\n');
  const shared = [
    '/* Derived once (bin/lib/lean-css.mjs): a section\'s link is its text, its icon its accent, a button\'s border its background; the same for a card. A theme rule that differs says so itself. */',
    `:where([class*="is-style-"]) {\n${line(Object.keys(DERIVED))}\n}`,
    `:where([class*="is-style-"], [class*="has-card-theme-"]) {\n${line(CARD_DERIVED)}\n}`,
  ].join('\n');

  return `${shared}\n\n${out.join('\n\n')}${tail.trim() ? `\n\n${tail.trim()}` : ''}\n`;
}

const colourName = (token) => token.replace(/^--color-/, '').replace(/-(50|100|200|300|400|500|600|700|800|900|950)(?=(-fg|-exact)?$)/, '').replace(/-(fg|exact)$/, '');

/**
 * The names of the colour tokens (`--color-...`) to keep in a stylesheet's token declarations.
 *
 *  - every token that `rulesCss` reads with var(), and the tokens those read (an alias chain);
 *  - the whole scale of every name in `keepNames` (what Tailwind classes in the kit use: brand, accent, neutral), and `--color-action*` / `--color-highlight*`;
 *  - every token a source file mentions, as `var(--color-x-500)` or as a class (`bg-x-500`, `text-x-500-fg`, `border-x`): a site may use any colour of its palette in its views.
 *
 * @param {string[]} tokens every token name defined (with the value, as [name, value] pairs)
 */
export function neededColourTokens(tokens, { rulesCss, keepNames = ['brand', 'accent', 'neutral'], sourceText = '' }) {
  const values = new Map(tokens);
  const need = new Set();
  const queue = [];
  const reads = (text) => [...text.matchAll(/var\((--color-[a-z0-9-]+)\)/g)].map((m) => m[1]);
  queue.push(...reads(rulesCss));
  for (const [name] of tokens) {
    if (keepNames.includes(colourName(name)) || /^--color-(action|highlight)/.test(name)) queue.push(name);
  }
  if (sourceText) {
    queue.push(...reads(sourceText));
    const words = new Set(sourceText.match(/[a-z][a-z0-9-]*/g) ?? []);
    for (const [name] of tokens) {
      const rest = name.replace(/^--color-/, '');
      for (const word of words) {
        if (word.length > rest.length && word.endsWith(`-${rest}`)) { queue.push(name); break; }
      }
    }
  }
  while (queue.length) {
    const name = queue.pop();
    if (need.has(name) || !values.has(name)) continue;
    need.add(name);
    queue.push(...reads(values.get(name)));
  }

  return need;
}

/**
 * Removes the `--color-...` declarations not in `need` from any stylesheet text that declares them one per line (the generator's `@theme { }` block, an exported `:root { }`), and the
 * comment line of a colour left with nothing. Everything else passes through.
 */
export function pruneColourTokens(css, need) {
  const decl = /^\s*(--color-[a-z0-9-]+)\s*:/;

  return css.split(/\n\s*\n/).map((group) => {
    const lines = group.split('\n');
    const own = lines.filter((line) => decl.test(line));
    if (!own.length) return group;
    const left = lines.filter((line) => !decl.test(line) || need.has(line.match(decl)[1]));
    if (left.some((line) => decl.test(line))) return left.join('\n');
    // nothing of this colour is left: its comment goes too, but a group that opens or closes the block (`@theme {`, `}`) stays
    return left.every((line) => !line.trim() || /^\s*\/\*.*\*\/\s*$/.test(line)) ? null : left.join('\n');
  }).filter((group) => group !== null).join('\n\n');
}

/** The `--color-...: value;` declarations of a stylesheet's text as [name, value] pairs. */
export function colourTokens(css) {
  return [...css.matchAll(/^\s*(--color-[a-z0-9-]+)\s*:\s*([^;]+);/gm)].map((m) => [m[1], m[2].trim()]);
}
