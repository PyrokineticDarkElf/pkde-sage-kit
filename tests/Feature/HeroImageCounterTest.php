<?php

// The Hero and Hero Slide render.php files run with the few WordPress functions they call stood in for. The first picture of the page is its
// LCP image (eager); every other one is lazy. Nothing else in the suite takes a number from next_hero_slide_number(), so the first test below sees number 1.
require_once dirname(__DIR__, 2) . '/app/helpers.php';

defined('ABSPATH') || define('ABSPATH', dirname(__DIR__, 2) . '/');

foreach (['home_url' => fn($path = '') => 'https://site.test' . $path, 'esc_attr' => fn($text) => htmlspecialchars((string) $text, ENT_QUOTES),
    'esc_html' => fn($text) => htmlspecialchars((string) $text, ENT_QUOTES), 'esc_url' => fn($url) => (string) $url, 'wp_kses_post' => fn($html) => (string) $html,
    'esc_attr__' => fn($text) => $text, '__' => fn($text) => $text, 'sanitize_html_class' => fn($class) => (string) $class,
    'get_block_wrapper_attributes' => fn($args = []) => 'class="' . ($args['class'] ?? '') . '"', 'get_post_type' => fn($id = 0) => $GLOBALS['pkde_post_types'][$id] ?? false] as $name => $stub) {
    $GLOBALS['pkde_hero_stubs'][$name] = $stub;
}
foreach (['home_url', 'esc_attr', 'esc_html', 'esc_url', 'wp_kses_post', 'esc_attr__', '__', 'sanitize_html_class', 'get_block_wrapper_attributes', 'get_post_type'] as $name) {
    if (! function_exists($name)) {
        eval("function $name() { return call_user_func_array(\$GLOBALS['pkde_hero_stubs']['$name'], func_get_args()); }");
    }
}

function render_hero_block(string $block, array $attributes): string
{
    $attributes += ['headingLevel' => 'h2'];

    ob_start();
    (function () use ($block, $attributes) {
        require dirname(__DIR__, 2) . "/resources/blocks/$block/render.php";
    })();

    return ob_get_clean();
}

it('gives the first split slide an eager, high priority picture and a later one a lazy picture', function () {
    $first = render_hero_block('hero-slide', ['layout' => 'split', 'imageUrl' => '/a.jpg', 'heading' => 'One']);
    $second = render_hero_block('hero-slide', ['layout' => 'split', 'imageUrl' => '/b.jpg', 'heading' => 'Two']);

    expect($first)->toContain('loading="eager"')->toContain('fetchpriority="high"')
        ->and($second)->toContain('loading="lazy"')->not->toContain('fetchpriority="high"');
});

it('counts a hero or a slide only when it prints a picture', function () {
    $before = \App\next_hero_slide_number();

    render_hero_block('hero', ['heading' => 'No picture']);
    render_hero_block('hero-slide', ['heading' => 'No picture']);
    render_hero_block('hero-slide', ['layout' => 'split', 'heading' => 'No picture']);

    expect(\App\next_hero_slide_number())->toBe($before + 1);

    render_hero_block('hero', ['imageUrl' => '/a.jpg']);
    render_hero_block('hero-slide', ['imageUrl' => '/a.jpg']);
    render_hero_block('hero-slide', ['layout' => 'split', 'imageUrl' => '/a.jpg']);

    expect(\App\next_hero_slide_number())->toBe($before + 5);
});
