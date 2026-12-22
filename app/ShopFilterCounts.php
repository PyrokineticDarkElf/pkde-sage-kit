<?php

namespace App;

use WP_Query;

/**
 * The count beside each filter option (B and C).
 *
 * The invariant: the count beside an option equals the number of products the grid shows after choosing that option ON ITS OWN in its group (replacing the
 * group's own choice, as a visitor does by unticking the others), on top of every other applied choice. Within a group the choices are OR, between groups AND.
 *
 * How, in a bounded number of queries:
 *  1. The BASE set: the main query's own arguments with only our filter choices taken out (archive, search, price, sale/new/featured views, catalogue
 *     visibility, stock hiding, published): one ID query, so the counts and the grid cannot disagree about what a "product" is. WooCommerce's price clause
 *     is main-query only, so it is switched on for this query with its own filter (WooCommerce 9.9 and later).
 *  2. One query per ACTIVE group: its chosen terms (and their children, as the grid's tax query includes them) narrowed to the base set.
 *  3. A group's counts come from the products in the base set that match every OTHER active group: one query per active group, plus one shared by all
 *     the groups with no choice. A hierarchical taxonomy counts a product once for every ancestor of its terms.
 * On a cache miss: at most 2 x (active groups) + 2 product-side queries, plus one more per 5000 products in the set, whatever the number of groups.
 * On a cache hit: none. The cache key holds the canonical state, the archive and a catalogue version bumped when a product or a product term changes.
 */
class ShopFilterCounts
{
    private const CHUNK = 5000;

    /** Raise when the way the counts are worked out changes, so counts cached by the old way are dropped even when no kit version tells the difference (a working copy, a dev site). */
    public const SCHEMA = 2;

    /** @var array<string, array<int, int>>|null */
    private static ?array $result = null;

    /** @var array<string, int> how many database queries the last computation ran, by purpose (for the measurement and the tests) */
    public static array $queries = [];

    public static function reset(): void
    {
        self::$result = null;
        self::$queries = [];
    }

    /** @return array<string, array<int, int>> taxonomy => term_id => count, for every taxonomy group */
    public static function all(): array
    {
        if (self::$result !== null) {
            return self::$result;
        }

        // A search text or a price is as free as the visitor likes: caching it would write one transient per distinct URL.
        $cacheable = ! self::hasFreeFormInput();
        $key = $cacheable ? self::cacheKey() : '';
        $cached = $cacheable ? get_transient($key) : false;
        if (is_array($cached)) {
            self::$queries = ['cache' => 1];

            return self::$result = $cached;
        }

        self::$queries = [];
        $counts = self::compute();
        $ttl = ShopFilters::config()['counts_cache_ttl'];
        if ($cacheable && $ttl > 0) {
            set_transient($key, $counts, $ttl);
        }

        return self::$result = $counts;
    }

    /**
     * Part of the cache key: the counts' logic version and the installed kit version, so a kit upgrade (or a change of the counting itself) never serves counts cached by the
     * old code. Without it a site kept serving the old all-zero counts for up to the cache lifetime after the bump.
     */
    public static function codeVersion(): string
    {
        $kit = class_exists(\Composer\InstalledVersions::class) && \Composer\InstalledVersions::isInstalled('pkde/sage-kit') ? (string) \Composer\InstalledVersions::getPrettyVersion('pkde/sage-kit') : '';

        return self::SCHEMA . '|' . $kit;
    }

    /** Bumped when the catalogue changes, so every cached count is stale at once. */
    public static function version(): int
    {
        return (int) get_option('pkde_shop_filter_version', 1);
    }

    /** Posts of any other type (pages, orders, media) never change a count: only a product's or a variation's delete, trash and restore matter. */
    public static function isProductPost(int $postId): bool
    {
        return in_array(get_post_type($postId), ['product', 'product_variation'], true);
    }

    public static function bumpVersion(): void
    {
        update_option('pkde_shop_filter_version', self::version() + 1, false);
        self::$result = null;
    }

