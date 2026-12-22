<?php

// app/template-folders.php defines pure functions and returns early outside WordPress, so it loads here without WordPress.
require_once dirname(__DIR__, 2) . '/app/template-folders.php';

use function App\post_term_hierarchy;
use function App\product_term_hierarchy;
use function App\site_archive_beats_kit_taxonomy;
use function App\site_views_beat_kit_views;
use function App\template_folder;
use function App\template_with_folders;

it('puts blog, shop and page templates in their folders, and leaves the rest flat', function () {
    expect(template_folder('category.php'))->toBe('blog')
        ->and(template_folder('category-news.php'))->toBe('blog')
        ->and(template_folder('tag.php'))->toBe('blog')
        ->and(template_folder('author-jane.php'))->toBe('blog')
        ->and(template_folder('home.php'))->toBe('blog')
        ->and(template_folder('archive.php'))->toBe('blog')
        ->and(template_folder('single.php'))->toBe('blog')
        ->and(template_folder('single-post.php'))->toBe('blog')
        ->and(template_folder('archive-product.php'))->toBe('shop')
        ->and(template_folder('single-product.php'))->toBe('shop')
        ->and(template_folder('taxonomy-product_cat.php'))->toBe('shop')
        ->and(template_folder('taxonomy-product_cat-shoes.php'))->toBe('shop')
        ->and(template_folder('taxonomy-product_tag.php'))->toBe('shop')
        ->and(template_folder('taxonomy-product_brand.php'))->toBe('shop')
        ->and(template_folder('page.php'))->toBe('pages')
        ->and(template_folder('page-about.php'))->toBe('pages')
        ->and(template_folder('front-page.php'))->toBe('pages')
        ->and(template_folder('404.php'))->toBe('pages')
        ->and(template_folder('search.php'))->toBe('pages')
        // stays flat: the catch-all, other taxonomies, a custom post type's own views
        ->and(template_folder('index.php'))->toBeNull()
        ->and(template_folder('taxonomy.php'))->toBeNull()
        ->and(template_folder('taxonomy-brand.php'))->toBeNull()
        ->and(template_folder('single-project.php'))->toBeNull()
        ->and(template_folder('archive-project.php'))->toBeNull();
});

it('adds the folder file right after the flat one, so a flat site view always wins', function () {
    expect(template_with_folders(['category-news.php', 'category.php', 'archive.php', 'index.php']))->toBe([
        'category-news.php', 'blog/category-news.php', 'category.php', 'blog/category.php', 'archive.php', 'blog/archive.php', 'index.php',
    ])
        ->and(template_with_folders(['taxonomy-product_cat.php', 'taxonomy.php', 'index.php']))->toBe(['taxonomy-product_cat.php', 'shop/taxonomy-product_cat.php', 'taxonomy.php', 'index.php']);
});

it('does not fold a candidate twice or touch one that already has a folder', function () {
    expect(template_with_folders(['blog/category.php', 'category.php', 'blog/category.php']))->toBe(['blog/category.php', 'category.php']);
});

it('registers on the hierarchy filters before Acorn, from the package autoload', function () {
    $source = file_get_contents(dirname(__DIR__, 2) . '/app/template-folders.php');
    $composer = file_get_contents(dirname(__DIR__, 2) . '/composer.json');

    expect($source)->toContain("template_hierarchy\", __NAMESPACE__ . '\\\\template_with_folders', 9)")
        ->and($composer)->toContain('app/template-folders.php');
});

