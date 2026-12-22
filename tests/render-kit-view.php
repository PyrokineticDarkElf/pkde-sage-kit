<?php

use Illuminate\Container\Container;
use Illuminate\Events\Dispatcher;
use Illuminate\Filesystem\Filesystem;
use Illuminate\View\Compilers\BladeCompiler;
use Illuminate\View\Engines\CompilerEngine;
use Illuminate\View\Engines\EngineResolver;
use Illuminate\View\Factory;
use Illuminate\View\FileViewFinder;

/**
 * Renders one of the kit's Blade views (or a component, as 'pkde-kit::components.alert') with Laravel's own view factory, so a test asserts what a
 * visitor gets. The WordPress functions a view calls are the test's to stand in for.
 */
function render_kit_view(string $view, array $data = []): string
{
    static $factory = null;

    if ($factory === null) {
        $root = dirname(__DIR__) . '/resources/views';
        $cache = sys_get_temp_dir() . '/pkde-kit-blade-' . getmypid();
        is_dir($cache) || mkdir($cache, 0777, true);

        $files = new Filesystem();
        $container = new Container();
        Container::setInstance($container);
        $compiler = new BladeCompiler($files, $cache);
        $compiler->anonymousComponentNamespace('components', 'pkde-kit');
        $resolver = new EngineResolver();
        $resolver->register('blade', fn() => new CompilerEngine($compiler, $files));
        $finder = new FileViewFinder($files, [$root]);
        $finder->addNamespace('pkde-kit', $root);
        $factory = new Factory($resolver, $finder, new Dispatcher($container));
        $factory->setContainer($container);
        $container->instance(Factory::class, $factory);
        $container->instance('view', $factory);
        $container->alias('view', \Illuminate\Contracts\View\Factory::class);
        $container->instance('blade.compiler', $compiler);
        $container->instance(BladeCompiler::class, $compiler);
        // The tag compiler only asks the application for its namespace, to look for a component class before it falls back to the view.
        $container->instance(\Illuminate\Contracts\Foundation\Application::class, new class {
            public function getNamespace(): string
            {
                return 'App\\';
            }
        });
    }

    return $factory->make($view, $data)->render();
}
