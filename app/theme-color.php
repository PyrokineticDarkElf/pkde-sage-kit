<?php

/**
 * The browser bar's colour: one `<meta name="theme-color">` in the site header's background, or a light and a dark one for a site that names its dark header
 * colour. See docs/theme-color.md.
 */

namespace App;

/**
 * The header's colours, before the site's filter. A themed header whose file predates `light` gives none: white would be wrong for it.
 *
 * @param  array{theme?: string, light?: string}  $options  resources/generated/header-options.php
 * @return array{light: ?string, dark: ?string}
 */
function theme_color_values(array $options): array
{
    return ['light' => $options['light'] ?? (isset($options['theme']) ? null : '#ffffff'), 'dark' => null];
}

/**
 * The meta tags for the header's colours, after the site's filters ('' for none).
 *
 * @param  array{theme?: string, light?: string}  $options
 */
function theme_color_meta(array $options): string
{
    if (! apply_filters('pkde_kit/theme_color_enabled', true)) {
        return '';
    }

    $values = apply_filters('pkde_kit/theme_color', theme_color_values($options));
    $colors = [];

    foreach (['light', 'dark'] as $scheme) {
        $value = is_array($values) ? $values[$scheme] ?? null : null;
        $colors[$scheme] = is_string($value) ? sanitize_hex_color($value) : null;
    }

    if (! $colors['dark']) {
        return $colors['light'] ? sprintf('<meta name="theme-color" content="%s">' . "\n", $colors['light']) : '';
    }

    $html = '';

    foreach (array_filter($colors) as $scheme => $color) {
        // The data attribute marks the kit's own tags for resources/js/theme-color.js, so it never touches a tag the site prints itself.
        $html .= sprintf('<meta name="theme-color" content="%s" media="(prefers-color-scheme: %s)" data-pkde-scheme="%2$s">' . "\n", $color, $scheme);
    }

    return $html;
}

if (! function_exists('add_action')) {
    return; // outside WordPress (the unit tests load this file for the functions above)
}

add_action('wp_head', function () {
    $file = get_theme_file_path('resources/generated/header-options.php');

    echo theme_color_meta(is_file($file) ? (array) include $file : []);
}, 1);
