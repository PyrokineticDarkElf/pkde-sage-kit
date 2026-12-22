<?php

// The alert component's text and background pairs each reach the WCAG AA contrast for body text (4.5:1). The colours are Tailwind v4's default
// OKLCH palette (lightness, chroma, hue), converted to sRGB the way a browser does it.
require_once dirname(__DIR__) . '/render-kit-view.php';

if (! function_exists('__')) {
    function __($text, $domain = null)
    {
        return $text;
    }
}

/** Relative luminance (WCAG) of an OKLCH colour. */
function oklch_luminance(float $l, float $c, float $h): float
{
    $a = $c * cos(deg2rad($h));
    $b = $c * sin(deg2rad($h));
    $lms = [($l + 0.3963377774 * $a + 0.2158037573 * $b) ** 3, ($l - 0.1055613458 * $a - 0.0638541728 * $b) ** 3, ($l - 0.0894841775 * $a - 1.2914855480 * $b) ** 3];
    $rgb = [
        4.0767416621 * $lms[0] - 3.3077115913 * $lms[1] + 0.2309699292 * $lms[2],
        -1.2684380046 * $lms[0] + 2.6097574011 * $lms[1] - 0.3413193965 * $lms[2],
        -0.0041960863 * $lms[0] - 0.7034186147 * $lms[1] + 1.7076147010 * $lms[2],
    ];
    [$r, $g, $bl] = array_map(fn($v) => max(0.0, min(1.0, $v)), $rgb);

    return 0.2126 * $r + 0.7152 * $g + 0.0722 * $bl;
}

/** The Tailwind v4 colours the alert may use, as lightness, chroma, hue. A colour not listed here fails the test until it is added. */
function alert_palette(): array
{
    return [
        'green-50' => [0.982, 0.018, 155.826], 'green-900' => [0.393, 0.095, 152.535],
        'yellow-50' => [0.987, 0.026, 102.212], 'yellow-900' => [0.421, 0.095, 57.708],
        'red-50' => [0.971, 0.013, 17.38], 'red-900' => [0.396, 0.141, 25.723],
        'neutral-100' => [0.97, 0.0, 0.0], 'neutral-900' => [0.205, 0.0, 0.0],
    ];
}

function alert_contrast(?string $type): float
{
    $html = render_kit_view('pkde-kit::components.alert', ['type' => $type, 'message' => 'Sorry, no results were found.']);
    preg_match('/class="([^"]*)"/', $html, $class);
    preg_match('/\btext-([a-z]+-\d+)\b/', $class[1], $text);
    preg_match('/\bbg-([a-z]+-\d+)\b/', $class[1], $background);
    $palette = alert_palette();
    expect($palette)->toHaveKeys([$text[1], $background[1]]);

    $y = [oklch_luminance(...$palette[$text[1]]), oklch_luminance(...$palette[$background[1]])];

    return (max($y) + 0.05) / (min($y) + 0.05);
}

it('has body-text contrast in every alert type, the default included', function (?string $type) {
    expect(alert_contrast($type))->toBeGreaterThanOrEqual(4.5);
})->with(['success', 'caution', 'warning', 'info', null]);

it('measures contrast the way WCAG does', function () {
    expect(oklch_luminance(1.0, 0.0, 0.0))->toEqualWithDelta(1.0, 0.001)->and(oklch_luminance(0.0, 0.0, 0.0))->toEqualWithDelta(0.0, 0.001);
});