    /** Does this request carry a search text or a price bound? */
    private static function hasFreeFormInput(): bool
    {
        global $wp_query;

        $search = is_object($wp_query) ? (((array) $wp_query->query)['s'] ?? '') : '';
        $price = ShopFilters::request()['filterArgs'];

        return (is_scalar($search) && (string) $search !== '') || (is_scalar($_GET['s'] ?? null) && (string) $_GET['s'] !== '') || isset($price['min_price']) || isset($price['max_price']);
    }

    private static function cacheKey(): string
    {
        global $wp_query;

        $query = is_object($wp_query) ? (array) $wp_query->query : [];
        unset($query['paged'], $query['page'], $query['orderby'], $query['order']);
        ksort($query);

        $state = ShopFilters::request();
        $groups = array_map(fn($g) => $g['source'] . ($g['hierarchical'] ? '+h' : ''), ShopFilters::groups());

        return 'pkde_sfc_' . md5(wp_json_encode([self::version(), self::codeVersion(), $query, $state['selection'], $state['stock'], $_GET['sage_view'] ?? '', $_GET['featured'] ?? '', $groups, get_option('woocommerce_hide_out_of_stock_items')]));
    }

    /** @return array<string, array<int, int>> */
    private static function compute(): array
    {
        $taxonomyGroups = array_values(array_filter(ShopFilters::groups(), fn($g) => $g['type'] === 'taxonomy'));
        $base = self::baseIds();
        $empty = array_fill_keys(array_column($taxonomyGroups, 'source'), []);
        if ($base === []) {
            return $empty;
        }

        // The products matching each ACTIVE group, inside the base set.
        $state = ShopFilters::request();
        $sets = [];
        foreach ($taxonomyGroups as $group) {
            $chosen = $state['selection'][$group['source']] ?? [];
            if ($chosen !== []) {
                $sets[$group['source']] = self::idsWithTerms($group['source'], $chosen, $base);
            }
        }
        if ($state['stock'] && ShopFilters::hasStockToggle()) {
            $sets['stock'] = self::inStock($base);
        }

        $counts = $empty;
        foreach (self::countPlan(array_column($taxonomyGroups, 'source'), array_keys($sets)) as $step) {
            $groupsOfStep = array_values(array_filter($taxonomyGroups, fn($g) => in_array($g['source'], $step['sources'], true)));
            $counts = array_replace($counts, self::countTerms($groupsOfStep, array_keys(self::scopeFor($sets, $step['except'], $base))));
        }

        return $counts;
    }

    /**
     * The products a group's counts are taken inside: the base set narrowed by the products of every ACTIVE group except `$except` (a group never narrows its own counts, so
     * its other options stay visible), `$except` = '' being every active group. Pure: the arithmetic the shop's counts rest on.
     *
     * @param  array<string, array<int, mixed>>  $sets  active group source (or 'stock') => product ids as keys
     * @param  list<int>  $base
     * @return array<int, bool> product ids as keys
     */
    public static function scopeFor(array $sets, string $except, array $base): array
    {
        $scope = null;
        foreach ($sets as $source => $ids) {
            if ($source !== $except) {
                $scope = $scope === null ? $ids : array_intersect_key($scope, $ids);
            }
        }

        return $scope ?? array_fill_keys($base, true);
    }

    /**
     * Which groups are counted against which scope. The groups with no choice are counted together against every active group; each active group is counted on its own
     * against every active group but itself. Pure.
     *
     * @param  list<string>  $groupSources  every taxonomy group of the shop
     * @param  list<string>  $activeSources  the groups with a choice (and 'stock' when the stock toggle is on)
     * @return list<array{sources: list<string>, except: string}>
     */
    public static function countPlan(array $groupSources, array $activeSources): array
    {
        $plan = [];
        $withoutChoice = array_values(array_diff($groupSources, $activeSources));
        if ($withoutChoice !== []) {
            $plan[] = ['sources' => $withoutChoice, 'except' => ''];
        }
        foreach ($groupSources as $source) {
            if (in_array($source, $activeSources, true)) {
                $plan[] = ['sources' => [$source], 'except' => $source];
            }
        }

        return $plan;
    }

