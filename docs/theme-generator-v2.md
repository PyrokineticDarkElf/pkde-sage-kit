# A theme generator built on names and hex values (design, not built)

Status: a design. Nothing here is implemented; the lean output in `docs/section-themes.md` is the step already taken. Measurements are from `bin/theme-audit.mjs` on a 10-colour palette and on three real site palettes.

## What a palette really has to say
A palette's input is a list of `{name, hex}` and, optionally, a role (`brand`, `accent`, `black`, `white`) and per-colour overrides. Everything else in today's `styles` objects is a decision the generator makes by measuring contrast (which of black/white reads on a colour, which step makes a readable highlight, which colour a card uses). Those decisions need numbers (WCAG contrast), which CSS cannot do at runtime (`contrast-color()` is not baseline), so **the generator stays**. What changes is what it writes.

## Three layers, one direction
1. **Colours** (written once per colour): `--c-<name>: <hex>`. This is also what a site edits to retune a colour, and the only thing a CSS-only theme preview (a colour picker) would change.
2. **Steps** (written only where read): `--c-<name>-<step>`. A step is a pure function of the hex: lightness from a fixed table (50: .97 ... 950: .18; step 600 is the hex's own lightness clamped to .47-.61), chroma `c * (1 - |L - l| * 1.15)`, the hue unchanged (`bin/lib/color-math.mjs`). CSS can compute it (`oklch(from var(--c-x) .62 max(0, calc(c * (1 - abs(.62 - l) * 1.15))) h)`, Chrome 119 / Safari 16.4 / Firefox 128), but the formula is longer than the literal value, so literals stay; the saving is **emitting only the steps a rule reads** (90 of 144 today; done in the lean output).
3. **Section themes** (written as decisions): each theme says which colours play which role, expressed as pointers (`bg: steelshade`, `text: white`, `accent: firebrick-400`, `button: white / graphite`, `card: white / graphite`). The 25 `--section-*` variables are derived from those pointers in one shared rule; a theme lists only an exception to a default.

## What the audit says is derivable
- Seven of 25 variables equal another in every theme (link = text, icon = accent, button border = button background, alt-button text = text, alt-button background = transparent, card icon = card accent, card button border = card button background): **done**, declared once.
- After those, several pairs are equal in most themes (card accent = card button background 18/19, card heading = card accent 18/19, card text = text 16/19, eyebrow = text 16/19, button text = card background 14/19). A defaults-plus-exceptions form could remove roughly 40% of what is left in the section rules (an estimate from the audit's pairing count with mutual pairs discounted, not a measured build). Each default must be proven on computed colours as the lean output was, and an exception must stay possible (a real site, bb, overrides button border, icon and alt-button text).
- `muted` and the card's `muted` are `color-mix(text N%)` with N per theme (50-80): one default plus the percentage as the only exception.

## What a v2 file would contain, for 10 colours
| part | today (lean) | v2 |
|---|---|---|
| colours | 10 x scale (11 steps + 11 fg + alias + exact) | 10 `--c-*` hex, plus only the steps a rule or a Tailwind class reads, plus brand/accent/neutral scales for Tailwind |
| `-fg` text colours | brand/accent and the ones a source uses | the same |
| section themes | 19 blocks of ~18 declarations | 19 blocks of the exceptions to shared defaults |
| dark mode | per-site setting | per-site setting, written as the same exceptions against the light block |
| legacy `.theme-*` | kept | removed once no site uses a `theme` attribute (a separate decision) |
Expected: roughly 30-35 KB raw (from 50 KB lean, 103 KB original), gzip near 4 KB. The gzip floor is mostly the shades and pointers themselves, so the wire saving beyond the lean output is small; the gain is a smaller generator (`bin/lib/section-themes.mjs` is 55 KB of matrix code) and a theme file a person can read.

## Migration, in order
1. Keep the 25 variable names: nothing in the kit CSS changes.
2. Add each default one at a time to `bin/lib/lean-css.mjs`, with `gallery/compare.html` (computed colours) and `bin/theme-compare.mjs` (nothing a source uses is missing) run against bb, jsd, the template and a ten-colour palette before it ships.
3. Move the pointer table from the `styles` objects of `config/brand-palette.json` to a derived table written back only for a hand-edited colour (it already behaves like this: a declared value always wins).
4. Retire the legacy `.theme-*` blocks after the sites that use them have moved (a site-by-site check with `bin/theme-audit.mjs`).

## Risks
- A site that overrides a default says so in its `styles`; the generator must keep writing that exception. The lean output already does (bb proves it).
- A dark block can drop a value only when its light block does not declare it: the one cascade trap found, covered by a test.
- Relative-colour CSS is optional (literals stay), so no browser baseline is added.
- `"tokens": "used"` removes a colour token no source mentions; a class typed by hand in the editor needs `"tokens": "all"`.
