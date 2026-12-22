<?php

namespace App\View\Composers;

use Roots\Acorn\View\Composer;

class Post extends Composer
{
    /**
     * List of views served by this composer.
     *
     * @var array
     */
    protected static $views = [
        'pkde-kit::partials.page-header',
        'pkde-kit::partials.content',
        'pkde-kit::partials.content-*',
    ];

    /**
     * Retrieve the post title.
     */
    public function title(): string
    {
        if (! str_ends_with($this->view->name(), 'partials.page-header')) {
            return self::orUntitled(get_the_title());
        }

        if (is_home()) {
            if ($home = get_option('page_for_posts', true)) {
                return get_the_title($home);
            }

            return __('Latest Posts', 'sage');
        }

        // A search comes first: a product search (?s=...&post_type=product) is also a post type archive and would be titled "Shop".
        if (is_search()) {
            return sprintf(
                /* translators: %s is replaced with the search query */
                __('Search Results for %s', 'sage'),
                get_search_query(),
            );
        }

        if (is_archive()) {
            return get_the_archive_title();
        }

        if (is_404()) {
            return __('Not Found', 'sage');
        }

        return self::orUntitled(get_the_title());
    }

    /** A post with no title (or only markup in it) would print an empty heading and an empty link: the card and the page header say "Untitled" instead. */
    private static function orUntitled(string $title): string
    {
        return trim(wp_strip_all_tags($title)) === '' ? __('Untitled', 'sage') : $title;
    }

    /**
     * Retrieve the pagination links.
     */
    public function pagination(): string
    {
        return wp_link_pages([
            'echo' => 0,
            'before' => '<p>' . __('Pages:', 'sage'),
            'after' => '</p>',
        ]);
    }
}
