<?php

/**
 * Theme views grouped into folders by use (a site's request): resources/views/blog/, shop/ and pages/ hold the default views for
 * the blog (home, archive, category, tag, author, single), the shop (archive-product, the product category, tag and brand archives,
 * single-product) and pages (page, front-page, 404, search). WordPress still names the templates it wants by the hierarchy
 * (`category.php`, `taxonomy-product_cat.php` ...); Acorn turns each name into a view file. This adds the folder file right after the flat one:
 *
 *   category.php, blog/category.php, archive.php, blog/archive.php, index.php
 *
 * so a site's flat view (resources/views/category.blade.php) always wins over the folder default, and a site overrides ONE archive by adding one
 * file. Page templates chosen in the editor (`template-about.blade.php`, "Template Name:") are not part of the hierarchy and stay where they are.
 * Runs at priority 9, before Acorn's own `*_template_hierarchy` filter (10) turns the list into view files.
 */

namespace App;

/** The folder a hierarchy candidate (such as `taxonomy-product_cat-shoes.php`) belongs to, or null for one that stays flat (index.php, a custom post type's own). */
function template_folder(string $file): ?string
{
    $name = basename($file, '.php');

    return match (true) {
        (bool) preg_match('/^(archive-product|single-product|taxonomy-product_(?:cat|tag|brand))(?:-.+)?$/', $name) => 'shop',
        (bool) preg_match('/^(?:home|archive|date|single|single-post)$|^(?:category|tag|author)(?:-.+)?$/', $name) => 'blog',
        (bool) preg_match('/^(?:page|front-page|404|search)(?:-.+)?$/', $name) => 'pages',
        default => null,
    };
}

/**
 * The hierarchy with each candidate's folder file added right after it.
 *
 * @param  list<string>  $templates
 * @return list<string>
 */
function template_with_folders(array $templates): array
{
    $out = [];

    foreach ($templates as $template) {
        $out[] = $template;
        $folder = is_string($template) && ! str_contains($template, '/') ? template_folder($template) : null;

        if ($folder !== null) {
            $out[] = "$folder/$template";
        }
    }

    return array_values(array_unique($out));
}

/**
 * A view only the kit has never beats a site's own view for the same request. The kit's views are LAST in the view finder, but WordPress takes the
 * candidates in hierarchy order before it looks at locations, so a kit view with an earlier name won: the kit's `taxonomy-product_cat` over a site's
 * `archive-product`, the kit's `category` over a site's `blog/category`. When the site has any of the candidates, the ones only the kit has are
 * dropped; when it has none, the list is unchanged and the kit's view serves the request. `index` does not count as a view for the request: every
 * theme has one, so it would switch off all the kit's views.
 *
 * @param  list<string>  $templates  hierarchy candidates, such as `category-news.php`, `blog/category.php`
 * @param  callable(string): bool  $siteHas  whether the site's theme (child or parent, not the kit) has that view, given a name such as `blog/category`
 * @param  callable(string): bool  $kitHas  the same question for the kit
 * @return list<string>
 */
function site_views_beat_kit_views(array $templates, callable $siteHas, callable $kitHas): array
{
    $view = fn(string $template): string => preg_replace('/\.php$/', '', $template);
    $siteViews = array_filter($templates, fn($template) => $template !== 'index.php' && $siteHas($view($template)));

    if ($siteViews === []) {
        return $templates;
    }

    return array_values(array_filter($templates, fn($template) => $siteHas($view($template)) || ! $kitHas($view($template))));
}

/**
 * site_views_beat_kit_views() against the view files on disk.
 *
 * @param  list<string>  $templates
 * @param  list<string>|null  $paths  view locations, the kit's included; null reads them from the view finder
 * @return list<string>
 */
function prefer_site_views(array $templates, ?array $paths = null): array
{
    $paths ??= function_exists('view') ? view()->getFinder()->getPaths() : [];
    $kit = realpath(dirname(__DIR__) . '/resources/views');
    $site = array_diff(array_map(fn($path) => realpath($path) ?: $path, $paths), [$kit]);
    $has = fn(array $in) => fn(string $view): bool => array_filter($in, fn($path) => is_file("$path/$view.blade.php")) !== [];

    return site_views_beat_kit_views($templates, $has($site), $has([$kit]));
}

/**
 * The hierarchy of a blog category or tag. WordPress asks for `archive` in a separate, later hierarchy that it only reaches when this one finds nothing,
 * and the kit's `category` and `tag` always answer, so the archive names join this list for a site's own archive view to be seen.
 *
 * @param  list<string>  $templates
 * @param  list<string>|null  $paths  see prefer_site_views()
 * @return list<string>
 */
function post_term_hierarchy(array $templates, ?array $paths = null): array
{
    return prefer_site_views(array_values(array_unique([...$templates, 'archive.php', 'blog/archive.php'])), $paths);
}

/**
 * The hierarchy of a product category, tag, brand or attribute: the shop's template follows the taxonomy's own names, as in WooCommerce itself.
 *
 * @param  list<string>  $templates
 * @param  list<string>|null  $paths  see prefer_site_views()
 * @return list<string>
 */
function product_term_hierarchy(array $templates, ?array $paths = null): array
{
    $at = array_search('taxonomy.php', $templates, true);
    array_splice($templates, $at === false ? count($templates) : $at, 0, ['archive-product.php', 'shop/archive-product.php']);

    return prefer_site_views($templates, $paths);
}

/**
 * The narrower rule the kit used before site_views_beat_kit_views(), which replaces it. Kept because a site may call it.
 *
 * @param  list<string>  $templates  hierarchy candidates, such as `taxonomy-product_cat-shoes.php`, `shop/taxonomy-product_cat.php`
 * @param  callable(string): bool  $siteHas  whether the SITE's theme (not the kit) has that view, given a name such as `shop/archive-product` (no extension)
 * @return list<string>
 */
function site_archive_beats_kit_taxonomy(array $templates, callable $siteHas): array
{
    if (! $siteHas('archive-product') && ! $siteHas('shop/archive-product')) {
        return $templates;
    }

    return array_values(array_filter($templates, function ($template) use ($siteHas) {
        $name = is_string($template) ? basename($template, '.php') : '';

        return ! preg_match('/^taxonomy-product_(?:cat|tag|brand)(?:-.+)?$/', $name) || $siteHas(substr($template, 0, -4));
    }));
}

if (! function_exists('add_filter')) {
    return;
}

foreach (['404', 'archive', 'author', 'category', 'tag', 'taxonomy', 'date', 'home', 'frontpage', 'page', 'paged', 'search', 'single', 'singular'] as $type) {
    add_filter("{$type}_template_hierarchy", __NAMESPACE__ . '\\template_with_folders', 9);
}

// After the folder names are in the list (same priority, added later) and before Acorn.
foreach (['category', 'tag'] as $type) {
    add_filter("{$type}_template_hierarchy", fn(array $templates): array => post_term_hierarchy($templates), 9);
}