    /** The IDs of the products the grid would list for this archive with none of our choices applied. @return list<int> */
    private static function baseIds(): array
    {
        global $wp_query;

        if (! is_object($wp_query)) {
            return [];
        }

        $vars = $wp_query->query_vars;
        $ours = array_filter((array) ($vars['tax_query'] ?? []), fn($clause) => is_array($clause) && ! empty($clause['pkde_filter']));

        // WordPress copies a single IN clause into the `taxonomy` and `term` query vars (it makes that term the queried object). When that pair is ours it goes too,
        // or the "base" would still be narrowed by the choice we are counting around. A pair the request itself carried (a taxonomy archive) stays.
        $raw = (array) $wp_query->query;
        foreach ($ours as $clause) {
            if (! isset($raw['taxonomy']) && ! isset($raw['term']) && ($vars['taxonomy'] ?? '') === ($clause['taxonomy'] ?? null) && ($vars['term'] ?? '') === (string) (((array) ($clause['terms'] ?? []))[0] ?? '')) {
                unset($vars['taxonomy'], $vars['term']);
            }
        }

        $vars['tax_query'] = self::withoutOurClauses((array) ($vars['tax_query'] ?? []));
        unset($vars['orderby'], $vars['order'], $vars['meta_key']);
        $vars = array_replace($vars, [
            'fields' => 'ids',
            'posts_per_page' => -1,
            'nopaging' => true,
            'paged' => 0,
            'no_found_rows' => true,
            'update_post_meta_cache' => false,
            'update_post_term_cache' => false,
            'cache_results' => false,
            'suppress_filters' => false,
            'orderby' => 'none',
        ]);

        // A search plugin that takes over the MAIN search (Relevanssi) leaves this second query to WordPress's own search, which finds nothing the grid lists: every count
        // is 0 beside a grid full of products. Relevanssi takes over any query flagged `relevanssi`; the filter lets a site do the same for another plugin.
        $vars = self::searchBaseArgs($vars, function_exists('relevanssi_do_query'));
        $vars = apply_filters('pkde_kit/filter_counts_base_args', $vars, $wp_query);

        // WooCommerce's price clause only applies to the main query, which this is not: its own filter lets it apply.
        add_filter('woocommerce_enable_post_clause_filtering', '__return_true');
        // Relevanssi keeps only its top hits (relevanssi_throttle, 500 by default). The grid runs the search WITH the visitor's choices inside it, so it keeps the top hits among the
        // matching products; this base set has no choices, so with more hits than the limit it would be cut BEFORE the choices narrow it and every count would come out low
        // (a site: "abs" 3 against a grid of 7). The base set must be every hit.
        $unthrottle = ! empty($vars['relevanssi']);
        if ($unthrottle) {
            add_filter('pre_option_relevanssi_throttle', [self::class, 'offFilter']);
        }
        $query = new WP_Query($vars);
        if ($unthrottle) {
            remove_filter('pre_option_relevanssi_throttle', [self::class, 'offFilter']);
        }
        remove_filter('woocommerce_enable_post_clause_filtering', '__return_true');
        self::$queries['base'] = 1;

        return array_map('intval', $query->posts);
    }

    /** `pre_option_relevanssi_throttle`: Relevanssi's hit limit switched off. */
    public static function offFilter(): string
    {
        return 'off';
    }

    /**
     * The base query's arguments for a search: flagged `relevanssi` when Relevanssi is active, so it answers this query as it does the main one.
     *
     * @param  array<string, mixed>  $vars
     * @return array<string, mixed>
     */
    public static function searchBaseArgs(array $vars, bool $relevanssiActive): array
    {
        if (($vars['s'] ?? '') !== '' && $relevanssiActive) {
            $vars['relevanssi'] = true;
        }

        return $vars;
    }

    /** @param list<mixed> $taxQuery  @return list<mixed> */
    public static function withoutOurClauses(array $taxQuery): array
    {
        $kept = [];
        foreach ($taxQuery as $key => $clause) {
            if (is_array($clause) && ! empty($clause['pkde_filter'])) {
                continue;
            }
            $kept[$key] = $clause;
        }
        if (count(array_filter($kept, 'is_array')) < 2) {
            unset($kept['relation']);
        }

        return $kept;
    }

