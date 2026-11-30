# Auditing a generated theme

`npm run theme:generate` writes `resources/css/generated/brand-tokens.css` and `section-themes.css`; `npm run theme:export` joins them into one stylesheet. Two read-only scripts show what is in them.

```bash
node vendor/pkde/sage-kit/bin/theme-audit.mjs --theme-dir . --scan resources --scan app --scan vendor/pkde/sage-kit/resources
```

It prints, for the theme in the folder:
- **Bytes by part**, raw and gzip: the colour scales, the `-fg` text colours, the section themes (light, dark), the card themes, the older `.theme-*` blocks.
- **Variables defined and variables read**: a variable is read when a scanned file names it (`var(--section-bg)`) or uses it as a Tailwind class (`bg-brand-600`, `text-brand-600-fg`). The generated folder itself does not count. Pass every folder that can use a colour: the theme's `resources` and `app`, the kit, the pattern library.
- **A dark-mode switch**: the files that toggle a `dark` class or use `dark:` variants. The dark blocks (`.dark .is-style-...`) only apply under that class.
- **The colour tokens used as Tailwind classes**, and the largest rules.

`--json` prints the same as data.

`bin/theme-compare.mjs <old.css> <new.css> --scan <folder>...` checks that a new theme loses nothing a site uses: every colour token, `--section-*`/`--pkde-*` variable and class the sources read that the old file defines is still defined, and `.dark` rules are not dropped while a source switches a dark class. It does not compare values: the pattern library's `gallery/compare.html?old=a.css&new=b.css` does that, for every section theme's variables as computed colours.

The generator's lean output (the `dark` and `tokens` palette settings, derived variables declared once) is described in `docs/section-themes.md`; a site that lets an old and a new generator write the same palette can compare the two with these tools before adopting.

## Does the text read? (the pattern library's audit page)
`pkde-patterns/gallery/audit.html?theme=<file>.css[&all=1]` draws every pattern with a theme (light, dark and in every colour of the palette with `all=1`) and checks every piece of text against what is behind it: 4.5:1, or 3:1 for large type. It lists each component that fails once, with the patterns it appears in. Text over pictures and over tint overlays cannot be judged by a page and is skipped. The patterns follow the theme when every run reads "Every piece of text checked reads". The usual cause of a failure is a component that colours its text with a fixed colour or a fade (`opacity-75`, a grey utility, `--section-accent` as a background with `--section-bg` as its text) instead of the pairs the theme guarantees: a card's text on the card surface, the button pair on an accent surface, the section's muted colour for quiet text.

`pkde-patterns/gallery/backgrounds.html?theme=<file>.css&palette=<hex>,<hex>,...` lists every background of 3000 px² or more that is not one of the palette's colours (a tint, a shade, a colour mixed with transparency), by pattern and element; pictures and backgrounds a picture covers are skipped.
