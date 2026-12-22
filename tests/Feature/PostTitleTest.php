<?php

// The Post view composer's title(): a post with no title prints "Untitled" instead of an empty heading.
use App\View\Composers\Post;
use Roots\Acorn\View\Composer;

foreach (['get_the_title' => fn($id = 0) => $GLOBALS['pkde_post_title'] ?? '', 'wp_strip_all_tags' => fn($text) => trim(strip_tags((string) $text)),
    '__' => fn($text) => $text, 'is_home' => fn() => false, 'is_search' => fn() => false, 'is_archive' => fn() => false, 'is_404' => fn() => false] as $name => $stub) {
    $GLOBALS['pkde_title_stubs'][$name] = $stub;
    if (! function_exists($name)) {
        eval("function $name() { return call_user_func_array(\$GLOBALS['pkde_title_stubs']['$name'], func_get_args()); }");
    }
}

function composer_title(string $viewName, string $postTitle): string
{
    $GLOBALS['pkde_post_title'] = $postTitle;
    $composer = new Post();
    (new ReflectionProperty(Composer::class, 'view'))->setValue($composer, new class ($viewName) {
        public function __construct(private string $name) {}

        public function name(): string
        {
            return $this->name;
        }
    });

    return $composer->title();
}

it('prints the title of a post that has one', function (string $view) {
    expect(composer_title($view, 'Ten tips'))->toBe('Ten tips');
})->with(['pkde-kit::partials.content', 'pkde-kit::partials.page-header']);

it('prints "Untitled" for a post with no title, or one with only markup in it', function (string $view, string $title) {
    expect(composer_title($view, $title))->toBe('Untitled');
})->with(['pkde-kit::partials.content', 'pkde-kit::partials.page-header'])->with(['', '  ', '<span></span>']);
