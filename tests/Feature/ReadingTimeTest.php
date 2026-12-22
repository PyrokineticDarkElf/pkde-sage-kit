<?php

// App\ReadingTime runs the content filters on a post; WordPress is stood in for by the few functions it calls.
defined('MINUTE_IN_SECONDS') || define('MINUTE_IN_SECONDS', 60);

if (! class_exists('WP_Post')) {
    class WP_Post
    {
        public function __construct(public int $ID, public string $post_content)
        {
        }
    }
}
if (! function_exists('wp_strip_all_tags')) {
    function wp_strip_all_tags(string $text): string
    {
        return trim(strip_tags($text));
    }
}
if (! function_exists('_n')) {
    function _n($single, $plural, $number, $domain = null)
    {
        return $number === 1 ? $single : $plural;
    }
}
if (! function_exists('apply_filters')) {
    function apply_filters(string $hook, $value, ...$args)
    {
        foreach ($GLOBALS['pkde_test_filters'][$hook] ?? [] as $callback) {
            $value = $callback($value, ...$args);
        }

        return $value;
    }
}

use App\ReadingTime;

beforeEach(function () {
    $GLOBALS['pkde_test_filters']['the_content'] = [];
    $GLOBALS['pkde_content_runs'] = 0;
    $GLOBALS['pkde_test_filters']['the_content'][] = function ($html) {
        $GLOBALS['pkde_content_runs']++;

        return $html;
    };
});

afterEach(function () {
    $GLOBALS['pkde_test_filters']['the_content'] = [];
});

it('uses the HTML the caller already rendered instead of running the content filters again', function () {
    $post = new WP_Post(9101, 'ignored');

    expect(ReadingTime::forPost($post, str_repeat('word ', 750)))->toBe('3 minutes read')
        ->and($GLOBALS['pkde_content_runs'])->toBe(0);
});

it('runs the content filters itself when it is given no HTML', function () {
    $post = new WP_Post(9102, str_repeat('word ', 750));

    expect(ReadingTime::forPost($post))->toBe('3 minutes read')->and($GLOBALS['pkde_content_runs'])->toBe(1);
});

it('counts the whole post for a post split into pages, whose rendered HTML is only one page', function () {
    $post = new WP_Post(9103, str_repeat('word ', 750) . '<!--nextpage-->' . str_repeat('word ', 750));

    expect(ReadingTime::forPost($post, '<p>one short page</p>'))->toBe('6 minutes read')
        ->and($GLOBALS['pkde_content_runs'])->toBe(1);
});
