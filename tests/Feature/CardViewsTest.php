<?php

// The category and brand card grids, rendered with the WordPress functions they call stood in for. esc_attr, esc_html and __ are defined together,
// as other test files define them, so whichever file loads first leaves the others' guards satisfied.
require_once dirname(__DIR__) . '/render-kit-view.php';

foreach (['get_term_meta' => fn($id, $key, $single) => $GLOBALS['pkde_card_images'][$id] ?? '', 'get_term_link' => fn($term) => 'https://site.test/' . $term->slug . '/',
    'wp_get_attachment_image' => fn($id, $size, $icon, $attributes) => '<img src="x.jpg" alt="' . $attributes['alt'] . '">',
    '_n' => fn($single, $plural, $number) => $number === 1 ? $single : $plural, 'esc_attr' => fn($text) => htmlspecialchars((string) $text, ENT_QUOTES), 'esc_html' => fn($text) => htmlspecialchars((string) $text, ENT_QUOTES),
    '__' => fn($text) => $text] as $name => $stub) {
    $GLOBALS['pkde_card_stubs'][$name] = $stub;
    if (! function_exists($name)) {
        eval("function $name() { return call_user_func_array(\$GLOBALS['pkde_card_stubs']['$name'], func_get_args()); }");
    }
}

/** @return DOMXPath the rendered HTML as a document */
function card_dom(string $html): DOMXPath
{
    $document = new DOMDocument();
    $document->loadHTML('<?xml encoding="utf-8" ?><div>' . $html . '</div>', LIBXML_NOERROR);

    return new DOMXPath($document);
}

function card_terms(): array
{
    return [(object) ['term_id' => 7, 'slug' => 'clocks', 'name' => 'Clocks', 'count' => 3]];
}

it('gives a category card picture an empty alt, because the caption in the same link already names it', function () {
    $GLOBALS['pkde_card_images'] = [7 => 12];
    $dom = card_dom(render_kit_view('pkde-kit::partials.blocks.category-cards', ['terms' => card_terms()]));

    expect($dom->query('//img')->item(0)->getAttribute('alt'))->toBe('')
        ->and($dom->query('//p[contains(@class, "pkde-category-card__title")]')->item(0)->textContent)->toBe('Clocks');
});

it('hides a category card placeholder from assistive technology, because the caption in the same link already names it', function () {
    $GLOBALS['pkde_card_images'] = [];
    $dom = card_dom(render_kit_view('pkde-kit::partials.blocks.category-cards', ['terms' => card_terms()]));

    expect($dom->query('//*[@role="img"]')->item(0)->getAttribute('aria-hidden'))->toBe('true');
});

it('prints a brand without a logo as a paragraph, not a heading that could skip a level', function () {
    $GLOBALS['pkde_card_images'] = [];
    $dom = card_dom(render_kit_view('pkde-kit::partials.blocks.brand-cards', ['terms' => card_terms()]));

    expect($dom->query('//h3'))->toHaveCount(0)
        ->and($dom->query('//p[contains(@class, "pkde-brand-card__title")]')->item(0)->textContent)->toBe('Clocks');
});
