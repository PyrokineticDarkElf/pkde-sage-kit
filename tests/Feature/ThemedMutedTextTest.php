<?php

// A themed section sets its own colours for a heading, a price and muted text, each chosen to read on the section's background. A fixed fade (`opacity-75`)
// on top of such a colour fades it a second time and loses the contrast the theme guarantees, so these views must not add one. The views are rendered with
// the WordPress functions they call stood in for, as in the other view tests.
require_once dirname(__DIR__) . '/render-kit-view.php';
require_once dirname(__DIR__, 2) . '/app/helpers.php';
require_once dirname(__DIR__, 2) . '/app/RecentContent.php';
require_once dirname(__DIR__, 2) . '/app/woocommerce/badges.php';
require_once dirname(__DIR__, 2) . '/app/woocommerce/card-rating.php';

$GLOBALS['pkde_muted_text_stubs'] = [
    'is_shop' => fn() => false,
    'is_product_taxonomy' => fn() => false,
    'is_search' => fn() => false,
    'wc_product_class' => function ($class = '') {
        echo 'class="' . $class . '"';
    },
    'do_action' => function (string $hook, ...$args) {
        foreach ((array) ($GLOBALS['pkde_test_actions'][$hook] ?? []) as $callback) {
            $callback(...$args);
        }
    },
    'apply_filters' => function (string $hook, $value, ...$args) {
        foreach ($GLOBALS['pkde_test_filters'][$hook] ?? [] as $callback) {
            $value = $callback($value, ...$args);
        }

        return $value;
    },
    'get_permalink' => fn($id = 0) => 'https://site.test/a-product/',
    'has_post_thumbnail' => fn($id = 0) => false,
    'wc_get_page_permalink' => fn($page) => 'https://site.test/shop/',
    'add_query_arg' => fn($key, $value, $url) => $url . '?' . $key . '=' . $value,
    'wc_review_ratings_enabled' => fn() => false,
    'post_password_required' => fn($post = null) => false,
    'wp_strip_all_tags' => fn($text) => strip_tags((string) $text),
    'wp_trim_words' => fn($text, $words = 55, $more = '…') => $text,
    'esc_attr' => fn($text) => htmlspecialchars((string) $text, ENT_QUOTES),
    'esc_html' => fn($text) => htmlspecialchars((string) $text, ENT_QUOTES),
    '__' => fn($text) => $text,
];
foreach ($GLOBALS['pkde_muted_text_stubs'] as $name => $stub) {
    if (! function_exists($name)) {
        eval("function $name() { return call_user_func_array(\$GLOBALS['pkde_muted_text_stubs']['$name'], func_get_args()); }");
    }
}

function muted_text_dom(string $html): DOMXPath
{
    $document = new DOMDocument();
    $document->loadHTML('<?xml encoding="utf-8" ?><div>' . $html . '</div>', LIBXML_NOERROR);

    return new DOMXPath($document);
}

/** @return list<string> the classes of the first node the query finds */
function muted_text_classes(DOMXPath $dom, string $query): array
{
    $node = $dom->query($query)->item(0);
    expect($node)->not->toBeNull();

    return preg_split('/\s+/', trim($node->getAttribute('class')));
}

function muted_text_product(): object
{
    return new class {
        public function get_id()
        {
            return 9;
        }

        public function get_name()
        {
            return 'A clock';
        }

        public function get_sku()
        {
            return '';
        }

        public function is_featured()
        {
            return false;
        }

        public function is_on_sale()
        {
            return false;
        }

        public function get_price_html()
        {
            return '<span class="woocommerce-Price-amount amount">$25.00</span>';
        }

        public function get_average_rating()
        {
            return 0;
        }

        public function get_short_description()
        {
            return '';
        }
    };
}

it('draws a product card price at full strength, so a themed card keeps the contrast of its heading colour', function () {
    $GLOBALS['pkde_test_filters']['pkde_kit/recent_counts'] = [fn() => []];
    $dom = muted_text_dom(render_kit_view('pkde-kit::woocommerce.content-product', ['product' => muted_text_product()]));
    unset($GLOBALS['pkde_test_filters']['pkde_kit/recent_counts']);

    $wrapper = '//div[contains(@class, "pkde-product-card__body")]/div[.//*[contains(@class, "woocommerce-Price-amount")]]';

    expect(muted_text_classes($dom, $wrapper))->not->toContain('opacity-75')
        ->and(trim($dom->query($wrapper)->item(0)->textContent))->toBe('$25.00');
});

it('gives a themed accordion description the section\'s muted colour instead of a fade', function () {
    $dom = muted_text_dom(render_kit_view('pkde-kit::partials.blocks.accordion-layout', [
        'heading' => 'Questions', 'description' => 'Read on', 'content' => '', 'itemCount' => 2, 'columnThreshold' => 5, 'themed' => true,
    ]));
    $classes = muted_text_classes($dom, '//p[normalize-space()="Read on"]');

    expect($classes)->toContain('text-[color:var(--section-muted,var(--pkde-theme-content))]')
        ->and($classes)->not->toContain('opacity-75');
});

it('gives a themed accordion description in columns the section\'s muted colour instead of a fade', function () {
    $dom = muted_text_dom(render_kit_view('pkde-kit::partials.blocks.accordion-layout', [
        'heading' => 'Questions', 'description' => 'Read on', 'content' => '', 'itemCount' => 9, 'columnThreshold' => 5, 'themed' => true,
    ]));
    $classes = muted_text_classes($dom, '//p[normalize-space()="Read on"]');

    expect($classes)->toContain('text-[color:var(--section-muted,var(--pkde-theme-content))]')
        ->and($classes)->not->toContain('opacity-75');
});

it('gives a themed section header description the section\'s muted colour instead of a fade', function () {
    $dom = muted_text_dom(render_kit_view('pkde-kit::partials.blocks.section-header', ['heading' => 'Latest', 'description' => 'Fresh in', 'viewAllUrl' => null, 'themed' => true]));
    $classes = muted_text_classes($dom, '//p[normalize-space()="Fresh in"]');

    expect($classes)->toContain('text-[color:var(--section-muted,var(--pkde-theme-content))]')
        ->and($classes)->not->toContain('opacity-75');
});

it('leaves the description of a section that is not themed as it was', function () {
    $muted = 'text-[color:var(--section-muted,var(--color-neutral-600))]';
    $accordion = muted_text_dom(render_kit_view('pkde-kit::partials.blocks.accordion-layout', [
        'heading' => 'Questions', 'description' => 'Read on', 'content' => '', 'itemCount' => 2, 'columnThreshold' => 5,
    ]));
    $header = muted_text_dom(render_kit_view('pkde-kit::partials.blocks.section-header', ['heading' => 'Latest', 'description' => 'Fresh in', 'viewAllUrl' => null]));

    expect(muted_text_classes($accordion, '//p[normalize-space()="Read on"]'))->toContain($muted)
        ->and(muted_text_classes($header, '//p[normalize-space()="Fresh in"]'))->toContain($muted);
});
