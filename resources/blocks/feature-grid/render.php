<?php

if (! defined('ABSPATH')) {
    exit; // never run when requested directly
}

/**
 * Feature grid: the heading and intro are attributes, the items are InnerBlocks (sage/feature-item, rendered into $content).
 *
 * @var array $attributes
 * @var string $content
 */

$columns = max(1, min(5, (int) ($attributes['columns'] ?? 3)));
$variant = in_array($attributes['variant'] ?? 'plain', ['plain', 'cards', 'steps', 'stats', 'people', 'portraits', 'pictures', 'range'], true) ? $attributes['variant'] : 'plain';
$centered = ! empty($attributes['centered']);
$scrolls = in_array($variant, ['people', 'range'], true); // the row is a carousel
$shape = ($attributes['shape'] ?? 'square') === 'circle' ? 'circle' : 'square';
$label = ($attributes['labelStyle'] ?? 'bar') === 'centre' ? 'centre' : 'bar';

echo view('pkde-kit::partials.blocks.feature-grid', [
    'wrapper' => get_block_wrapper_attributes(\App\card_wrapper_args(
        $attributes,
        trim("pkde-block pkde-features pkde-features--{$variant} pkde-features--cols-{$columns}" . ($centered ? ' pkde-features--centered' : '') . ($variant === 'portraits' ? " pkde-features--{$shape}" : '') . ($variant === 'pictures' ? " pkde-features--label-{$label}" : '') . (($attributes['linkStyle'] ?? 'link') === 'button' ? ' pkde-features--link-button' : '')),
        "--pkde-features-cols: {$columns};",
    )),
    'eyebrow' => (string) ($attributes['eyebrow'] ?? ''),
    'heading' => (string) ($attributes['heading'] ?? ''),
    'intro' => (string) ($attributes['intro'] ?? ''),
    'content' => $content,
    'linkText' => (string) ($attributes['linkText'] ?? ''),
    'linkUrl' => (string) ($attributes['linkUrl'] ?? ''),
    'linkButton' => ($attributes['linkStyle'] ?? 'link') === 'button',
    'scrolls' => $scrolls,
    // the People style is the kit's Embla carousel (js/carousel.js): the settings travel as data attributes
    'carousel' => $scrolls ? [
        'loop' => ! empty($attributes['loop']),
        'autoplay' => ! empty($attributes['autoplay']),
        'delay' => max(1000, min(30000, (int) ($attributes['autoplayDelay'] ?? 5000))),
        'duration' => ['slow' => 45, 'normal' => 25, 'fast' => 12][$attributes['speed'] ?? 'normal'] ?? 25,
        'dots' => ($attributes['showDots'] ?? true) !== false,
        'arrows' => ! empty($attributes['showArrows']),
    ] : null,
])->render();
