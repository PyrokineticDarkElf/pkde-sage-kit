# The browser bar colour (`theme-color`)

The kit prints `<meta name="theme-color">` early in `wp_head`, so a phone's browser bar takes the colour of the site header (`app/theme-color.php`).

| The site | What is printed |
|---|---|
| no `header` setting in `config/brand-palette.json` | `#ffffff`, the plain light header |
| `"header": { "theme": "<colour>" }` | that colour's `styles.background` as a hex, written by `npm run theme:generate` into `resources/generated/header-options.php` |
| a themed header whose background is `transparent`, or whose generated file is older than this feature | nothing (regenerate, or set the colour with the filter) |

A site whose own header has another background sets the colour with the filter below.

## Dark mode

By default there is one tag, with no `media`, also with `"dark": true` in the palette. A themed header wears the older `.theme-<colour>` class, which has no dark-mode
rule, and the plain header is white: neither changes under `.dark`, so one colour is right in both modes. (The dark backgrounds of the Brand section themes are not the header's.)

A site whose own CSS gives the header another colour in dark mode names it:

```php
add_filter('pkde_kit/theme_color', fn ($colors) => ['dark' => '#1f2937'] + (array) $colors);
```

Then two tags are printed, one for `(prefers-color-scheme: light)` and one for `(prefers-color-scheme: dark)`.

### A dark-mode switch

`media` follows the visitor's system, not the site's switch. `resources/js/theme-color.js` (part of `kit.js`) watches the class of `<html>`: when `.dark` is there at
load, or is added or removed later, it puts one more tag in front of the two, without `media`, with the colour of the mode shown. The switch needs no code for this.

One case the script cannot see: the visitor saved **light** on a system set to dark, so the page loads without `.dark` and nothing changes. The switch's script then asks
for the update itself, after `kit.js` has run:

```js
document.dispatchEvent(new CustomEvent('pkde:themechange'));
```

A script bundled with the kit can import `updateThemeColor()` from `resources/js/theme-color.js` and call that instead. Do neither on a page that simply follows the system: the
extra tag no longer changes with it.

## The filters

- `pkde_kit/theme_color` (`array{light: ?string, dark: ?string}`): return the same shape. Each value is a hex colour (`#rgb` or `#rrggbb`); one that is not prints no tag, and an empty
  array or `false` prints nothing.
- `pkde_kit/theme_color_enabled` (`bool`, default `true`): the off switch. A site that prints its own `theme-color` (in its layout, or from a plugin) turns the kit's off, because the browser uses the first tag it finds:

```php
add_filter('pkde_kit/theme_color_enabled', '__return_false');
```
