<?php

/**
 * The active filter chips: the sidebar prints each label unescaped (the price chip holds markup), so a label built from a term name or a slug must already be
 * escaped. WordPress is replaced by a few stubs; the filter state is seeded without a database.
 */
use App\ShopFilters;

if (! function_exists('__')) {
    function __($text, $domain = null)
    {
        return $text;
    }
}

if (! function_exists('_x')) {
    function _x($text, $context, $domain = null)
    {
        return $text;
    }
}

if (! function_exists('esc_html')) {
    function esc_html($text)
    {
        return htmlspecialchars((string) $text, ENT_QUOTES);
    }
}

if (! function_exists('wp_unslash')) {
    function wp_unslash($value)
    {
        return $value;
    }
}

if (! function_exists('sanitize_key')) {
    function sanitize_key($key)
    {
        return strtolower(preg_replace('/[^a-z0-9_\-]/i', '', (string) $key));
    }
}

if (! function_exists('sanitize_text_field')) {
    function sanitize_text_field($text)
    {
        return trim(strip_tags((string) $text));
    }
}

if (! function_exists('wc_price')) {
    function wc_price($price)
    {
        return '<span class="amount">$' . number_format((float) $price, 2) . '</span>';
    }
}

if (! function_exists('get_term_by')) {
    function get_term_by(string $field, string $slug, string $taxonomy)
    {
        return $GLOBALS['pkde_test_terms'][$taxonomy][$slug] ?? false;
    }
}

/** Seeds the private state ShopFilters resolves from WordPress. */
function pkdeSeedFilters(array $selection): void
{
    ShopFilters::reset();
    foreach (['groups' => [['source' => 'product_cat', 'type' => 'taxonomy', 'taxonomy' => 'product_cat', 'label' => 'Category', 'hierarchical' => false, 'order' => 'name', 'limit' => null]],
        'request' => ['status' => 'ok', 'reason' => '', 'selection' => $selection, 'stock' => false, 'args' => [], 'filterArgs' => []]] as $property => $value) {
        $reflection = new ReflectionProperty(ShopFilters::class, $property);
        $reflection->setValue(null, $value);
    }
}

afterEach(function () {
    ShopFilters::reset();
    $_GET = [];
    $GLOBALS['pkde_test_terms'] = [];
});

it('escapes a term name and a slug that is not a term, and leaves the price chip its markup', function () {
    $GLOBALS['pkde_test_terms'] = ['product_cat' => ['known' => (object) ['name' => '<script>alert(1)</script> & Co']]];
    $_GET = ['sage_filter_product_cat' => ['known', '<script>x</script>&'], 'min_price' => '5', 'max_price' => '20'];
    pkdeSeedFilters(['product_cat' => ['known', '<script>x</script>&']]);

    $labels = array_column(ShopFilters::activeChips('https://shop.example/'), 'label');

    expect($labels[0])->toBe('Category: &lt;script&gt;alert(1)&lt;/script&gt; &amp; Co')
        ->and($labels[1])->toBe('Category: &lt;script&gt;x&lt;/script&gt;&amp;')
        ->and($labels[2])->toContain('<span class="amount">$5.00</span>')->toContain('<span class="amount">$20.00</span>');
});
