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

`bin/theme-lite-prototype.mjs <theme.css> [--dark]` is a **prototype, not part of the generator**: it rewrites an exported theme with the section variables that always equal another declared once, the dark blocks left out (unless `--dark`), and the colour tokens nothing reads left out. Compare its result with the original on computed colours before relying on it: a site may override a value that is the same everywhere else (a button border that is not its button background), and a dark block cannot drop a value its light block declares differently on the same element.
