<?php

// The testimonials block's reviews: which products a review links to, and how the view prints it. WordPress and WooCommerce are stood in for by the few
// functions the code calls; the stubs are global, so they read what each test puts in $GLOBALS.
require_once dirname(__DIR__) . '/render-kit-view.php';

if (! class_exists('WooCommerce')) {
    class WooCommerce {}
}

$GLOBALS['pkde_quote_stubs'] = [
    'get_comments' => fn($args) => $GLOBALS['pkde_quote_reviews'] ?? [],
    'get_comment_meta' => fn($id, $key, $single = false) => 5,
    '_prime_post_caches' => function ($ids, $terms = true, $meta = true) {
        $GLOBALS['pkde_quote_calls'][] = ['prime', $ids, $terms, $meta];
    },
    'wc_get_product' => function ($id = false) {
        $GLOBALS['pkde_quote_calls'][] = ['product', $id];

        return $GLOBALS['pkde_quote_products'][$id] ?? false;
    },
    'get_the_title' => fn($id = 0) => $GLOBALS['pkde_post_title'] ?? '',
    'wp_strip_all_tags' => fn($text) => trim(strip_tags((string) $text)),
    'post_type_exists' => fn($type) => $type === 'testimonial',
    'sanitize_key' => fn($key) => strtolower((string) $key),
    'get_posts' => fn($args) => $GLOBALS['pkde_quote_posts'] ?? [],
    'get_the_excerpt' => fn($post = null) => $post->post_content ?? '',
    'get_post_meta' => fn($id, $key = '', $single = false) => ['role' => 'Gardener', 'rating' => 4][$key] ?? '',
    'esc_attr' => fn($text) => htmlspecialchars((string) $text, ENT_QUOTES),
    'esc_html' => fn($text) => htmlspecialchars((string) $text, ENT_QUOTES),
    'esc_url' => fn($url) => (string) $url,
    'wpautop' => fn($text) => '<p>' . $text . '</p>',
    'wp_kses_post' => fn($html) => (string) $html,
    '__' => fn($text) => $text,
];
foreach (array_keys($GLOBALS['pkde_quote_stubs']) as $name) {
    if (! function_exists($name)) {
        eval("function $name() { return call_user_func_array(\$GLOBALS['pkde_quote_stubs']['$name'], func_get_args()); }");
    }
}

function quote_product(string $status = 'publish', string $visibility = 'visible', string $password = '', bool $inStock = true): object
{
    return new class ($status, $visibility, $password, $inStock) {
        public function __construct(private string $status, private string $visibility, private string $password, private bool $inStock) {}

        public function get_status(): string
        {
            return $this->status;
        }

        public function get_catalog_visibility(): string
        {
            return $this->visibility;
        }

        public function get_post_password(): string
        {
            return $this->password;
        }

        public function is_in_stock(): bool
        {
            return $this->inStock;
        }

        // The shop setting that hides sold-out products is on.
        public function is_visible(): bool
        {
            return $this->inStock && $this->status === 'publish' && $this->visibility === 'visible';
        }

        public function get_permalink(): string
        {
            return 'https://site.test/product/clock/';
        }
    };
}

function quote_review(int $id, int $product): object
{
    return (object) ['comment_ID' => $id, 'comment_post_ID' => $product, 'comment_author' => "Customer $id", 'comment_content' => "Review $id"];
}

function quote_dom(array $quote): DOMXPath
{
    $document = new DOMDocument();
    $document->loadHTML('<?xml encoding="utf-8" ?><div>' . render_kit_view('pkde-kit::partials.blocks.quote', ['quote' => $quote, 'stars' => false, 'star' => '']) . '</div>', LIBXML_NOERROR);

    return new DOMXPath($document);
}

beforeEach(function () {
    $GLOBALS['pkde_quote_calls'] = [];
    $GLOBALS['pkde_quote_products'] = [];
    $GLOBALS['pkde_quote_reviews'] = [quote_review(1, 7)];
    $GLOBALS['pkde_post_title'] = 'Wall clock';
});

