<?php

/**
 * The counts cache holds the requests a visitor can only repeat on purpose: a filter choice is cached, a search text or a price (free text, any number) is not,
 * so a crawler or a typo never fills the options table. WordPress is replaced by an in-memory transient store.
 */
use App\ShopFilterCounts;
use App\ShopFilters;

if (! function_exists('get_transient')) {
    function get_transient(string $key)
    {
        return $GLOBALS['pkde_test_transients'][$key]['value'] ?? false;
    }
}

if (! function_exists('set_transient')) {
    function set_transient(string $key, $value, int $expiration = 0): bool
    {
        $GLOBALS['pkde_test_transients'][$key] = ['value' => $value, 'ttl' => $expiration];

        return true;
    }
}

if (! function_exists('get_option')) {
    function get_option(string $name, $default = false)
    {
        return $GLOBALS['pkde_test_options'][$name] ?? $default;
    }
}

if (! function_exists('wp_json_encode')) {
    function wp_json_encode($value)
    {
        return json_encode($value);
    }
}

/** Seeds the private state ShopFilters resolves from WordPress: no groups, so the counts need no database. */
function pkdeSeedCountsRequest(array $filterArgs, array $selection = []): void
{
    ShopFilters::reset();
    ShopFilterCounts::reset();
    foreach (['config' => ['groups' => [], 'hide_empty_terms' => false, 'max_values_per_group' => 10, 'max_active_groups' => 6, 'counts_cache_ttl' => 3600],
        'groups' => [],
        'request' => ['status' => 'ok', 'reason' => '', 'selection' => $selection, 'stock' => false, 'args' => $filterArgs, 'filterArgs' => $filterArgs]] as $property => $value) {
        (new ReflectionProperty(ShopFilters::class, $property))->setValue(null, $value);
    }
}

beforeEach(function () {
    $GLOBALS['pkde_test_transients'] = [];
    $GLOBALS['wp_query'] = null;
});

afterEach(function () {
    ShopFilters::reset();
    ShopFilterCounts::reset();
    $_GET = [];
    $GLOBALS['wp_query'] = null;
});

it('caches the counts of a plain filter request', function () {
    $_GET = ['sage_filter_product_cat' => ['chairs']];
    pkdeSeedCountsRequest([], ['product_cat' => ['chairs']]);

    ShopFilterCounts::all();

    expect($GLOBALS['pkde_test_transients'])->toHaveCount(1);
});

it('writes no transient for a search or a price bound, however many different ones arrive', function (array $get, array $filterArgs) {
    $_GET = $get;
    pkdeSeedCountsRequest($filterArgs);

    ShopFilterCounts::all();

    expect($GLOBALS['pkde_test_transients'])->toBe([]);
})->with([
    'a search in the URL' => [['s' => 'oak'], []],
    'a minimum price' => [['min_price' => '12.5'], ['min_price' => '12.5']],
    'a maximum price' => [['max_price' => '99'], ['max_price' => '99']],
]);

it('still computes the counts once per request when it does not cache them', function () {
    $_GET = ['s' => 'oak'];
    pkdeSeedCountsRequest([]);

    expect(ShopFilterCounts::all())->toBe([])
        ->and(ShopFilterCounts::all())->toBe([]);
});
