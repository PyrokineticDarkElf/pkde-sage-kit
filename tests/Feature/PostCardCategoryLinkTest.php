<?php

// The post card's category link sits over the picture beside the Featured star and the New badge, so a long name has to stop short of them.
// content.blade.php is rendered with the WordPress functions it calls stood in for.
require_once dirname(__DIR__) . '/render-kit-view.php';
require_once dirname(__DIR__, 2) . '/app/helpers.php';
require_once dirname(__DIR__, 2) . '/app/RecentContent.php';

$GLOBALS['pkde_card_view_stubs'] = [
    'get_the_category' => fn() => $GLOBALS['pkde_card_view_categories'],
    'get_term_link' => fn($term) => 'https://site.test/' . $term->slug . '/',
    'post_class' => function ($class = '') {
        echo 'class="' . $class . '"';
    },
    'is_sticky' => fn($id = 0) => false,
    'get_the_ID' => fn() => 5,
    'get_permalink' => fn() => 'https://site.test/a-post/',
    'get_post' => fn($post = null) => null,
    'has_post_thumbnail' => fn() => false,
    'esc_attr' => fn($text) => htmlspecialchars((string) $text, ENT_QUOTES),
    'esc_html' => fn($text) => htmlspecialchars((string) $text, ENT_QUOTES),
    '__' => fn($text) => $text,
    'apply_filters' => function (string $hook, $value, ...$args) {
        foreach ($GLOBALS['pkde_test_filters'][$hook] ?? [] as $callback) {
            $value = $callback($value, ...$args);
        }

        return $value;
    },
    'get_post_type' => fn($id = 0) => $GLOBALS['pkde_post_types'][$id] ?? false,
];
foreach ($GLOBALS['pkde_card_view_stubs'] as $name => $stub) {
    if (! function_exists($name)) {
        eval("function $name() { return call_user_func_array(\$GLOBALS['pkde_card_view_stubs']['$name'], func_get_args()); }");
    }
}

function card_category_link_classes(string $name): array
{
    $GLOBALS['pkde_card_view_categories'] = [(object) ['slug' => 'news', 'name' => $name]];
    $GLOBALS['pkde_test_filters']['pkde_kit/card_show_meta'] = [fn() => false];
    $html = render_kit_view('pkde-kit::partials.content', ['title' => 'A post']);
    unset($GLOBALS['pkde_test_filters']['pkde_kit/card_show_meta']);

    $document = new DOMDocument();
    $document->loadHTML('<?xml encoding="utf-8" ?>' . $html, LIBXML_NOERROR);
    $link = (new DOMXPath($document))->query('//a[contains(@href, "/news/")]')->item(0);

    return preg_split('/\s+/', trim($link->getAttribute('class')));
}

it('cuts a long category name short of the Featured star and the New badge', function () {
    expect(card_category_link_classes('A very long category name that would run under the badges'))->toContain('max-w-[calc(100%-6.5rem)]', 'truncate');
});
