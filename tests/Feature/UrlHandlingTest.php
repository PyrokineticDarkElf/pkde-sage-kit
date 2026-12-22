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

// WordPress's own esc_url() turns & into &#038;, which Blade's {{ }} would escape a second time (the browser then reads "#038;" as a fragment).
// esc_url_raw() leaves the & alone for {{ }} to encode once. The stubs are those two, as WordPress would answer.
if (! function_exists('esc_url_raw')) {
    function esc_url_raw($url)
    {
        return (string) $url;
    }
}
if (! function_exists('esc_url')) {
    function esc_url($url)
    {
        return str_replace('&', '&#038;', (string) $url);
    }
}
if (! function_exists('wp_kses_post')) {
    function wp_kses_post($html)
    {
        return (string) $html;
    }
}
if (! function_exists('wp_strip_all_tags')) {
    function wp_strip_all_tags($text)
    {
        return strip_tags((string) $text);
    }
}
if (! function_exists('get_queried_object_id')) {
    function get_queried_object_id()
    {
        return 1;
    }
}
if (! function_exists('get_the_author_meta')) {
    function get_the_author_meta($field = '')
    {
        return $GLOBALS['pkde_author_meta'][$field] ?? '';
    }
}
if (! function_exists('get_avatar')) {
    function get_avatar()
    {
        return '';
    }
}
if (! function_exists('__')) {
    function __($text, $domain = null)
    {
        return $text;
    }
}

/** Compiles a Blade view with Laravel's own compiler and runs it with the given variables; the layout and includes print nothing. */
function render_view(string $view, array $data): string
{
    $compiler = new \Illuminate\View\Compilers\BladeCompiler(new \Illuminate\Filesystem\Filesystem(), sys_get_temp_dir());
    $php = $compiler->compileString(file_get_contents(dirname(__DIR__, 2) . "/resources/views/$view.blade.php"));
    $env = new class {
        public function __call($name, $arguments)
        {
            return $this;
        }

        public function __toString(): string
        {
            return '';
        }
    };

    return (function () use ($php, $data, $env) {
        extract($data);
        $__env = $env;
        ob_start();
        eval('?>' . $php);

        return ob_get_clean();
    })();
}

it('keeps every query parameter of a link address in the kit views', function () {
    $url = 'https://shop.test/go/?a=1&b=2';
    $base = ['wrapper' => 'class="x"', 'eyebrow' => '', 'heading' => 'Heading', 'intro' => '', 'text' => 'Text', 'linkText' => 'Go', 'linkUrl' => $url,
        'buttonText' => 'Go', 'buttonUrl' => $url, 'secondaryText' => 'More', 'secondaryUrl' => $url, 'logo' => '', 'image' => '', 'icon' => '', 'badge' => '',
        'layout' => 'text', 'level' => 1, 'body' => '', 'content' => '', 'scrolls' => false, 'carousel' => []];

    foreach (['partials/blocks/cta-band', 'partials/blocks/hero-layout', 'partials/blocks/feature-grid', 'partials/blocks/feature-item'] as $view) {
        $html = render_view($view, $base);

        expect($html)->toContain('href="https://shop.test/go/?a=1&amp;b=2"')->not->toContain('#038');
    }

    $GLOBALS['pkde_author_meta'] = ['user_url' => $url, 'display_name' => 'Jo'];

    expect(render_view('author', []))->toContain('href="https://shop.test/go/?a=1&amp;b=2"')->not->toContain('#038');
});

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
