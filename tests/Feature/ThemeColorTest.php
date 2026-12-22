<?php

/** The browser bar colour (app/theme-color.php): what is printed for a header, and what a site's filters change. */
require_once dirname(__DIR__, 2) . '/app/theme-color.php';

use function App\theme_color_meta;

if (! function_exists('apply_filters')) {
    function apply_filters(string $hook, $value, ...$args)
    {
        foreach ($GLOBALS['pkde_test_filters'][$hook] ?? [] as $callback) {
            $value = $callback($value, ...$args);
        }

        return $value;
    }
}

if (! function_exists('sanitize_hex_color')) {
    function sanitize_hex_color($color)
    {
        return $color === '' || preg_match('|^#([A-Fa-f0-9]{3}){1,2}$|', $color) ? $color : null;
    }
}

beforeEach(fn() => $GLOBALS['pkde_test_filters'] = []);
afterEach(fn() => $GLOBALS['pkde_test_filters'] = []);

function theme_color_filter(mixed $answer): void
{
    $GLOBALS['pkde_test_filters']['pkde_kit/theme_color'] = [fn($colors) => is_callable($answer) ? $answer($colors) : $answer];
}

it('prints one tag without media in the header colour, white for the plain header', function () {
    expect(theme_color_meta(['theme' => 'slate', 'light' => '#4d656b']))->toBe('<meta name="theme-color" content="#4d656b">' . "\n")
        ->and(theme_color_meta([]))->toBe('<meta name="theme-color" content="#ffffff">' . "\n");
});

it('prints nothing for a themed header whose colour is not known', function () {
    expect(theme_color_meta(['theme' => 'slate']))->toBe('');
});

it('prints a light and a dark tag when the site names a dark colour, keeping the light one', function () {
    theme_color_filter(fn($colors) => ['dark' => '#111827'] + $colors);

    expect(theme_color_meta(['theme' => 'slate', 'light' => '#4d656b']))->toBe(
        '<meta name="theme-color" content="#4d656b" media="(prefers-color-scheme: light)" data-pkde-scheme="light">' . "\n"
        . '<meta name="theme-color" content="#111827" media="(prefers-color-scheme: dark)" data-pkde-scheme="dark">' . "\n",
    );
});

it('lets the site replace the colour', function () {
    theme_color_filter(['light' => '#abc', 'dark' => null]);

    expect(theme_color_meta([]))->toBe('<meta name="theme-color" content="#abc">' . "\n");
});

it('prints no tag for a value that is not a hex colour', function () {
    theme_color_filter(['light' => '"><script>', 'dark' => '#111827']);
    expect(theme_color_meta([]))->toBe('<meta name="theme-color" content="#111827" media="(prefers-color-scheme: dark)" data-pkde-scheme="dark">' . "\n");

    theme_color_filter(['light' => '#ffffff', 'dark' => 'navy']);
    expect(theme_color_meta([]))->toBe('<meta name="theme-color" content="#ffffff">' . "\n");

    theme_color_filter(['light' => ['#ffffff']]);
    expect(theme_color_meta([]))->toBe('');
});

it('prints nothing when the filter returns nothing', function (mixed $answer) {
    theme_color_filter($answer);

    expect(theme_color_meta(['theme' => 'slate', 'light' => '#4d656b']))->toBe('');
})->with([[[]], [false], [null]]);

it('prints nothing when the site turns it off', function () {
    $GLOBALS['pkde_test_filters']['pkde_kit/theme_color_enabled'] = [fn() => false];

    expect(theme_color_meta(['theme' => 'slate', 'light' => '#4d656b']))->toBe('');
});