/** A site that overrides only archive-product lost its category layout, because the kit's taxonomy-product_cat came first. */
it('lets a site\'s own archive-product serve the product taxonomies instead of the kit\'s taxonomy views', function () {
    $hierarchy = ['taxonomy-product_cat-solar.php', 'shop/taxonomy-product_cat-solar.php', 'taxonomy-product_cat.php', 'shop/taxonomy-product_cat.php', 'archive-product.php', 'shop/archive-product.php', 'taxonomy.php', 'index.php'];
    $site = fn(array $has) => fn(string $view) => in_array($view, $has, true);

    // the site has archive-product only: no taxonomy candidate is left, the site's archive-product is next
    expect(site_archive_beats_kit_taxonomy($hierarchy, $site(['archive-product'])))->toBe(['archive-product.php', 'shop/archive-product.php', 'taxonomy.php', 'index.php'])
        // in the shop/ folder too
        ->and(site_archive_beats_kit_taxonomy($hierarchy, $site(['shop/archive-product'])))->toBe(['archive-product.php', 'shop/archive-product.php', 'taxonomy.php', 'index.php'])
        // a site's own taxonomy view (flat, folder or with a slug) stays and still wins; the kit's other taxonomy names go
        ->and(site_archive_beats_kit_taxonomy($hierarchy, $site(['archive-product', 'taxonomy-product_cat'])))->toBe(['taxonomy-product_cat.php', 'archive-product.php', 'shop/archive-product.php', 'taxonomy.php', 'index.php'])
        ->and(site_archive_beats_kit_taxonomy($hierarchy, $site(['archive-product', 'shop/taxonomy-product_cat'])))->toBe(['shop/taxonomy-product_cat.php', 'archive-product.php', 'shop/archive-product.php', 'taxonomy.php', 'index.php'])
        ->and(site_archive_beats_kit_taxonomy($hierarchy, $site(['archive-product', 'taxonomy-product_cat-solar'])))->toBe(['taxonomy-product_cat-solar.php', 'archive-product.php', 'shop/archive-product.php', 'taxonomy.php', 'index.php'])
        // a site with no archive-product of its own: unchanged, the kit's views serve it
        ->and(site_archive_beats_kit_taxonomy($hierarchy, $site([])))->toBe($hierarchy)
        ->and(site_archive_beats_kit_taxonomy($hierarchy, $site(['taxonomy-product_cat'])))->toBe($hierarchy);
});

/**
 * The view a request gets: the hierarchy resolved by Acorn's own finder against a child theme, a parent theme and the real kit, as in WordPress.
 * Returns "child:", "parent:" or "kit:" and the view's name.
 */
function resolved_view(callable $hierarchy, array $templates, array $child = [], array $parent = []): string
{
    $files = new Roots\Acorn\Filesystem\Filesystem();
    $root = realpath(sys_get_temp_dir()) . '/kit-hierarchy-' . bin2hex(random_bytes(4));
    $paths = ['child' => "$root/child/resources/views", 'parent' => "$root/parent/resources/views", 'kit' => dirname(__DIR__, 2) . '/resources/views'];

    foreach (['child' => $child, 'parent' => $parent] as $theme => $views) {
        $files->ensureDirectoryExists($paths[$theme]);

        foreach ($views as $view) {
            $files->ensureDirectoryExists(dirname("$paths[$theme]/$view"));
            $files->put("$paths[$theme]/$view.blade.php", '');
        }
    }

    try {
        $finder = new Roots\Acorn\Sage\ViewFinder(new Roots\Acorn\View\FileViewFinder($files, array_values($paths)), $files, "$root/child");

        foreach ($finder->locate($hierarchy(template_with_folders($templates), array_values($paths))) as $candidate) {
            $file = realpath("$root/child/$candidate");

            foreach ($paths as $owner => $path) {
                if ($file !== false && str_starts_with($file, "$path/")) {
                    return $owner . ':' . substr($file, strlen("$path/"), -strlen('.blade.php'));
                }
            }
        }

        return 'none';
    } finally {
        $files->deleteDirectory($root);
    }
}

it('serves a product archive with the site\'s view when it has one, else the kit\'s', function (string $taxonomy) {
    $view = fn(array $child = [], array $parent = []) => resolved_view(product_term_hierarchy(...), ["$taxonomy-solar.php", "$taxonomy.php", 'taxonomy.php'], $child, $parent);

    expect($view())->toBe("kit:$taxonomy")
        ->and($view(['index', 'archive', 'category']))->toBe("kit:$taxonomy")
        ->and($view(['archive-product']))->toBe('child:archive-product')
        ->and($view(['shop/archive-product']))->toBe('child:shop/archive-product')
        ->and($view([], ['archive-product']))->toBe('parent:archive-product')
        ->and($view(["shop/$taxonomy"]))->toBe("child:shop/$taxonomy")
        ->and($view(['taxonomy']))->toBe('child:taxonomy')
        ->and($view(['archive-product', $taxonomy]))->toBe("child:$taxonomy")
        ->and($view(['archive-product', "shop/$taxonomy-solar", $taxonomy]))->toBe("child:shop/$taxonomy-solar");
})->with(['product category' => 'taxonomy-product_cat', 'product tag' => 'taxonomy-product_tag', 'product brand' => 'taxonomy-product_brand']);