    /** The products of the base set with any of these terms (or a child of one). @param list<string> $slugs @param list<int> $base @return array<int, true> */
    private static function idsWithTerms(string $taxonomy, array $slugs, array $base): array
    {
        $terms = get_terms(['taxonomy' => $taxonomy, 'slug' => $slugs, 'hide_empty' => false]);
        if (! is_array($terms) || $terms === []) {
            return [];
        }

        $ttIds = [];
        foreach ($terms as $term) {
            $ttIds[(int) $term->term_taxonomy_id] = true;
            if (is_taxonomy_hierarchical($taxonomy)) {
                foreach (get_term_children($term->term_id, $taxonomy) as $childId) {
                    $child = get_term($childId, $taxonomy);
                    if ($child && ! is_wp_error($child)) {
                        $ttIds[(int) $child->term_taxonomy_id] = true;
                    }
                }
            }
        }

        return self::relatedIds(array_keys($ttIds), $base);
    }

    /** @param list<int> $ttIds  @param list<int> $base  @return array<int, true> */
    private static function relatedIds(array $ttIds, array $base): array
    {
        global $wpdb;

        $found = [];
        $in = implode(',', array_map('intval', $ttIds));
        foreach (array_chunk($base, self::CHUNK) as $chunk) {
            $ids = implode(',', $chunk);
            foreach ($wpdb->get_col("SELECT DISTINCT object_id FROM {$wpdb->term_relationships} WHERE term_taxonomy_id IN ($in) AND object_id IN ($ids)") as $id) {
                $found[(int) $id] = true;
            }
            self::$queries['choices'] = (self::$queries['choices'] ?? 0) + 1;
        }

        return $found;
    }

    /** The base set without the products WooCommerce marks out of stock. @param list<int> $base @return array<int, true> */
    private static function inStock(array $base): array
    {
        $out = get_term_by('name', 'outofstock', 'product_visibility');
        $outIds = $out ? self::relatedIds([(int) $out->term_taxonomy_id], $base) : [];

        return array_diff_key(array_fill_keys($base, true), $outIds);
    }

    /**
     * The products per term of these groups inside a scope. A hierarchical taxonomy counts a product once for every ancestor too.
     *
     * @param  list<array<string, mixed>>  $groups
     * @param  list<int>  $scope
     * @return array<string, array<int, int>>
     */
    private static function countTerms(array $groups, array $scope): array
    {
        global $wpdb;

        $out = [];
        $taxonomies = array_column($groups, 'source');
        $in = "'" . implode("','", array_map('esc_sql', $taxonomies)) . "'";
        $perTerm = [];

        foreach (array_chunk($scope, self::CHUNK) as $chunk) {
            $ids = implode(',', array_map('intval', $chunk));
            $rows = $wpdb->get_results("SELECT tr.object_id, tt.term_id, tt.taxonomy FROM {$wpdb->term_relationships} tr INNER JOIN {$wpdb->term_taxonomy} tt ON tr.term_taxonomy_id = tt.term_taxonomy_id WHERE tt.taxonomy IN ($in) AND tr.object_id IN ($ids)");
            self::$queries['counts'] = (self::$queries['counts'] ?? 0) + 1;

            foreach ($rows as $row) {
                $perTerm[$row->taxonomy][(int) $row->term_id][(int) $row->object_id] = true;
                if (is_taxonomy_hierarchical($row->taxonomy)) {
                    foreach (get_ancestors((int) $row->term_id, $row->taxonomy, 'taxonomy') as $ancestor) {
                        $perTerm[$row->taxonomy][(int) $ancestor][(int) $row->object_id] = true;
                    }
                }
            }
        }

        foreach ($taxonomies as $taxonomy) {
            $out[$taxonomy] = array_map('count', $perTerm[$taxonomy] ?? []);
        }

        return $out;
    }
}
