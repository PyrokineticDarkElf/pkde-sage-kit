<?php

// The header search icon is a 24px icon in a 44px touch target. Rendered with the WordPress functions it calls stood in for.
require_once dirname(__DIR__) . '/render-kit-view.php';
require_once dirname(__DIR__, 2) . '/app/helpers.php';

if (! class_exists('WooCommerce')) {
    class WooCommerce {}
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
foreach (['esc_attr', 'esc_html'] as $name) {
    if (! function_exists($name)) {
        eval("function $name(\$text) { return htmlspecialchars((string) \$text, ENT_QUOTES); }");
    }
}
if (! function_exists('__')) {
    function __($text, $domain = null)
    {
        return $text;
    }
}

function search_button_classes(array $data = []): array
{
    $GLOBALS['pkde_test_filters']['pkde_kit/header_search'] = [fn() => true];
    $html = render_kit_view('pkde-kit::partials.header-search', $data + ['part' => 'button']);
    unset($GLOBALS['pkde_test_filters']['pkde_kit/header_search']);

    $document = new DOMDocument();
    $document->loadHTML($html, LIBXML_NOERROR);

    return preg_split('/\s+/', trim($document->getElementsByTagName('button')->item(0)->getAttribute('class')));
}

it('gives the search icon button a 44px touch target that leaves the layout where it was', function () {
    expect(search_button_classes())->toContain('p-2.5', '-m-2.5');
});

it('keeps that touch target when a site gives the button its own colours', function () {
    expect(search_button_classes(['iconClass' => 'text-white']))->toContain('p-2.5', '-m-2.5', 'text-white');
});
