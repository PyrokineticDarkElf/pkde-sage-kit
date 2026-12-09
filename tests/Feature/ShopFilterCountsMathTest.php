<?php

/**
 * The arithmetic under the count beside each shop filter option (ShopFilterCounts::scopeFor and countPlan, pure): checked against a brute-force count over a small catalogue,
 * for every combination of active groups, so the invariant holds without a database: the count beside an option is the number of products the grid would list after choosing
 * that option ON ITS OWN in its group, on top of every other applied choice. The database side (queries, caching) is covered by the stack test, which is skipped without a stack.
 */
use App\ShopFilterCounts;

/** product id => group => terms. A small catalogue with overlaps, so a wrong intersection shows. */
function pkdeCatalogue(): array
{
    $groups = ['colour' => ['red', 'green', 'blue'], 'size' => ['s', 'm', 'l'], 'brand' => ['x', 'y']];
    mt_srand(20261209);
    $products = [];
    for ($id = 1; $id <= 24; $id++) {
        foreach ($groups as $group => $terms) {
            $own = array_values(array_filter($terms, fn() => mt_rand(0, 2) === 0)); // none, one or two terms per group
            $products[$id][$group] = $own;
        }
    }

    return [$products, $groups];
}

/** The products with any of the chosen terms of one group, as ids => true (what `idsWithTerms` returns). */
function pkdeIdsWithTerms(array $products, string $group, array $chosen): array
{
    $ids = [];
    foreach ($products as $id => $has) {
        if (array_intersect($has[$group], $chosen) !== []) {
            $ids[$id] = true;
        }
    }

    return $ids;
}

/** The counts the way ShopFilterCounts works them out: a plan of steps, a scope for each, and the products of that scope per term. */
function pkdeCountsByPlan(array $products, array $groups, array $selection, ?array $stockIds = null): array
{
    $sets = [];
    foreach ($selection as $group => $chosen) {
        $sets[$group] = pkdeIdsWithTerms($products, $group, $chosen);
    }
    if ($stockIds !== null) {
        $sets['stock'] = array_fill_keys($stockIds, true);
    }
    $base = array_keys($products);
    $counts = [];
    foreach (ShopFilterCounts::countPlan(array_keys($groups), array_keys($sets)) as $step) {
        $scope = array_keys(ShopFilterCounts::scopeFor($sets, $step['except'], $base));
        foreach ($step['sources'] as $group) {
            foreach ($groups[$group] as $term) {
                $counts[$group][$term] = count(array_filter($scope, fn($id) => in_array($term, $products[$id][$group], true)));
            }
        }
    }

    return $counts;
}

/** The definition: the products that have the term and pass every OTHER active group (and stock), by direct checking. */
function pkdeCountsByDefinition(array $products, array $groups, array $selection, ?array $stockIds = null): array
{
    $counts = [];
    foreach ($groups as $group => $terms) {
        foreach ($terms as $term) {
            $n = 0;
            foreach ($products as $id => $has) {
                if (! in_array($term, $has[$group], true)) {
                    continue;
                }
                $passes = true;
                foreach ($selection as $other => $chosen) {
                    if ($other !== $group && array_intersect($has[$other], $chosen) === []) {
                        $passes = false;
                    }
                }
                if ($stockIds !== null && ! in_array($id, $stockIds, true)) {
                    $passes = false;
                }
                $n += $passes ? 1 : 0;
            }
            $counts[$group][$term] = $n;
        }
    }

    return $counts;
}

it('plans one shared step for the groups with no choice and one step per active group, in the shop\'s order', function () {
    expect(ShopFilterCounts::countPlan(['colour', 'size', 'brand'], []))->toBe([['sources' => ['colour', 'size', 'brand'], 'except' => '']]);
    expect(ShopFilterCounts::countPlan(['colour', 'size', 'brand'], ['size']))->toBe([
        ['sources' => ['colour', 'brand'], 'except' => ''],
        ['sources' => ['size'], 'except' => 'size'],
    ]);
    expect(ShopFilterCounts::countPlan(['colour', 'size'], ['size', 'colour']))->toBe([
        ['sources' => ['colour'], 'except' => 'colour'],
        ['sources' => ['size'], 'except' => 'size'],
    ]);
    // the stock toggle is an active "group" that is not a taxonomy: it narrows every step and has none of its own
    expect(ShopFilterCounts::countPlan(['colour'], ['stock']))->toBe([['sources' => ['colour'], 'except' => '']]);
});

it('narrows by every active group except the one being counted, and falls back to the whole base', function () {
    $base = [1, 2, 3, 4, 5];
    expect(array_keys(ShopFilterCounts::scopeFor([], '', $base)))->toBe($base);

    $sets = ['colour' => [1 => true, 2 => true, 3 => true], 'size' => [2 => true, 3 => true, 4 => true]];
    expect(array_keys(ShopFilterCounts::scopeFor($sets, '', $base)))->toBe([2, 3])
        ->and(array_keys(ShopFilterCounts::scopeFor($sets, 'colour', $base)))->toBe([2, 3, 4])
        ->and(array_keys(ShopFilterCounts::scopeFor($sets, 'size', $base)))->toBe([1, 2, 3])
        ->and(array_keys(ShopFilterCounts::scopeFor(['colour' => [1 => true]], 'colour', $base)))->toBe($base);
});

it('counts the same as a brute-force count for every combination of chosen groups, with and without the stock toggle', function () {
    [$products, $groups] = pkdeCatalogue();
    $selections = [[]];
    foreach (['colour' => ['red'], 'size' => ['s', 'l'], 'brand' => ['y']] as $group => $chosen) {
        foreach ($selections as $existing) {
            $selections[] = $existing + [$group => $chosen];
        }
    }
    $inStock = array_values(array_filter(array_keys($products), fn($id) => $id % 3 !== 0));

    expect(count($selections))->toBe(8);
    foreach ($selections as $selection) {
        foreach ([null, $inStock] as $stock) {
            expect(pkdeCountsByPlan($products, $groups, $selection, $stock))->toEqual(
                pkdeCountsByDefinition($products, $groups, $selection, $stock),
                'selection ' . json_encode($selection) . ($stock === null ? '' : ' with the stock toggle'),
            );
        }
    }
});

it('keeps the other options of the chosen group visible: a group never narrows its own counts', function () {
    [$products, $groups] = pkdeCatalogue();
    $own = pkdeCountsByPlan($products, $groups, ['colour' => ['red']])['colour'];
    $unfiltered = pkdeCountsByPlan($products, $groups, [])['colour'];

    expect($own)->toBe($unfiltered)->and($own['green'])->toBeGreaterThan(0);
});
