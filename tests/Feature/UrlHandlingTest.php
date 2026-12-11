<?php

// helpers.php defines its functions and returns early outside WordPress, so it loads here without WordPress.
require_once dirname(__DIR__, 2) . '/app/helpers.php';
require_once dirname(__DIR__, 2) . '/app/ShopFilterCounts.php';

use App\ShopFilterCounts;

use function App\absolute_url;

if (! function_exists('home_url')) {
    function home_url($path = '')
    {
        return 'https://site.test' . $path;
    }
}

if (! function_exists('get_post_type')) {
    function get_post_type($id = 0)
    {
        return $GLOBALS['pkde_post_types'][$id] ?? false;
    }
}

it('makes a site-relative URL absolute and leaves absolute, protocol-relative and empty ones alone', function () {
    expect(absolute_url('/app/uploads/x.jpg'))->toBe('https://site.test/app/uploads/x.jpg')
        ->and(absolute_url('//cdn.test/x.jpg'))->toBe('//cdn.test/x.jpg')
        ->and(absolute_url('https://cdn.test/x.jpg?a=1&b=2'))->toBe('https://cdn.test/x.jpg?a=1&b=2')
        ->and(absolute_url(''))->toBe('')
        ->and(absolute_url(null))->toBe('');
});

it('counts only a product or a variation as a reason to refresh the shop filter counts when a post is deleted, trashed or restored', function () {
    $GLOBALS['pkde_post_types'] = [1 => 'product', 2 => 'page', 3 => 'shop_order', 4 => 'product_variation'];

    expect(ShopFilterCounts::isProductPost(1))->toBeTrue()
        ->and(ShopFilterCounts::isProductPost(2))->toBeFalse()
        ->and(ShopFilterCounts::isProductPost(3))->toBeFalse()
        ->and(ShopFilterCounts::isProductPost(4))->toBeTrue()
        ->and(ShopFilterCounts::isProductPost(99))->toBeFalse();
});
