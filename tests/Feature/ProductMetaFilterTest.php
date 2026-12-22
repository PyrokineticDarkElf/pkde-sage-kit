<?php

/**
 * The category and tag line under a product's title goes through pkde_kit/product_meta: unchanged by default, replaceable, removable with ''.
 */
require_once dirname(__DIR__, 2) . '/app/woocommerce/product-meta.php';

use function App\filter_product_meta;

if (! function_exists('apply_filters')) {
    function apply_filters(string $hook, $value, ...$args)
    {
        foreach ($GLOBALS['pkde_test_filters'][$hook] ?? [] as $callback) {
            $value = $callback($value, ...$args);
        }

        return $value;
    }
}

beforeEach(fn() => $GLOBALS['pkde_test_filters'] = []);
afterEach(fn() => $GLOBALS['pkde_test_filters'] = []);

it('leaves the pills as the kit prints them when no site filters them', function () {
    expect(filter_product_meta('<div class="pills">Chairs</div>', (object) ['id' => 1]))->toBe('<div class="pills">Chairs</div>');
});

it('lets a site replace the line, and hands it the product', function () {
    $GLOBALS['pkde_test_filters']['pkde_kit/product_meta'][] = fn($html, $product) => '<p>Product ' . $product->id . '</p>';

    expect(filter_product_meta('<div class="pills">Chairs</div>', (object) ['id' => 7]))->toBe('<p>Product 7</p>');
});

it('removes the line when a site returns an empty string', function () {
    $GLOBALS['pkde_test_filters']['pkde_kit/product_meta'][] = fn() => '';

    expect(filter_product_meta('<div class="pills">Chairs</div>', (object) ['id' => 1]))->toBe('');
});