it('links a review to its product only when a visitor can open the page', function (object|false $product, string $url) {
    $GLOBALS['pkde_quote_products'] = [7 => $product];

    expect(\App\quotes_for(['source' => 'reviews']))->toBe([['quote' => 'Review 1', 'name' => 'Customer 1', 'role' => 'Wall clock', 'rating' => 5, 'url' => $url]]);
})->with([
    'published' => [fn() => quote_product(), 'https://site.test/product/clock/'],
    'published, sold out' => [fn() => quote_product(inStock: false), 'https://site.test/product/clock/'],
    'in the shop pages only' => [fn() => quote_product(visibility: 'catalog'), 'https://site.test/product/clock/'],
    'in search only' => [fn() => quote_product(visibility: 'search'), 'https://site.test/product/clock/'],
    'hidden from the catalogue' => [fn() => quote_product(visibility: 'hidden'), ''],
    'draft' => [fn() => quote_product('draft'), ''],
    'pending' => [fn() => quote_product('pending'), ''],
    'private' => [fn() => quote_product('private'), ''],
    'trashed' => [fn() => quote_product('trash'), ''],
    'password-protected' => [fn() => quote_product(password: 'secret'), ''],
    'deleted' => [fn() => false, ''],
]);

it('prints a product name with an apostrophe or an ampersand as the characters, not as the entities WordPress put in the title', function () {
    $GLOBALS['pkde_post_title'] = 'Cuckoo&#8217;s &amp; Co clock';

    expect(\App\quotes_for(['source' => 'reviews'])[0]['role'])->toBe('Cuckoo’s & Co clock');
});

it('gives no url, and reads no product, when the block does not link to products', function () {
    $GLOBALS['pkde_quote_products'] = [7 => quote_product()];

    expect(\App\quotes_for(['source' => 'reviews', 'linkProducts' => false])[0]['url'])->toBe('')
        ->and(array_column($GLOBALS['pkde_quote_calls'], 0))->not->toContain('product');
});

it('loads the products of all the shown reviews in one go, before it reads the first', function () {
    $GLOBALS['pkde_quote_products'] = [7 => quote_product(), 8 => quote_product()];
    $GLOBALS['pkde_quote_reviews'] = [quote_review(1, 7), quote_review(1, 9), quote_review(2, 8), quote_review(3, 7), quote_review(4, 10)]; // the second repeats the first's words

    expect(\App\quotes_for(['source' => 'reviews', 'count' => 3]))->toHaveCount(3)
        ->and($GLOBALS['pkde_quote_calls'][0])->toBe(['prime', [7, 8], true, true])
        ->and(array_count_values(array_column($GLOBALS['pkde_quote_calls'], 0))['prime'])->toBe(1);
});

it('leaves the typed-in and post type quotes without a url', function () {
    $GLOBALS['pkde_quote_posts'] = [(object) ['ID' => 3, 'post_content' => 'Lovely garden']];

    expect(\App\quotes_for(['source' => 'manual', 'items' => [['quote' => 'One', 'name' => 'A', 'url' => 'https://site.test/x/']]]))->toBe([['quote' => 'One', 'name' => 'A', 'role' => '', 'rating' => 0]])
        ->and(\App\quotes_for(['source' => 'posts']))->toBe([['quote' => 'Lovely garden', 'name' => 'Wall clock', 'role' => 'Gardener', 'rating' => 4]])
        ->and($GLOBALS['pkde_quote_calls'])->toBe([]);
});

it('prints the product name of a review as the link, and the customer name as text', function () {
    $dom = quote_dom(['quote' => 'Good', 'name' => 'Ann', 'role' => 'Wall clock', 'rating' => 5, 'url' => 'https://site.test/product/clock/']);
    $links = $dom->query('//a');

    expect($links)->toHaveCount(1)
        ->and($links->item(0)->textContent)->toBe('Wall clock')
        ->and($links->item(0)->getAttribute('href'))->toBe('https://site.test/product/clock/')
        ->and(trim($dom->query('//figcaption')->item(0)->textContent))->toBe('Ann, Wall clock');
});

it('prints both names as text when there is no product page to open', function (array $extra) {
    $dom = quote_dom(['quote' => 'Good', 'name' => 'Ann', 'role' => 'Wall clock', 'rating' => 5] + $extra);

    expect($dom->query('//a'))->toHaveCount(0)
        ->and(trim($dom->query('//figcaption')->item(0)->textContent))->toBe('Ann, Wall clock');
})->with(['a review' => [['url' => '']], 'another source' => [[]]]);

it('gives a review a scroll cue that a screen reader skips, straight after its text, and a typed-in quote none', function () {
    $quote = ['quote' => 'Good', 'name' => 'Ann', 'role' => '', 'rating' => 5];
    $cue = quote_dom($quote + ['url' => ''])->query('//blockquote/following-sibling::*[1][@aria-hidden="true"]');

    expect($cue)->toHaveCount(1)
        ->and(trim($cue->item(0)->textContent))->toBe('Scroll for more')
        ->and(quote_dom($quote)->query('//blockquote/following-sibling::*[@aria-hidden="true"]'))->toHaveCount(0);
});