it('serves a blog category or tag with the site\'s view when it has one, else the kit\'s', function (string $type) {
    $view = fn(array $child = [], array $parent = []) => resolved_view(post_term_hierarchy(...), ["$type-news.php", "$type-7.php", "$type.php"], $child, $parent);

    expect($view())->toBe("kit:$type")
        ->and($view(['index', 'archive-product']))->toBe("kit:$type")
        ->and($view(['archive']))->toBe('child:archive')
        ->and($view(['blog/archive']))->toBe('child:blog/archive')
        ->and($view([], ['archive']))->toBe('parent:archive')
        ->and($view(["blog/$type"]))->toBe("child:blog/$type")
        ->and($view(['archive', $type]))->toBe("child:$type")
        ->and($view(['archive', "$type-news", $type]))->toBe("child:$type-news");
})->with(['category', 'tag']);

it('drops only the candidates the kit alone has, and does not count index as a site view', function () {
    $has = fn(string ...$views) => fn(string $view) => in_array($view, $views, true);
    $hierarchy = ['category-news.php', 'category.php', 'blog/category.php', 'archive.php', 'index.php'];

    // category-news is nobody's view: it stays, for a plain PHP template of that name
    expect(site_views_beat_kit_views($hierarchy, $has('blog/category', 'index'), $has('category', 'archive', 'index')))->toBe(['category-news.php', 'blog/category.php', 'index.php'])
        ->and(site_views_beat_kit_views($hierarchy, $has('index'), $has('category', 'archive', 'index')))->toBe($hierarchy);
});

/** In its own process, because the files only register their filters when WordPress's add_filter() exists. */
it('applies the rule on the category, tag and product taxonomy hierarchies, and on no other request', function () {
    $theme = realpath(sys_get_temp_dir()) . '/kit-hierarchy-' . bin2hex(random_bytes(4));
    mkdir($theme);
    touch("$theme/archive.blade.php");
    touch("$theme/archive-product.blade.php");
    $script = <<<'PHP'
        [, $kit, $theme] = $argv;
        $filters = [];
        $product = true;
        function add_filter($hook, $callback, $priority = 10) { $GLOBALS['filters'][$hook][$priority][] = $callback; }
        function add_action(...$args) {}
        function is_product_taxonomy() { return $GLOBALS['product']; }
        function view() { return new class { function getFinder() { return $this; } function getPaths() { return [$GLOBALS['theme'], $GLOBALS['kit'] . '/resources/views']; } }; }
        require "$kit/app/template-folders.php";
        require "$kit/app/woocommerce/template-resolution.php";
        $run = fn($type, $templates) => array_reduce($filters["{$type}_template_hierarchy"][9], fn($list, $callback) => $callback($list), $templates);
        $out = [
            'category' => $run('category', ['category.php']),
            'tag' => $run('tag', ['tag.php']),
            'product' => $run('taxonomy', ['taxonomy-product_cat.php', 'taxonomy.php']),
            'author' => $run('author', ['author.php']),
        ];
        $product = false;
        $out['other taxonomy'] = $run('taxonomy', ['taxonomy-genre.php', 'taxonomy.php']);
        echo json_encode($out);
        PHP;

    try {
        exec(implode(' ', array_map('escapeshellarg', [PHP_BINARY, '-r', $script, '--', dirname(__DIR__, 2), $theme])), $output);
    } finally {
        unlink("$theme/archive.blade.php");
        unlink("$theme/archive-product.blade.php");
        rmdir($theme);
    }

    expect(json_decode(implode('', $output), true))->toBe([
        'category' => ['blog/category.php', 'archive.php', 'blog/archive.php'],
        'tag' => ['blog/tag.php', 'archive.php', 'blog/archive.php'],
        'product' => ['shop/taxonomy-product_cat.php', 'archive-product.php', 'shop/archive-product.php', 'taxonomy.php'],
        'author' => ['author.php', 'blog/author.php'],
        'other taxonomy' => ['taxonomy-genre.php', 'taxonomy.php'],
    ]);
});
