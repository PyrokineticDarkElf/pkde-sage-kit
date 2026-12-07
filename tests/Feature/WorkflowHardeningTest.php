<?php

// The CI workflow is held to the same bar as the other PKDE package repositories: a pinned runner image, every action pinned by commit SHA
// (a tag can be moved), checkouts that keep no token in .git/config, and container images pinned by digest.
$workflows = glob(dirname(__DIR__, 2) . '/.github/workflows/*.yml');

it('has workflows to check', function () use ($workflows) {
    expect($workflows)->not->toBeEmpty();
});

foreach ($workflows as $path) {
    $name = basename($path);
    $yaml = file_get_contents($path);

    it("$name runs on a pinned runner image, never a moving -latest label", function () use ($yaml) {
        preg_match_all('/^\s*runs-on:\s*(\S+)/m', $yaml, $labels);

        expect($labels[1])->not->toBeEmpty()
            ->and(array_filter($labels[1], fn($label) => str_contains($label, 'latest')))->toBe([]);
    });

    it("$name pins every action by a 40-character commit SHA", function () use ($yaml) {
        preg_match_all('/^\s*(?:- )?uses:\s*(\S+)/m', $yaml, $uses);

        expect($uses[1])->not->toBeEmpty()
            ->and(array_values(array_filter($uses[1], fn($ref) => ! preg_match('/@[0-9a-f]{40}$/', $ref))))->toBe([]);
    });

    it("$name checks out without keeping the token, and limits the token's permissions", function () use ($yaml) {
        expect(substr_count($yaml, 'persist-credentials: false'))->toBe(substr_count($yaml, 'actions/checkout@'))
            ->and($yaml)->toMatch('/^permissions:/m');
    });

    it("$name pins every docker image by digest", function () use ($yaml) {
        preg_match_all('/docker run\b.*$/m', $yaml, $runs);

        expect(array_values(array_filter($runs[0], fn($line) => ! preg_match('/@sha256:[0-9a-f]{64}/', $line))))->toBe([]);
    });
}
