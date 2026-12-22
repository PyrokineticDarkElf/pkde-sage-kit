<?php

/**
 * The count beside a filter option carries its value in data-filter-count, so a browser test reads the number without depending on a colour class.
 * Renders the real term filter partial with Illuminate's view factory; WordPress is replaced by a few stubs.
 */
use App\ShopFilterCounts;
use App\ShopFilters;

if (! function_exists('get_terms')) {
    function get_terms($args)
    {
        return $GLOBALS['pkde_test_terms_list'] ?? [];
    }
}

if (! function_exists('is_taxonomy_hierarchical')) {
    function is_taxonomy_hierarchical($taxonomy)
    {
        return false;
    }
}

function render_term_filter(array $terms, array $counts): string
{
    $root = dirname(__DIR__, 2);
    $GLOBALS['pkde_test_terms_list'] = $terms;
    ShopFilters::reset();
    ShopFilterCounts::reset();
    (new ReflectionProperty(ShopFilters::class, 'config'))->setValue(null, ['groups' => [], 'hide_empty_terms' => false, 'max_values_per_group' => 10, 'max_active_groups' => 6, 'counts_cache_ttl' => 0]);
    (new ReflectionProperty(ShopFilters::class, 'request'))->setValue(null, ['status' => 'ok', 'reason' => '', 'selection' => [], 'stock' => false, 'args' => [], 'filterArgs' => []]);
    (new ReflectionProperty(ShopFilterCounts::class, 'result'))->setValue(null, ['pa_colour' => $counts]);

    $compiled = sys_get_temp_dir() . '/pkde-filter-' . bin2hex(random_bytes(4));
    mkdir($compiled);
    $files = new Illuminate\Filesystem\Filesystem();
    $blade = new Illuminate\View\Compilers\BladeCompiler($files, $compiled);
    $resolver = new Illuminate\View\Engines\EngineResolver();
    $resolver->register('blade', fn() => new Illuminate\View\Engines\CompilerEngine($blade, $files));
    $finder = new Illuminate\View\FileViewFinder($files, []);
    $finder->addNamespace('pkde-kit', ["$root/resources/views"]);
    $factory = new Illuminate\View\Factory($resolver, $finder, new Illuminate\Events\Dispatcher());
    $factory->addExtension('blade.php', 'blade');
    $html = $factory->make('pkde-kit::partials.shop-term-filter', ['taxonomy' => 'pa_colour', 'heading' => 'Colour'])->render();

    $files->deleteDirectory($compiled);
    ShopFilters::reset();
    ShopFilterCounts::reset();

    return $html;
}

it('prints each option\'s count as data-filter-count, zero included', function () {
    $html = render_term_filter(
        [(object) ['term_id' => 7, 'slug' => 'red', 'name' => 'Red', 'parent' => 0], (object) ['term_id' => 8, 'slug' => 'blue', 'name' => 'Blue', 'parent' => 0]],
        [7 => 12, 8 => 0],
    );

    preg_match_all('/<span[^>]*data-filter-count="(\d+)"[^>]*>(\d+)<\/span>/', $html, $found);

    expect($found[1])->toBe(['12', '0'])->and($found[2])->toBe(['12', '0']);
});
