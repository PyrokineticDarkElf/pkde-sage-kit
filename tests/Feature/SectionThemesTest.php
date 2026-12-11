<?php

/**
 * the Brand <Label> section themes as block styles, and the CSS that lets core blocks and the kit's blocks follow a section.
 */
$root = dirname(__DIR__, 2);

it('reads the generated list of section themes and skips malformed rows', function () {
    $file = sys_get_temp_dir() . '/pkde-section-themes-' . bin2hex(random_bytes(4)) . '.php';
    file_put_contents($file, "<?php\nreturn [['name' => 'brand-sage', 'label' => 'Brand Sage', 'mode' => 'solid', 'colour' => 'sage'], ['name' => '', 'label' => 'x'], 'junk', ['name' => 'brand-sage-light', 'label' => 'Brand Sage (light)']];\n");

    expect(\App\section_themes($file))->toBe([
        ['name' => 'brand-sage', 'label' => 'Brand Sage', 'mode' => 'solid', 'colour' => 'sage'],
        ['name' => 'brand-sage-light', 'label' => 'Brand Sage (light)'],
    ])->and(\App\section_themes('/no/such/file.php'))->toBe([]);

    unlink($file);
});

if (! function_exists('apply_filters')) {
    function apply_filters(string $hook, $value, ...$args)
    {
        foreach ($GLOBALS['pkde_test_filters'][$hook] ?? [] as $callback) {
            $value = $callback($value, ...$args);
        }

        return $value;
    }
}

it('offers the Group and Section blocks as the default carriers of a section theme', function () {
    $GLOBALS['pkde_test_filters'] = [];

    expect(\App\section_theme_blocks())->toBe(['core/group', 'sage/section']);
});

it('lets a site change the blocks through the pkde_kit/section_theme_blocks filter, and re-indexes the answer', function () {
    $GLOBALS['pkde_test_filters']['pkde_kit/section_theme_blocks'] = [fn(array $blocks) => [5 => 'core/cover', 9 => $blocks[1]]];

    expect(\App\section_theme_blocks())->toBe(['core/cover', 'sage/section']);

    $GLOBALS['pkde_test_filters'] = [];
});

it('registers the themes as styles of the Group and Section blocks on init', function () use ($root) {
    $php = file_get_contents("$root/app/section-themes.php");

    expect($php)->toContain('register_block_style($block', "add_action('init'")
        ->and(file_get_contents("$root/composer.json"))->toContain('app/section-themes.php');
});
