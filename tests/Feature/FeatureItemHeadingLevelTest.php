<?php

// A feature item is an h3 under its grid's h2, and an h2 when the grid has no heading.
require_once dirname(__DIR__, 2) . '/app/sections.php';

use function App\feature_item_level;

if (! function_exists('wp_kses_post')) {
    function wp_kses_post($html)
    {
        return (string) $html;
    }
}
if (! function_exists('esc_url_raw')) {
    function esc_url_raw($url)
    {
        return (string) $url;
    }
}

/** The feature item view, compiled with Laravel's own Blade compiler and run with the given level. */
function render_feature_item(array $data): string
{
    $php = (new \Illuminate\View\Compilers\BladeCompiler(new \Illuminate\Filesystem\Filesystem(), sys_get_temp_dir()))
        ->compileString(file_get_contents(dirname(__DIR__, 2) . '/resources/views/partials/blocks/feature-item.blade.php'));

    return (function () use ($php, $data) {
        extract($data + ['icon' => '', 'image' => '', 'badge' => '', 'heading' => 'Fast delivery', 'text' => 'Next day.', 'linkText' => '', 'linkUrl' => '']);
        ob_start();
        eval('?>' . $php);

        return ob_get_clean();
    })();
}

it('gives an item the level under its grid: h3 with a grid heading, h2 without', function () {
    expect(feature_item_level('Why us'))->toBe(3)
        ->and(feature_item_level(''))->toBe(2)
        ->and(feature_item_level('   '))->toBe(2);
});

it('prints the item heading at the level it is given, h3 when none is', function () {
    expect(render_feature_item(['level' => 2]))->toContain('<h2 class="pkde-feature__title">')->toContain('</h2>')->not->toContain('<h3')
        ->and(render_feature_item(['level' => 3]))->toContain('<h3 class="pkde-feature__title">')
        ->and(render_feature_item([]))->toContain('<h3 class="pkde-feature__title">');
});
