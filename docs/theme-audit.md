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
