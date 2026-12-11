<?php

/**
 * \App\cached_oembed(): fetches once, serves the cache, remembers a failure briefly, never fetches a non-http URL. WordPress is replaced by an
 * in-memory transient store and a counting wp_oembed_get().
 */
defined('MINUTE_IN_SECONDS') || define('MINUTE_IN_SECONDS', 60);
defined('HOUR_IN_SECONDS') || define('HOUR_IN_SECONDS', 3600);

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

if (! function_exists('wp_oembed_get')) {
    function wp_oembed_get(string $url, array $args = [])
    {
        $GLOBALS['pkde_test_oembed_calls'][] = [$url, $args];

        return $GLOBALS['pkde_test_oembed_result'];
    }
}

beforeEach(function () {
    $GLOBALS['pkde_test_transients'] = [];
    $GLOBALS['pkde_test_oembed_calls'] = [];
    $GLOBALS['pkde_test_oembed_result'] = '<iframe src="https://video.test/embed/1"></iframe>';
});

it('fetches once and serves the cached HTML for 12 hours', function () {
    $first = \App\cached_oembed('https://video.test/watch/1', ['width' => 640]);
    $second = \App\cached_oembed('  https://video.test/watch/1 ', ['width' => 640]);

    expect($first)->toBe('<iframe src="https://video.test/embed/1"></iframe>')
        ->and($second)->toBe($first)
        ->and($GLOBALS['pkde_test_oembed_calls'])->toBe([['https://video.test/watch/1', ['width' => 640]]])
        ->and(array_column($GLOBALS['pkde_test_transients'], 'ttl'))->toBe([12 * HOUR_IN_SECONDS]);
});

it('keys the cache on the arguments as well as the URL', function () {
    \App\cached_oembed('https://video.test/watch/1', ['width' => 640]);
    \App\cached_oembed('https://video.test/watch/1', ['width' => 320]);

    expect($GLOBALS['pkde_test_oembed_calls'])->toHaveCount(2);
});

it('caches a failed fetch as an empty result for 10 minutes and does not retry it', function () {
    $GLOBALS['pkde_test_oembed_result'] = false;

    expect(\App\cached_oembed('https://video.test/gone'))->toBe('')
        ->and(\App\cached_oembed('https://video.test/gone'))->toBe('')
        ->and($GLOBALS['pkde_test_oembed_calls'])->toHaveCount(1)
        ->and(array_column($GLOBALS['pkde_test_transients'], 'ttl'))->toBe([10 * MINUTE_IN_SECONDS]);
});

it('never fetches or caches a URL that is not http(s)', function () {
    foreach (['javascript:alert(1)', 'ftp://video.test/a', '//video.test/a', 'video.test/a', ''] as $url) {
        expect(\App\cached_oembed($url))->toBe('');
    }

    expect($GLOBALS['pkde_test_oembed_calls'])->toBe([])->and($GLOBALS['pkde_test_transients'])->toBe([]);
});
